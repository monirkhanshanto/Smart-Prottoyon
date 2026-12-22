"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const show = (id, yes) => $(id).classList.toggle("hidden", !yes);
  const set = (id, value) => { $(id).textContent = value ?? ""; };
  const bn = new Intl.NumberFormat("bn-BD");
  const roles = {secretary:"পরীক্ষামূলক সচিব", administrator:"পরীক্ষামূলক প্রশাসক", entrepreneur:"পরীক্ষামূলক উদ্যোক্তা"};
  const statusNames = {pending:"অপেক্ষমাণ", reviewed:"পর্যালোচিত", approved:"অনুমোদিত", rejected:"বাতিল"};
  const eventNames = {submitted:"জমা", reviewed:"পর্যালোচনা", approved:"অনুমোদন", rejected:"বাতিল"};
  const reasonNames = {incomplete_test:"অসম্পূর্ণ নমুনা",invalid_test:"অবৈধ নমুনা",other_test:"অন্যান্য পরীক্ষা"};
  const sdk = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1";
  let client, staff, context, factorId, decision, idleTimer, busy = false, epoch = 0;
  let services = [], applications = [];
  class UserMessage extends Error {}
  const check = version => { if (version !== epoch) throw Error("session changed"); };
  const isOfficer = p => p && ["secretary","administrator"].includes(p.role);
  const canIntake = p => p && ["secretary","entrepreneur"].includes(p.role);
  const date = value => new Date(value).toLocaleString("bn-BD",{timeZone:"Asia/Dhaka"});
  function validConfig(c) {
    if (!c || typeof c.url !== "string" || !/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(c.url) ||
        typeof c.publishableKey !== "string") return false;
    if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(c.publishableKey)) return true;
    try {
      const parts = c.publishableKey.split(".");
      if (parts.length !== 3) return false;
      const segment = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(atob(segment)).role === "anon";
    } catch { return false; }
  }
  function localOrigin() {
    return ["http:", "https:"].includes(location.protocol) &&
      ["localhost","127.0.0.1","[::1]"].includes(location.hostname);
  }
  function loadSdk() {
    return new Promise((resolve,reject) => {
      const script = document.createElement("script");
      script.src = sdk; script.crossOrigin = "anonymous";
      script.onload = () => window.supabase?.createClient ? resolve() : reject(Error("sdk"));
      script.onerror = () => reject(Error("sdk"));
      document.head.appendChild(script);
    });
  }
  function message(text, error = false) {
    set("dashboardMessage", text); $("dashboardMessage").dataset.error = String(error);
  }
  function setBusy(value) {
    busy = value;
    $("loginButton").disabled = value || !client;
    $("mfaButton").disabled = value;
    $("cancelMfa").disabled = value;
    document.querySelectorAll("#dashboard button,#dashboard select,#dashboard input").forEach(el => { el.disabled = value; });
    if (!value && staff) {
      $("submitCase").disabled = !canIntake(staff) || !services.length;
      $("rejectConfirm").disabled = !isOfficer(staff);
    }
  }
  function clearMfa() {
    factorId = null; $("mfaQr").removeAttribute("src"); $("mfaCode").value = "";
    set("mfaSecret",""); show("enrollDetails",false);
  }
  function closeDecision() {
    decision = null; $("rejectForm").reset(); set("decisionCase",""); show("decisionPanel",false);
  }
  function resetUI() {
    epoch++; clearTimeout(idleTimer); clearMfa(); closeDecision();
    staff = context = null; services = []; applications = [];
    $("password").value = ""; $("password").type = "password"; set("togglePassword","দেখুন");
    $("caseForm").reset(); $("statusFilter").value = "";
    $("service").replaceChildren(new Option("সেবা নির্বাচন করুন",""));
    for (const id of ["applications","certificates","audit"]) $(id).replaceChildren();
    for (const id of ["total","pendingCount","reviewedCount","approvedCount","rejectedCount"]) set(id,"—");
    for (const id of ["staffName","staffRole","unionName"]) set(id,"");
    message(""); show("dashboard",false); show("authArea",true); show("loginForm",true); show("mfaPanel",false);
    show("auditCard",false); show("intakeCard",false);
  }
  async function signOut(text = "") {
    resetUI(); setBusy(true); set("authError", text);
    let failed = false;
    if (client) {
      try { const result = await client.auth.signOut({scope:"local"}); failed = Boolean(result?.error); }
      catch { failed = true; }
    }
    if (failed) {
      // No session data is rendered; do not permit another operation until reload.
      try { await client?.auth.stopAutoRefresh?.(); } catch {}
      client = null;
      set("authError", (text ? text + " " : "") + "লগআউট নিশ্চিত করা যায়নি। ট্যাব বন্ধ করে আবার খুলুন।");
    }
    setBusy(false);
  }
  function touch() {
    if (!staff) return;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (busy) { touch(); return; }
      void signOut("নিষ্ক্রিয় সেশন বন্ধ করা হয়েছে।");
    }, 15*60*1000);
  }
  async function checked(resultPromise) {
    const {data,error} = await resultPromise;
    if (error) throw Error("api");
    return data;
  }
  async function getProfile() {
    const result = await checked(client.auth.getUser());
    if (!result?.user?.id) throw Error("session");
    const resultProfile = await checked(client.from("sp_staff")
      .select("user_id,display_name,role,enabled").eq("user_id",result.user.id).maybeSingle());
    if (!resultProfile?.enabled || !Object.hasOwn(roles,resultProfile.role))
      throw new UserMessage("এই পরীক্ষামূলক প্যানেলের অনুমোদিত কর্মকর্তা অ্যাকাউন্ট পাওয়া যায়নি।");
    return resultProfile;
  }
  async function requireAal2() {
    const data = await checked(client.auth.mfa.getAuthenticatorAssuranceLevel());
    if (data?.currentLevel !== "aal2") throw new UserMessage("Authenticator যাচাই প্রয়োজন। আবার লগইন করুন।");
  }
  async function getContext(profile) {
    const result = await checked(client.rpc("sp_demo_staff_context"));
    if (!Array.isArray(result) || result.length !== 1 || !result[0]?.union_id ||
        !result[0]?.union_name || result[0].staff_role !== profile.role)
      throw new UserMessage("সক্রিয় ইউনিয়ন বা অনলাইন কর্মকর্তা অনুমতি পাওয়া যায়নি। 006 সেটআপ ও অ্যাকাউন্ট পরীক্ষা করুন।");
    return result[0];
  }
  async function beginMfa(version) {
    const data = await checked(client.auth.mfa.listFactors()); check(version);
    clearMfa();
    const verified = data?.totp?.find(f => f.status === "verified");
    if (verified) {
      factorId = verified.id;
      set("mfaInstruction","Authenticator অ্যাপের ৬ সংখ্যার কোড লিখুন।");
    } else {
      // Retry only abandoned, unverified enrollments created for this test panel.
      // Never unenroll a verified factor or a factor from another application.
      for (const f of (data?.all || [])) {
        if (f.factor_type === "totp" && f.status === "unverified" && f.friendly_name === "Smart Prottoyon TEST") {
          await checked(client.auth.mfa.unenroll({factorId:f.id})); check(version);
        }
      }
      const setup = await checked(client.auth.mfa.enroll({factorType:"totp",friendlyName:"Smart Prottoyon TEST"}));
      check(version);
      if (!setup?.id || !setup.totp?.secret) throw Error("mfa");
      factorId = setup.id;
      const raw = setup.totp.qr_code;
      if (typeof raw === "string" && raw.startsWith("data:image/svg+xml")) $("mfaQr").src = raw;
      else if (typeof raw === "string" && raw.trimStart().startsWith("<svg")) $("mfaQr").src = "data:image/svg+xml,"+encodeURIComponent(raw);
      set("mfaSecret",setup.totp.secret);
      set("mfaInstruction","প্রথমবার Authenticator অ্যাপে অ্যাকাউন্ট যোগ করুন, তারপর কোড লিখুন।");
      show("enrollDetails",true);
    }
    show("loginForm",false); show("mfaPanel",true);
  }
  function td(tr, value) {
    const cell = document.createElement("td"); cell.textContent = value ?? "—"; tr.append(cell); return cell;
  }
  function tableMessage(id, value, cols) {
    const row = document.createElement("tr"); td(row,value).colSpan=cols; $(id).replaceChildren(row);
  }
  function makeButton(label, handler, danger = false) {
    const button = document.createElement("button");
    button.type = "button"; button.textContent=label; button.className="action-btn" + (danger?" danger":"");
    button.disabled=busy; button.addEventListener("click",handler); return button;
  }
  function renderApplications() {
    const filter = $("statusFilter").value;
    const byCode = new Map(services.map(s => [s.code,s.name_bn]));
    const view = applications.filter(r=>!filter || r.status===filter);
    $("applications").replaceChildren();
    for (const row of view) {
      const tr = document.createElement("tr");
      const key = td(tr,""); const caseNo = document.createElement("strong"); caseNo.textContent=bn.format(row.case_number);
      const id = document.createElement("span"); id.className="staff-id"; id.textContent=row.id; key.append(caseNo,id);
      td(tr,byCode.get(row.service_code) || row.service_code);
      td(tr,date(row.created_at));
      const status = td(tr,""); const statusChip = document.createElement("span");
      statusChip.className="status-chip"; statusChip.dataset.status=row.status; statusChip.textContent=statusNames[row.status] || row.status; status.append(statusChip);
      const action = td(tr,"");
      if (isOfficer(staff) && ["pending","reviewed"].includes(row.status)) {
        const group = document.createElement("div"); group.className="table-actions";
        group.append(makeButton("অনুমোদন",()=>approve(row)));
        group.append(makeButton("বাতিল",()=>openRejection(row),true));
        if (row.status==="pending") group.append(makeButton("পর্যালোচনা",()=>review(row)));
        action.append(group);
      } else {
        action.textContent = row.status==="rejected" ? reasonNames[row.rejection_code] || "বাতিল" : row.status==="approved" ? "নমুনা রেকর্ড তৈরি হয়েছে" : "—";
      }
      $("applications").append(tr);
    }
    if (!view.length) tableMessage("applications","এই তালিকায় কোনো কেস নেই।",5);
    set("total",bn.format(applications.length));
    for (const key of ["pending","reviewed","approved","rejected"])
      set(key+"Count",bn.format(applications.filter(r=>r.status===key).length));
  }
  function renderRelated(certs, logs) {
    $("certificates").replaceChildren(); $("audit").replaceChildren();
    for (const r of certs) {
      const tr=document.createElement("tr");
      td(tr,r.demo_reference); td(tr,r.application_id); td(tr,date(r.created_at)); td(tr,r.record_type);
      $("certificates").append(tr);
    }
    if (!certs.length) tableMessage("certificates","অনুমোদনের নমুনা রেকর্ড নেই।",4);
    for (const r of logs) {
      const tr=document.createElement("tr");
      td(tr,date(r.created_at)); td(tr,eventNames[r.event] || r.event); td(tr,r.application_id);
      td(tr,r.actor_id); $("audit").append(tr);
    }
    if (!logs.length) tableMessage("audit","কোনো কার্যক্রম নেই।",4);
  }
  async function currentAccess(version) {
    await requireAal2(); check(version);
    const profile = await getProfile(); check(version);
    const ctx = await getContext(profile); check(version);
    if (staff && (staff.user_id!==profile.user_id || staff.role!==profile.role || context.union_id!==ctx.union_id))
      throw new UserMessage("কর্মকর্তার ভূমিকা বা ইউনিয়ন বদলেছে। আবার লগইন করুন।");
    return {profile,ctx};
  }
  async function refresh(version) {
    const {profile,ctx} = await currentAccess(version);
    const uid=ctx.union_id;
    const [catalog,rows,certs,logs] = await Promise.all([
      checked(client.from("sp_service_catalog").select("code,name_bn,sort_order").order("sort_order")),
      checked(client.from("sp_demo_applications").select("id,union_id,service_code,case_number,status,rejection_code,created_at,demo_only")
        .eq("union_id",uid).eq("demo_only",true).order("created_at",{ascending:false}).limit(100)),
      checked(client.from("sp_demo_certificates").select("id,application_id,demo_reference,record_type,created_at")
        .eq("union_id",uid).eq("demo_only",true).eq("record_type","SAMPLE_ONLY").order("created_at",{ascending:false}).limit(50)),
      isOfficer(profile) ? checked(client.from("sp_demo_application_audit").select("application_id,actor_id,event,created_at")
        .eq("union_id",uid).order("created_at",{ascending:false}).limit(50)) : Promise.resolve([])
    ]);
    check(version);
    if (!Array.isArray(catalog) || catalog.length!==22 || !Array.isArray(rows) || !Array.isArray(certs) || !Array.isArray(logs))
      throw new UserMessage("V5-এর ডেটাবেজ বা অনুমতি ঠিক নেই। SQL 005 ও 008 যাচাই করুন।");
    staff=profile; context=ctx; services=catalog; applications=rows;
    clearMfa(); closeDecision();
    set("staffName",staff.display_name); set("staffRole",roles[staff.role]+" · MFA যাচাইকৃত");
    set("unionName",context.union_name);
    const previous = $("service").value;
    $("service").replaceChildren(new Option("সেবা নির্বাচন করুন",""),...services.map(s=>new Option(s.name_bn,s.code)));
    if (services.some(s=>s.code===previous)) $("service").value=previous;
    show("intakeCard",canIntake(staff)); show("auditCard",isOfficer(staff));
    renderApplications(); renderRelated(certs,logs);
    show("authArea",false); show("dashboard",true); touch();
  }
  async function operation(work, {auth = false, failure = ""} = {}) {
    if (busy || !client) return;
    const version=epoch; setBusy(true);
    if (auth) set("authError",""); else message("");
    try { await work(version); }
    catch (error) {
      if (version===epoch) await signOut(error instanceof UserMessage ? error.message : failure ||
        "অনলাইন সংযোগ বা অনুমতি নিশ্চিত হয়নি। আবার লগইন করে বর্তমান তথ্য যাচাই করুন।");
    } finally { setBusy(false); }
  }
  function openRejection(row) {
    if (busy || !isOfficer(staff) || !["pending","reviewed"].includes(row.status)) return;
    closeDecision(); decision=row;
    set("decisionCase","কাল্পনিক কেস "+bn.format(row.case_number)+" · "+row.id);
    show("decisionPanel",true); $("rejectionCode").focus();
  }
  async function transition(row,target,reason=null) {
    if (busy || !isOfficer(staff) || !["pending","reviewed"].includes(row.status)) return;
    if (!["approved","rejected","reviewed"].includes(target) || (target==="reviewed" && row.status!=="pending")) return;
    if (target==="rejected" && !Object.hasOwn(reasonNames,reason)) return;
    await operation(async version=>{
      const {profile,ctx}=await currentAccess(version);
      if (!isOfficer(profile)) throw new UserMessage("এই কার্যক্রমের অনুমতি নেই।");
      // Match the observed prior status; a competing decision can't be overwritten.
      const changed=await checked(client.from("sp_demo_applications")
        .update({status:target,rejection_code:reason}).eq("union_id",ctx.union_id)
        .eq("id",row.id).eq("status",row.status).eq("demo_only",true).select("id").maybeSingle());
      check(version); await refresh(version);
      message(changed ? "কাল্পনিক কেসের অবস্থা "+statusNames[target]+" হয়েছে।" :
        "কেসের অবস্থা আগেই পরিবর্তিত হয়েছে অথবা অনুমতি নেই। নতুন তালিকা দেখুন।",!changed);
    },{failure:"সিদ্ধান্ত নিশ্চিত করা যায়নি। আবার লগইন করে তালিকা দেখুন; একই কাজ অন্ধভাবে পুনরাবৃত্তি করবেন না।"});
  }
  function approve(row) {
    if (!busy && isOfficer(staff) && confirm("কাল্পনিক কেস "+bn.format(row.case_number)+" অনুমোদন করবেন? শুধু SAMPLE_ONLY রেকর্ড তৈরি হবে।"))
      void transition(row,"approved");
  }
  function review(row) {
    if (!busy && isOfficer(staff) && confirm("কাল্পনিক কেসটি পর্যালোচিত করবেন? এটি অনুমোদনের বাধ্যতামূলক ধাপ নয়।"))
      void transition(row,"reviewed");
  }
  $("togglePassword").addEventListener("click",()=>{
    const hidden=$("password").type==="password"; $("password").type=hidden?"text":"password"; set("togglePassword",hidden?"লুকান":"দেখুন");
  });
  $("loginForm").addEventListener("submit",e=>{
    e.preventDefault();
    void operation(async version=>{
      const email=$("email").value.trim(), password=$("password").value; $("password").value="";
      await checked(client.auth.signInWithPassword({email,password})); check(version);
      await getProfile(); check(version);
      const level=await checked(client.auth.mfa.getAuthenticatorAssuranceLevel()); check(version);
      if (level?.currentLevel==="aal2") await refresh(version); else await beginMfa(version);
    },{auth:true,failure:"লগইন সম্পন্ন হয়নি। পরীক্ষামূলক অ্যাকাউন্ট, ইমেইল, পাসওয়ার্ড ও SQL সেটআপ যাচাই করুন।"});
  });
  $("mfaForm").addEventListener("submit",e=>{
    e.preventDefault();
    if (!factorId) return;
    void operation(async version=>{
      const code=$("mfaCode").value.trim(); $("mfaCode").value="";
      const result=await client.auth.mfa.challengeAndVerify({factorId,code}); check(version);
      if (result.error) {set("authError","কোডটি গ্রহণ করা হয়নি। নতুন কোড দিয়ে চেষ্টা করুন।");return;}
      await refresh(version);
    },{auth:true,failure:"MFA যাচাই বা ডেটাবেজ সংযোগ সম্পন্ন হয়নি। 006 সেটআপ করে আবার লগইন করুন।"});
  });
  $("cancelMfa").addEventListener("click",()=>{if (!busy) void signOut();});
  $("logout").addEventListener("click",()=>{if (!busy) void signOut();});
  $("refresh").addEventListener("click",()=>{if(staff) void operation(async v=>{await refresh(v);message("তালিকা হালনাগাদ হয়েছে।");});});
  $("statusFilter").addEventListener("change",()=>{if(!busy && staff){closeDecision();renderApplications();}});
  $("cancelDecision").addEventListener("click",closeDecision);
  $("rejectForm").addEventListener("submit",e=>{
    e.preventDefault(); if (decision && isOfficer(staff)) void transition(decision,"rejected",$("rejectionCode").value);
  });
  $("caseForm").addEventListener("submit",e=>{
    e.preventDefault();
    if (!canIntake(staff)) return;
    const caseNumber=Number($("caseNumber").value), serviceCode=$("service").value;
    if (!Number.isInteger(caseNumber) || caseNumber<1 || caseNumber>9999 || !services.some(r=>r.code===serviceCode)) {
      message("সঠিক সেবা ও ১–৯৯৯৯ এর একটি কাল্পনিক কেস নম্বর দিন।",true); return;
    }
    void operation(async version=>{
      const {profile,ctx}=await currentAccess(version);
      if (!canIntake(profile)) throw new UserMessage("এই অ্যাকাউন্ট আবেদন জমা দিতে পারে না।");
      // Intentionally send exactly three V5 columns. No personal data or demo import.
      const created=await checked(client.from("sp_demo_applications")
        .insert({union_id:ctx.union_id,service_code:serviceCode,case_number:caseNumber}).select("id").single());
      check(version);
      if (!created?.id) throw Error("insert");
      $("caseForm").reset(); await refresh(version);
      message("কাল্পনিক আবেদন জমা হয়েছে। আইডি: "+created.id);
    },{failure:"আবেদন জমা নিশ্চিত করা যায়নি। আবার লগইন করে তালিকা দেখুন; একই কেস অন্ধভাবে পুনরায় জমা দেবেন না।"});
  });
  for (const event of ["pointerdown","keydown"]) document.addEventListener(event,touch,{passive:true});
  async function init() {
    if(!localOrigin()){
      set("connectionStatus","শুধু লোকাল ঠিকানা");set("setupMessage","start-online-admin.bat চালিয়ে 127.0.0.1:8080-এ খুলুন। LAN বা পাবলিক ঠিকানায় এই পরীক্ষা চালাবেন না।");return;
    }
    if(!validConfig(window.SP_CONFIG)){
      set("connectionStatus","Supabase সংযুক্ত নয়");set("setupMessage","আগের online-admin/config.js-এ প্রজেক্ট URL ও public publishable key থাকতে হবে।");return;
    }
    try {
      await loadSdk();
      client=window.supabase.createClient(window.SP_CONFIG.url,window.SP_CONFIG.publishableKey,
        {auth:{persistSession:false,detectSessionInUrl:false,autoRefreshToken:true}});
      client.auth.onAuthStateChange(event=>{if(event==="SIGNED_OUT"){resetUI();}});
      set("connectionStatus","লগইনের জন্য প্রস্তুত");set("setupMessage","নতুন পরীক্ষামূলক কর্মকর্তা Auth অ্যাকাউন্ট ও MFA দিয়ে লগইন করুন।");
      $("email").disabled=false; $("password").disabled=false; setBusy(false);
    } catch {
      set("connectionStatus","সংযোগ প্রস্তুত হয়নি");set("setupMessage","Supabase SDK লোড হয়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।");
    }
  }
  init();
})();
