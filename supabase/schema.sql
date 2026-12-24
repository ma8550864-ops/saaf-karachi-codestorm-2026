-- SAAF KARACHI V2 DATABASE
-- Apply only after backing up the existing Supabase database.
-- This is the complete schema expected by the supplied frontend.

create extension if not exists pgcrypto;

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text not null default '',
  categories text[] not null default '{}',
  area text,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  email text,
  role text not null check (role in ('admin','citizen','department','worker')),
  department_id uuid references public.departments(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists email text;

create table if not exists public.department_areas (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  area_name text not null,
  area_details text not null default '',
  created_at timestamptz not null default now(),
  unique(department_id, area_name)
);

create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  complaint_number text unique,
  citizen_id uuid not null references public.profiles(id) on delete cascade,
  citizen_name text,
  citizen_phone text,
  category text not null,
  description text not null,
  latitude double precision,
  longitude double precision,
  address text,
  image_path text not null,
  severity text not null default 'medium' check (severity in ('low','medium','high','critical')),
  status text not null default 'submitted' check (status in ('submitted','under_review','verified','assigned','in_progress','completed','resolved','rejected','reopened')),
  department_id uuid references public.departments(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  worker_id uuid not null references public.profiles(id) on delete restrict,
  assigned_by uuid not null references public.profiles(id),
  deadline timestamptz not null,
  status text not null default 'assigned' check (status in ('assigned','in_progress','submitted','approved','rework','completed')),
  before_image_path text,
  after_image_path text,
  completion_notes text not null default '',
  review_notes text not null default '',
  started_at timestamptz,
  completed_at timestamptz,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.complaint_updates (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  status text not null,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints(id) on delete cascade,
  citizen_id uuid not null references public.profiles(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  resolution_status text not null check (resolution_status in ('resolved','partial','not_resolved')),
  comment text not null default '',
  created_at timestamptz not null default now(),
  unique(complaint_id)
);

-- Feedback is an event history: a complaint may be reopened and resolved again.
-- Preserve existing feedback rows while allowing a new rating after a later resolution.
alter table public.feedback drop constraint if exists feedback_complaint_id_key;
create index if not exists feedback_complaint_history_idx
  on public.feedback(complaint_id, created_at desc);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- Backward-compatible migration from the original three-table schema.
-- Existing complaint rows are retained; old reference/photo fields are copied.
alter table public.departments add column if not exists description text not null default '';
alter table public.departments add column if not exists categories text[] not null default '{}';
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists email text;
alter table public.complaints add column if not exists complaint_number text;
alter table public.complaints add column if not exists citizen_id uuid references public.profiles(id) on delete cascade;
alter table public.complaints add column if not exists address text;
alter table public.complaints add column if not exists image_path text;
alter table public.complaints add column if not exists severity text not null default 'medium';

DO $migration$
DECLARE r record;
BEGIN
  -- The first schema allowed staff roles only. Citizen OTP accounts need this role too.
  FOR r IN SELECT conname FROM pg_constraint
    WHERE conrelid='public.profiles'::regclass AND contype='c'
      AND pg_get_constraintdef(oid) ILIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', r.conname);
  END LOOP;
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
    CHECK (role IN ('admin','citizen','department','worker'));

  -- Map the legacy complaint reference and photo columns into the current names.
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='complaints' AND column_name='reference_no') THEN
    EXECUTE $sql$UPDATE public.complaints SET complaint_number=reference_no WHERE complaint_number IS NULL OR complaint_number=''$sql$;
    -- New frontend inserts complaint_number, not the legacy reference_no field.
    -- If the old column was NOT NULL, it would reject every new complaint insert.
    EXECUTE 'ALTER TABLE public.complaints ALTER COLUMN reference_no DROP NOT NULL';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='complaints' AND column_name='photo_url') THEN
    EXECUTE $sql$UPDATE public.complaints SET image_path=photo_url WHERE image_path IS NULL OR image_path=''$sql$;
    EXECUTE 'ALTER TABLE public.complaints ALTER COLUMN photo_url DROP NOT NULL';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='complaints' AND column_name='citizen_phone') THEN
    EXECUTE 'ALTER TABLE public.complaints ALTER COLUMN citizen_phone DROP NOT NULL';
  END IF;

  FOR r IN SELECT conname FROM pg_constraint
    WHERE conrelid='public.complaints'::regclass AND contype='c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.complaints DROP CONSTRAINT %I', r.conname);
  END LOOP;
  UPDATE public.complaints SET status='completed' WHERE status='awaiting_approval';
  ALTER TABLE public.complaints ADD CONSTRAINT complaints_status_check
    CHECK (status IN ('submitted','under_review','verified','assigned','in_progress','completed','resolved','rejected','reopened'));
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.complaints'::regclass AND conname='complaints_severity_check') THEN
    ALTER TABLE public.complaints ADD CONSTRAINT complaints_severity_check
      CHECK (severity IN ('low','medium','high','critical'));
  END IF;
