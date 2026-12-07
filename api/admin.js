"use strict";

const { sbQuery, sbSelect, sbWriteSchemaSafe, assignRollNumbers } = require("./_supabase");
const { sendStudentStatusEmail } = require("./_mailer");
const { getProviderStatus, dispatchStudentAndParentAlert, runIncompleteClassCheck, normalizeIndianMobile } = require("./_messenger");
const {
  applySecurityHeaders,
  enforceRateLimit,
  safeCompare,
  getAdminToken,
  ADMIN_SESSION_TTL_SEC,
  makeAdminCookie,
  clearAdminCookie,
  isAdminRequest,
  parseJsonBody,
  clean,
  normalizeGrade,
  safeExternalHttpUrl,
  getDriveConfigFromEnv
} = require("./_security");

function formatVideoUrl(url) {
  let cleanUrl = String(url || "").trim();
  if (!cleanUrl) return "";
  const srcMatch = cleanUrl.match(/src=["']([^"']+)["']/i);
  if (srcMatch && srcMatch[1]) cleanUrl = srcMatch[1].trim();
  const safe = safeExternalHttpUrl(cleanUrl);
  if (!safe) return "";
  const ytMatch = safe.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i);
  if (ytMatch && ytMatch[1]) return `https://www.youtube.com/watch?v=${ytMatch[1]}`;
  return safe;
}

function extractRoute(req) {
  const urlObj = new URL(req.url, "http://localhost");
  const fromQuery = String((req.query && req.query.route) || urlObj.searchParams.get("route") || "").trim();
  const route = fromQuery || urlObj.pathname.replace(/^\/api\/admin\/?/, "");
  return { route: route.replace(/^\/+|\/+$/g, ""), urlObj };
}

function isSafePathId(raw) {
  return /^[A-Za-z0-9_-]{1,60}$/.test(String(raw || "").trim());
}

