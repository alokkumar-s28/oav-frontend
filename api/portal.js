"use strict";

const crypto = require("crypto");
const { getSupabaseKey, isDbConfigured, sbSelect, sbSelectAll, sbQuery, sbWriteSchemaSafe } = require("./_supabase");
const { sendAdminNotificationEmail, sendStudentEnrollmentEmail } = require("./_mailer");
const { getProviderStatus, sendPhoneMessage } = require("./_messenger");
const { resolveSessionStudent } = require("./_session");
const {
  applySecurityHeaders,
  enforceRateLimit,
  getAdminToken,
  getSessionSecret,
  isAdminRequest,
  clearStudentCookie,
  parseJsonBody,
  clean,
  isValidEmail,
  normalizeIndianMobile,
  normalizeGrade,
  normalizeEnrollmentId,
  safeDriveAssetUrl,
  validateImagePayload,
  uploadToConfiguredDrive
} = require("./_security");

const FALLBACK_COURSES = {
  VI: [
    { id: 1, title: "Mathematics Mastery", subject: "Mathematics", description: "Whole numbers, basic geometry, fractions and decimals." },
    { id: 2, title: "Science Foundations", subject: "Science", description: "Concepts, experiments and practice questions." },
    { id: 3, title: "English Communication", subject: "English", description: "Grammar essentials, comprehension and vocabulary." },
    { id: 4, title: "Social Studies Explorer", subject: "Social Studies", description: "Our earth, early civilizations and civic life." }
  ],
  VII: [
    { id: 5, title: "Mathematics Mastery", subject: "Mathematics", description: "Integers, fractions, algebraic expressions and equations." },
    { id: 6, title: "Science Mastery", subject: "Science", description: "Nutrition, heat, physical & chemical changes, respiration." },
    { id: 7, title: "English Communication", subject: "English", description: "Grammar, prose, poetry and writing skills." },
    { id: 8, title: "Social Studies Explorer", subject: "Social Studies", description: "Medieval history, environment and democratic government." }
  ],
  VIII: [
    { id: 9, title: "Mathematics Mastery", subject: "Mathematics", description: "Rational numbers, linear equations, geometry and mensuration." },
    { id: 10, title: "Science Advanced Concepts", subject: "Science", description: "Force, pressure, cell structure, metals and reproduction." },
    { id: 11, title: "English Literature & Grammar", subject: "English", description: "Advanced grammar, essays and reading comprehension." },
    { id: 12, title: "Social Studies Explorer", subject: "Social Studies", description: "Modern Indian history, resources and constitution." }
  ],
  IX: [
    { id: 13, title: "Mathematics Board Foundation", subject: "Mathematics", description: "Number systems, polynomials, coordinate geometry and triangles." },
    { id: 14, title: "Advanced Secondary Science", subject: "Science", description: "Matter, atoms, motion, force, gravitation and cells." },
    { id: 15, title: "English Literature & Language", subject: "English", description: "Language and literature for competitive excellence." },
    { id: 16, title: "Social Sciences Comprehensive", subject: "Social Studies", description: "Democratic politics, contemporary India and economics." }
  ],
  X: [
    { id: 17, title: "Board Examination Mathematics", subject: "Mathematics", description: "Real numbers, quadratics, trigonometry, statistics & tests." },
    { id: 18, title: "Board Physics & Chemistry Special", subject: "Science", description: "Chemical reactions, electricity, magnetic effects & life processes." },
    { id: 19, title: "Board Examination English", subject: "English", description: "First Flight, Footprints without Feet and board composition." },
    { id: 20, title: "Board Social Sciences Mastery", subject: "Social Studies", description: "Nationalism, resources, power sharing and development." }
  ]
};

function extractRoute(req) {
  let urlObj;
  try {
    urlObj = new URL(req.url || "/", "http://localhost");
  } catch {
    urlObj = new URL("/", "http://localhost");
  }
  const fromQuery = String((req.query && req.query.route) || urlObj.searchParams.get("route") || "").trim();
  const raw = fromQuery || urlObj.pathname.replace(/^\/api\/?/, "");
  return { route: raw.replace(/^\/+|\/+$/g, ""), urlObj };
}