END
$migration$;

create unique index if not exists complaints_complaint_number_uidx
  on public.complaints(complaint_number) where complaint_number is not null;

create index if not exists complaints_citizen_idx on public.complaints(citizen_id, created_at desc);
create index if not exists complaints_department_idx on public.complaints(department_id, created_at desc);
create index if not exists assignments_worker_idx on public.assignments(worker_id, status);
create index if not exists assignments_department_idx on public.assignments(department_id, status);
create index if not exists updates_complaint_idx on public.complaint_updates(complaint_id, created_at);

create or replace function public.make_complaint_number()
returns trigger language plpgsql as $$
begin
  if new.complaint_number is null or new.complaint_number = '' then
    new.complaint_number := 'SK-' || to_char(now(),'YYMMDD') || '-' ||
      upper(substr(replace(gen_random_uuid()::text,'-',''),1,7));
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists complaints_number_trigger on public.complaints;
create trigger complaints_number_trigger before insert or update on public.complaints
for each row execute function public.make_complaint_number();

create or replace function public.handle_new_auth_profile()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.raw_user_meta_data->>'account_type'='citizen' and (new.phone is not null or new.email is not null) then
    insert into public.profiles(id,full_name,phone,email,role)
    values(
      new.id,
      coalesce(new.raw_user_meta_data->>'full_name','Citizen'),
      new.phone,
      new.email,
      'citizen'
    )
    on conflict(id) do nothing;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile after insert on auth.users
for each row execute function public.handle_new_auth_profile();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.profiles where id=auth.uid() and role='admin');
$$;
create or replace function public.my_department_id()
returns uuid language sql stable security definer set search_path=public as $$
  select department_id from public.profiles where id=auth.uid() and role='department' limit 1;
$$;

alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.department_areas enable row level security;
alter table public.complaints enable row level security;
alter table public.assignments enable row level security;
alter table public.complaint_updates enable row level security;
alter table public.feedback enable row level security;
alter table public.notifications enable row level security;

drop policy if exists departments_read on public.departments;
create policy departments_read on public.departments for select to authenticated using (true);
drop policy if exists departments_admin_write on public.departments;
create policy departments_admin_write on public.departments for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (
  id=auth.uid() or public.is_admin() or
  (department_id=public.my_department_id() and public.my_department_id() is not null)
);
drop policy if exists profiles_admin_write on public.profiles;
create policy profiles_admin_write on public.profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists areas_read on public.department_areas;
create policy areas_read on public.department_areas for select to authenticated using (
  public.is_admin() or department_id=public.my_department_id()
);
drop policy if exists areas_admin_write on public.department_areas;
create policy areas_admin_write on public.department_areas for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists complaints_read on public.complaints;
create policy complaints_read on public.complaints for select to authenticated using (
  public.is_admin() or citizen_id=auth.uid() or department_id=public.my_department_id() or
  exists(select 1 from public.assignments a where a.complaint_id=complaints.id and a.worker_id=auth.uid())
);
drop policy if exists complaints_citizen_insert on public.complaints;
create policy complaints_citizen_insert on public.complaints for insert to authenticated
with check (citizen_id=auth.uid() and department_id is null and status='submitted' and image_path is not null);
-- Complaint status transitions are performed only through guarded RPCs.
-- Do not grant broad row updates to browser clients.
drop policy if exists complaints_admin_update on public.complaints;
drop policy if exists complaints_department_update on public.complaints;

drop policy if exists assignments_read on public.assignments;
create policy assignments_read on public.assignments for select to authenticated using (
  public.is_admin() or department_id=public.my_department_id() or worker_id=auth.uid()
);
-- Assignments are created through assign_complaint_to_worker() so that
-- assignment, complaint status, history, and notification stay atomic.
drop policy if exists assignments_department_insert on public.assignments;

