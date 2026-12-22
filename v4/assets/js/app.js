const SERVICES = [
  ["নাগরিক সনদ (বাংলা)","ব্যক্তিগত পরিচয় ও নাগরিকত্ব","▣"],
  ["নাগরিক সনদ (ইংরেজি)","ইংরেজি ভাষায় নাগরিক সনদ","▣"],
  ["ওয়ারিশ সনদ (বাংলা)","উত্তরাধিকারী সংক্রান্ত প্রত্যয়ন","♧"],
  ["ওয়ারিশ সনদ (ইংরেজি)","ইংরেজি ভাষায় ওয়ারিশ সনদ","♧"],
  ["ট্রেড লাইসেন্স","ব্যবসা পরিচালনার লাইসেন্স","▤"],
  ["বার্ষিক আয় প্রত্যয়ন","বার্ষিক আয়ের প্রত্যয়নপত্র","৳"],
  ["পুনর্বিবাহ না হওয়ার সনদ","পুনর্বিবাহ না হওয়ার প্রত্যয়ন","♡"],
  ["ভূমিহীন প্রত্যয়ন","ভূমিহীন সংক্রান্ত প্রত্যয়ন","⌂"],
  ["একই ব্যক্তির দুই নামের প্রত্যয়ন","দুই নাম একই ব্যক্তির প্রমাণ","◎"],
  ["স্থায়ী বাসিন্দা সনদ","স্থায়ী ঠিকানার প্রত্যয়ন","⌂"],
  ["চারিত্রিক সনদ","চারিত্রিক প্রত্যয়নপত্র","✓"],
  ["বেকারত্ব সনদ","বেকারত্ব সংক্রান্ত প্রত্যয়ন","♙"],
  ["সাধারণ প্রত্যয়ন","সাধারণ প্রয়োজনীয় প্রত্যয়ন","▤"],
  ["সাধারণ প্রত্যয়ন (ইংরেজি)","ইংরেজি ভাষায় সাধারণ প্রত্যয়ন","▤"],
  ["বিবিধ প্রত্যয়ন","অন্যান্য প্রয়োজনীয় প্রত্যয়ন","✦"],
  ["অবিবাহিত সনদ","অবিবাহিত থাকার প্রত্যয়ন","♡"],
  ["অবিবাহিত সনদ (ইংরেজি)","ইংরেজি ভাষায় অবিবাহিত সনদ","♡"],
  ["পারিবারিক সনদ","পরিবারের সদস্য সংক্রান্ত সনদ","♧"],
  ["বিবাহিত সনদ","বৈবাহিক অবস্থার প্রত্যয়ন","♡"],
  ["মৃত্যুর প্রত্যয়নপত্র","মৃত্যু সংক্রান্ত প্রত্যয়ন","✧"],
  ["নতুন ভোটারের প্রত্যয়নপত্র","নতুন ভোটার নিবন্ধনের জন্য প্রত্যয়ন","◎"],
  ["ভোটার স্থানান্তর প্রত্যয়নপত্র","ভোটার এলাকা স্থানান্তরের প্রত্যয়ন","⇄"]
];


// V4 read-only design preview. No authentication, persistence, request submission or certificate generation.
"use strict";
const $ = id => document.getElementById(id);
const pageIds = new Set(["homePage","applyPage","trackPage","verifyPage","staffLoginPage"]);
const bn = value => String(value).replace(/[0-9]/g,d=>"০১২৩৪৫৬৭৮৯"[Number(d)]);
let allServices = false;
function opts(id,values,placeholder) {
  const select=$(id); if(!select) return;
  select.replaceChildren();
  if(placeholder) select.add(new Option(placeholder,""));
  for(const value of values) select.add(new Option(value,value));
}
function navigate(id) {
  const section=["servicesSection","aboutSection"].includes(id);
  const target=section?"homePage":id;
  if(!pageIds.has(target)) return;
  document.querySelectorAll(".page").forEach(el=>el.classList.toggle("active",el.id===target));
  document.querySelectorAll(".nav-link").forEach(el=>el.classList.toggle("active",el.dataset.page===id));
  $("mainNav").classList.remove("open");
  if(section) $(id).scrollIntoView({behavior:"smooth"}); else window.scrollTo({top:0,behavior:"smooth"});
}
function openApplication(service) {
  $("applicationService").value=service||"";
  navigate("applyPage");
}
function renderServices(){
  $("serviceGrid").replaceChildren();
  for(const [name,description,icon] of (allServices?SERVICES:SERVICES.slice(0,8))){
    const button=document.createElement("button"); button.type="button"; button.className="service-card";
    const iconEl=document.createElement("span");iconEl.className="service-icon";iconEl.textContent=icon;
    const title=document.createElement("strong"); title.textContent=name;
    const detail=document.createElement("small");detail.textContent=description;
    button.append(iconEl,title,detail);button.addEventListener("click",()=>openApplication(name));
    $("serviceGrid").append(button);
  }
  $("showAllServices").textContent=allServices?"কম সেবা দেখুন":"সব ২২টি সেবা দেখুন →";
}
opts("quickUnion",[SIDHLA.name]);
opts("applicationUnion",[SIDHLA.name]);
opts("quickService",SERVICES.map(s=>s[0]),"সেবা নির্বাচন করুন");
opts("applicationService",SERVICES.map(s=>s[0]),"সেবা নির্বাচন করুন");
opts("division",[SIDHLA.division]);opts("district",[SIDHLA.district]);opts("upazila",[SIDHLA.upazila]);
opts("appVillage",SIDHLA.villages,"গ্রাম নির্বাচন করুন");opts("appWard",Array.from({length:SIDHLA.wardCount},(_,i)=>bn(i+1)),"ওয়ার্ড নির্বাচন করুন");opts("appPostOffice",SIDHLA.postOffices,"ডাকঘর নির্বাচন করুন");
for(const id of ["appVillage","appWard","appPostOffice"]) $(id).disabled=true;
$("profilePostOffices").textContent=SIDHLA.postOffices.join(", ");
$("profileWardCount").textContent=bn(SIDHLA.wardCount);$("profileVillageCount").textContent=bn(SIDHLA.villages.length);
$("statServices").textContent=bn(SERVICES.length);$("statUnions").textContent=bn(1);$("statApproved").textContent=bn(0);
$("mobileMenuBtn").addEventListener("click",()=>$("mainNav").classList.toggle("open"));
$("showAllServices").addEventListener("click",()=>{allServices=!allServices;renderServices();});
$("quickApplyBtn").addEventListener("click",()=>openApplication($("quickService").value));
document.addEventListener("click",event=>{const el=event.target.closest("[data-page]");if(!el)return;event.preventDefault();navigate(el.dataset.page);});
renderServices();
