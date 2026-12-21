"use strict";

const { sbQuery, sbSelect, sbSelectAll, sbWriteSchemaSafe, assignRollNumbers, cacheInvalidatePrefix } = require("./_supabase");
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

function csvCell(val) {
  let s = String(val ?? "").replace(/\r\n|\r|\n/g, " ");
  if (/^[=+\-@\t]/.test(s)) s = `'${s}`;
  if (s.includes('"') || s.includes(",") || s.includes("'")) {
    s = `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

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
  let urlObj;
  try {
    urlObj = new URL(req.url || "/", "http://localhost");
  } catch {
    urlObj = new URL("/", "http://localhost");
  }
  const fromQuery = String((req.query && req.query.route) || urlObj.searchParams.get("route") || "").trim();
  const route = fromQuery || urlObj.pathname.replace(/^\/api\/admin\/?/, "");
  return { route: route.replace(/^\/+|\/+$/g, ""), urlObj };
}

function formatAdminOverview(students, payments, lessons, notes) {
  const verifiedRevenue = payments
    .filter(p => p.status === "verified")
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  return {
    totalStudents: students.length,
    activeStudents: students.filter(s => s.status === "active" || s.status === "verified").length,
    pendingPayments: payments.filter(p => p.status === "pending_verification").length,
    paymentReview: students.filter(s => s.status === "payment_review" || s.status === "pending_payment").length,
    totalRevenue: verifiedRevenue,
    verifiedRevenue,
    totalLessons: lessons.length,
    totalNotes: notes.length
  };
}

function formatAdminPayments(payments, rawStudents) {
  const needsRoll = rawStudents.some(s => !s.roll_no);
  const students = needsRoll ? assignRollNumbers(rawStudents) : rawStudents;
  const sMap = new Map(students.map(s => [s.enrollment_id, s]));
  return payments.map(p => {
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
}

function formatAdminStudents(rawStudents, payments) {
  const needsRoll = rawStudents.some(s => !s.roll_no);
  const students = needsRoll ? assignRollNumbers(rawStudents) : rawStudents;
  const latestPaymentByEnrollment = new Map();
  for (const pay of payments) {
    if (pay && pay.enrollment_id && !latestPaymentByEnrollment.has(pay.enrollment_id)) {
      latestPaymentByEnrollment.set(pay.enrollment_id, pay);
    }
  }
  const nowMs = Date.now();
  return students.map(s => {
    const p = latestPaymentByEnrollment.get(s.enrollment_id);
    const sessionExpiresMs = s.active_session_expires_at ? Date.parse(s.active_session_expires_at) : 0;
    const sessionActive = Boolean(s.active_session_nonce && Number.isFinite(sessionExpiresMs) && sessionExpiresMs > nowMs);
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
    if ((route === "overview" || route === "bootstrap") && req.headers.authorization) {
      const exp = Math.floor(Date.now() / 1000) + ADMIN_SESSION_TTL_SEC;
      res.setHeader("Set-Cookie", makeAdminCookie(req, exp));
    }

    // Combined Admin Dashboard Bootstrap (1 HTTP request, 4 single-pass queries instead of 11 full-table scans)
    if (route === "bootstrap" && method === "GET") {
      const [rawStudents, payments, lessons, notes] = await Promise.all([
        sbSelectAll("students?order=id.desc&select=*"),
        sbSelectAll("payments?order=id.desc&select=*"),
        sbSelectAll("lessons?order=student_class.asc,position.asc,id.asc&select=*"),
        sbSelectAll("study_notes?order=student_class.asc,id.desc&select=*")
      ]);
      const studentsWithRoll = rawStudents.some(s => !s.roll_no) ? assignRollNumbers(rawStudents) : rawStudents;
      return res.status(200).json({
        overview: formatAdminOverview(studentsWithRoll, payments, lessons, notes),
        payments: formatAdminPayments(payments, studentsWithRoll),
        students: formatAdminStudents(studentsWithRoll, payments),
        lessons,
        notes
      });
    }

    if (route === "overview" && method === "GET") {
      const [students, payments, lessons, notes] = await Promise.all([
        sbSelectAll("students?select=status"),
        sbSelectAll("payments?select=amount,status"),
        sbSelectAll("lessons?select=id"),
        sbSelectAll("study_notes?select=id")
      ]);
      return res.status(200).json(formatAdminOverview(students, payments, lessons, notes));
    }

    if (route === "payments" && method === "GET") {
      const [payments, rawStudents] = await Promise.all([
        sbSelectAll("payments?order=id.desc&select=*"),
        sbSelectAll("students?select=id,enrollment_id,full_name,mobile,student_class,school,city,photo,drive_photo_url,roll_no")
      ]);
      return res.status(200).json({ payments: formatAdminPayments(payments, rawStudents) });
    }

    if (route === "students" && method === "GET") {
      const [rawStudents, payments] = await Promise.all([
        sbSelectAll("students?order=id.desc&select=*"),
        sbSelectAll("payments?order=id.desc&select=id,enrollment_id,status,transaction_id,amount")
      ]);
      return res.status(200).json({ students: formatAdminStudents(rawStudents, payments) });
    }

    if (route === "export" && method === "GET") {
      const rawStudents = await sbSelectAll(
        "students?order=id.asc&select=id,enrollment_id,full_name,student_class,school_type,city,school,mobile,parent_mobile,email,status,roll_no,created_at"
      );
      const students = rawStudents.some(s => !s.roll_no) ? assignRollNumbers(rawStudents) : rawStudents;
      const headers = ["Enrollment ID", "Roll No", "Full Name", "Class", "School Type", "District/City", "School", "Mobile", "Parent Mobile", "Email", "Status", "Created At"];
      const rows = [headers.join(",")];
      for (const s of students) {
        rows.push([
          csvCell(s.enrollment_id),
          csvCell(s.roll_no || ""),
          csvCell(s.full_name),
          csvCell(s.student_class),
          csvCell(s.school_type),
          csvCell(s.city),
          csvCell(s.school),
          csvCell(s.mobile),
          csvCell(s.parent_mobile || ""),
          csvCell(s.email),
          csvCell(s.status),
          csvCell(s.created_at || "")
        ].join(","));
      }
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="oav-mantra-students.csv"');
      return res.status(200).send(rows.join("\n"));
    }

    if (route === "lessons" && method === "GET") {
      const lessons = await sbSelectAll("lessons?order=student_class.asc,position.asc,id.asc&select=*");
      return res.status(200).json({ lessons });
    }

    if (route === "notes" && method === "GET") {
      const notes = await sbSelectAll("study_notes?order=student_class.asc,id.desc&select=*");
      return res.status(200).json({ notes });
    }

    const matchVerify = route.match(/^payments\/([^/]+)\/verify$/);
    if (matchVerify && method === "POST") {
      const paymentId = Number(matchVerify[1]);
      if (!Number.isInteger(paymentId) || paymentId < 1) {
        return res.status(400).json({ error: "Invalid payment ID." });
      }
      const payments = await sbSelect(`payments?id=eq.${paymentId}&limit=1&select=id,enrollment_id,status`);
      if (!payments.length) return res.status(404).json({ error: "Payment record not found." });
      const p = payments[0];
      if (String(p.status || "").toLowerCase() !== "pending_verification") {
        return res.status(409).json({ error: `Payment #${paymentId} is already ${p.status}.` });
      }

      const payPatch = await sbQuery(`payments?id=eq.${paymentId}&status=eq.pending_verification`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ status: "verified", verified_at: new Date().toISOString() })
      });
      if (!payPatch.ok) {
        return res.status(500).json({ error: "Failed to verify payment in database." });
      }
      const updatedPay = await payPatch.json().catch(() => null);
      if (Array.isArray(updatedPay) && updatedPay.length === 0) {
        return res.status(409).json({ error: `Payment #${paymentId} was already processed.` });
      }

      const stuPatch = await sbQuery(`students?enrollment_id=eq.${encodeURIComponent(p.enrollment_id)}&select=full_name,email,mobile,student_class`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ status: "active" })
      });
      if (!stuPatch.ok) {
        await sbQuery(`payments?id=eq.${paymentId}`, {
          method: "PATCH",
          body: JSON.stringify({ status: "pending_verification", verified_at: null })
        }).catch(() => null);
        return res.status(500).json({ error: "Failed to activate student account in database." });
      }

      let studentNotified = false;
      const updatedStudents = await stuPatch.json().catch(() => []);
      const stu = Array.isArray(updatedStudents) && updatedStudents[0]
        ? updatedStudents[0]
        : (await sbSelect(`students?enrollment_id=eq.${encodeURIComponent(p.enrollment_id)}&select=full_name,email,mobile,student_class`).catch(() => []))[0];
      if (stu && stu.email) {
        const mailRes = await sendStudentStatusEmail({
          toEmail: stu.email,
          studentName: stu.full_name,
          enrollmentId: p.enrollment_id,
          studentClass: stu.student_class,
          mobile: stu.mobile,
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
      const payments = await sbSelect(`payments?id=eq.${paymentId}&limit=1&select=id,enrollment_id,status`);
      if (!payments.length) return res.status(404).json({ error: "Payment record not found." });
      const p = payments[0];
      if (String(p.status || "").toLowerCase() !== "pending_verification") {
        return res.status(409).json({ error: `Payment #${paymentId} is already ${p.status}.` });
      }

      const payPatch = await sbQuery(`payments?id=eq.${paymentId}&status=eq.pending_verification`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ status: "rejected" })
      });
      if (!payPatch.ok) return res.status(500).json({ error: "Failed to reject payment in database." });
      const updatedPay = await payPatch.json().catch(() => null);
      if (Array.isArray(updatedPay) && updatedPay.length === 0) {
        return res.status(409).json({ error: `Payment #${paymentId} was already processed.` });
      }

      let stWr = await sbWriteSchemaSafe(`students?enrollment_id=eq.${encodeURIComponent(p.enrollment_id)}`, "PATCH", {
        status: "rejected",
        active_session_nonce: null,
        active_session_expires_at: null
      });
      if (!stWr.ok) {
        stWr = await sbWriteSchemaSafe(`students?enrollment_id=eq.${encodeURIComponent(p.enrollment_id)}`, "PATCH", {
          status: "suspended",
          active_session_nonce: null,
          active_session_expires_at: null
        });
      }
      if (!stWr.ok) {
        return res.status(500).json({ error: "Payment rejected, but failed to update student status." });
      }

      let studentNotified = false;
      const stu = Array.isArray(stWr.data) && stWr.data[0]
        ? stWr.data[0]
        : (await sbSelect(`students?enrollment_id=eq.${encodeURIComponent(p.enrollment_id)}&select=full_name,email,mobile,student_class`).catch(() => []))[0];
      if (stu && stu.email) {
        const mailRes = await sendStudentStatusEmail({
          toEmail: stu.email,
          studentName: stu.full_name,
          enrollmentId: p.enrollment_id,
          studentClass: stu.student_class,
          mobile: stu.mobile,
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
      const query = /^\d+$/.test(target) ? `id=eq.${target}` : `enrollment_id=eq.${encodeURIComponent(target.toUpperCase())}`;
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
      if (Array.isArray(wr.data) && wr.data.length === 0) {
        return res.status(404).json({ error: "Student not found." });
      }
      return res.status(200).json({ success: true });
    }

    const matchResetSession = route.match(/^students\/([^/]+)\/reset-session$/);
    if (matchResetSession && method === "POST") {
      const target = decodeURIComponent(matchResetSession[1]).trim();
      if (!isSafePathId(target)) {
        return res.status(400).json({ error: "Invalid student identifier." });
      }
      const query = /^\d+$/.test(target) ? `id=eq.${target}` : `enrollment_id=eq.${encodeURIComponent(target.toUpperCase())}`;
      const wr = await sbWriteSchemaSafe(`students?${query}`, "PATCH", {
        active_session_nonce: null,
        active_session_expires_at: null
      });
      if (!wr.ok) {
        return res.status(400).json({ error: (wr.error && wr.error.message) || "Failed to clear active session." });
      }
      if (Array.isArray(wr.data) && wr.data.length === 0) {
        return res.status(404).json({ error: "Student not found." });
      }
      return res.status(200).json({ success: true, message: "Student login session lock has been reset." });
    }

    const matchDelStudent = route.match(/^students\/([^/]+)$/);
    if (matchDelStudent && method === "DELETE") {
      const target = decodeURIComponent(matchDelStudent[1]).trim();
      if (!isSafePathId(target)) {
        return res.status(400).json({ error: "Invalid student identifier." });
      }
      const lookupQuery = /^\d+$/.test(target)
        ? `students?id=eq.${target}&limit=1&select=enrollment_id`
        : `students?enrollment_id=eq.${encodeURIComponent(target.toUpperCase())}&limit=1&select=enrollment_id`;
      const found = await sbSelect(lookupQuery);
      if (!found.length) {
        return res.status(404).json({ error: "Student not found." });
      }
      const enrollmentId = found[0].enrollment_id;
      const eEnc = encodeURIComponent(enrollmentId);

      // Rely on ON DELETE CASCADE in Postgres for 1 round-trip delete; fall back cleanly only if FKs lack cascade
      let stDel = await sbQuery(`students?enrollment_id=eq.${eEnc}`, {
        method: "DELETE",
        headers: { Prefer: "return=representation" }
      });
      if (!stDel.ok) {
        await Promise.all([
          sbQuery(`class_alert_logs?enrollment_id=eq.${eEnc}`, { method: "DELETE" }).catch(() => null),
          sbQuery(`payments?enrollment_id=eq.${eEnc}`, { method: "DELETE" }).catch(() => null),
          sbQuery(`lesson_progress?enrollment_id=eq.${eEnc}`, { method: "DELETE" }).catch(() => null),
          sbQuery(`quiz_results?enrollment_id=eq.${eEnc}`, { method: "DELETE" }).catch(() => null)
        ]);
        stDel = await sbQuery(`students?enrollment_id=eq.${eEnc}`, {
          method: "DELETE",
          headers: { Prefer: "return=representation" }
        });
      }
      if (!stDel.ok) return res.status(500).json({ error: "Failed deleting student record." });
      const deletedRows = await stDel.json().catch(() => null);
      if (Array.isArray(deletedRows) && deletedRows.length === 0) {
        return res.status(404).json({ error: "Student not found." });
      }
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

      let course_id;
      const courses = await sbSelect(`courses?student_class=eq.${encodeURIComponent(student_class)}&select=id,subject`).catch(() => []);
      const matchedCourse = courses.find(c => String(c.subject || "").toLowerCase() === subject.toLowerCase());
      if (matchedCourse && matchedCourse.id) course_id = matchedCourse.id;

      const wr = await sbWriteSchemaSafe("lessons", "POST", {
        ...(course_id ? { course_id } : {}),
        student_class,
        subject,
        title,
        video_url,
        lesson_type,
        description,
        duration_minutes
      });
      if (!wr.ok) return res.status(400).json({ error: (wr.error && wr.error.message) || "Failed to publish lesson." });
      cacheInvalidatePrefix("portal:");
      return res.status(201).json({ success: true });
    }

    const matchDelLesson = route.match(/^lessons\/([^/]+)$/);
    if (matchDelLesson && method === "DELETE") {
      const id = Number(matchDelLesson[1]);
      if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid lesson ID." });
      let r = await sbQuery(`lessons?id=eq.${id}`, {
        method: "DELETE",
        headers: { Prefer: "return=representation" }
      });
      if (!r.ok) {
        await Promise.all([
          sbQuery(`class_alert_logs?lesson_id=eq.${id}`, { method: "DELETE" }).catch(() => null),
          sbQuery(`lesson_progress?lesson_id=eq.${id}`, { method: "DELETE" }).catch(() => null)
        ]);
        r = await sbQuery(`lessons?id=eq.${id}`, {
          method: "DELETE",
          headers: { Prefer: "return=representation" }
        });
      }
      if (!r.ok) return res.status(400).json({ error: "Failed to delete lesson." });
      const deleted = await r.json().catch(() => null);
      if (Array.isArray(deleted) && deleted.length === 0) {
        return res.status(404).json({ error: "Lesson not found." });
      }
      cacheInvalidatePrefix("portal:");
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
      cacheInvalidatePrefix("portal:");
      return res.status(201).json({ success: true });
    }

    const matchDelNote = route.match(/^notes\/([^/]+)$/);
    if (matchDelNote && method === "DELETE") {
      const id = Number(matchDelNote[1]);
      if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid note ID." });
      const r = await sbQuery(`study_notes?id=eq.${id}`, {
        method: "DELETE",
        headers: { Prefer: "return=representation" }
      });
      if (!r.ok) return res.status(400).json({ error: "Failed to delete note." });
      const deleted = await r.json().catch(() => null);
      if (Array.isArray(deleted) && deleted.length === 0) {
        return res.status(404).json({ error: "Note not found." });
      }
      cacheInvalidatePrefix("portal:");
      return res.status(200).json({ success: true });
    }

    if (route === "announcements" && method === "GET") {
      const announcements = await sbSelectAll("announcements?order=created_at.desc&select=*");
      return res.status(200).json({ announcements });
    }

    if (route === "announcements" && method === "POST") {
      const title = clean(body.title, 180);
      const message = clean(body.message, 1000);
      const type = ["general", "urgent", "exam", "holiday", "live"].includes(body.type) ? body.type : "general";
      if (!title || !message) return res.status(400).json({ error: "Notice title and message are required." });
      const wr = await sbWriteSchemaSafe("announcements", "POST", { title, message, type, is_active: true });
      if (!wr.ok) return res.status(400).json({ error: (wr.error && wr.error.message) || "Failed to publish announcement." });
      cacheInvalidatePrefix("portal:");
      return res.status(201).json({ success: true });
    }

    const matchDelAnnouncement = route.match(/^announcements\/([^/]+)$/);
    if (matchDelAnnouncement && method === "DELETE") {
      const id = Number(matchDelAnnouncement[1]);
      if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid announcement ID." });
      const r = await sbQuery(`announcements?id=eq.${id}`, {
        method: "DELETE",
        headers: { Prefer: "return=representation" }
      });
      if (!r.ok) return res.status(400).json({ error: "Failed to delete announcement." });
      const deleted = await r.json().catch(() => null);
      if (Array.isArray(deleted) && deleted.length === 0) {
        return res.status(404).json({ error: "Announcement not found." });
      }
      cacheInvalidatePrefix("portal:");
      return res.status(200).json({ success: true });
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
      const hasStudentMobile = Boolean(normalizeIndianMobile(student.mobile));
      const hasParentMobile = Boolean(normalizeIndianMobile(student.parent_mobile));
      if (!hasStudentMobile && !hasParentMobile) {
        return res.status(400).json({ error: "Neither student mobile nor parent mobile is valid for sending alerts." });
      }

      let lesson = {
        id: 0,
        title: clean(body.lessonTitle, 150) || "Pending Class Reminder",
        subject: clean(body.subject, 60) || "Class Reminder"
      };
      if (lessonId) {
        const lList = await sbSelect(`lessons?id=eq.${lessonId}&limit=1&select=*`).catch(() => []);
        if (!lList[0]) {
          return res.status(404).json({ error: `Lesson #${lessonId} not found.` });
        }
        lesson = lList[0];
      }

      const dispatch = await dispatchStudentAndParentAlert({ student, lesson, alertType });
      const succeeded = ["sent", "partial", "email_fallback"].includes(dispatch.deliveryStatus);
      if (lesson.id && succeeded) {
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

      if (dispatch.deliveryStatus === "failed") {
        return res.status(502).json({
          success: false,
          error: "Alert delivery failed across all configured providers.",
          ...dispatch
        });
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
