// SAAF KARACHI - CITIZEN PORTAL
let citizenCapturedPhoto=null;
let citizenOtpChannel=null;
let citizenOtpDestination=null;
const $c=id=>document.getElementById(id);
const sayC=(id,t)=>{if($c(id))$c(id).textContent=t;};
const escC=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function sendCitizenOTP(destination,fullName,channel){
 if(!destination||!fullName?.trim())throw new Error("Full name aur mobile number ya email zaroori hai.");
 const options={shouldCreateUser:true,data:{full_name:fullName.trim(),account_type:"citizen"}};
 const payload=channel==="email"?{email:destination.trim(),options}:{phone:destination.trim(),options};
 const {data,error}=await supabaseClient.auth.signInWithOtp(payload);
 if(error)throw error;
 return data;
}
async function verifyCitizenOTP(destination,otp,channel){
 const payload=channel==="email"?{email:destination.trim(),token:otp.trim(),type:"email"}:{phone:destination.trim(),token:otp.trim(),type:"sms"};
 const {data,error}=await supabaseClient.auth.verifyOtp(payload);
 if(error)throw error;
 return data;
}
async function getCitizenProfile(){const user=await getCurrentUser();if(!user)throw new Error("Citizen login required.");const {data,error}=await supabaseClient.from("profiles").select("*").eq("id",user.id).eq("role","citizen").single();if(error)throw error;return data;}
async function uploadComplaintPhoto(file){if(!file||!file.type.startsWith("image/")||file.size>5*1024*1024)throw new Error("Valid photo (max 5 MB) required.");const user=await getCurrentUser();if(!user)throw new Error("Pehle OTP verify karein.");const ext=file.type.split("/")[1].replace("jpeg","jpg");const path=`${user.id}/${Date.now()}.${ext}`;const {data,error}=await supabaseClient.storage.from("complaint-photos").upload(path,file,{upsert:false,contentType:file.type});if(error)throw error;return data.path;}
async function submitCitizenComplaint(data,file){if(!file)throw new Error("Complaint photo capture karein.");const path=await uploadComplaintPhoto(file);try{return await submitComplaint({...data,image_path:path});}catch(e){await supabaseClient.storage.from("complaint-photos").remove([path]);throw e;}}
async function citizenRefreshComplaints(){const rows=await getMyComplaints();const list=$c("citizenComplaintsList");if(list)list.innerHTML=rows.length?rows.map(x=>`<article class="complaint-card"><h3>${escC(x.complaint_number)}</h3><p>${escC(x.category)} · ${escC(x.status)}</p><p>${escC(x.description)}</p><small>${escC(formatDateTime(x.created_at))}</small><button type="button" data-citizen-history="${escC(x.id)}">View history</button></article>`).join(""):"<p>You have not submitted any complaints yet.</p>";return rows;}
async function citizenShowHistory(id){const c=await getComplaintById(id);const hist=await getComplaintHistory(id);if($c("citizenSelectedComplaintInfo"))$c("citizenSelectedComplaintInfo").textContent=`${c.complaint_number} — ${c.status}`;if($c("citizenComplaintTimeline"))$c("citizenComplaintTimeline").innerHTML=hist.map(h=>`<p><strong>${escC(h.status)}</strong> ${escC(h.notes||"")} <small>${escC(formatDateTime(h.created_at))}</small></p>`).join("")||"<p>No updates yet.</p>";if($c("feedbackComplaintId"))$c("feedbackComplaintId").value=id;}
async function citizenRefreshNotifications(){const list=$c("citizenNotificationsList");if(!list)return;const rows=await getMyNotifications();list.innerHTML=rows.length?rows.map(n=>`<article class="notification-item"><strong>${escC(n.title)}</strong><p>${escC(n.message)}</p><small>${escC(formatDateTime(n.created_at))}</small></article>`).join(""):"<p>No notifications.</p>";}
async function citizenLogout(){
 try{const {error}=await supabaseClient.auth.signOut();if(error)throw error;window.location.replace("index.html");}
 catch(error){sayC("citizenAuthMessage","Logout failed: "+error.message);}
}
function citizenCameraSetup(){const video=$c("citizenCameraPreview");$c("openCitizenCameraBtn")?.addEventListener("click",async()=>{const r=await openCamera(video);sayC("citizenCameraMessage",r.message);});$c("captureCitizenPhotoBtn")?.addEventListener("click",async()=>{const r=await captureCameraPhoto(video);if(!r.success){sayC("citizenCameraMessage",r.message);return;}citizenCapturedPhoto=r.file;if($c("citizenPhotoPreview"))$c("citizenPhotoPreview").src=URL.createObjectURL(r.file);sayC("citizenCameraMessage","Photo captured.");closeCamera(video);});$c("closeCitizenCameraBtn")?.addEventListener("click",()=>closeCamera(video));}
function initializeCitizenPortal(){
 if(!location.pathname.endsWith("citizen.html"))return;
 const otpForm=$c("citizenOtpForm");
 const verifyForm=$c("citizenVerifyOtpForm");
 const complaintForm=$c("citizenComplaintForm");
 const feedbackForm=$c("citizenFeedbackForm");

 $c("citizenLogoutBtn")?.addEventListener("click",citizenLogout);

 const handleSendOtp=async e=>{
  e.preventDefault();
  const button=$c("sendCitizenOtpBtn");
  if(button){button.disabled=true;button.textContent="Sending OTP…";}
  try{
   const phone=$c("citizenPhone").value.trim();
   const email=$c("citizenEmail").value.trim();
   const fullName=$c("citizenName").value.trim();
   if(!fullName)throw new Error("Apna full name enter karein.");
   if(Boolean(phone)===Boolean(email))throw new Error("OTP ke liye mobile number ya email mein se sirf aik enter karein.");
   if(phone&&!/^\+[1-9]\d{7,14}$/.test(phone))throw new Error("Mobile number country code ke saath likhein, misal: +923001234567");
   if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error("Valid email address enter karein.");
   citizenOtpChannel=email?"email":"sms";
   citizenOtpDestination=email||phone;
   await sendCitizenOTP(citizenOtpDestination,fullName,citizenOtpChannel);
   sayC("citizenAuthMessage",citizenOtpChannel==="email"?`OTP email kar diya gaya hai: ${email}`:`OTP SMS kar diya gaya hai: ${phone}`);
   $c("citizenOtp")?.focus();
  }catch(x){sayC("citizenAuthMessage",x.message||"OTP send nahi ho saka.");}
  finally{if(button){button.disabled=false;button.textContent="Send OTP";}}
 };
 otpForm?.addEventListener("submit",handleSendOtp);

 const handleVerifyOtp=async e=>{
  e.preventDefault();
  const verifyButton=$c("verifyCitizenOtpBtn");
  if(verifyButton){verifyButton.disabled=true;verifyButton.textContent="Verifying…";}
  try{
   if(!citizenOtpChannel||!citizenOtpDestination)throw new Error("Pehle Send OTP karein.");
   await verifyCitizenOTP(citizenOtpDestination,$c("citizenOtp").value,citizenOtpChannel);
   const p=await getCitizenProfile();
   sayC("citizenAuthMessage","Account verified. Welcome "+p.full_name+".");
   if($c("citizenProfileName"))$c("citizenProfileName").textContent=p.full_name;
   if($c("citizenProfilePhone"))$c("citizenProfilePhone").textContent=p.phone||p.email||$c("citizenPhone").value||$c("citizenEmail").value;
   await citizenRefreshComplaints();
   await citizenRefreshNotifications();
  }catch(x){sayC("citizenAuthMessage",x.message||"OTP verify nahi ho saka.");}
  finally{if(verifyButton){verifyButton.disabled=false;verifyButton.textContent="Verify OTP";}}
 };
 verifyForm?.addEventListener("submit",handleVerifyOtp);

 citizenCameraSetup();
 $c("getCitizenLocationBtn")?.addEventListener("click",async()=>{
  sayC("citizenLocationMessage","Getting GPS location…");
  const r=await getComplaintLocation();
  if(!r.success){sayC("citizenLocationMessage",r.message);return;}
  $c("complaintLatitude").value=r.latitude;
  $c("complaintLongitude").value=r.longitude;
  if(typeof initializeMap==="function"&&typeof addComplaintMarker==="function"){
   initializeMap("citizenComplaintMap",r.latitude,r.longitude);
   addComplaintMarker(r.latitude,r.longitude,"New complaint","Your captured location");
  }
  sayC("citizenLocationMessage",`Location captured (accuracy ${Math.round(r.accuracy)}m).`);
 });

 complaintForm?.addEventListener("submit",async e=>{
  e.preventDefault();
  const b=$c("submitCitizenComplaintBtn");if(b)b.disabled=true;
  try{
   const lat=$c("complaintLatitude").value,lon=$c("complaintLongitude").value;
   if(!lat||!lon)throw new Error("Pehle GPS location capture karein.");
   const c=await submitCitizenComplaint({category:$c("complaintCategory").value,description:$c("complaintDescription").value,latitude:Number(lat),longitude:Number(lon)},citizenCapturedPhoto);
   sayC("citizenComplaintMessage","Complaint submitted. Reference: "+c.complaint_number);
   if($c("generatedComplaintNumber"))$c("generatedComplaintNumber").textContent=c.complaint_number;
   e.currentTarget.reset();citizenCapturedPhoto=null;
   if($c("citizenPhotoPreview"))$c("citizenPhotoPreview").removeAttribute("src");
   await citizenRefreshComplaints();
  }catch(x){sayC("citizenComplaintMessage",x.message||"Complaint submit nahi ho saki.");}
  finally{if(b)b.disabled=false;}
 });

 $c("refreshCitizenComplaintsBtn")?.addEventListener("click",()=>citizenRefreshComplaints().catch(x=>sayC("citizenComplaintMessage",x.message)));
 $c("citizenComplaintsList")?.addEventListener("click",e=>{const b=e.target.closest("[data-citizen-history]");if(b)citizenShowHistory(b.dataset.citizenHistory).catch(console.error);});
 feedbackForm?.addEventListener("submit",async e=>{
  e.preventDefault();
  const r=await submitCitizenFeedback($c("feedbackComplaintId").value,$c("feedbackRating").value,$c("resolutionStatus").value,$c("feedbackComment").value);
  sayC("citizenFeedbackMessage",r.success?"Thank you for your feedback.":r.message);
 });
 $c("refreshCitizenNotificationsBtn")?.addEventListener("click",()=>citizenRefreshNotifications().catch(x=>sayC("citizenAuthMessage",x.message)));
}

if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initializeCitizenPortal,{once:true});
else initializeCitizenPortal();
