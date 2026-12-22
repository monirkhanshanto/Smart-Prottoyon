"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const show = (id,yes) => $(id).classList.toggle("hidden",!yes);
  const setText = (id,value) => { $(id).textContent=value ?? ""; };
  const bn = new Intl.NumberFormat("bn-BD");
  const roleNames={entrepreneur:"উদ্যোক্তা",secretary:"ইউপি সচিব",administrator:"প্রশাসক"};
  let client=null,factorId=null,admin=null,busy=false,idleTimer=null,staffUsers=[];
  const sdk="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1";
  function validConfig(c) {
    if(!c||typeof c.url!=="string"||!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(c.url)||
       typeof c.publishableKey!=="string")return false;
    if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(c.publishableKey))return true;
    try {return JSON.parse(atob(c.publishableKey.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).role==="anon";}
    catch{return false;}
  }
  function secureOrigin() {
    return location.protocol==="https:" ||
      (location.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(location.hostname));
  }
  function loadSdk() {
    return new Promise((resolve,reject)=>{
      if(window.supabase?.createClient)return resolve();
      const script=document.createElement("script");script.src=sdk;script.crossOrigin="anonymous";
      script.onload=()=>window.supabase?.createClient?resolve():reject(Error("sdk"));
      script.onerror=()=>reject(Error("sdk"));document.head.appendChild(script);
    });
  }
  function clearMfa() {
    factorId=null;$("mfaQr").removeAttribute("src");setText("mfaSecret","");
    $("mfaCode").value="";show("enrollDetails",false);
  }
  function resetUI() {
    clearTimeout(idleTimer);clearMfa();admin=null;staffUsers=[];
    $("password").value="";$("password").type="password";setText("togglePassword","দেখুন");
    $("unions").replaceChildren();$("audit").replaceChildren();$("staffRows").replaceChildren();
    ["total","activeCount","pendingCount","suspendedCount"].forEach(id=>setText(id,"—"));
    setText("adminName","");setText("dashboardMessage","");setText("staffMessage","");
    $("unionForm").reset();$("staffForm").reset();
    show("dashboard",false);show("authArea",true);show("loginForm",true);show("mfaPanel",false);
    $("loginButton").disabled=!client;
  }
  async function signOut(message="") {
    if(client) {try{await client.auth.signOut({scope:"local"});}catch{}}
    resetUI();setText("authError",message);
  }
  function touch() {
    if(!admin)return;clearTimeout(idleTimer);
    idleTimer=setTimeout(()=>void signOut("নিরাপত্তার জন্য নিষ্ক্রিয় সেশন বন্ধ করা হয়েছে।"),15*60*1000);
  }
  async function getProfile() {
    const {data:userData,error:userError}=await client.auth.getUser();
    if(userError||!userData?.user)throw Error("session");
    const {data,error}=await client.from("sp_staff").select("user_id,display_name,role,enabled")
      .eq("user_id",userData.user.id).maybeSingle();
    if(error||!data||data.role!=="superadmin"||!data.enabled)throw Error("permission");
    return data;
  }
  async function requireAal2() {
    const {data,error}=await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if(error||data?.currentLevel!=="aal2")throw Error("mfa");
  }
  async function beginMfa() {
    const {data,error}=await client.auth.mfa.listFactors();if(error)throw Error("mfa");
    const totp=data.totp?.find(f=>f.status==="verified");clearMfa();
    if(totp) {
      factorId=totp.id;setText("mfaInstruction","Authenticator অ্যাপের ৬ সংখ্যার কোড লিখুন।");
    } else {
      for(const f of (data.all||[]))if(f.factor_type==="totp"&&f.status==="unverified") {
        const result=await client.auth.mfa.unenroll({factorId:f.id});if(result.error)throw Error("mfa");
      }
      const {data:setup,error:setupError}=await client.auth.mfa.enroll({factorType:"totp",friendlyName:"Smart Prottoyon Super Admin"});
      if(setupError||!setup?.totp)throw Error("mfa");
      factorId=setup.id;
      const raw=setup.totp.qr_code;
      if(typeof raw==="string"&&raw.startsWith("data:image/svg+xml"))$("mfaQr").src=raw;
      else if(typeof raw==="string"&&raw.trimStart().startsWith("<svg"))$("mfaQr").src="data:image/svg+xml,"+encodeURIComponent(raw);
      setText("mfaSecret",setup.totp.secret);setText("mfaInstruction","প্রথমবার Authenticator অ্যাপে অ্যাকাউন্ট যোগ করুন, তারপর কোড লিখুন।");
      show("enrollDetails",true);
    }
    show("loginForm",false);show("mfaPanel",true);
  }
  function td(tr,content) {
    const el=document.createElement("td");el.textContent=content??"—";tr.appendChild(el);return el;
  }
  const labels={pending:"অপেক্ষমাণ",active:"সক্রিয়",suspended:"স্থগিত"};
  function tableMessage(id,message,count) {
    const row=document.createElement("tr");td(row,message).colSpan=count;$(id).replaceChildren(row);
  }
  async function loadStaffUsers(unions) {
    const active=unions.filter(u=>u.status==="active");
    $("staffUnion").replaceChildren(new Option("ইউনিয়ন নির্বাচন করুন",""));
    for(const u of active)$("staffUnion").add(new Option(u.name,u.id));
    $("staffUnion").disabled=!active.length;
    $("createStaff").disabled=!active.length;
    try {
      const {data,error}=await client.functions.invoke("manage-staff",{body:{action:"list"}});
      if(error||!data?.ok||!Array.isArray(data.staff))throw Error("function");
      staffUsers=data.staff;renderStaffUsers();
      setText("staffMessage","কর্মকর্তা তালিকা হালনাগাদ।");
    } catch {
      staffUsers=[];renderStaffUsers();$("createStaff").disabled=true;
      setText("staffMessage","কর্মকর্তা ব্যবস্থাপনা Edge Function এখনো সংযুক্ত হয়নি।");
    }
  }
  function renderStaffUsers() {
    $("staffRows").replaceChildren();
    for(const user of staffUsers) {
      const tr=document.createElement("tr");
      td(tr,user.display_name);td(tr,user.email);td(tr,roleNames[user.role]||user.role);td(tr,user.union_name);
      const status=td(tr,user.enabled?"সক্রিয়":"বন্ধ");
      const cell=td(tr,""),button=document.createElement("button");
      button.type="button";button.className="action-btn";
      button.textContent=user.enabled?"প্রবেশ বন্ধ করুন":"সক্রিয় করুন";
      button.addEventListener("click",()=>setStaffEnabled(user.user_id,!user.enabled));
      cell.append(button);$("staffRows").append(tr);
    }
    if(!staffUsers.length)tableMessage("staffRows","কোনো কর্মকর্তা অ্যাকাউন্ট নেই।",6);
  }
  async function loadDashboard() {
    if(!admin)return;
    await requireAal2();await getProfile();
    const {data:rows,error}=await client.from("sp_unions")
      .select("id,name,district,upazila,status").order("created_at",{ascending:true});
    if(error)throw Error("database");
    setText("total",bn.format(rows.length));
    for(const [id,status] of [["activeCount","active"],["pendingCount","pending"],["suspendedCount","suspended"]])
      setText(id,bn.format(rows.filter(r=>r.status===status).length));
    $("unions").replaceChildren();
    for(const r of rows) {
      const tr=document.createElement("tr");td(tr,r.name);td(tr,r.district+" / "+r.upazila);td(tr,labels[r.status]||r.status);
      const cell=td(tr,""),button=document.createElement("button");
      button.type="button";button.className="action-btn";
      button.textContent=r.status==="active"?"স্থগিত করুন":"সক্রিয় করুন";
      button.addEventListener("click",()=>updateStatus(r.id,r.status==="active"?"suspended":"active"));
      cell.appendChild(button);$("unions").appendChild(tr);
    }
    if(!rows.length)tableMessage("unions","কোনো ইউনিয়ন নেই।",4);
    const {data:logs,error:logError}=await client.from("sp_union_audit")
      .select("created_at,event,union_name").order("created_at",{ascending:false}).limit(20);
    if(logError)throw Error("audit");
    $("audit").replaceChildren();
    for(const r of logs) {
      const tr=document.createElement("tr");
      td(tr,new Date(r.created_at).toLocaleString("bn-BD",{timeZone:"Asia/Dhaka"}));
      td(tr,r.event==="INSERT"?"ইউনিয়ন যুক্ত":"তথ্য পরিবর্তন");td(tr,r.union_name);$("audit").appendChild(tr);
    }
    if(!logs.length)tableMessage("audit","কোনো কার্যক্রম নেই।",3);
    await loadStaffUsers(rows);
    touch();
  }
  async function enterDashboard() {
    await requireAal2();admin=await getProfile();clearMfa();
    setText("adminName",admin.display_name);await loadDashboard();
    show("authArea",false);show("dashboard",true);touch();
  }
  async function updateStatus(id,status) {
    if(busy||!admin||!confirm("ইউনিয়নের অবস্থা পরিবর্তন করবেন?"))return;
    busy=true;
    try {
      await requireAal2();await getProfile();
      const {data,error}=await client.from("sp_unions").update({status}).eq("id",id).select("id").single();
      if(error||!data)throw Error("update");
      await loadDashboard();setText("dashboardMessage","ইউনিয়নের অবস্থা পরিবর্তন হয়েছে।");
    } catch {await signOut("পরিবর্তন নিশ্চিত করা যায়নি। আবার লগইন করে বর্তমান তালিকা দেখুন।");}
    finally {busy=false;}
  }
  async function setStaffEnabled(userId,enabled) {
    if(busy||!admin||!confirm(enabled?"এই কর্মকর্তাকে সক্রিয় করবেন?":"এই কর্মকর্তার প্রবেশ বন্ধ করবেন?"))return;
    busy=true;
    try {
      await requireAal2();await getProfile();
      const {data,error}=await client.functions.invoke("manage-staff",{body:{action:"set_enabled",user_id:userId,enabled}});
      if(error||!data?.ok)throw Error("update");
      const {data:unions,error:unionError}=await client.from("sp_unions").select("id,name,district,upazila,status").order("created_at");
      if(unionError)throw Error("unions");
      await loadStaffUsers(unions);setText("staffMessage",data.message||"পরিবর্তন হয়েছে।");
    } catch {setText("staffMessage","কর্মকর্তার অবস্থা পরিবর্তন হয়নি। Edge Function ও অনুমতি যাচাই করুন।");}
    finally {busy=false;}
  }
  $("togglePassword").addEventListener("click",()=>{
    const visible=$("password").type==="password";$("password").type=visible?"text":"password";
    setText("togglePassword",visible?"লুকান":"দেখুন");
  });
  $("loginForm").addEventListener("submit",async e=>{
    e.preventDefault();if(!client||busy)return;busy=true;$("loginButton").disabled=true;setText("authError","");
    try {
      const {error}=await client.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});
      $("password").value="";if(error)throw Error("login");
      await getProfile();
      const {data,error:levelError}=await client.auth.mfa.getAuthenticatorAssuranceLevel();
      if(levelError)throw Error("mfa");
      if(data.currentLevel==="aal2")await enterDashboard();else await beginMfa();
    } catch {await signOut("লগইন হয়নি। ইমেইল, পাসওয়ার্ড, Super Admin অনুমতি ও Supabase সেটআপ যাচাই করুন।");}
    finally {busy=false;$("loginButton").disabled=!client;}
  });
  $("mfaForm").addEventListener("submit",async e=>{
    e.preventDefault();if(!client||!factorId||busy)return;busy=true;$("mfaButton").disabled=true;setText("authError","");
    try {
      const {error}=await client.auth.mfa.challengeAndVerify({factorId,code:$("mfaCode").value.trim()});
      $("mfaCode").value="";if(error)throw Error("mfa");await enterDashboard();
    } catch {await signOut("MFA যাচাই বা ডেটাবেজ সংযোগ সম্পন্ন হয়নি। আবার লগইন করুন।");}
    finally {busy=false;$("mfaButton").disabled=false;}
  });
  $("cancelMfa").addEventListener("click",()=>{if(!busy)void signOut();});
  $("logout").addEventListener("click",()=>{if(!busy)void signOut();});
  $("refresh").addEventListener("click",async()=>{
    if(busy||!admin)return;busy=true;
    try {await loadDashboard();setText("dashboardMessage","তালিকা হালনাগাদ হয়েছে।");}
    catch {await signOut("অনলাইন তালিকা পাওয়া যায়নি। আবার লগইন করুন。");}
    finally {busy=false;}
  });
  $("unionForm").addEventListener("submit",async e=>{
    e.preventDefault();if(busy||!admin)return;busy=true;$("addUnion").disabled=true;
    try {
      await requireAal2();await getProfile();
      const values={name:$("unionName").value.trim(),district:$("district").value.trim(),upazila:$("upazila").value.trim(),status:"pending"};
      if(Object.values(values).some(v=>!v)){setText("dashboardMessage","সব ঘর পূরণ করুন।");return;}
      const {error}=await client.from("sp_unions").insert(values);
      if(error){setText("dashboardMessage","ইউনিয়ন যুক্ত হয়নি। একই নাম ও ঠিকানা আগে থেকে আছে কি না অথবা অনুমতি যাচাই করুন।");return;}
      e.target.reset();await loadDashboard();setText("dashboardMessage","অপেক্ষমাণ ইউনিয়ন যুক্ত হয়েছে।");
    } catch {await signOut("যোগ করা নিশ্চিত হয়নি। পুনরায় লগইন করে তালিকা দেখুন।");}
    finally {busy=false;$("addUnion").disabled=false;}
  });
  $("staffForm").addEventListener("submit",async e=>{
    e.preventDefault();if(busy||!admin)return;busy=true;$("createStaff").disabled=true;
    try {
      await requireAal2();await getProfile();
      const body={action:"create",email:$("staffEmail").value.trim(),display_name:$("staffDisplayName").value.trim(),
        role:$("staffRole").value,union_id:$("staffUnion").value};
      const {data,error}=await client.functions.invoke("manage-staff",{body});
      if(error||!data?.ok)throw Error(data?.message||"invite");
      e.target.reset();
      const {data:unions,error:unionError}=await client.from("sp_unions").select("id,name,district,upazila,status").order("created_at");
      if(unionError)throw Error("unions");
      await loadStaffUsers(unions);setText("staffMessage",data.message||"আমন্ত্রণ পাঠানো হয়েছে।");
    } catch(error) {
      setText("staffMessage",error.message||"কর্মকর্তা তৈরি হয়নি। Edge Function, SMTP ও Redirect URL যাচাই করুন।");
    } finally {busy=false;$("createStaff").disabled=false;}
  });
  for(const event of ["pointerdown","keydown"])document.addEventListener(event,touch,{passive:true});
  async function init() {
    if(!validConfig(window.SP_CONFIG)) {
      setText("connectionStatus","লাইভ লগইন বন্ধ");
      setText("setupMessage","নমুনা কর্মক্ষেত্রে ইউজার ব্যবস্থাপনা পরীক্ষা করুন।");return;
    }
    if(!secureOrigin()) {
      setText("connectionStatus","নিরাপদ HTTPS প্রয়োজন");
      setText("setupMessage","HTTPS ওয়েবসাইট অথবা localhost থেকে Super Admin প্যানেল খুলুন।");return;
    }
    try {
      await loadSdk();
      client=window.supabase.createClient(window.SP_CONFIG.url,window.SP_CONFIG.publishableKey,
        {auth:{persistSession:false,detectSessionInUrl:false,autoRefreshToken:true}});
      client.auth.onAuthStateChange(event=>{if(event==="SIGNED_OUT")resetUI();});
      setText("connectionStatus","লগইনের জন্য প্রস্তুত");
      setText("setupMessage","Super Admin ইমেইল-পাসওয়ার্ড ও Authenticator যাচাই করুন।");
      $("email").disabled=false;$("password").disabled=false;$("loginButton").disabled=false;
    } catch {
      setText("connectionStatus","সংযোগ প্রস্তুত হয়নি");setText("setupMessage","Supabase SDK লোড হয়নি। ইন্টারনেট সংযোগ যাচাই করুন।");
    }
  }
  init();
})();
