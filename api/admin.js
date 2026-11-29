const crypto = require("node:crypto");
const { sbQuery, sbWriteSchemaSafe, assignRollNumbers } = require("./_supabase");
const { sendStudentStatusEmail } = require("./_mailer");
const { getProviderStatus, dispatchStudentAndParentAlert, runIncompleteClassCheck } = require("./_messenger");

const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "oav-mantra.2026";
const COOKIE_NAME = "oav_admin_session";
const SESSION_TTL_SEC = 12 * 60 * 60; // 12 hours
const DEFAULT_DRIVE_WEBHOOK = "https://script.google.com/macros/s/AKfycbyi9sbhUiJSupYRo-KfXC5XDOwbO3Jt9rEQ2baq53K6c5wtYoDwCPs8OpXmJ88gwTuVKQ/exec";

function safeCompare(a, b) {
  const s1 = Buffer.from(String(a || ""), "utf8");
  const s2 = Buffer.from(String(b || ""), "utf8");
  const len = Math.max(s1.length, s2.length, 1);
  const b1 = Buffer.alloc(len);
  const b2 = Buffer.alloc(len);
  s1.copy(b1);
  s2.copy(b2);
  return crypto.timingSafeEqual(b1, b2) && s1.length === s2.length;
}

function signSession(exp) {
  return crypto.createHmac("sha256", ADMIN_TOKEN).update(`admin:${exp}`).digest("hex");
}

function makeSessionCookie(req, exp) {
  const value = `${exp}.${signSession(exp)}`;
  const isHttps = req.headers["x-forwarded-proto"] === "https" || process.env.VERCEL === "1";
  return `${COOKIE_NAME}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_SEC}${isHttps ? "; Secure" : ""}`;
}

function clearSessionCookie(req) {
  const isHttps = req.headers["x-forwarded-proto"] === "https" || process.env.VERCEL === "1";
  return `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${isHttps ? "; Secure" : ""}`;
}

function parseCookies(req) {
  const out = {};
  const raw = String(req.headers.cookie || "");
  raw.split(";").forEach(part => {
    const idx = part.indexOf("=");
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
    }
  });
  return out;
}

function isAdminRequest(req) {
  const auth = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (auth && safeCompare(auth, ADMIN_TOKEN)) return true;

  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  if (!token || !token.includes(".")) return false;
  const [expStr, sig] = token.split(".");
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  return safeCompare(sig, signSession(expStr));
}

function formatVideoUrl(url) {
  if (!url) return "";
  let trimmed = String(url).trim();
  const srcMatch = trimmed.match(/src=["']([^"']+)["']/i);
  if (srcMatch && srcMatch[1]) trimmed = srcMatch[1].trim();
  const ytMatch = trimmed.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|shorts\/|live\/|watch\?v=|watch\?.+?&v=))([\w-]{11})/i) || trimmed.match(/^([\w-]{11})$/);
  if (ytMatch && ytMatch[1]) return `https://www.youtube.com/embed/${ytMatch[1]}`;
  const vimeoMatch = trimmed.match(/vimeo\.com\/(?:channels\/(?:\w+\/)?|groups\/[^\/]*\/videos\/|album\/\d+\/video\/|video\/|)(\d+)/i);
  if (vimeoMatch && vimeoMatch[1]) return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
  if (trimmed.includes("drive.google.com/file/d/")) return trimmed.replace(/\/view.*$/, "/preview");
  return trimmed;
}

function extractRoute(req) {
  const url = new URL(req.url, "https://oavmantra.vercel.app");
  let route = (req.query && req.query.route) || url.searchParams.get("route") || url.pathname.replace(/^\/api\/admin\/?/, "");
  return String(route || "").replace(/^\/+|\/+$/g, "");
}