drop policy if exists updates_read on public.complaint_updates;
create policy updates_read on public.complaint_updates for select to authenticated using (
  public.is_admin() or exists(select 1 from public.complaints c where c.id=complaint_id and
    (c.citizen_id=auth.uid() or c.department_id=public.my_department_id() or
     exists(select 1 from public.assignments a where a.complaint_id=c.id and a.worker_id=auth.uid())))
);

drop policy if exists feedback_read on public.feedback;
create policy feedback_read on public.feedback for select to authenticated using (
  public.is_admin() or citizen_id=auth.uid() or
  exists(select 1 from public.complaints c where c.id=complaint_id and c.department_id=public.my_department_id())
);
drop policy if exists feedback_insert on public.feedback;
create policy feedback_insert on public.feedback for insert to authenticated with check (
  citizen_id=auth.uid() and exists(select 1 from public.complaints c where c.id=complaint_id and c.citizen_id=auth.uid() and c.status='resolved')
);

drop policy if exists notifications_read on public.notifications;
create policy notifications_read on public.notifications for select to authenticated using (user_id=auth.uid() or public.is_admin());
drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());

-- A citizen who reports that the issue is not resolved reopens the complaint.
create or replace function public.handle_complaint_feedback()
returns trigger language plpgsql security definer set search_path=public as $$
declare c public.complaints;
begin
  if new.resolution_status='not_resolved' then
    update public.complaints set status='reopened'
      where id=new.complaint_id and citizen_id=new.citizen_id and status='resolved'
      returning * into c;
    if found then
      insert into public.complaint_updates(complaint_id,actor_id,status,notes)
        values(c.id,new.citizen_id,'reopened',coalesce(nullif(trim(new.comment),''),'Citizen reported that the issue is not resolved.'));
      insert into public.notifications(user_id,title,message)
        select id,'Complaint reopened','A citizen reported that the issue is not resolved and needs another review.'
        from public.profiles where role='department' and department_id=c.department_id;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists complaint_feedback_reopen on public.feedback;
create trigger complaint_feedback_reopen after insert on public.feedback
for each row execute function public.handle_complaint_feedback();

