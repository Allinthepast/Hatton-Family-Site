"use strict";
const base="https://cjhbdwpwwxuxlaeimtwx.supabase.co", key="sb_publishable_BWaFyFDZUOlgEODAMikfbw_mwU5JVtu";
const $=id=>document.getElementById(id), status=t=>$("status").textContent=t;
let session=null,refreshing=null,sessionEpoch=0,viewEpoch=0,photoEpoch=0,photoUrl="";
async function api(path, options={}, token=""){
 const res=await fetch(base+path,{...options,cache:"no-store",headers:{apikey:key,...(token?{Authorization:"Bearer "+token}:{}),...options.headers}});
 if(!res.ok)throw new Error("Request failed ("+res.status+")");return res;
}
$("photosButton").hidden=true;
function post(body){return {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}}
function accept(data){session={...data,expires:Date.now()+data.expires_in*1000}}
async function token(){
 if(!session)throw new Error("Sign in first");
 if(session.expires-Date.now()<60000){
  const epoch=sessionEpoch;
  if(!refreshing)refreshing=api("/auth/v1/token?grant_type=refresh_token",post({refresh_token:session.refresh_token})).then(r=>r.json()).then(d=>{if(epoch===sessionEpoch)accept(d)}).finally(()=>{refreshing=null});
  await refreshing;
 }
 if(!session)throw new Error("Signed out");return session.access_token;
}
async function storage(name){return api("/functions/v1/archive-file?file="+encodeURIComponent(name),{},await token())}
async function invitations(options){return (await api("/functions/v1/archive-invitations",options,await token())).json()}
function pane(id){for(const name of ["viewer","gallery","manage"])$(name).hidden=name!==id}
async function openTree(){
 const turn=++viewEpoch;pane("viewer");
 if($("viewer").hasAttribute("srcdoc")){status("");return}
 status("Opening the family tree…");
 try{const html=await(await storage("tree.html")).text();if(turn!==viewEpoch)return;$("viewer").srcdoc=html;status("")}catch{if(turn===viewEpoch)status("The tree could not be opened. Check your connection and invitation, then try again.")}
}
window.addEventListener("message",async e=>{
 if(e.source!==$("viewer").contentWindow||e.origin!=="null"||!session||!/^images\/[0-9a-f]{64}\.jpg$/.test(e.data?.archiveImage)||!e.ports[0])return;
 const port=e.ports[0],epoch=sessionEpoch;
 try{const blob=await(await storage(e.data.archiveImage)).blob();port.postMessage(epoch===sessionEpoch?blob:null)}catch{port.postMessage(null)}finally{port.close()}
});
function clearPhoto(){photoEpoch++;if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl="";$("image").removeAttribute("src");$("download").hidden=true;$("download").removeAttribute("href")}
$("photo").onclose=clearPhoto;$("closePhoto").onclick=()=>$("photo").close();
async function openPhoto(item){
 clearPhoto();const turn=photoEpoch;$("caption").textContent=item.title;$("image").alt=item.title;$("photoState").textContent="Opening original…";$("photo").showModal();
 try{const data=await(await storage(item.key)).blob();if(turn!==photoEpoch)return;photoUrl=URL.createObjectURL(data);$("image").src=photoUrl;const a=$("download");a.href=photoUrl;a.download=item.filename;a.hidden=false;$("photoState").textContent=""}catch{if(turn===photoEpoch)$("photoState").textContent="Could not open this photograph. Close and try again."}
}
async function gallery(){
 const turn=++viewEpoch;pane("gallery");status("Opening the catalogue…");
 try{const items=await(await storage("gallery.json")).json();if(turn!==viewEpoch)return;
 const groups=$("groups");groups.replaceChildren();const seen=new Map();
 for(const item of items){if(!seen.has(item.group)){const h=document.createElement("h2"),g=document.createElement("div");h.textContent=item.group;groups.append(h,g);seen.set(item.group,g)}
 const b=document.createElement("button");b.textContent=item.title;b.onclick=()=>openPhoto(item);seen.get(item.group).append(b)}status("")}catch{if(turn===viewEpoch)status("Could not load the photographs.")}
}
async function manage(){
 const turn=++viewEpoch;pane("manage");status("");$("credentials").textContent="";
 try{const {members}=await invitations({});if(turn!==viewEpoch)return;$("members").replaceChildren();
 for(const member of members){const row=document.createElement("div"),b=document.createElement("button");row.className="row";row.append(document.createTextNode(member.email));b.textContent="Revoke access";b.onclick=async()=>{if(!confirm("Revoke access for "+member.email+"?"))return;try{await invitations(post({action:"revoke",id:member.id}));await manage()}catch{status("Could not revoke access.")}};const reset=document.createElement("button");
 reset.textContent="Reset password";
 reset.onclick=async()=>{
  if(!confirm("Create a new password for "+member.email+"? Their current password will stop working."))return;
  reset.disabled=true;const epoch=sessionEpoch;$("credentials").textContent="";
  try{
   const result=await invitations(post({action:"reset",id:member.id}));
   if(epoch!==sessionEpoch)return;
   $("credentials").textContent="Site: "+location.href.split("#")[0]+"\nEmail: "+result.email+"\nNew password: "+result.password;
   status("New password ready to copy.");
  }catch{if(epoch===sessionEpoch)status("Could not confirm the reset. Try again to generate a fresh password.")}
  finally{reset.disabled=false}
 };
 row.append(reset,b);$("members").append(row)}}catch{status("Could not load invitations.")}
}
$("invite").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;const epoch=sessionEpoch;
 try{const result=await invitations(post({action:"invite",email:$("relative").value.trim()}));if(epoch!==sessionEpoch)return;await manage();if(epoch!==sessionEpoch)return;$("credentials").textContent="Site: "+location.href.split("#")[0]+"\nEmail: "+result.email+"\nPassword: "+result.password;$("relative").value=""}catch{status("Could not create the invitation. Check the address and existing accounts.")}finally{b.disabled=false}};
$("login").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;status("Signing in…");
 try{accept(await(await api("/auth/v1/token?grant_type=password",post({email:$("email").value.trim(),password:$("password").value}))).json());
 const membership=await(await api("/rest/v1/archive_members?select=user_id",{},await token())).json();if(!membership.length)throw Error();
 $("password").value="";$("login").hidden=true;$("nav").hidden=false;const epoch=sessionEpoch;
 invitations({}).then(()=>{if(session&&epoch===sessionEpoch){$("manageButton").hidden=false;$("photosButton").hidden=false}}).catch(()=>{});await openTree()
 }catch{session=null;status("Sign-in unsuccessful. Check your invitation, email address and password.")}finally{b.disabled=false}};
$("logout").onclick=()=>{const t=session?.access_token;session=null;sessionEpoch++;viewEpoch++;if(t)api("/auth/v1/logout", {method:"POST"},t).catch(()=>{});clearPhoto();if($("photo").open)$("photo").close();$("viewer").removeAttribute("srcdoc");$("viewer").src="about:blank";$("groups").replaceChildren();$("members").replaceChildren();$("credentials").textContent="";$("nav").hidden=true;$("manageButton").hidden=true;$("photosButton").hidden=true;$("login").hidden=false;pane("");status("Signed out.")};
$("treeButton").onclick=openTree;$("photosButton").onclick=gallery;$("manageButton").onclick=manage;