function setCors(req, res) {
  const allowed = ["https://oavmantra.vercel.app", "http://localhost:3000", "http://127.0.0.1:3000"];
  const origin = req.headers.origin || "";
  if (allowed.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

module.exports = async function handler(req, res) {
  setCors(req, res);
  if (req.method === "OPTIONS") return res.status(200).end();

  const route = extractRoute(req);
  const method = req.method;
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});

  try {
    // Public Admin Session Check (never leaks credentials)
    if (route === "session" && method === "GET") {
      return res.status(200).json({ authenticated: isAdminRequest(req) });
    }

    // Admin Login (validates on server & issues HttpOnly signed session cookie)
    if (route === "login" && method === "POST") {
      const supplied = String(body.password || body.token || "").trim() || String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
      if (!safeCompare(supplied, ADMIN_TOKEN)) {
        return res.status(401).json({ authenticated: false, error: "Incorrect administrator password." });
      }
      const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
      res.setHeader("Set-Cookie", makeSessionCookie(req, exp));
      return res.status(200).json({ authenticated: true });
    }

    // Admin Logout (clears HttpOnly cookie)
    if (route === "logout" && method === "POST") {
      res.setHeader("Set-Cookie", clearSessionCookie(req));
      return res.status(200).json({ success: true });
    }

    // Every admin data/mutation route requires server-verified authentication
    if (!isAdminRequest(req)) {
      return res.status(401).json({ error: "Administrator authentication required. Access denied." });
    }

    // Refresh session cookie cleanly on valid bearer calls
    if (route === "overview" && req.headers.authorization) {
      const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
      res.setHeader("Set-Cookie", makeSessionCookie(req, exp));
    }

    if (route === "overview" && method === "GET") {
      const [sRes, pRes, lRes, nRes] = await Promise.all([
        sbQuery("students?select=status"),
        sbQuery("payments?select=amount,status"),
        sbQuery("lessons?select=id"),
        sbQuery("study_notes?select=id")
      ]);
      const students = (await sRes.json().catch(() => [])) || [];
      const payments = (await pRes.json().catch(() => [])) || [];
      const lessons = (await lRes.json().catch(() => [])) || [];
      const notes = (await nRes.json().catch(() => [])) || [];

      return res.status(200).json({
        totalStudents: students.length,
        activeStudents: students.filter(s => s.status === "active").length,
        pendingPayments: payments.filter(p => p.status === "pending_verification").length,
        paymentReview: students.filter(s => s.status === "payment_review" || s.status === "pending_payment").length,
        verifiedRevenue: payments.filter(p => p.status === "verified").reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
        totalLessons: lessons.length,
        totalNotes: notes.length
      });
    }

    if (route === "payments" && method === "GET") {
      const [pRes, sRes] = await Promise.all([
        sbQuery("payments?order=id.desc&select=*"),
        sbQuery("students?select=*")
      ]);
      const payments = (await pRes.json().catch(() => [])) || [];
      const students = assignRollNumbers((await sRes.json().catch(() => [])) || []);
      const sMap = new Map(students.map(s => [s.enrollment_id, s]));

      const formatted = payments.map(p => {
        const s = sMap.get(p.enrollment_id) || {};
        return {
          ...p,
          photo: s.photo || null,
          drive_photo_url: s.drive_photo_url || null,
          full_name: s.full_name || "Enrolled Student",
          mobile: s.mobile || "-",
          student_class: s.student_class || "-",
          school: s.school || "-",
          city: s.city || "-"
        };
      });
      return res.status(200).json({ payments: formatted });
    }

    if (route === "students" && method === "GET") {
      const [sRes, pRes] = await Promise.all([
        sbQuery("students?order=id.desc&select=*"),
        sbQuery("payments?order=id.desc&select=*")
      ]);
      const students = assignRollNumbers((await sRes.json().catch(() => [])) || []);
      const payments = (await pRes.json().catch(() => [])) || [];

      const formatted = students.map(s => {
        const p = payments.find(pay => pay.enrollment_id === s.enrollment_id);
        return {
          ...s,
          payment_status: p ? p.status : (s.status === "active" ? "verified" : "unpaid"),
          transaction_id: p ? p.transaction_id : null,
          amount: p ? p.amount : null,
          payment_id: p ? p.id : null
        };
      });
      return res.status(200).json({ students: formatted });
    }

    if (route === "lessons" && method === "GET") {
      const resL = await sbQuery("lessons?order=student_class.asc,position.asc,id.asc&select=*");
      const lessons = (await resL.json().catch(() => [])) || [];
      return res.status(200).json({ lessons });
    }

    if (route === "notes" && method === "GET") {
      const resN = await sbQuery("study_notes?order=student_class.asc,id.desc&select=*");
      const notes = (await resN.json().catch(() => [])) || [];
      return res.status(200).json({ notes });
    }

    const matchVerify = route.match(/^payments\/([^/]+)\/verify$/);
    if (matchVerify && method === "POST") {
      const paymentId = encodeURIComponent(matchVerify[1]);
      const pRes = await sbQuery(`payments?id=eq.${paymentId}&select=*`);
      const payments = await pRes.json().catch(() => []);
      if (!payments.length) return res.status(404).json({ error: "Payment record not found." });
      const p = payments[0];

      await Promise.all([
        sbQuery(`payments?id=eq.${paymentId}`, {
          method: "PATCH",
          body: JSON.stringify({ status: "verified", verified_at: new Date().toISOString() })
        }),
        sbQuery(`students?enrollment_id=eq.${encodeURIComponent(p.enrollment_id)}`, {
          method: "PATCH",
          body: JSON.stringify({ status: "active" })
        })
      ]);

      let studentNotified = false;
      const sRes = await sbQuery(`students?enrollment_id=eq.${encodeURIComponent(p.enrollment_id)}&select=full_name,email,mobile,student_class`);
      const sList = await sRes.json().catch(() => []);
      if (sList && sList[0] && sList[0].email) {
        const mailRes = await sendStudentStatusEmail({
          toEmail: sList[0].email,
          studentName: sList[0].full_name,
          enrollmentId: p.enrollment_id,
          studentClass: sList[0].student_class,
          mobile: sList[0].mobile,
          approved: true
        });
        studentNotified = Boolean(mailRes.sent);
      }

      return res.status(200).json({ success: true, studentNotified });
    }

    const matchReject = route.match(/^payments\/([^/]+)\/reject$/);
    if (matchReject && method === "POST") {
      const paymentId = encodeURIComponent(matchReject[1]);
      const reason = String(body.reason || "Payment could not be verified.").slice(0, 300);
      const pRes = await sbQuery(`payments?id=eq.${paymentId}&select=*`);
      const payments = await pRes.json().catch(() => []);
      if (!payments.length) return res.status(404).json({ error: "Payment record not found." });
      const p = payments[0];

      await sbQuery(`payments?id=eq.${paymentId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "rejected" })
      });

      const stPatch = await sbQuery(`students?enrollment_id=eq.${encodeURIComponent(p.enrollment_id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "rejected" })
      });
      if (!stPatch.ok) {
        await sbQuery(`students?enrollment_id=eq.${encodeURIComponent(p.enrollment_id)}`, {
          method: "PATCH",
          body: JSON.stringify({ status: "suspended" })
        });
      }

      let studentNotified = false;
      const sRes = await sbQuery(`students?enrollment_id=eq.${encodeURIComponent(p.enrollment_id)}&select=full_name,email,mobile,student_class`);
      const sList = await sRes.json().catch(() => []);
      if (sList && sList[0] && sList[0].email) {
        const mailRes = await sendStudentStatusEmail({
          toEmail: sList[0].email,
          studentName: sList[0].full_name,
          enrollmentId: p.enrollment_id,
          studentClass: sList[0].student_class,
          mobile: sList[0].mobile,
          approved: false,
          reason
        });
        studentNotified = Boolean(mailRes.sent);
      }

      return res.status(200).json({ success: true, studentNotified });
    }

    const matchStatus = route.match(/^students\/([^/]+)\/status$/);
    if (matchStatus && method === "POST") {
      const target = decodeURIComponent(matchStatus[1]);
      const newStatus = String(body.status || "").trim();
      if (!["active", "pending_payment", "payment_review", "suspended", "rejected"].includes(newStatus)) {
        return res.status(400).json({ error: "Invalid status value." });
      }
      const query = isNaN(target) ? `enrollment_id=eq.${encodeURIComponent(target)}` : `id=eq.${target}`;
      const patchRes = await sbQuery(`students?${query}`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus })
      });
      if (!patchRes.ok && newStatus === "rejected") {
        await sbQuery(`students?${query}`, { method: "PATCH", body: JSON.stringify({ status: "suspended" }) });
      }
      return res.status(200).json({ success: true });
    }

    const matchDelStudent = route.match(/^students\/([^/]+)$/);
    if (matchDelStudent && method === "DELETE") {
      let enrollmentId = decodeURIComponent(matchDelStudent[1]);
      if (!isNaN(enrollmentId)) {
        const sRes = await sbQuery(`students?id=eq.${enrollmentId}&select=enrollment_id`);
        const s = await sRes.json().catch(() => []);
        if (s && s[0]) enrollmentId = s[0].enrollment_id;
      }
      await Promise.all([
        sbQuery(`payments?enrollment_id=eq.${encodeURIComponent(enrollmentId)}`, { method: "DELETE" }),
        sbQuery(`lesson_progress?enrollment_id=eq.${encodeURIComponent(enrollmentId)}`, { method: "DELETE" }),
        sbQuery(`quiz_results?enrollment_id=eq.${encodeURIComponent(enrollmentId)}`, { method: "DELETE" }),
        sbQuery(`students?enrollment_id=eq.${encodeURIComponent(enrollmentId)}`, { method: "DELETE" })
      ]);
      return res.status(200).json({ success: true });
    }

    if (route === "lessons" && method === "POST") {
      const student_class = String(body.student_class || body.studentClass || "VI").trim().toUpperCase();
      const subject = String(body.subject || "General").trim();
      const title = String(body.title || "").trim();
      const video_url = formatVideoUrl(body.video_url || body.videoUrl);
      const lesson_type = String(body.lesson_type || body.lessonType || "video").trim() === "live" ? "live" : "video";
      const description = String(body.description || "").trim();
      if (!title || !video_url) return res.status(400).json({ error: "Lesson title and video link are required." });

      const wr = await sbWriteSchemaSafe("lessons", "POST", { student_class, subject, title, video_url, lesson_type, description });
      if (!wr.ok) return res.status(400).json({ error: (wr.error && wr.error.message) || "Failed to publish lesson." });
      return res.status(201).json({ success: true });
    }

    const matchDelLesson = route.match(/^lessons\/([^/]+)$/);
    if (matchDelLesson && method === "DELETE") {
      const id = encodeURIComponent(matchDelLesson[1]);
      const r = await sbQuery(`lessons?id=eq.${id}`, { method: "DELETE" });
      if (!r.ok) return res.status(400).json({ error: "Failed to delete lesson." });
      return res.status(200).json({ success: true });
    }

    if (route === "notes" && method === "POST") {
      const student_class = String(body.student_class || body.studentClass || "VI").trim().toUpperCase();
      const subject = String(body.subject || "General").trim();
      const title = String(body.title || "").trim();
      const file_url = String(body.file_url || body.fileUrl || "").trim();
      const content = String(body.content || "").trim();
      if (!title) return res.status(400).json({ error: "Note title is required." });

      const wr = await sbWriteSchemaSafe("study_notes", "POST", { student_class, subject, title, file_url, content });
      if (!wr.ok) return res.status(400).json({ error: (wr.error && wr.error.message) || "Failed to publish note." });
      return res.status(201).json({ success: true });
    }

    const matchDelNote = route.match(/^notes\/([^/]+)$/);
    if (matchDelNote && method === "DELETE") {
      const id = encodeURIComponent(matchDelNote[1]);
      const r = await sbQuery(`study_notes?id=eq.${id}`, { method: "DELETE" });
      if (!r.ok) return res.status(400).json({ error: "Failed to delete note." });
      return res.status(200).json({ success: true });
    }

    if (route === "announcements" && method === "POST") {
      const title = String(body.title || "").trim();
      const message = String(body.message || "").trim();
      const type = ["general", "urgent", "exam", "holiday", "live"].includes(body.type) ? body.type : "general";
      if (!title || !message) return res.status(400).json({ error: "Title and message are required." });

      const wr = await sbWriteSchemaSafe("announcements", "POST", { title, message, type, is_active: true });
      if (!wr.ok) return res.status(400).json({ error: (wr.error && wr.error.message) || "Failed to publish announcement." });
      return res.status(201).json({ success: true });
    }

    if (route === "alerts" && method === "GET") {
      let minAgeHours = 24;
      try {
        const parsedUrl = new URL(req.url || "/", "http://localhost");
        const hParam = parsedUrl.searchParams.get("hours");
        if (hParam !== null && hParam !== "") minAgeHours = Number(hParam);
      } catch (_) {}
      const summary = await runIncompleteClassCheck({ dryRun: true, minAgeHours });
      return res.status(200).json(summary);
    }

    if (route === "alerts/run" && method === "POST") {
      const minAgeHours = body.minAgeHours !== undefined ? Number(body.minAgeHours) : 24;
      const summary = await runIncompleteClassCheck({ dryRun: false, minAgeHours });
      return res.status(200).json({ success: true, ...summary });
    }

    if (route === "alerts/test" && method === "POST") {
      const enrollmentId = String(body.enrollmentId || body.enrollment_id || "").trim();
      const lessonId = Number(body.lessonId || body.lesson_id);
      const alertType = body.alertType === "incomplete" ? "incomplete" : "not_viewed";
      if (!enrollmentId) return res.status(400).json({ error: "Enrollment ID is required." });

      const sRes = await sbQuery(`students?enrollment_id=eq.${encodeURIComponent(enrollmentId)}&select=*`);
      const students = (await sRes.json().catch(() => [])) || [];
      if (!students.length) return res.status(404).json({ error: "Student not found." });
      const student = students[0];
      if (!student.parent_mobile) {
        return res.status(400).json({ error: "This student has not added a Parent/Guardian mobile number yet." });
      }

      let lesson = { id: lessonId || 1, title: body.lessonTitle || "Pending Class Reminder", subject: body.subject || "Academic Class" };
      if (lessonId) {
        const lRes = await sbQuery(`lessons?id=eq.${lessonId}&select=*`);
        const lRows = (await lRes.json().catch(() => [])) || [];
        if (lRows[0]) lesson = lRows[0];
      }

      const dispatch = await dispatchStudentAndParentAlert({ student, lesson, alertType });
      if (lesson.id) {
        await sbWriteSchemaSafe("class_alert_logs", "POST", {
          enrollment_id: student.enrollment_id,
          lesson_id: lesson.id,
          student_mobile: dispatch.studentMobile,
          parent_mobile: dispatch.parentMobile,
          alert_type: alertType,
          channel: dispatch.channel,
          delivery_status: dispatch.deliveryStatus,
          provider_summary: dispatch.summary,
          sent_at: new Date().toISOString()
        });
      }
      return res.status(200).json({ success: true, ...dispatch });
    }

    if (route === "messaging-config" && method === "GET") {
      return res.status(200).json(getProviderStatus());
    }

    if (route === "drive-config") {
      const webhookUrl = process.env.GOOGLE_DRIVE_WEBHOOK_URL || DEFAULT_DRIVE_WEBHOOK;
      if (method === "GET") {
        return res.status(200).json({
          configured: Boolean(webhookUrl),
          fullWebhookUrl: webhookUrl,
          webhookUrl: `${webhookUrl.slice(0, 35)}...${webhookUrl.slice(-10)}`,
          method: "Google Apps Script Serverless Relay"
        });
      }
      if (method === "POST") {
        const nextUrl = String(body.webhookUrl || "").trim();
        if (!nextUrl || !nextUrl.startsWith("https://script.google.com/")) {
          return res.status(400).json({ error: "Invalid Google Apps Script Web App URL." });
        }
        return res.status(200).json({
          success: true,
          configured: true,
          message: "Google Drive Webhook validated and saved in admin browser."
        });
      }
    }

    return res.status(404).json({ error: `Admin endpoint not found: ${method} /api/admin/${route}` });
  } catch (err) {
    console.error("[Vercel Admin API Error]:", err);
    return res.status(500).json({ error: err.message || "Internal server error." });
  }
};