-- Private evidence buckets. Object paths begin with the uploader's auth UID.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('complaint-photos','complaint-photos',false,5242880,array['image/jpeg','image/png','image/webp']),
       ('work-evidence','work-evidence',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists complaint_photo_upload_own on storage.objects;
create policy complaint_photo_upload_own on storage.objects for insert to authenticated
with check (bucket_id='complaint-photos' and split_part(name,'/',1)=auth.uid()::text);
drop policy if exists complaint_photo_read_authorized on storage.objects;
create policy complaint_photo_read_authorized on storage.objects for select to authenticated
using (bucket_id='complaint-photos' and (
  split_part(name,'/',1)=auth.uid()::text or public.is_admin() or
  exists(select 1 from public.complaints c where c.image_path=name and
    (c.citizen_id=auth.uid() or c.department_id=public.my_department_id() or
     exists(select 1 from public.assignments a where a.complaint_id=c.id and a.worker_id=auth.uid())))
));
drop policy if exists complaint_photo_delete_orphaned on storage.objects;
create policy complaint_photo_delete_orphaned on storage.objects for delete to authenticated
using (bucket_id='complaint-photos' and split_part(name,'/',1)=auth.uid()::text and
  not exists(select 1 from public.complaints c where c.image_path=name));
drop policy if exists work_evidence_upload_own on storage.objects;
create policy work_evidence_upload_own on storage.objects for insert to authenticated
with check (bucket_id='work-evidence' and split_part(name,'/',1)=auth.uid()::text);
drop policy if exists work_evidence_read_authorized on storage.objects;
create policy work_evidence_read_authorized on storage.objects for select to authenticated
using (bucket_id='work-evidence' and (
  split_part(name,'/',1)=auth.uid()::text or public.is_admin() or
  exists(select 1 from public.assignments a where a.worker_id=auth.uid() and
    (a.before_image_path=name or a.after_image_path=name)) or
  exists(select 1 from public.assignments a where a.department_id=public.my_department_id() and
    (a.before_image_path=name or a.after_image_path=name))
));
drop policy if exists work_evidence_delete_orphaned on storage.objects;
create policy work_evidence_delete_orphaned on storage.objects for delete to authenticated
using (bucket_id='work-evidence' and split_part(name,'/',1)=auth.uid()::text and
  not exists(select 1 from public.assignments a where a.before_image_path=name or a.after_image_path=name));

create or replace function public.assign_complaint_to_worker(
  p_complaint_id uuid, p_worker_id uuid, p_deadline timestamptz
) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_department_id uuid;
declare c public.complaints;
declare a public.assignments;
begin
  select department_id into v_department_id
    from public.profiles where id=auth.uid() and role='department';
  if v_department_id is null then raise exception 'Department supervisor access required'; end if;
  if p_deadline is null or p_deadline <= now() then raise exception 'Select a future deadline'; end if;
  if not exists(select 1 from public.profiles w where w.id=p_worker_id and w.role='worker' and w.department_id=v_department_id) then
    raise exception 'Selected worker does not belong to this department';
  end if;
  select * into c from public.complaints
    where id=p_complaint_id and department_id=v_department_id and status in ('verified','reopened')
    for update;
  if not found then raise exception 'Complaint is not available for assignment'; end if;
  insert into public.assignments(complaint_id,department_id,worker_id,assigned_by,deadline,status)
    values(c.id,v_department_id,p_worker_id,auth.uid(),p_deadline,'assigned') returning * into a;
  update public.complaints set status='assigned' where id=c.id;
  insert into public.complaint_updates(complaint_id,actor_id,status,notes)
    values(c.id,auth.uid(),'assigned','Complaint assigned to a field worker.');
  insert into public.notifications(user_id,title,message)
    values(p_worker_id,'New task assigned','A cleanliness task has been assigned to you.');
  return jsonb_build_object('success',true,'assignment_id',a.id);
end $$;

create or replace function public.verify_complaint(
  p_complaint_id uuid,p_decision text,p_severity text,p_department_id uuid,p_notes text default ''
) returns jsonb language plpgsql security definer set search_path=public as $$
declare c public.complaints;
begin
  if not public.is_admin() then raise exception 'Super Admin access required'; end if;
  if p_decision not in ('verified','rejected','under_review') then raise exception 'Invalid decision'; end if;
  if p_severity not in ('low','medium','high','critical') then raise exception 'Invalid severity'; end if;
  if p_decision='verified' and p_department_id is null then raise exception 'Select a department'; end if;
  update public.complaints set status=p_decision,severity=p_severity,
    department_id=case when p_decision='verified' then p_department_id else null end
    where id=p_complaint_id and status in ('submitted','under_review') returning * into c;
  if not found then raise exception 'Complaint not found or already reviewed'; end if;
  insert into public.complaint_updates(complaint_id,actor_id,status,notes)
    values(c.id,auth.uid(),p_decision,coalesce(p_notes,''));
  if p_decision='verified' then
    insert into public.notifications(user_id,title,message)
      select id,'New complaint assigned for review','A verified complaint is now assigned to your department.'
      from public.profiles where role='department' and department_id=p_department_id;
  end if;
  return jsonb_build_object('success',true,'complaint_number',c.complaint_number);
end $$;

create or replace function public.start_worker_task(p_assignment_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare a public.assignments;
begin
  update public.assignments set status='in_progress',started_at=coalesce(started_at,now())
    where id=p_assignment_id and worker_id=auth.uid() and status in ('assigned','rework')
    returning * into a;
  if not found then raise exception 'Task not found or cannot be started'; end if;
  update public.complaints set status='in_progress' where id=a.complaint_id;
  insert into public.complaint_updates(complaint_id,actor_id,status,notes)
    values(a.complaint_id,auth.uid(),'in_progress','Field worker started the task.');
  return jsonb_build_object('success',true);
end $$;

create or replace function public.save_worker_evidence(
  p_assignment_id uuid,p_before_image_path text,p_after_image_path text
) returns jsonb language plpgsql security definer set search_path=public as $$
declare a public.assignments;
begin
  select * into a from public.assignments where id=p_assignment_id and worker_id=auth.uid() for update;
  if not found or a.status not in ('in_progress','assigned','rework') then raise exception 'Task cannot accept evidence'; end if;
  if split_part(p_before_image_path,'/',1)<>auth.uid()::text or split_part(p_after_image_path,'/',1)<>auth.uid()::text then raise exception 'Invalid evidence path'; end if;
  if not exists(select 1 from storage.objects where bucket_id='work-evidence' and name=p_before_image_path)
     or not exists(select 1 from storage.objects where bucket_id='work-evidence' and name=p_after_image_path) then
    raise exception 'Evidence files must be uploaded before submission';
  end if;
  update public.assignments set before_image_path=p_before_image_path,after_image_path=p_after_image_path where id=p_assignment_id;
  return jsonb_build_object('success',true);
end $$;

create or replace function public.complete_worker_task(p_assignment_id uuid,p_notes text default '')
returns jsonb language plpgsql security definer set search_path=public as $$
declare a public.assignments;
begin
  update public.assignments set status='submitted',completion_notes=coalesce(p_notes,''),
    completed_at=now() where id=p_assignment_id and worker_id=auth.uid()
    and status='in_progress' and before_image_path is not null and after_image_path is not null
    returning * into a;
  if not found then raise exception 'Task must be in progress and have before/after evidence'; end if;
  update public.complaints set status='completed' where id=a.complaint_id;
  insert into public.complaint_updates(complaint_id,actor_id,status,notes)
    values(a.complaint_id,auth.uid(),'completed','Worker submitted completion evidence.');
  insert into public.notifications(user_id,title,message)
    select id,'Work ready for review','A field worker submitted task evidence.'
    from public.profiles where role='department' and department_id=a.department_id;
  return jsonb_build_object('success',true);
end $$;

create or replace function public.review_worker_task(
  p_assignment_id uuid,p_decision text,p_notes text default ''
) returns jsonb language plpgsql security definer set search_path=public as $$
declare a public.assignments;
declare next_status text;
begin
  select * into a from public.assignments where id=p_assignment_id and department_id=public.my_department_id() for update;
  if not found or a.status<>'submitted' then raise exception 'Submitted task not found'; end if;
  if p_decision not in ('approved','rework') then raise exception 'Invalid review decision'; end if;
  next_status:=case when p_decision='approved' then 'approved' else 'rework' end;
  update public.assignments set status=next_status,review_notes=coalesce(p_notes,''),
    reviewed_at=now(),
    before_image_path=case when p_decision='rework' then null else before_image_path end,
    after_image_path=case when p_decision='rework' then null else after_image_path end
    where id=p_assignment_id;
  update public.complaints set status=case when p_decision='approved' then 'resolved' else 'reopened' end
    where id=a.complaint_id;
  insert into public.complaint_updates(complaint_id,actor_id,status,notes)
    values(a.complaint_id,auth.uid(),case when p_decision='approved' then 'resolved' else 'reopened' end,coalesce(p_notes,''));
  insert into public.notifications(user_id,title,message) values(a.worker_id,
    case when p_decision='approved' then 'Task approved' else 'Rework requested' end,
    coalesce(p_notes,'Your task has been reviewed.'));
  if p_decision='approved' then
    insert into public.notifications(user_id,title,message)
      select citizen_id,'Complaint resolved','Your complaint has been marked resolved.'
      from public.complaints where id=a.complaint_id;
  end if;
  return jsonb_build_object('success',true);
end $$;

revoke all on function public.is_admin() from public, anon;
revoke all on function public.my_department_id() from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.my_department_id() to authenticated;
revoke all on function public.assign_complaint_to_worker(uuid,uuid,timestamptz) from public, anon;
revoke all on function public.verify_complaint(uuid,text,text,uuid,text) from public, anon;
revoke all on function public.start_worker_task(uuid) from public, anon;
revoke all on function public.save_worker_evidence(uuid,text,text) from public, anon;
revoke all on function public.complete_worker_task(uuid,text) from public, anon;
revoke all on function public.review_worker_task(uuid,text,text) from public, anon;
grant execute on function public.assign_complaint_to_worker(uuid,uuid,timestamptz) to authenticated;
grant execute on function public.verify_complaint(uuid,text,text,uuid,text) to authenticated;
grant execute on function public.start_worker_task(uuid) to authenticated;
grant execute on function public.save_worker_evidence(uuid,text,text) to authenticated;
grant execute on function public.complete_worker_task(uuid,text) to authenticated;
grant execute on function public.review_worker_task(uuid,text,text) to authenticated;

-- Citizen tracking is available only to the authenticated complaint owner.
create or replace function public.track_my_complaint(p_reference text)
returns table(complaint_number text,status text)
language sql stable security definer set search_path=public as $$
  select c.complaint_number,c.status from public.complaints c
  where c.complaint_number=p_reference and c.citizen_id=auth.uid();
$$;
revoke all on function public.track_my_complaint(text) from public, anon;
grant execute on function public.track_my_complaint(text) to authenticated;

DO $revoke_legacy$
BEGIN
  IF to_regprocedure('public.track_complaint(text,text)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.track_complaint(text,text) FROM PUBLIC, anon, authenticated';
  END IF;
END
$revoke_legacy$;