module.exports = async function handler(req, res) {
  applySecurityHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();

  const { route, urlObj } = extractRoute(req);
  const method = req.method;
  const body = parseJsonBody(req);
  if (body === null) {
    return res.status(400).json({ error: "Invalid JSON request body." });
  }

  const adminToken = getAdminToken();

  try {
    // 1. Public Admin Session Check
    if (route === "session" && method === "GET") {
      return res.status(200).json({
        authenticated: Boolean(adminToken && isAdminRequest(req)),
        configured: Boolean(adminToken)
      });
    }

    // 2. Admin Login (fail-closed when ADMIN_TOKEN unset)
    if (route === "login" && method === "POST") {
      if (!enforceRateLimit(req, res, "admin_login", 10)) return;
      if (!adminToken) {
        return res.status(503).json({
          authenticated: false,
          error: "ADMIN_TOKEN environment variable is not configured on the server."
        });
      }
      const supplied = String(body.password || body.token || "").trim()
        || String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
      if (!supplied || !safeCompare(supplied, adminToken)) {
        return res.status(401).json({ authenticated: false, error: "Incorrect administrator password." });
      }
      const exp = Math.floor(Date.now() / 1000) + ADMIN_SESSION_TTL_SEC;
      res.setHeader("Set-Cookie", makeAdminCookie(req, exp));
      return res.status(200).json({ authenticated: true });
    }

    // 3. Admin Logout
    if (route === "logout" && method === "POST") {
      res.setHeader("Set-Cookie", clearAdminCookie(req));
      return res.status(200).json({ success: true });
    }

    // Require configured server token & verified admin authentication
    if (!adminToken) {
      return res.status(503).json({ error: "ADMIN_TOKEN environment variable is not configured on the server." });
    }
    if (!isAdminRequest(req)) {
      return res.status(401).json({ error: "Administrator authentication required. Access denied." });
    }

    // Refresh HttpOnly cookie on Bearer calls
    if (route === "overview" && req.headers.authorization) {
      const exp = Math.floor(Date.now() / 1000) + ADMIN_SESSION_TTL_SEC;
      res.setHeader("Set-Cookie", makeAdminCookie(req, exp));
    }

    if (route === "overview" && method === "GET") {
      const [students, payments, lessons, notes] = await Promise.all([
        sbSelect("students?select=status"),
        sbSelect("payments?select=amount,status"),
        sbSelect("lessons?select=id"),
        sbSelect("study_notes?select=id")
      ]);

      const verifiedRevenue = payments
        .filter(p => p.status === "verified")
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

      return res.status(200).json({
        totalStudents: students.length,
        activeStudents: students.filter(s => s.status === "active" || s.status === "verified").length,
        pendingPayments: payments.filter(p => p.status === "pending_verification").length,
        paymentReview: students.filter(s => s.status === "payment_review" || s.status === "pending_payment").length,
        totalRevenue: verifiedRevenue,
        verifiedRevenue,
        totalLessons: lessons.length,
        totalNotes: notes.length
      });
    }

    if (route === "payments" && method === "GET") {
      const [payments, rawStudents] = await Promise.all([
        sbSelect("payments?order=id.desc&select=*"),
        sbSelect("students?select=*")
      ]);
      const students = assignRollNumbers(rawStudents);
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
      const [rawStudents, payments] = await Promise.all([
        sbSelect("students?order=id.desc&select=*"),
        sbSelect("payments?order=id.desc&select=*")
      ]);
      const students = assignRollNumbers(rawStudents);

      const formatted = students.map(s => {
        const p = payments.find(pay => pay.enrollment_id === s.enrollment_id);
        const sessionExpiresMs = s.active_session_expires_at ? Date.parse(s.active_session_expires_at) : 0;
        const sessionActive = Boolean(s.active_session_nonce && Number.isFinite(sessionExpiresMs) && sessionExpiresMs > Date.now());
        const { active_session_nonce, ...safeStudent } = s;
        return {
          ...safeStudent,
          session_active: sessionActive,
          session_expires_at: s.active_session_expires_at || null,
          payment_status: p ? p.status : (s.status === "active" ? "verified" : "unpaid"),
          transaction_id: p ? p.transaction_id : null,
          amount: p ? p.amount : null,
          payment_id: p ? p.id : null
        };
      });
      return res.status(200).json({ students: formatted });
    }

    if (route === "lessons" && method === "GET") {
      const lessons = await sbSelect("lessons?order=student_class.asc,position.asc,id.asc&select=*");
      return res.status(200).json({ lessons });
    }

    if (route === "notes" && method === "GET") {
      const notes = await sbSelect("study_notes?order=student_class.asc,id.desc&select=*");
      return res.status(200).json({ notes });
    }

    const matchVerify = route.match(/^payments\/([^/]+)\/verify$/);
    if (matchVerify && method === "POST") {
      const paymentId = Number(matchVerify[1]);
      if (!Number.isInteger(paymentId) || paymentId < 1) {
        return res.status(400).json({ error: "Invalid payment ID." });
      }
      const payments = await sbSelect(`payments?id=eq.${paymentId}&limit=1&select=*`);
      if (!payments.length) return res.status(404).json({ error: "Payment record not found." });
      const p = payments[0];

      const [payPatch, stuPatch] = await Promise.all([
        sbQuery(`payments?id=eq.${paymentId}`, {
          method: "PATCH",
          body: JSON.stringify({ status: "verified", verified_at: new Date().toISOString() })
        }),
        sbQuery(`students?enrollment_id=eq.${encodeURIComponent(p.enrollment_id)}`, {
          method: "PATCH",
          body: JSON.stringify({ status: "active" })
        })
      ]);
      if (!payPatch.ok || !stuPatch.ok) {
        return res.status(500).json({ error: "Failed to update payment/student verification status in database." });
      }

      let studentNotified = false;
      const sList = await sbSelect(`students?enrollment_id=eq.${encodeURIComponent(p.enrollment_id)}&select=full_name,email,mobile,student_class`).catch(() => []);
      if (sList[0] && sList[0].email) {
        const mailRes = await sendStudentStatusEmail({
          toEmail: sList[0].email,
          studentName: sList[0].full_name,
          enrollmentId: p.enrollment_id,
          studentClass: sList[0].student_class,
          mobile: sList[0].mobile,
          approved: true
        }).catch(() => ({ sent: false }));
        studentNotified = Boolean(mailRes && mailRes.sent);
      }

      return res.status(200).json({ success: true, studentNotified });
    }

    const matchReject = route.match(/^payments\/([^/]+)\/reject$/);
    if (matchReject && method === "POST") {
      const paymentId = Number(matchReject[1]);
      if (!Number.isInteger(paymentId) || paymentId < 1) {
        return res.status(400).json({ error: "Invalid payment ID." });
      }
      const reason = clean(body.reason || "Payment could not be verified.", 300);
      const payments = await sbSelect(`payments?id=eq.${paymentId}&limit=1&select=*`);
      if (!payments.length) return res.status(404).json({ error: "Payment record not found." });
      const p = payments[0];

      const payPatch = await sbQuery(`payments?id=eq.${paymentId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "rejected" })
      });
      if (!payPatch.ok) return res.status(500).json({ error: "Failed to reject payment in database." });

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
      const sList = await sbSelect(`students?enrollment_id=eq.${encodeURIComponent(p.enrollment_id)}&select=full_name,email,mobile,student_class`).catch(() => []);
      if (sList[0] && sList[0].email) {
        const mailRes = await sendStudentStatusEmail({
          toEmail: sList[0].email,
          studentName: sList[0].full_name,
          enrollmentId: p.enrollment_id,
          studentClass: sList[0].student_class,
          mobile: sList[0].mobile,
          approved: false,
          reason
        }).catch(() => ({ sent: false }));
        studentNotified = Boolean(mailRes && mailRes.sent);
      }

      return res.status(200).json({ success: true, studentNotified });
    }

    const matchStatus = route.match(/^students\/([^/]+)\/status$/);
    if (matchStatus && method === "POST") {
      const target = decodeURIComponent(matchStatus[1]).trim();
      if (!isSafePathId(target)) {
        return res.status(400).json({ error: "Invalid student identifier." });
      }
      const newStatus = clean(body.status, 30);
      if (!["active", "pending_payment", "payment_review", "suspended", "rejected"].includes(newStatus)) {
        return res.status(400).json({ error: "Invalid status value." });
      }
      const query = /^\d+$/.test(target) ? `id=eq.${target}` : `enrollment_id=eq.${encodeURIComponent(target)}`;
      const statusPatch = { status: newStatus };
      if (newStatus !== "active" && newStatus !== "verified") {
        statusPatch.active_session_nonce = null;
        statusPatch.active_session_expires_at = null;
      }
      let wr = await sbWriteSchemaSafe(`students?${query}`, "PATCH", statusPatch);
      if (!wr.ok && newStatus === "rejected") {
        wr = await sbWriteSchemaSafe(`students?${query}`, "PATCH", { ...statusPatch, status: "suspended" });
      }
      if (!wr.ok) {
        return res.status(400).json({ error: (wr.error && wr.error.message) || "Failed to update student status." });
      }
      return res.status(200).json({ success: true });
    }

    const matchResetSession = route.match(/^students\/([^/]+)\/reset-session$/);
    if (matchResetSession && method === "POST") {
      const target = decodeURIComponent(matchResetSession[1]).trim();
      if (!isSafePathId(target)) {
        return res.status(400).json({ error: "Invalid student identifier." });
      }
      const query = /^\d+$/.test(target) ? `id=eq.${target}` : `enrollment_id=eq.${encodeURIComponent(target)}`;
      const wr = await sbWriteSchemaSafe(`students?${query}`, "PATCH", {
        active_session_nonce: null,
        active_session_expires_at: null
      });
      if (!wr.ok) {
        return res.status(400).json({ error: (wr.error && wr.error.message) || "Failed to clear active session." });
      }
      return res.status(200).json({ success: true, message: "Student login session lock has been reset." });
    }

    const matchDelStudent = route.match(/^students\/([^/]+)$/);
    if (matchDelStudent && method === "DELETE") {
      let enrollmentId = decodeURIComponent(matchDelStudent[1]).trim();
      if (!isSafePathId(enrollmentId)) {
        return res.status(400).json({ error: "Invalid student identifier." });
      }
      if (/^\d+$/.test(enrollmentId)) {
        const s = await sbSelect(`students?id=eq.${enrollmentId}&limit=1&select=enrollment_id`);
        if (s[0]) enrollmentId = s[0].enrollment_id;
      }
      const eEnc = encodeURIComponent(enrollmentId);
      await Promise.all([
        sbQuery(`class_alert_logs?enrollment_id=eq.${eEnc}`, { method: "DELETE" }).catch(() => null),
        sbQuery(`payments?enrollment_id=eq.${eEnc}`, { method: "DELETE" }),
        sbQuery(`lesson_progress?enrollment_id=eq.${eEnc}`, { method: "DELETE" }),
        sbQuery(`quiz_results?enrollment_id=eq.${eEnc}`, { method: "DELETE" }),
        sbQuery(`students?enrollment_id=eq.${eEnc}`, { method: "DELETE" })
      ]);
      return res.status(200).json({ success: true });
    }

    if (route === "lessons" && method === "POST") {
      const student_class = normalizeGrade(body.student_class || body.studentClass || "VI");
      const subject = clean(body.subject || "General", 80);
      const title = clean(body.title, 200);
      const video_url = formatVideoUrl(body.video_url || body.videoUrl);
      const lesson_type = clean(body.lesson_type || body.lessonType || "video", 20) === "live" ? "live" : "video";
      const description = clean(body.description, 1500);
      const duration_minutes = Math.min(360, Math.max(1, Math.trunc(Number(body.duration_minutes || body.durationMinutes) || 20)));

      if (!student_class) return res.status(400).json({ error: "Invalid class selected (VI to X required)." });
      if (!title || !video_url) return res.status(400).json({ error: "Valid lesson title and https/http video link are required." });

      const wr = await sbWriteSchemaSafe("lessons", "POST", { student_class, subject, title, video_url, lesson_type, description, duration_minutes });
      if (!wr.ok) return res.status(400).json({ error: (wr.error && wr.error.message) || "Failed to publish lesson." });
      return res.status(201).json({ success: true });
    }

    const matchDelLesson = route.match(/^lessons\/([^/]+)$/);
    if (matchDelLesson && method === "DELETE") {
      const id = Number(matchDelLesson[1]);
      if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid lesson ID." });
      await sbQuery(`class_alert_logs?lesson_id=eq.${id}`, { method: "DELETE" }).catch(() => null);
      await sbQuery(`lesson_progress?lesson_id=eq.${id}`, { method: "DELETE" }).catch(() => null);
      const r = await sbQuery(`lessons?id=eq.${id}`, { method: "DELETE" });
      if (!r.ok) return res.status(400).json({ error: "Failed to delete lesson." });
      return res.status(200).json({ success: true });
    }

    if (route === "notes" && method === "POST") {
      const student_class = normalizeGrade(body.student_class || body.studentClass || "VI");
      const subject = clean(body.subject || "General", 80);
      const title = clean(body.title, 200);
      const rawFileUrl = clean(body.file_url || body.fileUrl, 600);
      const file_url = rawFileUrl ? safeExternalHttpUrl(rawFileUrl) : "";
      const content = clean(body.content, 5000);

      if (!student_class) return res.status(400).json({ error: "Invalid class selected (VI to X required)." });
      if (rawFileUrl && !file_url) return res.status(400).json({ error: "File URL must be a valid public http(s) link." });
      if (!title) return res.status(400).json({ error: "Note title is required." });

      const wr = await sbWriteSchemaSafe("study_notes", "POST", { student_class, subject, title, file_url, content });
      if (!wr.ok) return res.status(400).json({ error: (wr.error && wr.error.message) || "Failed to publish note." });
      return res.status(201).json({ success: true });
    }

    const matchDelNote = route.match(/^notes\/([^/]+)$/);
    if (matchDelNote && method === "DELETE") {
      const id = Number(matchDelNote[1]);
      if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid note ID." });
      const r = await sbQuery(`study_notes?id=eq.${id}`, { method: "DELETE" });
      if (!r.ok) return res.status(400).json({ error: "Failed to delete note." });
      return res.status(200).json({ success: true });
    }

    if (route === "announcements" && method === "POST") {
      const title = clean(body.title, 180);
      const message = clean(body.message, 1000);
      const type = ["general", "urgent", "exam", "holiday", "live"].includes(body.type) ? body.type : "general";
      if (!title || !message) return res.status(400).json({ error: "Notice title and message are required." });
      const wr = await sbWriteSchemaSafe("announcements", "POST", { title, message, type, is_active: true });
      if (!wr.ok) return res.status(400).json({ error: (wr.error && wr.error.message) || "Failed to publish announcement." });
      return res.status(201).json({ success: true });
    }

    if (route === "alerts" && method === "GET") {
      const rawHours = urlObj.searchParams.get("hours");
      const parsedHours = rawHours !== null && rawHours !== "" ? Number(rawHours) : 24;
      const hours = Number.isFinite(parsedHours) ? Math.max(0, Math.min(720, parsedHours)) : 24;
      const summary = await runIncompleteClassCheck({ dryRun: true, minAgeHours: hours });
      return res.status(200).json({ success: true, ...summary });
    }

    if (route === "alerts/run" && method === "POST") {
      const hasAge = body.minAgeHours !== undefined && body.minAgeHours !== null && String(body.minAgeHours).trim() !== "";
      const parsedAge = hasAge ? Number(body.minAgeHours) : 24;
      const minAgeHours = Number.isFinite(parsedAge) ? Math.max(0, Math.min(720, parsedAge)) : 24;
      const summary = await runIncompleteClassCheck({ dryRun: false, minAgeHours });
      return res.status(200).json({ success: true, ...summary });
    }

    if (route === "alerts/test" && method === "POST") {
      const enrollmentId = clean(body.enrollmentId || body.enrollment_id, 50).toUpperCase();
      const lessonId = Number(body.lessonId || body.lesson_id) || 0;
      const alertType = body.alertType === "incomplete" ? "incomplete" : "not_viewed";
      if (!isSafePathId(enrollmentId)) {
        return res.status(400).json({ error: "Valid enrollment ID is required." });
      }

      const students = await sbSelect(`students?enrollment_id=eq.${encodeURIComponent(enrollmentId)}&limit=1&select=*`);
      const student = students[0];
      if (!student) return res.status(404).json({ error: "Student not found." });
      if (!normalizeIndianMobile(student.parent_mobile)) {
        return res.status(400).json({ error: "This student has not added a valid Parent/Guardian mobile number yet." });
      }

      let lesson = {
        id: lessonId,
        title: clean(body.lessonTitle, 150) || "Pending Class Reminder",
        subject: clean(body.subject, 60) || "Class Reminder"
      };
      if (lessonId) {
        const lList = await sbSelect(`lessons?id=eq.${lessonId}&limit=1&select=*`).catch(() => []);
        if (lList[0]) lesson = lList[0];
      }

      const dispatch = await dispatchStudentAndParentAlert({ student, lesson, alertType });
      if (lesson.id) {
        await sbWriteSchemaSafe("class_alert_logs", "POST", {
          enrollment_id: student.enrollment_id,
          lesson_id: lesson.id,
          student_mobile: dispatch.studentMobile,
          parent_mobile: dispatch.parentMobile,
          alert_type: alertType,
          channel: dispatch.channel || "none",
          delivery_status: dispatch.deliveryStatus,
          provider_summary: dispatch.summary
        }).catch(() => null);
      }

      return res.status(200).json({ success: true, ...dispatch });
    }

    if (route === "messaging-config" && method === "GET") {
      return res.status(200).json(getProviderStatus());
    }

    if (route === "drive-config") {
      const driveCfg = getDriveConfigFromEnv();
      if (method === "GET") {
        return res.status(200).json({
          configured: driveCfg.configured,
          webhookConfigured: Boolean(driveCfg.webhookUrl),
          secretConfigured: Boolean(driveCfg.secretKey),
          webhookUrl: driveCfg.webhookUrl ? `${driveCfg.webhookUrl.slice(0, 35)}...${driveCfg.webhookUrl.slice(-8)}` : "",
          method: driveCfg.configured ? "Google Apps Script Server Env Relay" : "Managed via Vercel Environment Variables"
        });
      }
      if (method === "POST") {
        return res.status(400).json({
          error: "For security, Drive Webhook URL & Secret Key cannot be modified from browser storage in production. Configure GOOGLE_DRIVE_WEBHOOK_URL and OAV_DRIVE_SECRET_KEY in Vercel Environment Variables."
        });
      }
    }

    return res.status(404).json({ error: `Admin endpoint not found: ${method} /api/admin/${route}` });
  } catch (err) {
    console.error("[Vercel Admin API Error]:", err.message);
    return res.status(500).json({ error: err.message || "Internal server error." });
  }
};