function generateServerEnrollmentId() {
  const ts = String(Date.now()).slice(-6);
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(4);
  let suffix = "";
  for (let i = 0; i < 4; i++) suffix += chars[bytes[i] % chars.length];
  return `OAV-${ts}-${suffix}`;
}

function getClientIp(req) {
  return String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "Vercel").split(",")[0].trim();
}

async function requireActiveStudent(req, res) {
  const student = await resolveSessionStudent(req);
  if (!student) {
    res.status(401).json({ error: "Please log in to continue." });
    return null;
  }
  const stLower = String(student.status || "").toLowerCase();
  if (stLower !== "active" && stLower !== "verified") {
    res.setHeader("Set-Cookie", clearStudentCookie(req));
    res.status(403).json({ error: "Your account is currently pending verification or inactive." });
    return null;
  }
  return student;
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

  try {
    // 1. Health Check
    if (route === "health" && method === "GET") {
      if (!enforceRateLimit(req, res, "portal_health", 60)) return;
      const dbConfigured = isDbConfigured();
      const adminConfigured = Boolean(getAdminToken());
      const sessionSecretConfigured = Boolean(getSessionSecret("student"));
      const adminOk = isAdminRequest(req);
      let dbReachable = null;
      let dbError = null;
      if (urlObj.searchParams.get("check") === "db") {
        if (!dbConfigured) {
          dbReachable = false;
          dbError = "Database credentials are not configured on the server.";
        } else {
          try {
            await sbSelect("students?select=enrollment_id&limit=1");
            dbReachable = true;
          } catch (e) {
            dbReachable = false;
            dbError = e.message || "Database query failed.";
          }
        }
      }
      return res.status(dbReachable === false ? 503 : 200).json({
        status: dbConfigured && dbReachable !== false ? "online" : "degraded",
        engine: "OAV Mantra Secure API",
        dbConfigured,
        adminConfigured,
        sessionSecretConfigured,
        ...(dbReachable !== null ? { dbReachable, ...(adminOk && dbError ? { dbError } : {}) } : {}),
        timestamp: new Date().toISOString()
      });
    }

    // 2. Public Aggregate Platform Stats (zero PII returned)
    if (route === "stats" && method === "GET") {
      if (!enforceRateLimit(req, res, "portal_stats", 30)) return;
      const [rows, lessonRows] = await Promise.all([
        sbSelectAll("students?select=city"),
        sbSelectAll("lessons?select=id").catch(() => null)
      ]);
      const districtSet = new Set();
      for (const r of rows) {
        const c = clean(r.city, 80);
        if (c) districtSet.add(c.split(",")[0].trim());
      }
      const payload = {
        totalStudents: rows.length,
        districtCount: districtSet.size,
        districts: Array.from(districtSet)
      };
      if (Array.isArray(lessonRows)) {
        payload.totalLessons = lessonRows.length;
      }
      return res.status(200).json(payload);
    }

    // 3. Public Active Announcements
    if (route === "announcements" && method === "GET") {
      if (!enforceRateLimit(req, res, "portal_announcements", 60)) return;
      const announcements = await sbSelect(
        "announcements?is_active=eq.true&order=created_at.desc&limit=10&select=id,title,message,type,created_at"
      );
      return res.status(200).json({ announcements });
    }

    // 4. POST /api/enroll
    if (route === "enroll" && method === "POST") {
      if (!enforceRateLimit(req, res, "enroll", 15)) return;

      const full_name = clean(body.name || body.fullName || body.full_name, 80);
      const mobile = normalizeIndianMobile(body.mobile);
      const email = clean(body.email, 120).toLowerCase();
      const student_class = normalizeGrade(body.class || body.studentClass || body.student_class || "VI");
      const school_type = clean(body.schoolType || body.school_type || "OAV", 40) || "OAV";
      const city = clean(body.city, 100);
      const school = clean(body.school, 160);

      if (!/^[A-Za-z .'-]{2,80}$/.test(full_name)) {
        return res.status(400).json({ error: "Please enter a valid student full name (letters and spaces only)." });
      }
      if (!mobile) {
        return res.status(400).json({ error: "Please enter a valid 10-digit Indian mobile number starting with 6-9." });
      }
      if (!isValidEmail(email)) {
        return res.status(400).json({ error: "Please enter a valid email address." });
      }
      if (!student_class) {
        return res.status(400).json({ error: "Please select a valid class (VI to X)." });
      }
      if (!city || city.length < 2) {
        return res.status(400).json({ error: "Please select a valid district or city." });
      }

      if (!isDbConfigured()) {
        return res.status(503).json({
          code: "DB_NOT_CONFIGURED",
          error: "Enrollment database is not configured yet. Admin: set SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables."
        });
      }

      // Multiple students (e.g., siblings) may register & log in with the same mobile or email.
      // Only reuse an unsubmitted pending_payment row if exact same name, class, and mobile submitted twice.
      const existingSameMobClass = await sbSelect(
        `students?mobile=eq.${encodeURIComponent(mobile)}&student_class=eq.${encodeURIComponent(student_class)}&status=eq.pending_payment&limit=10&select=enrollment_id,status,full_name,student_class,city`
      ).catch(() => []);

      const cleanFullLower = full_name.toLowerCase();
      const pendingMatch = existingSameMobClass.find(
        s => String(s.full_name || "").trim().toLowerCase() === cleanFullLower
      );
      if (pendingMatch) {
        await sbWriteSchemaSafe(
          `students?enrollment_id=eq.${encodeURIComponent(pendingMatch.enrollment_id)}`,
          "PATCH",
          { full_name, email, student_class, school_type, city, school: school || "General School" }
        ).catch(() => null);

        const notifyJobs = [
          sendAdminNotificationEmail({
            eventType: "student_enrollment",
            student: { enrollmentId: pendingMatch.enrollment_id, name: full_name, mobile, email, class: student_class, city, school },
            clientIp: getClientIp(req)
          }).catch(err => ({ sent: false, error: err && err.message })),
          sendStudentEnrollmentEmail({
            toEmail: email,
            studentName: full_name,
            enrollmentId: pendingMatch.enrollment_id,
            studentClass: student_class,
            mobile,
            city,
            school
          }).catch(err => ({ sent: false, error: err && err.message }))
        ];
        const smsCfg = getProviderStatus();
        if (smsCfg.fast2sms || smsCfg.twilio || smsCfg.whatsappCloud) {
          notifyJobs.push(
            sendPhoneMessage({
              phone: mobile,
              text: `OAV Mantra: Enrollment saved for ${full_name} (Class ${student_class}). Your ID is ${pendingMatch.enrollment_id}. Complete Rs 500 fee proof on oavmantra.vercel.app.`,
              student: { full_name, student_class, enrollment_id: pendingMatch.enrollment_id },
              lesson: { title: "Enrollment" }
            }).catch(() => ({ ok: false }))
          );
        }
        const settled = await Promise.race([
          Promise.allSettled(notifyJobs),
          new Promise(r => setTimeout(() => r(null), 7500))
        ]);
        const adminEmailSent = Boolean(Array.isArray(settled) && settled[0]?.value?.sent);
        const studentEmailSent = Boolean(Array.isArray(settled) && settled[1]?.value?.sent);
        const smsSent = Boolean(Array.isArray(settled) && settled[2]?.value?.ok);

        return res.status(200).json({
          success: true,
          reused: true,
          enrollmentId: pendingMatch.enrollment_id,
          updated: true,
          adminEmailSent,
          studentEmailSent,
          smsSent,
          emailSent: adminEmailSent || studentEmailSent
        });
      }

      let enrollment_id = generateServerEnrollmentId();
      let payload = {
        enrollment_id,
        full_name,
        mobile,
        email,
        student_class,
        school_type,
        city,
        school: school || "General School",
        status: "pending_payment"
      };

      let wr = await sbWriteSchemaSafe("students", "POST", payload);
      if (!wr.ok) {
        const errCode = String((wr.error && wr.error.code) || "");
        const errMsg = String((wr.error && (wr.error.message || wr.error.details || wr.error.hint)) || "");
        if (errCode === "23505" && /enrollment_id/i.test(errMsg)) {
          enrollment_id = generateServerEnrollmentId();
          payload = { ...payload, enrollment_id };
          wr = await sbWriteSchemaSafe("students", "POST", payload);
        }
      }

      if (!wr.ok) {
        const errCode = String((wr.error && wr.error.code) || "");
        const errMsg = String((wr.error && (wr.error.message || wr.error.details || wr.error.hint)) || "");
        if (wr.status === 401 || wr.status === 403 || /permission denied|row-level security/i.test(errMsg)) {
          return res.status(503).json({
            code: "DB_PERMISSION_DENIED",
            error: "Database write permission denied. Ensure SUPABASE_SERVICE_ROLE_KEY (not anon key) is set in Vercel Environment Variables."
          });
        }
        if (errCode === "23505" || /duplicate key|unique constraint/i.test(errMsg)) {
          return res.status(409).json({
            code: "LEGACY_UNIQUE_CONSTRAINT",
            error: "Database has an older unique restriction on mobile or email. Admin: run supabase/add_single_session_lock.sql in Supabase SQL Editor."
          });
        }
        return res.status(400).json({ error: errMsg || "Enrollment submission failed." });
      }

      const notifyJobs = [
        sendAdminNotificationEmail({
          eventType: "student_enrollment",
          student: { enrollmentId: enrollment_id, name: full_name, mobile, email, class: student_class, city, school },
          clientIp: getClientIp(req)
        }).catch(err => ({ sent: false, error: err && err.message })),
        sendStudentEnrollmentEmail({
          toEmail: email,
          studentName: full_name,
          enrollmentId: enrollment_id,
          studentClass: student_class,
          mobile,
          city,
          school
        }).catch(err => ({ sent: false, error: err && err.message }))
      ];
      const smsCfg = getProviderStatus();
      if (smsCfg.fast2sms || smsCfg.twilio || smsCfg.whatsappCloud) {
        notifyJobs.push(
          sendPhoneMessage({
            phone: mobile,
            text: `OAV Mantra: Enrollment saved for ${full_name} (Class ${student_class}). Your ID is ${enrollment_id}. Complete Rs 500 fee proof on oavmantra.vercel.app.`,
            student: { full_name, student_class, enrollment_id },
            lesson: { title: "Enrollment" }
          }).catch(() => ({ ok: false }))
        );
      }
      const settled = await Promise.race([
        Promise.allSettled(notifyJobs),
        new Promise(r => setTimeout(() => r(null), 7500))
      ]);
      const adminEmailSent = Boolean(Array.isArray(settled) && settled[0]?.value?.sent);
      const studentEmailSent = Boolean(Array.isArray(settled) && settled[1]?.value?.sent);
      const smsSent = Boolean(Array.isArray(settled) && settled[2]?.value?.ok);

      return res.status(201).json({
        success: true,
        enrollmentId: enrollment_id,
        adminEmailSent,
        studentEmailSent,
        smsSent,
        emailSent: adminEmailSent || studentEmailSent
      });
    }

    // 5. POST /api/payments
    if ((route === "payments" || route === "payment") && method === "POST") {
      if (!enforceRateLimit(req, res, "payments", 20)) return;

      const enrollment_id = normalizeEnrollmentId(body.enrollmentId || body.enrollment_id);
      if (!enrollment_id) {
        return res.status(400).json({ error: "A valid Enrollment ID is required." });
      }

      const stRows = await sbSelect(
        `students?enrollment_id=eq.${encodeURIComponent(enrollment_id)}&limit=1&select=enrollment_id,full_name,student_class,status`
      );
      if (!stRows.length) {
        return res.status(404).json({ error: "Enrollment ID not found. Please register your details first." });
      }
      const student = stRows[0];
      const stLower = String(student.status || "").toLowerCase();
      if (stLower === "active" || stLower === "verified") {
        return res.status(409).json({
          error: "This account is already verified and active. Duplicate payment submission is blocked for your protection."
        });
      }
      if (stLower === "payment_review" || stLower === "pending_verification") {
        return res.status(409).json({
          error: "Your payment proof is already submitted and awaiting verification."
        });
      }
      if (stLower === "suspended" || stLower === "rejected") {
        return res.status(403).json({
          error: "Payment cannot be submitted for a suspended or rejected enrollment. Contact +91 89175 31123."
        });
      }

      const rawTx = clean(body.transactionId || body.transaction_id, 80);
      const rawScreenshot = typeof body.paymentScreenshot === "string"
        ? body.paymentScreenshot
        : (typeof body.payment_screenshot === "string" ? body.payment_screenshot : "");
      const safeDriveUrl = safeDriveAssetUrl(body.driveFileUrl || "");

      const hasTx = rawTx.length >= 5;
      const hasRawImg = Boolean(rawScreenshot && rawScreenshot.startsWith("data:image/"));
      if (!hasTx && !hasRawImg && !safeDriveUrl) {
        return res.status(400).json({
          error: "Payment proof required: Please enter a Transaction / UTR ID (5+ chars) OR upload a valid payment screenshot."
        });
      }

      let validatedImg = null;
      if (hasRawImg) {
        validatedImg = validateImagePayload(rawScreenshot, 5 * 1024 * 1024);
        if (!validatedImg.valid) {
          return res.status(400).json({ error: validatedImg.error });
        }
      }

      const txnToSave = hasTx
        ? rawTx
        : `PROOF-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
      const paymentDate = clean(body.paymentDate || body.payment_date, 30) || new Date().toISOString().slice(0, 10);
      const paymentMethod = ["quickupi", "qr", "netbanking", "card"].includes(String(body.paymentMethod || body.payment_method || "quickupi").trim())
        ? String(body.paymentMethod || body.payment_method || "quickupi").trim()
        : "quickupi";

      let driveFileUrl = safeDriveUrl;
      if (!driveFileUrl && validatedImg) {
        const safeId = enrollment_id.replace(/[^A-Za-z0-9_-]/g, "_");
        const safeName = clean(student.full_name || body.studentName || "Student", 50).replace(/[^A-Za-z0-9_-]/g, "_");
        const safeTx = txnToSave.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 30);
        const driveRes = await uploadToConfiguredDrive({
          action: "upload_payment",
          folderType: "payments",
          mimeType: validatedImg.mimeType,
          fileName: `PAYMENT_PROOF_${safeId}_${safeName}_UTR_${safeTx}.${validatedImg.ext}`,
          base64Data: validatedImg.dataUrl,
          studentName: clean(student.full_name, 100),
          enrollmentId: enrollment_id,
          transactionId: txnToSave,
          studentClass: student.student_class || "VI",
          amount: 500,
          paymentDate
        });
        if (driveRes.ok) {
          driveFileUrl = driveRes.webViewLink || driveRes.fileUrl;
        }
      }

      const paymentPayload = {
        enrollment_id,
        amount: 500,
        transaction_id: txnToSave,
        payment_date: paymentDate,
        payment_method: paymentMethod,
        status: "pending_verification"
      };
      if (driveFileUrl) {
        paymentPayload.drive_file_url = driveFileUrl;
        paymentPayload.payment_screenshot = driveFileUrl;
      } else if (validatedImg) {
        if (validatedImg.dataUrl.length > 450_000) {
          return res.status(400).json({
            error: "Screenshot is too large for inline database fallback while Google Drive is unavailable. Please upload a compressed image (<320 KB) or enter your UTR / Transaction ID."
          });
        }
        paymentPayload.payment_screenshot = validatedImg.dataUrl;
      }

      const wr = await sbWriteSchemaSafe("payments", "POST", paymentPayload);
      if (!wr.ok) {
        return res.status(400).json({ error: (wr.error && wr.error.message) || "Failed to record payment proof." });
      }

      const stPatch = await sbQuery(`students?enrollment_id=eq.${encodeURIComponent(enrollment_id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "payment_review" })
      });
      if (!stPatch.ok) {
        return res.status(500).json({ error: "Payment saved, but failed to update enrollment status to payment_review." });
      }

      const payMailRes = await Promise.race([
        sendAdminNotificationEmail({
          eventType: "payment_submitted",
          student: { enrollmentId: enrollment_id, name: student.full_name, class: student.student_class },
          payment: {
            enrollmentId: enrollment_id,
            studentName: student.full_name,
            transactionId: txnToSave,
            hasScreenshot: Boolean(validatedImg || driveFileUrl),
            driveFileUrl,
            paymentDate,
            paymentMethod
          },
          clientIp: getClientIp(req)
        }).catch(err => ({ sent: false, error: err && err.message })),
        new Promise(r => setTimeout(() => r({ sent: false, timedOut: true }), 7500))
      ]);

      return res.status(200).json({
        success: true,
        message: "Payment recorded successfully.",
        driveUploaded: Boolean(driveFileUrl),
        driveFileUrl: driveFileUrl || null,
        adminEmailSent: Boolean(payMailRes && payMailRes.sent)
      });
    }

    // 6. GET /api/dashboard (Authenticated Student Only)
    if (route === "dashboard" && method === "GET") {
      const student = await requireActiveStudent(req, res);
      if (!student) return;

      const grade = normalizeGrade(student.student_class) || "VI";
      const [courses, payments] = await Promise.all([
        sbSelect(`courses?student_class=eq.${encodeURIComponent(grade)}&published=eq.true&order=id.asc&select=id,title,subject,student_class,description`).catch(() => []),
        sbSelect(`payments?enrollment_id=eq.${encodeURIComponent(student.enrollment_id)}&order=id.desc&select=id,amount,transaction_id,payment_date,payment_method,status,drive_file_url`).catch(() => [])
      ]);

      return res.status(200).json({
        student,
        courses: courses.length ? courses : (FALLBACK_COURSES[grade] || FALLBACK_COURSES.VI),
        payments
      });
    }

    // 7. GET /api/lessons (Authenticated Active Student -> Own Class Only, or Verified Admin)
    if (route === "lessons" && method === "GET") {
      const adminOk = isAdminRequest(req);
      let student = null;
      if (!adminOk) {
        student = await requireActiveStudent(req, res);
        if (!student) return;
      }

      const rawClassParam = urlObj.searchParams.get("class");
      if (rawClassParam !== null && rawClassParam.trim() !== "" && !normalizeGrade(rawClassParam)) {
        return res.status(400).json({ error: "Invalid class selected (VI to X required)." });
      }
      const requestedGrade = normalizeGrade(rawClassParam);
      const studentGrade = student ? normalizeGrade(student.student_class) : "";
      if (student && requestedGrade && studentGrade && requestedGrade !== studentGrade) {
        return res.status(403).json({
          error: `Access Denied: Your batch registration only grants access to Class ${studentGrade} lessons.`
        });
      }

      const targetGrade = (adminOk ? requestedGrade : studentGrade) || "VI";
      const lessons = await sbSelectAll(
        `lessons?student_class=eq.${encodeURIComponent(targetGrade)}&order=position.asc,id.asc&select=id,course_id,student_class,subject,title,video_url,duration_minutes,lesson_type,description,position,created_at`
      );

      let completedSet = new Set();
      if (student) {
        const progRows = await sbSelectAll(
          `lesson_progress?enrollment_id=eq.${encodeURIComponent(student.enrollment_id)}&select=lesson_id,status,completed_at`
        ).catch(() => []);
        for (const row of progRows) {
          if (row.status === "completed" || (row.status !== "viewed" && Boolean(row.completed_at))) {
            completedSet.add(Number(row.lesson_id));
          }
        }
      }

      const enriched = lessons.map(l => ({
        ...l,
        is_completed: completedSet.has(Number(l.id)) ? 1 : 0
      }));

      return res.status(200).json({ lessons: enriched, studentClass: targetGrade });
    }

    // 8. GET /api/notes (Authenticated Active Student -> Own Class Only, or Verified Admin)
    if (route === "notes" && method === "GET") {
      const adminOk = isAdminRequest(req);
      let student = null;
      if (!adminOk) {
        student = await requireActiveStudent(req, res);
        if (!student) return;
      }

      const rawClassParam = urlObj.searchParams.get("class");
      if (rawClassParam !== null && rawClassParam.trim() !== "" && !normalizeGrade(rawClassParam)) {
        return res.status(400).json({ error: "Invalid class selected (VI to X required)." });
      }
      const requestedGrade = normalizeGrade(rawClassParam);
      const studentGrade = student ? normalizeGrade(student.student_class) : "";
      if (student && requestedGrade && studentGrade && requestedGrade !== studentGrade) {
        return res.status(403).json({
          error: `Access Denied: Your batch registration only grants access to Class ${studentGrade} study notes.`
        });
      }

      const targetGrade = (adminOk ? requestedGrade : studentGrade) || "VI";
      const notes = await sbSelectAll(
        `study_notes?student_class=eq.${encodeURIComponent(targetGrade)}&order=id.desc&select=id,student_class,subject,title,file_url,content,created_at`
      );
      return res.status(200).json({ notes, studentClass: targetGrade });
    }

    // 9. GET / POST /api/progress (Authenticated Active Student Only)
    if (route === "progress") {
      const student = await requireActiveStudent(req, res);
      if (!student) return;
      const grade = normalizeGrade(student.student_class) || "VI";

      if (method === "GET") {
        const [classLessons, lpRows, quizRows] = await Promise.all([
          sbSelectAll(`lessons?student_class=eq.${encodeURIComponent(grade)}&select=id`),
          sbSelectAll(`lesson_progress?enrollment_id=eq.${encodeURIComponent(student.enrollment_id)}&select=lesson_id,status,completed_at`).catch(() => []),
          sbSelectAll(`quiz_results?enrollment_id=eq.${encodeURIComponent(student.enrollment_id)}&order=id.desc&select=id,subject,score,total,created_at`).catch(() => [])
        ]);

        const validLessonIds = new Set(classLessons.map(l => Number(l.id)));
        const scopedRows = lpRows.filter(r => validLessonIds.has(Number(r.lesson_id)));
        const completedIds = scopedRows
          .filter(r => r.status === "completed" || (r.status !== "viewed" && Boolean(r.completed_at)))
          .map(r => r.lesson_id);
        const viewedIds = scopedRows.map(r => r.lesson_id);
        const totalLessons = classLessons.length;
        const completedLessons = completedIds.length;

        return res.status(200).json({
          completed_lesson_ids: completedIds,
          viewed_lesson_ids: viewedIds,
          quiz_results: quizRows,
          totalLessons,
          completedLessons,
          percentage: totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0
        });
      }

      if (method === "POST") {
        const lessonId = Number(body.lessonId || body.lesson_id);
        if (!Number.isInteger(lessonId) || lessonId < 1) {
          return res.status(400).json({ error: "Invalid lesson ID provided." });
        }

        const lessonCheck = await sbSelect(`lessons?id=eq.${lessonId}&student_class=eq.${encodeURIComponent(grade)}&limit=1&select=id`);
        if (!lessonCheck.length) {
          return res.status(403).json({ error: "Lesson not found in your registered batch." });
        }

        const eEnc = encodeURIComponent(student.enrollment_id);
        const existingRows = await sbSelect(
          `lesson_progress?enrollment_id=eq.${eEnc}&lesson_id=eq.${lessonId}&limit=1&select=lesson_id,status,completed_at`
        ).catch(() => []);
        const existing = existingRows[0] || null;
        const nowIso = new Date().toISOString();

        if (body.status === "viewed") {
          if (!existing || (existing.status !== "completed" && !existing.completed_at)) {
            let wr;
            if (existing) {
              wr = await sbWriteSchemaSafe(`lesson_progress?enrollment_id=eq.${eEnc}&lesson_id=eq.${lessonId}`, "PATCH", { viewed_at: nowIso });
            } else {
              wr = await sbWriteSchemaSafe("lesson_progress", "POST", {
                enrollment_id: student.enrollment_id,
                lesson_id: lessonId,
                status: "viewed",
                viewed_at: nowIso,
                completed_at: null
              });
              if (!wr.ok && String(wr.error && wr.error.code || "") === "23505") {
                wr = await sbWriteSchemaSafe(`lesson_progress?enrollment_id=eq.${eEnc}&lesson_id=eq.${lessonId}`, "PATCH", { viewed_at: nowIso });
              }
            }
            if (!wr.ok) {
              return res.status(500).json({ error: (wr.error && wr.error.message) || "Failed to record viewed progress." });
            }
          }
        } else if (body.completed === false) {
          const delRes = await sbQuery(`lesson_progress?enrollment_id=eq.${eEnc}&lesson_id=eq.${lessonId}`, { method: "DELETE" });
          if (!delRes.ok) {
            return res.status(500).json({ error: "Failed to reset lesson progress." });
          }
        } else {
          let wr;
          if (existing) {
            wr = await sbWriteSchemaSafe(`lesson_progress?enrollment_id=eq.${eEnc}&lesson_id=eq.${lessonId}`, "PATCH", {
              status: "completed",
              viewed_at: nowIso,
              completed_at: nowIso
            });
          } else {
            wr = await sbWriteSchemaSafe("lesson_progress", "POST", {
              enrollment_id: student.enrollment_id,
              lesson_id: lessonId,
              status: "completed",
              viewed_at: nowIso,
              completed_at: nowIso
            });
            if (!wr.ok && String(wr.error && wr.error.code || "") === "23505") {
              wr = await sbWriteSchemaSafe(`lesson_progress?enrollment_id=eq.${eEnc}&lesson_id=eq.${lessonId}`, "PATCH", {
                status: "completed",
                viewed_at: nowIso,
                completed_at: nowIso
              });
            }
          }
          if (!wr.ok) {
            return res.status(500).json({ error: (wr.error && wr.error.message) || "Failed to mark lesson completed." });
          }
        }

        return res.status(200).json({
          success: true,
          status: body.status === "viewed" ? "viewed" : (body.completed === false ? "removed" : "completed")
        });
      }
    }

    // 10. POST /api/quiz (Authenticated Active Student Only)
    if (route === "quiz" && method === "POST") {
      const student = await requireActiveStudent(req, res);
      if (!student) return;

      const grade = normalizeGrade(student.student_class) || "VI";
      const subject = clean(body.subject || "Comprehensive", 60);
      const total = Math.min(100, Math.max(1, Math.trunc(Number(body.total) || 5)));
      const score = Math.min(total, Math.max(0, Math.trunc(Number(body.score) || 0)));

      const wr = await sbWriteSchemaSafe("quiz_results", "POST", {
        enrollment_id: student.enrollment_id,
        student_class: grade,
        subject,
        score,
        total
      });
      if (!wr.ok) {
        return res.status(400).json({ error: (wr.error && wr.error.message) || "Failed to save quiz score." });
      }
      return res.status(200).json({
        success: true,
        score,
        total,
        percentage: Math.round((score / total) * 100)
      });
    }

    return res.status(404).json({ error: `API endpoint not found: ${method} /api/${route}` });
  } catch (err) {
    const statusCode = Number.isInteger(err && err.status) && err.status >= 400 && err.status < 600
      ? err.status
      : 500;
    return res.status(statusCode).json({
      ...(err && err.code ? { code: err.code } : {}),
      error: (err && err.message) || "Internal server error."
    });
  }
};
