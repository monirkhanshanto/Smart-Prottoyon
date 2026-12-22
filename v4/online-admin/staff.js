"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const show = (id,yes) => $(id).classList.toggle("hidden",!yes);
  const set = (id,value) => { $(id).textContent=value ?? ""; };
  const bn = new Intl.NumberFormat("bn-BD");
  const roles = {secretary:"ইউপি সচিব",administrator:"প্রশাসক",entrepreneur:"উদ্যোক্তা"};
  const statusNames = {pending:"অপেক্ষমাণ",reviewed:"পর্যালোচিত",approved:"অনুমোদিত",rejected:"বাতিল"};
  const eventNames = {submitted:"আবেদন জমা",reviewed:"পর্যালোচনা",approved:"অনুমোদন",rejected:"বাতিল"};
  const sdk = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1";
  let client=null,staff=null,context=null,factorId=null,decision=null,idleTimer=null,busy=false,epoch=0;
  let services=[],applications=[];
  class UserMessage extends Error {}
  const check = version => { if(version!==epoch) throw Error("session changed"); };
  const isOfficer = p => p && ["secretary","administrator"].includes(p.role);
  const date = value => new Date(value).toLocaleString("bn-BD",{timeZone:"Asia/Dhaka"});
  function validConfig(c) {
    if(!c || typeof c.url!=="string" || !/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(c.url) ||
       typeof c.publishableKey!=="string") return false;
    if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(c.publishableKey)) return true;
    try { return JSON.parse(atob(c.publishableKey.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).role==="anon"; }
    catch { return false; }
  }
  function secureOrigin() {
    return location.protocol==="https:" ||
      (location.protocol==="http:" && ["localhost","127.0.0.1","[::1]"].includes(location.hostname));
  }
  function loadSdk() {
    return new Promise((resolve,reject)=>{
      if(window.supabase?.createClient) return resolve();
      const script=document.createElement("script");script.src=sdk;script.crossOrigin="anonymous";
      script.onload=()=>window.supabase?.createClient?resolve():reject(Error("sdk"));
      script.onerror=()=>reject(Error("sdk"));document.head.appendChild(script);
    });
  }
  function message(value,error=false) {
    set("dashboardMessage",value);$("dashboardMessage").dataset.error=String(error);
  }
  function setBusy(value) {
    busy=value;
    $("loginButton").disabled=value || !client;
    $("mfaButton").disabled=value;
    $("cancelMfa").disabled=value;
    $("savePassword").disabled=value;
    $("newPassword").disabled=value;$("confirmPassword").disabled=value;
    document.querySelectorAll("#dashboard button,#dashboard select,#dashboard input,#dashboard textarea")
      .forEach(el=>{el.disabled=value;});
    if(!value && staff) {
      $("refresh").disabled=false;
      $("statusFilter").disabled=false;
      $("rejectConfirm").disabled=!isOfficer(staff);
    }
  }
  function clearMfa() {
    factorId=null;$("mfaQr").removeAttribute("src");$("mfaCode").value="";
    set("mfaSecret","");show("enrollDetails",false);
  }
  function closeDecision() {
    decision=null;$("rejectForm").reset();set("decisionCase","");show("decisionPanel",false);
  }
  function resetUI() {
    epoch++;clearTimeout(idleTimer);clearMfa();closeDecision();
    staff=context=null;services=[];applications=[];
    $("password").value="";$("password").type="password";set("togglePassword","দেখুন");
    $("newPassword").value="";$("confirmPassword").value="";show("setPasswordPanel",false);
    $("statusFilter").value="";
    for(const id of ["applications","audit"]) $(id).replaceChildren();
    for(const id of ["total","pendingCount","reviewedCount","approvedCount","rejectedCount"]) set(id,"—");
    for(const id of ["staffName","staffRole","unionName"]) set(id,"");
    message("");show("dashboard",false);show("authArea",true);show("loginForm",true);show("mfaPanel",false);
    show("auditCard",false);
  }
  async function signOut(text="") {
    resetUI();setBusy(true);set("authError",text);
    let failed=false;
    if(client) {
      try { const result=await client.auth.signOut({scope:"local"});failed=Boolean(result?.error); }
      catch { failed=true; }
    }
    if(failed) {
      try { await client?.auth.stopAutoRefresh?.(); } catch {}
      client=null;
      set("authError",(text?text+" ":"")+"লগআউট নিশ্চিত হয়নি। ট্যাব বন্ধ করে আবার খুলুন।");
    }
    setBusy(false);
  }
  function touch() {
    if(!staff)return;
    clearTimeout(idleTimer);
    idleTimer=setTimeout(()=>{
      if(busy){touch();return;}
      void signOut("নিষ্ক্রিয় সেশন বন্ধ করা হয়েছে।");
    },15*60*1000);
  }
  async function checked(promise) {
    const {data,error}=await promise;
    if(error) throw Error("api");
    return data;
  }
  async function getProfile() {
    const result=await checked(client.auth.getUser());
    if(!result?.user?.id) throw Error("session");
    const profile=await checked(client.from("sp_staff")
      .select("user_id,display_name,role,enabled").eq("user_id",result.user.id).maybeSingle());
    if(!profile?.enabled || !Object.hasOwn(roles,profile.role))
      throw new UserMessage("এই ইমেইলের জন্য সক্রিয় কর্মকর্তা অ্যাকাউন্ট নেই। Super Admin-এর সঙ্গে যোগাযোগ করুন।");
    return profile;
  }
  async function requireAal2() {
    const data=await checked(client.auth.mfa.getAuthenticatorAssuranceLevel());
    if(data?.currentLevel!=="aal2") throw new UserMessage("Authenticator যাচাই প্রয়োজন। আবার লগইন করুন।");
  }
  async function getContext(profile) {
    const rows=await checked(client.rpc("sp_staff_context"));
    if(!Array.isArray(rows) || rows.length!==1 || !rows[0]?.union_id ||
       !rows[0]?.union_name || rows[0].staff_role!==profile.role)
      throw new UserMessage("সক্রিয় ইউনিয়ন বা কর্মকর্তা অনুমতি পাওয়া যায়নি। Super Admin-এর কাছে অ্যাকাউন্ট যাচাই করুন।");
    return rows[0];
  }
  async function beginMfa(version) {
    const data=await checked(client.auth.mfa.listFactors());check(version);clearMfa();
    const verified=data?.totp?.find(f=>f.status==="verified");
    if(verified) {
      factorId=verified.id;set("mfaInstruction","Authenticator অ্যাপের ৬ সংখ্যার কোড লিখুন।");
    } else {
      for(const f of (data?.all||[])) {
        if(f.factor_type==="totp" && f.status==="unverified" && f.friendly_name==="Smart Prottoyon Staff")
          await checked(client.auth.mfa.unenroll({factorId:f.id}));
      }
      const setup=await checked(client.auth.mfa.enroll({factorType:"totp",friendlyName:"Smart Prottoyon Staff"}));
      check(version);
      if(!setup?.id || !setup.totp?.secret) throw Error("mfa");
      factorId=setup.id;
      const raw=setup.totp.qr_code;
      if(typeof raw==="string" && raw.startsWith("data:image/svg+xml")) $("mfaQr").src=raw;
      else if(typeof raw==="string" && raw.trimStart().startsWith("<svg"))
        $("mfaQr").src="data:image/svg+xml,"+encodeURIComponent(raw);
      set("mfaSecret",setup.totp.secret);
      set("mfaInstruction","প্রথমবার Authenticator অ্যাপে অ্যাকাউন্ট যোগ করুন, তারপর কোড লিখুন।");
      show("enrollDetails",true);
    }
    show("loginForm",false);show("mfaPanel",true);
  }
  function td(tr,value) {
    const cell=document.createElement("td");cell.textContent=value ?? "—";tr.append(cell);return cell;
  }
  function tableMessage(id,value,cols) {
    const row=document.createElement("tr");td(row,value).colSpan=cols;$(id).replaceChildren(row);
  }
  function makeButton(label,handler,danger=false) {
    const button=document.createElement("button");button.type="button";
    button.textContent=label;button.className="action-btn"+(danger?" danger":"");
    button.disabled=busy;button.addEventListener("click",handler);return button;
  }
  function renderApplications() {
    const filter=$("statusFilter").value;
    const byCode=new Map(services.map(s=>[s.code,s.name_bn]));
    const view=applications.filter(r=>!filter || r.status===filter);
    $("applications").replaceChildren();
    for(const row of view) {
      const tr=document.createElement("tr");
      td(tr,row.application_no);
      const person=td(tr,"");
      const name=document.createElement("strong");name.textContent=row.applicant_name;
      const mobile=document.createElement("span");mobile.className="staff-id";mobile.textContent=row.mobile;
      person.append(name,mobile);
      td(tr,byCode.get(row.service_code)||row.service_code);
      td(tr,date(row.created_at));
      const status=td(tr,"");const chip=document.createElement("span");
      chip.className="status-chip";chip.dataset.status=row.status;chip.textContent=statusNames[row.status]||row.status;status.append(chip);
      const action=td(tr,"");
      if(isOfficer(staff) && ["pending","reviewed"].includes(row.status)) {
        const group=document.createElement("div");group.className="table-actions";
        group.append(makeButton("অনুমোদন",()=>approve(row)));
        group.append(makeButton("বাতিল",()=>openRejection(row),true));
        if(row.status==="pending") group.append(makeButton("পর্যালোচনা",()=>review(row)));
        action.append(group);
      } else action.textContent=row.status==="rejected"?(row.rejection_reason||"বাতিল"):"—";
      $("applications").append(tr);
    }
    if(!view.length) tableMessage("applications","এই তালিকায় কোনো আবেদন নেই।",6);
    set("total",bn.format(applications.length));
    for(const key of ["pending","reviewed","approved","rejected"])
      set(key+"Count",bn.format(applications.filter(r=>r.status===key).length));
  }
  function renderAudit(rows) {
    $("audit").replaceChildren();
    for(const row of rows) {
      const tr=document.createElement("tr");
      td(tr,date(row.created_at));td(tr,eventNames[row.event]||row.event);
      td(tr,row.application_no || row.application_id);
      td(tr,roles[row.actor_role]||"নাগরিক");
      $("audit").append(tr);
    }
    if(!rows.length) tableMessage("audit","কোনো কার্যক্রম নেই।",4);
  }
  async function currentAccess(version) {
    await requireAal2();check(version);
    const profile=await getProfile();check(version);
    const ctx=await getContext(profile);check(version);
    if(staff && (staff.user_id!==profile.user_id || staff.role!==profile.role || context.union_id!==ctx.union_id))
      throw new UserMessage("কর্মকর্তার ভূমিকা বা ইউনিয়ন বদলেছে। আবার লগইন করুন।");
    return {profile,ctx};
  }
  async function refresh(version) {
    const {profile,ctx}=await currentAccess(version);
    const [catalog,rows,logs]=await Promise.all([
      checked(client.from("sp_service_catalog").select("code,name_bn,sort_order").order("sort_order")),
      checked(client.from("sp_applications")
        .select("id,application_no,applicant_name,mobile,service_code,status,rejection_reason,created_at,updated_at")
        .eq("union_id",ctx.union_id).order("created_at",{ascending:false}).limit(100)),
      isOfficer(profile)
        ? checked(client.from("sp_application_audit")
            .select("application_id,actor_role,event,created_at")
            .eq("union_id",ctx.union_id).order("created_at",{ascending:false}).limit(50))
        : Promise.resolve([])
    ]);
    check(version);
    if(!Array.isArray(catalog)||catalog.length!==22||!Array.isArray(rows)||!Array.isArray(logs))
      throw new UserMessage("আবেদন ডেটাবেজ বা অনুমতি ঠিক নেই। 009 migration ও RLS পরীক্ষা করুন।");
    staff=profile;context=ctx;services=catalog;applications=rows;
    closeDecision();
    set("staffName",staff.display_name);set("staffRole",roles[staff.role]+" · MFA যাচাইকৃত");
    set("unionName",context.union_name);
    renderApplications();renderAudit(logs);
    show("auditCard",isOfficer(staff));show("authArea",false);show("dashboard",true);touch();
  }
  async function operation(work,{auth=false,failure=""}={}) {
    if(busy||!client)return;
    const version=epoch;setBusy(true);
    if(auth)set("authError","");else message("");
    try { await work(version); }
    catch(error) {
      if(version===epoch) await signOut(error instanceof UserMessage?error.message:
        failure||"অনলাইন সংযোগ বা অনুমতি নিশ্চিত হয়নি। আবার লগইন করে বর্তমান তথ্য যাচাই করুন।");
    } finally { setBusy(false); }
  }
  function openRejection(row) {
    if(busy||!isOfficer(staff)||!["pending","reviewed"].includes(row.status))return;
    closeDecision();decision=row;
    set("decisionCase",row.application_no+" · "+row.applicant_name);
    show("decisionPanel",true);$("rejectReason").focus();
  }
  async function transition(row,action,reason=null) {
    if(busy||!isOfficer(staff)||!["pending","reviewed"].includes(row.status))return;
    if(!["approve","reject","review"].includes(action))return;
    await operation(async version=>{
      const {profile}=await currentAccess(version);
      if(!isOfficer(profile))throw new UserMessage("এই কার্যক্রমের অনুমতি নেই।");
      const result=await checked(client.rpc("sp_staff_transition_application",{
        p_application_id:row.id,p_action:action,p_rejection_reason:reason
      }));
      check(version);await refresh(version);
      message(result?.length ? "আবেদনের অবস্থা "+(statusNames[result[0].status]||result[0].status)+" হয়েছে।"
        : "আবেদনের অবস্থা পরিবর্তিত হয়েছে।");
    },{failure:"সিদ্ধান্ত নিশ্চিত করা যায়নি। আবার লগইন করে তালিকা দেখুন; একই কাজ অন্ধভাবে পুনরাবৃত্তি করবেন না।"});
  }
  function approve(row) {
    if(!busy&&isOfficer(staff)&&confirm("আবেদন "+row.application_no+" অনুমোদন করবেন?"))
      void transition(row,"approve");
  }
  function review(row) {
    if(!busy&&isOfficer(staff)&&confirm("আবেদনটি পর্যালোচিত হিসেবে চিহ্নিত করবেন?"))
      void transition(row,"review");
  }
  $("togglePassword").addEventListener("click",()=>{
    const hidden=$("password").type==="password";$("password").type=hidden?"text":"password";
    set("togglePassword",hidden?"লুকান":"দেখুন");
  });
  $("loginForm").addEventListener("submit",e=>{
    e.preventDefault();
    void operation(async version=>{
      const email=$("email").value.trim(),password=$("password").value;$("password").value="";
      await checked(client.auth.signInWithPassword({email,password}));check(version);
      await getProfile();check(version);
      const level=await checked(client.auth.mfa.getAuthenticatorAssuranceLevel());check(version);
      if(level?.currentLevel==="aal2")await refresh(version);else await beginMfa(version);
    },{auth:true,failure:"লগইন হয়নি। ইমেইল, পাসওয়ার্ড, কর্মকর্তা অ্যাকাউন্ট ও Supabase সেটআপ যাচাই করুন।"});
  });
  $("mfaForm").addEventListener("submit",e=>{
    e.preventDefault();if(!factorId)return;
    void operation(async version=>{
      const code=$("mfaCode").value.trim();$("mfaCode").value="";
      const result=await client.auth.mfa.challengeAndVerify({factorId,code});check(version);
      if(result.error){set("authError","কোডটি গ্রহণ করা হয়নি। নতুন কোড দিয়ে চেষ্টা করুন।");return;}
      await refresh(version);
    },{auth:true,failure:"MFA যাচাই বা ডেটাবেজ সংযোগ সম্পন্ন হয়নি। আবার লগইন করুন।"});
  });
  $("cancelMfa").addEventListener("click",()=>{if(!busy)void signOut();});
  $("logout").addEventListener("click",()=>{if(!busy)void signOut();});
  $("refresh").addEventListener("click",()=>{if(staff)void operation(async v=>{await refresh(v);message("তালিকা হালনাগাদ হয়েছে।");});});
  $("statusFilter").addEventListener("change",()=>{if(!busy&&staff){closeDecision();renderApplications();}});
  $("cancelDecision").addEventListener("click",closeDecision);
  $("rejectForm").addEventListener("submit",e=>{
    e.preventDefault();if(decision&&isOfficer(staff))void transition(decision,"reject",$("rejectReason").value.trim());
  });
  for(const event of ["pointerdown","keydown"])document.addEventListener(event,touch,{passive:true});
  function isInviteFlow() { return new URLSearchParams(location.search).get("invite")==="1"; }
  function showInviteSetup() {
    show("loginForm",false);show("mfaPanel",false);show("setPasswordPanel",true);
    set("passwordSetupMessage","নতুন পাসওয়ার্ড নির্ধারণ করে কর্মকর্তা অ্যাকাউন্ট সক্রিয় করুন।");
  }
  $("setPasswordForm").addEventListener("submit",e=>{
    e.preventDefault();
    const password=$("newPassword").value,confirmPassword=$("confirmPassword").value;
    if(password.length<12 || password!==confirmPassword) {
      set("passwordSetupMessage","পাসওয়ার্ড দুটি একই হতে হবে এবং কমপক্ষে ১২ অক্ষরের হতে হবে।");return;
    }
    void operation(async version=>{
      const {error}=await client.auth.updateUser({password});
      $("newPassword").value="";$("confirmPassword").value="";
      if(error)throw new UserMessage("পাসওয়ার্ড সেট করা যায়নি। আবার চেষ্টা করুন।");
      check(version);history.replaceState({},document.title,location.pathname);
      show("setPasswordPanel",false);
      const level=await checked(client.auth.mfa.getAuthenticatorAssuranceLevel());check(version);
      if(level?.currentLevel==="aal2")await refresh(version);else await beginMfa(version);
    },{auth:true,failure:"পাসওয়ার্ড সেট করা যায়নি। আবার আমন্ত্রণ লিংক খুলুন বা Super Admin-এর সঙ্গে যোগাযোগ করুন।"});
  });
  async function init() {
    if(!secureOrigin()) {
      set("connectionStatus","নিরাপদ HTTPS প্রয়োজন");
      set("setupMessage","HTTPS ওয়েবসাইট অথবা localhost থেকে কর্মকর্তা প্যানেল খুলুন।");return;
    }
    if(!validConfig(window.SP_CONFIG)) {
      set("connectionStatus","লাইভ লগইন বন্ধ");
      set("setupMessage","নমুনা কর্মক্ষেত্রে কোনো বাস্তব অ্যাকাউন্ট ছাড়াই পরীক্ষা করুন।");return;
    }
    try {
      await loadSdk();
      client=window.supabase.createClient(window.SP_CONFIG.url,window.SP_CONFIG.publishableKey,
        {auth:{persistSession:false,detectSessionInUrl:true,autoRefreshToken:true}});
      client.auth.onAuthStateChange(event=>{if(event==="SIGNED_OUT")resetUI();else if(event==="SIGNED_IN"&&isInviteFlow())showInviteSetup();});
      const {data:sessionData}=await client.auth.getSession();
      if(isInviteFlow()&&sessionData?.session)showInviteSetup();
      set("connectionStatus","লগইনের জন্য প্রস্তুত");
      set("setupMessage","Super Admin-এর পাঠানো ইমেইল আমন্ত্রণ গ্রহণ করে নিজের পাসওয়ার্ড সেট করুন।");
      $("email").disabled=false;$("password").disabled=false;setBusy(false);
    } catch {
      set("connectionStatus","সংযোগ প্রস্তুত হয়নি");set("setupMessage","Supabase SDK লোড হয়নি। ইন্টারনেট সংযোগ যাচাই করুন।");
    }
  }
  init();
})();
