"use strict";
(function (root) {
  const services = [
    "নাগরিক সনদ (বাংলা)","নাগরিক সনদ (ইংরেজি)","ওয়ারিশ সনদ (বাংলা)","ওয়ারিশ সনদ (ইংরেজি)",
    "ট্রেড লাইসেন্স","বার্ষিক আয় প্রত্যয়ন","পুনর্বিবাহ না হওয়ার সনদ","ভূমিহীন প্রত্যয়ন",
    "একই ব্যক্তির দুই নামের প্রত্যয়ন","স্থায়ী বাসিন্দা সনদ","চারিত্রিক সনদ","বেকারত্ব সনদ",
    "সাধারণ প্রত্যয়ন","সাধারণ প্রত্যয়ন (ইংরেজি)","বিবিধ প্রত্যয়ন","অবিবাহিত সনদ",
    "অবিবাহিত সনদ (ইংরেজি)","পারিবারিক সনদ","বিবাহিত সনদ","মৃত্যুর প্রত্যয়নপত্র",
    "নতুন ভোটারের প্রত্যয়নপত্র","ভোটার স্থানান্তর প্রত্যয়নপত্র"
  ];
  const unions = {a:"নমুনা ইউনিয়ন ক",b:"নমুনা ইউনিয়ন খ"};
  const roles = {entrepreneur:"উদ্যোক্তা",secretary:"সচিব",administrator:"প্রশাসক"};
  const statuses = {pending:"অপেক্ষমাণ",reviewed:"পর্যালোচিত",approved:"অনুমোদিত",rejected:"বাতিল"};
  const own = (obj,key)=>Object.hasOwn(obj,key);
  function initial() {
    return {version:1,users:[
      {id:"U-1",role:"secretary",union:"a",enabled:true},
      {id:"U-2",role:"administrator",union:"a",enabled:true},
      {id:"U-3",role:"entrepreneur",union:"a",enabled:true},
      {id:"U-4",role:"secretary",union:"b",enabled:true}
    ],applications:[],audit:[],nextUser:5};
  }
  function hex(bytes) {
    return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), n=>n.toString(16).padStart(2,"0")).join("").toUpperCase();
  }
  function submit(s,union,service,declared) {
    if(!own(unions,union)||!Number.isInteger(service)||service<0||service>=services.length||declared!==true)
      throw Error("ইউনিয়ন, সেবা ও নমুনা ঘোষণা নির্বাচন করুন।");
    if(s.applications.length>=100)throw Error("নমুনা সীমা পূর্ণ হয়েছে। ডেটা রিসেট করুন।");
    const now=new Date().toISOString();
    const a={id:"TEST-"+hex(8),pin:hex(6),union,service,status:"pending",created:now,updated:now};
    s.applications.push(a);
    s.audit.push({id:a.id,union,actor:"নমুনা নাগরিক",status:"pending",at:now});
    return a;
  }
  function track(s,id,pin) {
    if(!/^TEST-[A-F0-9]{16}$/.test(id)||! /^[A-F0-9]{12}$/.test(pin))return null;
    const a=s.applications.find(a=>a.id===id&&a.pin===pin);
    return a?{id:a.id,union:a.union,service:a.service,status:a.status,created:a.created,updated:a.updated}:null;
  }
  function active(s,id) {
    const u=s.users.find(u=>u.id===id&&u.enabled);
    if(!u)throw Error("এই নমুনা অ্যাকাউন্ট সক্রিয় নেই।");
    return u;
  }
  function visible(s,id) {
    const u=active(s,id);
    return s.applications.filter(a=>a.union===u.union).map(({pin,...a})=>a);
  }
  function transition(s,id,applicationId,next,rejectionCode) {
    const u=active(s,id);
    if(!["secretary","administrator"].includes(u.role))throw Error("এই ভূমিকায় সিদ্ধান্ত দেওয়ার অনুমতি নেই।");
    const a=s.applications.find(a=>a.id===applicationId&&a.union===u.union);
    if(!a)throw Error("নিজ ইউনিয়নের আবেদন নয়।");
    if(!((a.status==="pending"&&["reviewed","approved","rejected"].includes(next))||
      (a.status==="reviewed"&&["approved","rejected"].includes(next))))
      throw Error("এই আবেদনটির সিদ্ধান্ত আর পরিবর্তন করা যাবে না।");
    if(next==="rejected"&&!["incomplete","invalid"].includes(rejectionCode))throw Error("নমুনা বাতিলের কারণ নির্বাচন করুন।");
    a.status=next;a.updated=new Date().toISOString();
    if(next==="rejected")a.rejectionCode=rejectionCode;
    s.audit.push({id:a.id,union:a.union,actor:u.id+" · "+roles[u.role],status:next,at:a.updated});
    return a;
  }
  function createUser(s,role,union) {
    if(!own(roles,role)||!own(unions,union))throw Error("নমুনা ভূমিকা ও ইউনিয়ন নির্বাচন করুন।");
    if(s.users.length>=50)throw Error("নমুনা ইউজারের সীমা পূর্ণ।");
    const u={id:"U-"+s.nextUser++,role,union,enabled:true};s.users.push(u);return u;
  }
  function setEnabled(s,id,enabled) {
    const u=s.users.find(u=>u.id===id);
    if(!u||typeof enabled!=="boolean")throw Error("নমুনা ইউজার পাওয়া যায়নি।");
    u.enabled=enabled;return u;
  }
  function updateUser(s,id,role,union) {
    const u=s.users.find(u=>u.id===id);
    if(!u||!own(roles,role)||!own(unions,union))throw Error("নমুনা ইউজার বা ভূমিকা সঠিক নয়।");
    u.role=role;u.union=union;return u;
  }
  const api={initial,services,unions,roles,statuses,submit,track,active,visible,transition,createUser,setEnabled,updateUser};
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.SampleWorkspace=api;
})(typeof globalThis==="object"?globalThis:this);
