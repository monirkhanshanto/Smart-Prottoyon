"use strict";
(() => {
  const A=window.SampleWorkspace, $=id=>document.getElementById(id), key="sp-synthetic-workspace-v1";
  let state,editing=null;
  function load(){
    try{
      const s=JSON.parse(localStorage.getItem(key));
      if(s?.version===1&&Array.isArray(s.users)&&Array.isArray(s.applications)&&Array.isArray(s.audit))return s;
    }catch{}
    return A.initial();
  }
  function save(s){localStorage.setItem(key,JSON.stringify(s));state=s;}
  function notice(message,error=false){$("notice").textContent=message;$("notice").classList.toggle("error",error);}
  function change(fn){try{const s=load();const result=fn(s);save(s);return result;}catch(e){notice(e.message||"নমুনা ডেটা সংরক্ষণ করা যায়নি।",true);return null;}}
  function options(el,entries){el.replaceChildren(...entries.map(([k,v])=>new Option(v,k)));}
  function cell(tr,value){const td=document.createElement("td");td.textContent=value;tr.append(td);return td;}
  function rowMessage(el,message,n){const tr=document.createElement("tr");cell(tr,message).colSpan=n;el.append(tr);}
  function button(text,fn){const b=document.createElement("button");b.type="button";b.textContent=text;b.addEventListener("click",fn);return b;}
  function details(id,lines){const box=$(id);box.replaceChildren();for(const [k,v] of lines){const p=document.createElement("p"),b=document.createElement("strong");b.textContent=k+": ";p.append(b,document.createTextNode(v));box.append(p);}box.hidden=false;}
  function view(name){document.querySelectorAll("[data-view]").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.view===name)));for(const section of document.querySelectorAll("main section"))section.hidden=section.id!=="view-"+name;notice("");refresh();}
  function staffRender(){
    const old=$("staffUser").value;
    options($("staffUser"),state.users.filter(u=>u.enabled).map(u=>[u.id,u.id+" · "+A.roles[u.role]+" · "+A.unions[u.union]]));
    if([...$("staffUser").options].some(o=>o.value===old))$("staffUser").value=old;
    const rows=$("appRows"),logs=$("auditRows");rows.replaceChildren();logs.replaceChildren();$("stats").replaceChildren();
    let u,apps;try{u=A.active(state,$("staffUser").value);apps=A.visible(state,u.id);}catch{
      $("staffScope").textContent="কোনো সক্রিয় নমুনা কর্মকর্তা নেই।";rowMessage(rows,"কোনো অ্যাক্সেস নেই।",4);rowMessage(logs,"কোনো অ্যাক্সেস নেই।",3);return;
    }
    const officer=u.role!=="entrepreneur";
    $("staffScope").textContent=A.unions[u.union]+" · "+A.roles[u.role]+" · "+(officer?"পর্যালোচনা ও সিদ্ধান্ত":"শুধু দেখতে পারবেন");
    for(const [k,v] of Object.entries(A.statuses)){const box=document.createElement("div"),strong=document.createElement("strong");strong.textContent=new Intl.NumberFormat("bn").format(apps.filter(a=>a.status===k).length);box.append(strong,document.createTextNode(v));$("stats").append(box);}
    const filtered=apps.filter(a=>!$("statusFilter").value||a.status===$("statusFilter").value);
    for(const a of filtered.slice().reverse()){
      const tr=document.createElement("tr");cell(tr,a.id);cell(tr,A.services[a.service]);cell(tr,A.statuses[a.status]);const actions=cell(tr,"");
      if(officer&&["pending","reviewed"].includes(a.status)){
        const act=(next,reason)=>{if(change(s=>A.transition(s,u.id,a.id,next,reason))){notice("নমুনা সিদ্ধান্ত সংরক্ষিত।");refresh();}};
        if(a.status==="pending")actions.append(button("পর্যালোচনা",()=>act("reviewed")));
        actions.append(button("অনুমোদন",()=>act("approved")));
        const reason=document.createElement("select");reason.setAttribute("aria-label","নমুনা বাতিলের কারণ");options(reason,[["","কারণ নির্বাচন"],["incomplete","অসম্পূর্ণ নমুনা"],["invalid","ভুল নমুনা"]]);
        actions.append(reason,button("বাতিল",()=>act("rejected",reason.value)));
      }else actions.textContent="—";
      rows.append(tr);
    }
    if(!filtered.length)rowMessage(rows,"এই তালিকায় কোনো নমুনা আবেদন নেই।",4);
    if(officer)for(const a of state.audit.filter(a=>a.union===u.union).slice().reverse().slice(0,50)){const tr=document.createElement("tr");cell(tr,a.id);cell(tr,a.actor);cell(tr,A.statuses[a.status]);logs.append(tr);}
    if(!logs.children.length)rowMessage(logs,officer?"কোনো কার্যক্রম নেই।":"এই ভূমিকায় কার্যক্রম দেখা যায় না।",3);
  }
  function usersRender(){const rows=$("userRows");rows.replaceChildren();for(const u of state.users){
    const tr=document.createElement("tr");cell(tr,u.id);cell(tr,A.roles[u.role]);cell(tr,A.unions[u.union]);cell(tr,u.enabled?"সক্রিয়":"বন্ধ");const c=cell(tr,"");
    c.append(button("সম্পাদনা",()=>{editing=u.id;$("userRole").value=u.role;$("userUnion").value=u.union;$("saveUser").textContent="পরিবর্তন সংরক্ষণ";$("cancelEdit").hidden=false;notice(u.id+" সম্পাদনা করা হচ্ছে।");}),
    button(u.enabled?"প্রবেশ বন্ধ":"সক্রিয় করুন",()=>{if(change(s=>A.setEnabled(s,u.id,!u.enabled))){notice("নমুনা ইউজার হালনাগাদ।");refresh();}}));rows.append(tr);
  }}
  function refresh(){state=load();staffRender();usersRender();}
  function cancelEdit(){editing=null;$("saveUser").textContent="নমুনা ইউজার যোগ করুন";$("cancelEdit").hidden=true;}
  options($("applyUnion"),Object.entries(A.unions));options($("service"),A.services.map((s,i)=>[String(i),s]));
  options($("userRole"),Object.entries(A.roles));options($("userUnion"),Object.entries(A.unions));
  options($("statusFilter"),[["","সব আবেদন"],...Object.entries(A.statuses)]);
  document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>view(b.dataset.view)));
  $("applyForm").addEventListener("submit",e=>{e.preventDefault();$("receipt").hidden=true;const a=change(s=>A.submit(s,$("applyUnion").value,Number($("service").value),$("declare").checked));if(!a)return;details("receipt",[["নমুনা আবেদন নম্বর",a.id],["নমুনা ট্র্যাকিং কোড",a.pin],["অবস্থা",A.statuses[a.status]]]);$("trackId").value=a.id;$("trackPin").value=a.pin;$("declare").checked=false;notice("নমুনা আবেদন জমা হয়েছে। নম্বর ও কোড সংরক্ষণ করুন।");refresh();});
  $("trackForm").addEventListener("submit",e=>{e.preventDefault();const a=A.track(load(),$("trackId").value.toUpperCase(),$("trackPin").value.toUpperCase());if(!a){$("trackResult").hidden=true;notice("নমুনা নম্বর ও কোড মেলেনি।",true);return;}notice("");details("trackResult",[["আবেদন",a.id],["ইউনিয়ন",A.unions[a.union]],["সেবা",A.services[a.service]],["অবস্থা",A.statuses[a.status]]]);});
  $("staffUser").addEventListener("change",staffRender);$("statusFilter").addEventListener("change",staffRender);
  $("userForm").addEventListener("submit",e=>{e.preventDefault();const role=$("userRole").value,union=$("userUnion").value;const u=change(s=>editing?A.updateUser(s,editing,role,union):A.createUser(s,role,union));if(u){cancelEdit();notice(u.id+" নমুনা ইউজার সংরক্ষিত।");refresh();}});
  $("cancelEdit").addEventListener("click",()=>{cancelEdit();notice("");});
  $("reset").addEventListener("click",()=>{if(confirm("এই ব্রাউজারের সব নমুনা আবেদন ও ইউজার পরিবর্তন মুছবেন?")){if(change(s=>{Object.assign(s,A.initial());return true;})){cancelEdit();$("receipt").hidden=true;$("trackResult").hidden=true;$("trackForm").reset();notice("নমুনা ডেটা রিসেট হয়েছে।");refresh();}}});
  window.addEventListener("storage",e=>{if(e.key===key)refresh();});
  const initialView=location.hash.slice(1);
  view(["apply","track","staff","admin"].includes(initialView)?initialView:"apply");
})();
