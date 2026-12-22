import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.1";

// Release intentionally blocked until a separate authorized deployment review.
const releaseBlocked: boolean = true;
const url = Deno.env.get("SUPABASE_URL") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const redirectUrl = Deno.env.get("STAFF_INVITE_REDIRECT_URL") ??
  "https://monirkhanshanto.github.io/Smart-Prottoyon/v4/online-admin/staff.html?invite=1";
const allowedOrigins = new Set([
  "https://monirkhanshanto.github.io",
  "http://127.0.0.1:8080",
  "http://localhost:8080",
]);
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const roles = new Set(["entrepreneur", "secretary", "administrator"]);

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
function validUuid(value: unknown) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value ?? ""));
}
async function authorize(req: Request) {
  const authorization = req.headers.get("authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token || !url || !anonKey || !serviceKey) throw new Error("unauthorized");
  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const [{ data: userData, error: userError }, { data: claimsData, error: claimsError }] =
    await Promise.all([userClient.auth.getUser(token), userClient.auth.getClaims(token)]);
  if (userError || claimsError || !userData?.user?.id || claimsData?.claims?.aal !== "aal2")
    throw new Error("unauthorized");
  const { data: profile, error } = await admin.from("sp_staff")
    .select("user_id,role,enabled").eq("user_id", userData.user.id).maybeSingle();
  if (error || !profile || profile.role !== "superadmin" || !profile.enabled)
    throw new Error("forbidden");
  return userData.user.id;
}
async function listStaff() {
  const { data: rows, error } = await admin.from("sp_staff")
    .select("user_id,display_name,role,union_id,enabled,sp_unions(name)")
    .neq("role", "superadmin").order("display_name");
  if (error) throw new Error("staff list");
  const { data: userData, error: userError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (userError) throw new Error("auth list");
  const emails = new Map((userData.users ?? []).map((u: { id: string; email?: string }) => [u.id, u.email ?? ""]));
  return (rows ?? []).map((r: Record<string, any>) => ({
    user_id: r.user_id,
    display_name: r.display_name,
    email: emails.get(r.user_id) ?? "",
    role: r.role,
    union_id: r.union_id,
    union_name: r.sp_unions?.name ?? "",
    enabled: r.enabled,
  }));
}
async function handle(body: Record<string, unknown>) {
  if (body.action === "list") return { ok: true, staff: await listStaff() };

  if (body.action === "create") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const displayName = String(body.display_name ?? "").trim();
    const role = String(body.role ?? "");
    const unionId = String(body.union_id ?? "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || displayName.length < 2 ||
        displayName.length > 120 || !roles.has(role) || !validUuid(unionId))
      return { ok: false, status: 400, message: "নাম, ইমেইল, ভূমিকা ও ইউনিয়ন সঠিকভাবে দিন।" };
    const { data: union, error: unionError } = await admin.from("sp_unions")
      .select("id").eq("id", unionId).eq("status", "active").maybeSingle();
    if (unionError || !union) return { ok: false, status: 400, message: "সক্রিয় ইউনিয়ন নির্বাচন করুন।" };

    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: redirectUrl,
      data: { display_name: displayName },
    });
    if (inviteError || !invited?.user?.id)
      return { ok: false, status: 400, message: "ইমেইল আমন্ত্রণ পাঠানো যায়নি। ইমেইলটি আগে থেকে নিবন্ধিত কি না এবং Supabase SMTP/Redirect URL যাচাই করুন।" };
    const { error: insertError } = await admin.from("sp_staff").insert({
      user_id: invited.user.id, display_name: displayName, role, union_id: unionId, enabled: true,
    });
    if (insertError) {
      await admin.auth.admin.deleteUser(invited.user.id);
      return { ok: false, status: 500, message: "কর্মকর্তা প্রোফাইল তৈরি হয়নি; আমন্ত্রণ বাতিল করা হয়েছে।" };
    }
    return { ok: true, message: "কর্মকর্তার ইমেইলে আমন্ত্রণ পাঠানো হয়েছে।" };
  }

  if (body.action === "set_enabled") {
    const userId = String(body.user_id ?? "");
    if (typeof body.enabled !== "boolean") return { ok: false, status: 400, message: "সক্রিয় অবস্থা সঠিক নয়।" };
    const enabled = body.enabled;
    if (!validUuid(userId)) return { ok: false, status: 400, message: "কর্মকর্তা নির্বাচন সঠিক নয়।" };
    const { data: target, error: targetError } = await admin.from("sp_staff")
      .select("user_id,role").eq("user_id", userId).maybeSingle();
    if (targetError || !target || target.role === "superadmin")
      return { ok: false, status: 404, message: "কর্মকর্তা পাওয়া যায়নি।" };
    const { error } = await admin.from("sp_staff").update({ enabled }).eq("user_id", userId);
    if (error) return { ok: false, status: 500, message: "অবস্থা পরিবর্তন হয়নি।" };
    return { ok: true, message: enabled ? "কর্মকর্তা সক্রিয় হয়েছে।" : "কর্মকর্তার প্রবেশ বন্ধ হয়েছে।" };
  }

  if (body.action === "update") {
    const userId = String(body.user_id ?? "");
    const displayName = String(body.display_name ?? "").trim();
    const role = String(body.role ?? "");
    const unionId = String(body.union_id ?? "");
    if (!validUuid(userId) || displayName.length < 2 || displayName.length > 120 ||
        !roles.has(role) || !validUuid(unionId))
      return { ok: false, status: 400, message: "তথ্য সঠিকভাবে দিন।" };
    const { data: union, error: unionError } = await admin.from("sp_unions")
      .select("id").eq("id", unionId).eq("status", "active").maybeSingle();
    if (unionError || !union) return { ok: false, status: 400, message: "সক্রিয় ইউনিয়ন নির্বাচন করুন।" };
    const { data: target, error: targetError } = await admin.from("sp_staff")
      .select("user_id,role").eq("user_id", userId).maybeSingle();
    if (targetError || !target || target.role === "superadmin")
      return { ok: false, status: 404, message: "কর্মকর্তা পাওয়া যায়নি।" };
    const { error } = await admin.from("sp_staff")
      .update({ display_name: displayName, role, union_id: unionId }).eq("user_id", userId);
    if (error) return { ok: false, status: 500, message: "তথ্য হালনাগাদ হয়নি।" };
    return { ok: true, message: "কর্মকর্তার তথ্য হালনাগাদ হয়েছে।" };
  }

  return { ok: false, status: 400, message: "অনুরোধের ধরন সঠিক নয়।" };
}
Deno.serve(async req => {
  const origin = req.headers.get("origin") ?? "";
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST" || !allowedOrigins.has(origin))
    return reply(origin, 403, { ok: false, message: "অনুমোদিত অনুরোধ নয়।" });
  if (releaseBlocked) return reply(origin, 503, { ok: false, message: "বাস্তব অ্যাকাউন্ট ব্যবস্থাপনা বন্ধ।" });
  try {
    await authorize(req);
    const body = await req.json();
    const result = await handle(body);
    const status = Number(result.status ?? 200);
    return reply(origin, status, result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return reply(origin, message === "forbidden" ? 403 : 401, {
      ok: false,
      message: message === "forbidden"
        ? "শুধু MFA-যাচাইকৃত Super Admin এই কাজ করতে পারবেন।"
        : "সেশন বা অনুমতি যাচাই হয়নি। আবার লগইন করুন।",
    });
  }
});
