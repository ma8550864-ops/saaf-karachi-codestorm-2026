// SAAF KARACHI - FIELD WORKER PORTAL
const workerState = { profile: null, assignments: [], beforeFile: null, afterFile: null };
const $w = id => document.getElementById(id);
const escW = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const msgW = (id, text) => { if ($w(id)) $w(id).textContent = text; };

async function workerProfile() {
  const profile = await getUserProfile();
  if (!profile || profile.role !== "worker") throw new Error("Worker access required.");
  workerState.profile = profile;
  return profile;
}
async function workerLoadTasks() {
  const profile = await workerProfile();
  const { data, error } = await supabaseClient.from("assignments")
    .select("*, complaints(*)").eq("worker_id", profile.id)
    .order("created_at", { ascending: false });
  if (error) throw error;
  workerState.assignments = data || [];
  workerRenderTasks();
  workerUpdateStats();
  return data || [];
}
function workerRenderTasks() {
  const list = $w("workerTasksList"); if (!list) return;
  const filter = $w("workerTaskFilter")?.value || "all";
  const rows = workerState.assignments.filter(a => filter === "all" || a.status === filter);
  list.innerHTML = rows.length ? rows.map(a => {
    const c = a.complaints || {};
    return `<article class="complaint-card" data-assignment="${escW(a.id)}">
      <h3>${escW(c.complaint_number || "Complaint")}</h3>
      <p>${escW(c.category || "")} · ${escW(c.status || "")}</p>
      <p>${escW(c.address || "Location not provided")}</p>
      <p>Task: ${escW(a.status)} · Deadline: ${escW(formatDateTime(a.deadline))}</p>
      <button type="button" class="btn btn-secondary" data-worker-open="${escW(a.id)}">View Task</button>
    </article>`;
  }).join("") : "<p>No tasks found for this filter.</p>";
}
function workerUpdateStats() {
  const a = workerState.assignments;
  if ($w("workerAssignedTasks")) $w("workerAssignedTasks").textContent = a.length;
  if ($w("workerInProgressTasks")) $w("workerInProgressTasks").textContent = a.filter(x=>x.status==="in_progress").length;
  if ($w("workerCompletedTasks")) $w("workerCompletedTasks").textContent = a.filter(x=>["submitted","approved","completed"].includes(x.status)).length;
  if ($w("workerOverdueTasks")) $w("workerOverdueTasks").textContent = a.filter(x=>x.deadline && new Date(x.deadline)<new Date() && !["submitted","approved","completed"].includes(x.status)).length;
}
function workerShowTask(id) {
  const a = workerState.assignments.find(x=>x.id===id); if (!a) return;
  const c = a.complaints || {};
  if ($w("workerSelectedTask")) $w("workerSelectedTask").dataset.assignmentId=id;
  if ($w("workerEvidenceTaskId")) $w("workerEvidenceTaskId").value=id;
  [["workerComplaintNumber",c.complaint_number],["workerComplaintCategory",c.category],["workerComplaintAddress",c.address],["workerTaskDeadline",formatDateTime(a.deadline)],["workerTaskStatus",a.status]].forEach(([id,v])=>{if($w(id))$w(id).textContent=v||"—";});
  if ($w("workerComplaintPhoto")) {
    $w("workerComplaintPhoto").innerHTML = "";
    if (c.image_path) getPrivateImageUrl("complaint-photos",c.image_path).then(r=>{if(r.success)$w("workerComplaintPhoto").innerHTML=`<img src="${r.url}" alt="Complaint evidence" style="max-width:100%">`;});
  }
  if ($w("worker-task-details")) $w("worker-task-details").scrollIntoView({behavior:"smooth"});
}
async function workerStartTask() {
  const id=$w("workerSelectedTask")?.dataset.assignmentId;
  if(!id) throw new Error("Pehle task select karein.");
  const {error}=await supabaseClient.rpc("start_worker_task",{p_assignment_id:id});
  if(error) throw error;
  msgW("workerTaskActionMessage","Task started.");
  await workerLoadTasks();
}
async function workerUploadEvidence(bucket, assignmentId, file, kind) {
  if(!file) throw new Error(`${kind} photo capture karein.`);
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)) throw new Error("JPG, PNG ya WEBP photo required.");
  if(file.size>5*1024*1024) throw new Error("Photo 5 MB se choti honi chahiye.");
  const user=await getCurrentUser(); if(!user) throw new Error("Login required.");
  const ext=file.type.split("/")[1].replace("jpeg","jpg");
  const path=`${user.id}/${assignmentId}/${kind}-${Date.now()}.${ext}`;
  const {data,error}=await supabaseClient.storage.from(bucket).upload(path,file,{upsert:false,contentType:file.type});
  if(error) throw error;
  return data.path;
}
async function workerSubmitEvidence() {
  const id=$w("workerEvidenceTaskId")?.value.trim();
  if(!id) throw new Error("Task select karein.");
  const before=await workerUploadEvidence("work-evidence",id,workerState.beforeFile,"before");
  let after;
  try {
    after=await workerUploadEvidence("work-evidence",id,workerState.afterFile,"after");
    const {error}=await supabaseClient.rpc("save_worker_evidence",{p_assignment_id:id,p_before_image_path:before,p_after_image_path:after});
    if(error) throw error;
  } catch(e) {
    const orphaned = [before, after].filter(Boolean);
    if (orphaned.length) {
      try { await supabaseClient.storage.from("work-evidence").remove(orphaned); }
      catch(cleanupError) { console.error("Evidence cleanup failed:", cleanupError); }
    }
    throw e;
  }
  msgW("workerEvidenceMessage","Evidence submitted for supervisor review.");
  workerState.beforeFile=null; workerState.afterFile=null;
  await workerLoadTasks();
}
async function workerCompleteTask() {
  const id=$w("workerEvidenceTaskId")?.value.trim() || $w("workerSelectedTask")?.dataset.assignmentId;
  if(!id) throw new Error("Task select karein.");
  const notes=$w("workerCompletionNotes")?.value.trim()||"";
  const {error}=await supabaseClient.rpc("complete_worker_task",{p_assignment_id:id,p_notes:notes});
  if(error) throw error;
  msgW("workerCompletionMessage","Task submitted for review.");
  await workerLoadTasks();
}
function workerBindCamera(openId, captureId, retakeId, videoId, previewId, kind) {
  $w(openId)?.addEventListener("click",async()=>{
    const r=await openCamera($w(videoId)); if(!r.success) msgW("workerEvidenceMessage",r.message);
  });
  $w(captureId)?.addEventListener("click",async()=>{
    const r=await captureCameraPhoto($w(videoId)); if(!r.success){msgW("workerEvidenceMessage",r.message);return;}
    workerState[kind]=r.file;
    if($w(previewId))$w(previewId).src=URL.createObjectURL(r.file);
    closeCamera($w(videoId));
  });
  $w(retakeId)?.addEventListener("click",()=>{workerState[kind]=null;if($w(previewId))$w(previewId).removeAttribute("src");});
}
async function workerLoadNotifications() {
  const list=$w("workerNotificationsList"); if(!list)return;
  try { const items=await getMyNotifications(); list.innerHTML=items.length?items.map(n=>`<article class="notification-item"><strong>${escW(n.title)}</strong><p>${escW(n.message)}</p><small>${escW(formatDateTime(n.created_at))}</small></article>`).join(""):"<p>No notifications.</p>"; }
  catch(e){list.textContent=e.message;}
}
document.addEventListener("DOMContentLoaded",()=>{
  if(!location.pathname.endsWith("worker.html"))return;
  $w("workerLogoutBtn")?.addEventListener("click",appLogout);
  $w("refreshWorkerTasksBtn")?.addEventListener("click",()=>workerLoadTasks().catch(e=>msgW("workerTaskActionMessage",e.message)));
  $w("workerTaskFilter")?.addEventListener("change",workerRenderTasks);
  $w("workerTasksList")?.addEventListener("click",e=>{const b=e.target.closest("[data-worker-open]");if(b)workerShowTask(b.dataset.workerOpen);});
  $w("startWorkerTaskBtn")?.addEventListener("click",()=>workerStartTask().catch(e=>msgW("workerTaskActionMessage",e.message)));
  $w("workerEvidenceForm")?.addEventListener("submit",e=>{e.preventDefault();workerSubmitEvidence().catch(x=>msgW("workerEvidenceMessage",x.message));});
  $w("completeWorkerTaskBtn")?.addEventListener("click",()=>workerCompleteTask().catch(e=>msgW("workerCompletionMessage",e.message)));
  $w("refreshWorkerNotificationsBtn")?.addEventListener("click",workerLoadNotifications);
  workerBindCamera("workerOpenBeforeCameraBtn","workerCaptureBeforeBtn","workerRetakeBeforeBtn","workerBeforeCamera","workerBeforePreview","beforeFile");
  workerBindCamera("workerOpenAfterCameraBtn","workerCaptureAfterBtn","workerRetakeAfterBtn","workerAfterCamera","workerAfterPreview","afterFile");
  workerLoadTasks().catch(e=>console.error("Worker startup:",e));
  workerLoadNotifications();
});
