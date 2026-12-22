import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.1";

// Release intentionally blocked until a separate authorized deployment review.
const releaseBlocked: boolean = true;
const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const pepper = Deno.env.get("SP_TRACKING_PEPPER") ?? serviceKey;
const allowedOrigins = new Set([
  "https://monirkhanshanto.github.io",
  "http://127.0.0.1:8080",
  "http://localhost:8080",
]);
const admin = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function cors(origin: string) {
  return {
    "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "null",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json; charset=utf-8",
  };
}
function reply(origin: string, status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: cors(origin) });
}
function digits(value: unknown) {
  return String(value ?? "").replace(/[০-৯]/g, d => String("০১২৩৪৫৬৭৮৯".indexOf(d))).replace(/\D/g, "");
}
function clean(value: unknown, max: number) {
  return String(value ?? "").trim().slice(0, max);
}
async function hmac(value: string) {
  if (!pepper || pepper.length < 32) throw new Error("server configuration");
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(pepper), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)));
  return Array.from(signature, b => b.toString(16).padStart(2, "0")).join("");
}
function dhakaDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? "";
  return get("year") + get("month") + get("day");
}
function applicationNumber() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const random = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return "SP-" + dhakaDate() + "-" + random;
}
async function rateLimit(ip: string, action: "submit" | "track") {
  const keyHash = await hmac("ip:" + ip);
  const { data, error } = await admin.rpc("sp_consume_public_rate_limit", {
    p_key_hash: keyHash,
    p_action: action,
    p_limit: action === "submit" ? 5 : 30,
    p_window_seconds: 900,
  });
  if (error) throw new Error("rate limit service");
  return data === true;
}
async function submit(body: Record<string, unknown>) {
  if (clean(body.website, 120)) return { ok: false, status: 400, message: "ফরমটি যাচাই করুন।" };
  if (body.declaration !== true) return { ok: false, status: 400, message: "ঘোষণায় সম্মতি দিন।" };

  const unionId = clean(body.union_id, 60);
  const serviceCode = clean(body.service_code, 64);
  const applicantName = clean(body.applicant_name, 120);
  const fatherName = clean(body.father_name, 120);
  const motherName = clean(body.mother_name, 120);
  const mobile = digits(body.mobile);
  const identityNumber = digits(body.identity_number);
  const village = clean(body.village, 120);
  const ward = Number(body.ward);
  const postOffice = clean(body.post_office, 120);
  const address = clean(body.address, 400);
  const reason = clean(body.reason, 1200);
  const birthDate = clean(body.birth_date, 10);

  if (!/^[0-9a-f-]{36}$/i.test(unionId) || !/^[a-z][a-z0-9_]{1,63}$/.test(serviceCode))
    return { ok: false, status: 400, message: "ইউনিয়ন ও সেবা নির্বাচন করুন।" };
  if (applicantName.length < 2 || !/^01[3-9][0-9]{8}$/.test(mobile))
    return { ok: false, status: 400, message: "নাম ও সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন।" };
  if (identityNumber && !/^(?:[0-9]{10}|[0-9]{13}|[0-9]{17})$/.test(identityNumber))
    return { ok: false, status: 400, message: "পরিচয় নম্বর ১০, ১৩ অথবা ১৭ সংখ্যার হতে হবে।" };
  if (!Number.isInteger(ward) || ward < 1 || ward > 99 || village.length < 1 ||
      postOffice.length < 1 || address.length < 3)
    return { ok: false, status: 400, message: "গ্রাম, ওয়ার্ড, ডাকঘর ও ঠিকানা পূরণ করুন।" };
  if (birthDate && (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || Number.isNaN(Date.parse(birthDate)) ||
      new Date(birthDate + "T00:00:00Z") > new Date()))
    return { ok: false, status: 400, message: "জন্ম তারিখ সঠিক নয়।" };

  const { data: union, error: unionError } = await admin.from("sp_unions")
    .select("id,ward_count,villages,post_offices,status")
    .eq("id", unionId).eq("status", "active").maybeSingle();
  if (unionError || !union) return { ok: false, status: 400, message: "নির্বাচিত ইউনিয়ন এখন আবেদন নিচ্ছে না।" };
  if (ward > Number(union.ward_count) || !(union.villages ?? []).includes(village) ||
      !(union.post_offices ?? []).includes(postOffice))
    return { ok: false, status: 400, message: "নির্বাচিত গ্রাম, ওয়ার্ড বা ডাকঘর ইউনিয়নের তালিকার সঙ্গে মিলছে না।" };

  const { data: service, error: serviceError } = await admin.from("sp_service_catalog")
    .select("code").eq("code", serviceCode).maybeSingle();
  if (serviceError || !service) return { ok: false, status: 400, message: "নির্বাচিত সেবাটি পাওয়া যায়নি।" };

  const trackingMobileHash = await hmac("mobile:" + mobile);
  const { data, error } = await admin.from("sp_applications").insert({
    application_no: applicationNumber(),
    union_id: unionId,
    service_code: serviceCode,
    applicant_name: applicantName,
    father_name: fatherName,
    mother_name: motherName,
    birth_date: birthDate || null,
    mobile,
    identity_number: identityNumber || null,
    village,
    ward,
    post_office: postOffice,
    address,
    reason,
    tracking_mobile_hash: trackingMobileHash,
  }).select("application_no").single();
  if (error || !data?.application_no) throw new Error("application save failed");
  return { ok: true, status: 200, application_no: data.application_no };
}
async function track(body: Record<string, unknown>) {
  const applicationNo = clean(body.application_no, 48).toUpperCase();
  const mobile = digits(body.mobile);
  if (!/^SP-[0-9]{8}-[A-F0-9]{24}$/.test(applicationNo) || !/^01[3-9][0-9]{8}$/.test(mobile))
    return { ok: false, status: 400, message: "আবেদন নম্বর ও মোবাইল নম্বর সঠিকভাবে দিন।" };
  const mobileHash = await hmac("mobile:" + mobile);
  const { data: row, error } = await admin.from("sp_applications")
    .select("application_no,union_id,service_code,status,created_at,updated_at")
    .eq("application_no", applicationNo).eq("tracking_mobile_hash", mobileHash).maybeSingle();
  if (error) throw new Error("tracking lookup failed");
  if (!row) return { ok: false, status: 404, message: "তথ্য মেলেনি। আবেদন নম্বর ও মোবাইল নম্বর যাচাই করুন।" };

  const [{ data: union }, { data: service }] = await Promise.all([
    admin.from("sp_unions").select("name").eq("id", row.union_id).maybeSingle(),
    admin.from("sp_service_catalog").select("name_bn").eq("code", row.service_code).maybeSingle(),
  ]);
  return {
    ok: true, status: 200,
    application: {
      application_no: row.application_no,
      union_name: union?.name ?? "ইউনিয়ন পরিষদ",
      service_name: service?.name_bn ?? row.service_code,
      status: row.status,
      created_at: row.created_at,
      updated_at: row.updated_at,
    },
  };
}
Deno.serve(async req => {
  const origin = req.headers.get("origin") ?? "";
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST" || !allowedOrigins.has(origin)) return reply(origin, 403, { ok: false, message: "অনুমোদিত অনুরোধ নয়।" });
  if (releaseBlocked) return reply(origin, 503, { ok: false, message: "লাইভ আবেদন বন্ধ। নমুনা কর্মক্ষেত্র ব্যবহার করুন।" });
  if (!supabaseUrl || !serviceKey || pepper.length < 32)
    return reply(origin, 503, { ok: false, message: "সার্ভার কনফিগারেশন সম্পূর্ণ হয়নি।" });
  try {
    const length = Number(req.headers.get("content-length") ?? "0");
    if (length > 20000) return reply(origin, 413, { ok: false, message: "ফরমের আকার বেশি।" });
    const body = await req.json();
    const action = body?.action;
    if (action === "health") return reply(origin, 200, { ok: true });
    if (action !== "submit" && action !== "track")
      return reply(origin, 400, { ok: false, message: "অনুরোধের ধরন সঠিক নয়।" });
    const ip = (req.headers.get("cf-connecting-ip") ??
      req.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown").trim().slice(0, 100);
    if (!(await rateLimit(ip, action)))
      return reply(origin, 429, { ok: false, message: "অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।" });
    const result = action === "submit" ? await submit(body) : await track(body);
    return reply(origin, result.status, result as Record<string, unknown>);
  } catch {
    return reply(origin, 503, { ok: false, message: "সার্ভারে সমস্যা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।" });
  }
});
