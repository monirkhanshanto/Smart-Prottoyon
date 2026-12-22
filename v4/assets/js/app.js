"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const bn = new Intl.NumberFormat("bn-BD");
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
  const pageIds = new Set(["homePage","applyPage","trackPage","verifyPage","staffLoginPage"]);
  const statusNames = {pending:"অপেক্ষমাণ",reviewed:"পর্যালোচিত",approved:"অনুমোদিত",rejected:"বাতিল"};
  let allServices = false, client = null, unions = [], catalog = [], ready = false;

  const setText = (id,value) => { if ($(id)) $(id).textContent = value ?? ""; };
  const show = (id,yes) => { if ($(id)) $(id).classList.toggle("hidden",!yes); };
  function validConfig(c) {
    if (!c || typeof c.url !== "string" || !/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(c.url) ||
        typeof c.publishableKey !== "string") return false;
    if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(c.publishableKey)) return true;
    try {
      const payload = JSON.parse(atob(c.publishableKey.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));
      return payload.role === "anon";
    } catch { return false; }
  }
  function loadSdk() {
    return new Promise((resolve,reject) => {
      if (window.supabase?.createClient) return resolve();
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1";
      script.crossOrigin = "anonymous";
      script.onload = () => window.supabase?.createClient ? resolve() : reject(Error("sdk"));
      script.onerror = () => reject(Error("sdk"));
      document.head.appendChild(script);
    });
  }
  function opts(id,values,placeholder) {
    const select=$(id); if (!select) return;
    select.replaceChildren();
    if (placeholder) select.add(new Option(placeholder,""));
    for (const item of values) {
      if (typeof item === "string") select.add(new Option(item,item));
      else select.add(new Option(item.label,item.value));
    }
  }
  function navigate(id) {
    const section=["servicesSection","aboutSection"].includes(id);
    const target=section?"homePage":id;
    if (!pageIds.has(target)) return;
    document.querySelectorAll(".page").forEach(el=>el.classList.toggle("active",el.id===target));
    document.querySelectorAll(".nav-link").forEach(el=>el.classList.toggle("active",el.dataset.page===id));
    $("mainNav").classList.remove("open");
    if(section) $(id).scrollIntoView({behavior:"smooth"}); else window.scrollTo({top:0,behavior:"smooth"});
  }
  function renderServices() {
    $("serviceGrid").replaceChildren();
    const items=allServices?SERVICES:SERVICES.slice(0,8);
    for (const [name,description,icon] of items) {
      const button=document.createElement("button"); button.type="button"; button.className="service-card";
      const iconEl=document.createElement("span"); iconEl.className="service-icon"; iconEl.textContent=icon;
      const title=document.createElement("strong"); title.textContent=name;
      const detail=document.createElement("small"); detail.textContent=description;
      button.append(iconEl,title,detail); button.addEventListener("click",()=>openApplication(name));
      $("serviceGrid").append(button);
    }
    $("showAllServices").textContent=allServices?"কম সেবা দেখুন":"সব ২২টি সেবা দেখুন →";
  }
  function setUnionDetails(union) {
    if (!union) return;
    $("division").value=union.division || "";
    $("district").value=union.district || "";
    $("upazila").value=union.upazila || "";
    opts("appVillage",union.villages || [],"গ্রাম নির্বাচন করুন");
    opts("appWard",Array.from({length:Number(union.ward_count)||0},(_,i)=>({label:bn.format(i+1),value:String(i+1)})),"ওয়ার্ড নির্বাচন করুন");
    opts("appPostOffice",union.post_offices || [],"ডাকঘর নির্বাচন করুন");
    setText("profileWardCount",bn.format(union.ward_count || 0));
    setText("profileVillageCount",bn.format((union.villages || []).length));
    setText("profilePostOffices",(union.post_offices || []).join(", "));
    const card=$("unionProfileCard");
    card.querySelector("h3").textContent=union.name;
    const paragraphs=card.querySelectorAll("p");
    if (paragraphs[0]) paragraphs[0].textContent=[union.upazila,union.district].filter(Boolean).join(", ");
    if (paragraphs[1]) paragraphs[1].textContent=
      "প্রশাসক: "+(union.administrator_name || "—")+" · "+(union.administrator_title || "প্রশাসক")+
      " | ইউপি সচিব: "+(union.secretary_name || "—");
  }
  function selectedUnion() {
    return unions.find(u=>u.id===$("applicationUnion").value) || unions[0] || null;
  }
  function populateDirectory() {
    const options=unions.map(u=>({label:u.name,value:u.id}));
    opts("quickUnion",options);
    opts("applicationUnion",options);
    const serviceOptions=catalog.map(s=>({label:s.name_bn,value:s.code}));
    opts("quickService",serviceOptions,"সেবা নির্বাচন করুন");
    opts("applicationService",serviceOptions,"সেবা নির্বাচন করুন");
    if (unions.length) {
      $("quickUnion").value=unions[0].id;
      $("applicationUnion").value=unions[0].id;
      setUnionDetails(unions[0]);
    }
    setText("statServices",bn.format(catalog.length));
    setText("statUnions",bn.format(unions.length));
  }
  function setReady(value,message) {
    ready=value;
    const fields=["applicantName","fatherName","motherName","birthDate","mobileNumber","identityNumber",
      "appVillage","appWard","appPostOffice","applicantAddress","applicationReason","declaration","applicationService",
      "applicationUnion","division","district","upazila","trackId","trackMobile"];
    for (const id of fields) if ($(id)) $(id).disabled=!value;
    $("quickUnion").disabled=!value;
    $("quickService").disabled=!value;
    $("quickApplyBtn").disabled=!value;
    $("submitApplication").disabled=!value;
    $("trackForm").querySelector('button[type="submit"]').disabled=!value;
    setText("connectionStatus",message);
    setText("publicStatus",message);
  }
  function openApplication(service) {
    const found=catalog.find(s=>s.code===service || s.name_bn===service);
    if (found) $("applicationService").value=found.code;
    $("applicationUnion").value=$("quickUnion").value || $("applicationUnion").value;
    setUnionDetails(selectedUnion());
    navigate("applyPage");
  }
  function resultMessage(container,message,isError=false) {
    container.replaceChildren();
    const box=document.createElement("div"); box.className="setup-message";
    box.dataset.error=String(isError); box.textContent=message; container.append(box);
    container.classList.remove("hidden");
  }
  function addLine(parent,label,value) {
    const p=document.createElement("p");
    const strong=document.createElement("strong"); strong.textContent=label+" ";
    p.append(strong,document.createTextNode(value)); parent.append(p);
  }
  async function submitApplication(event) {
    event.preventDefault();
    if (!ready || !client) return;
    const button=$("submitApplication"); button.disabled=true; setText("applicationMessage","আবেদন পাঠানো হচ্ছে…");
    const payload={
      action:"submit",
      union_id:$("applicationUnion").value,
      service_code:$("applicationService").value,
      applicant_name:$("applicantName").value,
      father_name:$("fatherName").value,
      mother_name:$("motherName").value,
      birth_date:$("birthDate").value,
      mobile:$("mobileNumber").value,
      identity_number:$("identityNumber").value,
      village:$("appVillage").value,
      ward:Number($("appWard").value),
      post_office:$("appPostOffice").value,
      address:$("applicantAddress").value,
      reason:$("applicationReason").value,
      declaration:$("declaration").checked,
      website:$("website").value
    };
    try {
      const {data,error}=await client.functions.invoke("public-applications",{body:payload});
      if (error || !data?.ok || !data.application_no) throw new Error(data?.message || "আবেদন জমা হয়নি।");
      $("applicationForm").reset();
      $("applicationUnion").value=payload.union_id;
      setUnionDetails(selectedUnion());
      const box=$("applicationResult"); box.replaceChildren();
      const heading=document.createElement("h3"); heading.textContent="আবেদন গ্রহণ করা হয়েছে";
      const para=document.createElement("p"); para.textContent="আপনার আবেদন নম্বরটি সংরক্ষণ করুন। এই নম্বর ও মোবাইল দিয়ে পরে অবস্থা দেখতে পারবেন।";
      const code=document.createElement("strong"); code.className="application-number"; code.textContent=data.application_no;
      box.append(heading,para,code); box.classList.remove("hidden");
      setText("applicationMessage","আবেদন সফলভাবে জমা হয়েছে।");
      $("applicationForm").querySelectorAll("input,select,textarea,button").forEach(el=>{ if(el.id!=="submitApplication") el.disabled=true; });
      button.disabled=true;
    } catch (error) {
      setText("applicationMessage",error.message || "আবেদন জমা হয়নি। আবার চেষ্টা করুন।");
      button.disabled=false;
    }
  }
  async function trackApplication(event) {
    event.preventDefault();
    if (!ready || !client) return;
    const button=$("trackForm").querySelector('button[type="submit"]');
    button.disabled=true;
    try {
      const {data,error}=await client.functions.invoke("public-applications",{body:{
        action:"track",application_no:$("trackId").value.trim(),mobile:$("trackMobile").value
      }});
      if (error || !data?.ok || !data.application) throw new Error(data?.message || "তথ্য পাওয়া যায়নি।");
      const a=data.application, box=$("trackResult"); box.replaceChildren();
      const card=document.createElement("div"); card.className="result-card";
      const h=document.createElement("h3"); h.textContent="আবেদনের তথ্য"; card.append(h);
      addLine(card,"আবেদন নম্বর:",a.application_no);
      addLine(card,"ইউনিয়ন:",a.union_name);
      addLine(card,"সেবা:",a.service_name);
      addLine(card,"অবস্থা:",statusNames[a.status] || a.status);
      addLine(card,"জমার তারিখ:",new Date(a.created_at).toLocaleString("bn-BD",{timeZone:"Asia/Dhaka"}));
      addLine(card,"সর্বশেষ পরিবর্তন:",new Date(a.updated_at).toLocaleString("bn-BD",{timeZone:"Asia/Dhaka"}));
      box.append(card);
    } catch (error) {
      resultMessage($("trackResult"),error.message || "তথ্য পাওয়া যায়নি।",true);
    } finally { button.disabled=false; }
  }
  async function initialize() {
    renderServices();
    if (!validConfig(window.SP_CONFIG)) {
      setReady(false,"অনলাইন আবেদন চালু হয়নি — Supabase কনফিগারেশন প্রয়োজন।");
      return;
    }
    try {
      await loadSdk();
      client=window.supabase.createClient(window.SP_CONFIG.url,window.SP_CONFIG.publishableKey,
        {auth:{persistSession:false,detectSessionInUrl:false,autoRefreshToken:false}});
      const [directory,services]=await Promise.all([
        client.rpc("sp_public_directory"),client.rpc("sp_public_services")
      ]);
      const {data:health,error:healthError}=await client.functions.invoke("public-applications",{body:{action:"health"}});
      if(healthError || !health?.ok) throw new Error("public intake unavailable");
      if (directory.error || services.error || !Array.isArray(directory.data) ||
          !directory.data.length || !Array.isArray(services.data) || services.data.length!==22)
        throw new Error("প্রাথমিক ডেটাবেজ সেটআপ সম্পূর্ণ হয়নি।");
      unions=directory.data; catalog=services.data;
      populateDirectory();
      setReady(true,"অনলাইন আবেদন প্রস্তুত");
    } catch {
      setReady(false,"অনলাইন আবেদন এখনো প্রস্তুত নয় — সার্ভার সেটআপ যাচাই হচ্ছে।");
    }
  }

  $("mobileMenuBtn").addEventListener("click",()=>$("mainNav").classList.toggle("open"));
  $("showAllServices").addEventListener("click",()=>{allServices=!allServices;renderServices();});
  $("quickApplyBtn").addEventListener("click",()=>openApplication($("quickService").value));
  $("quickUnion").addEventListener("change",()=>{ $("applicationUnion").value=$("quickUnion").value; setUnionDetails(selectedUnion()); });
  $("applicationUnion").addEventListener("change",()=>{ $("quickUnion").value=$("applicationUnion").value; setUnionDetails(selectedUnion()); });
  $("applicationForm").addEventListener("submit",submitApplication);
  $("trackForm").addEventListener("submit",trackApplication);
  document.addEventListener("click",event=>{
    const el=event.target.closest("[data-page]"); if(!el)return;
    event.preventDefault(); navigate(el.dataset.page);
  });
  initialize();
})();
