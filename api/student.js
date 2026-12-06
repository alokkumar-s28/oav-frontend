"use strict";

const { sbSelect, sbWriteSchemaSafe, assignRollNumbers } = require("./_supabase");
const { sendAdminNotificationEmail } = require("./_mailer");
const {
  applySecurityHeaders,
  enforceRateLimit,
  getSessionSecret,
  makeStudentCookie,
  clearStudentCookie,
  readStudentSessionToken,
  parseJsonBody,
  clean,
  normalizeIndianMobile,
  normalizeEnrollmentId,
  safeDriveAssetUrl,
  validateImagePayload,
  uploadToConfiguredDrive
} = require("./_security");

function extractRoute(req) {
  const urlObj = new URL(req.url, "http://localhost");
  const fromQuery = String((req.query && req.query.route) || urlObj.searchParams.get("route") || "").trim();
  const raw = fromQuery || urlObj.pathname.replace(/^\/api\/student\/?/, "");
  return raw.replace(/^\/+|\/+$/g, "");
}

function sanitizeStudent(s, rollNo = null) {
  if (!s) return null;
  return {
    id: s.id,
    enrollment_id: s.enrollment_id,
    full_name: s.full_name,
    mobile: s.mobile,
    email: s.email,
    student_class: s.student_class,
    school_type: s.school_type,
    city: s.city,
    school: s.school,
    photo: s.photo || null,
    drive_photo_url: s.drive_photo_url || null,
    parent_mobile: s.parent_mobile || null,
    parent_name: s.parent_name || null,
    status: s.status,
    roll_no: rollNo !== null ? rollNo : (s.roll_no ?? null),
    created_at: s.created_at || null
  };
}

async function resolveSessionStudent(req) {
  const token = readStudentSessionToken(req);
  if (!token) return null;

  const rows = await sbSelect(
    `students?enrollment_id=eq.${encodeURIComponent(token.enrollmentId)}&limit=1&select=*`
  );
  if (!rows.length) return null;
  const student = rows[0];
  const allIds = await sbSelect("students?order=id.asc&limit=10000&select=id,enrollment_id").catch(() => [student]);
  const withRoll = assignRollNumbers(allIds.length ? allIds : [student]).find(
    r => String(r.enrollment_id).toUpperCase() === String(student.enrollment_id).toUpperCase()
  );
  return sanitizeStudent(student, withRoll ? withRoll.roll_no : null);
}

async function handleParentContact(req, res, body) {
  const sessionStudent = await resolveSessionStudent(req);
  if (!sessionStudent) {
    return res.status(401).json({ error: "Please log in to save parent/guardian contact details." });
  }
  const stLower = String(sessionStudent.status || "").toLowerCase();
  if (stLower !== "active" && stLower !== "verified") {
    res.setHeader("Set-Cookie", clearStudentCookie(req));
    return res.status(403).json({ error: "Account verification is required before updating parent contact." });
  }

  const parentMobile = normalizeIndianMobile(body.parentMobile || body.parent_mobile);
  const parentName = clean(body.parentName || body.parent_name, 100);
  const suppliedStudentMobile = normalizeIndianMobile(body.studentMobile || body.student_mobile || body.mobile);
  const registeredMob = normalizeIndianMobile(sessionStudent.mobile);

  if (suppliedStudentMobile && registeredMob && suppliedStudentMobile !== registeredMob) {
    return res.status(403).json({ error: "Registered student mobile number verification failed." });
  }
  if (!parentMobile) {
    return res.status(400).json({ error: "Please enter a valid 10-digit Indian mobile number starting with 6-9 for Parent/Guardian." });
  }
  if (registeredMob && parentMobile === registeredMob) {
    return res.status(400).json({ error: "Parent/Guardian number must be different from your student mobile number." });
  }

  const patch = { parent_mobile: parentMobile };
  if (parentName) patch.parent_name = parentName;

  const wr = await sbWriteSchemaSafe(
    `students?enrollment_id=eq.${encodeURIComponent(sessionStudent.enrollment_id)}`,
    "PATCH",
    patch
  );
  if (!wr.ok) {
    const errMsg = String((wr.error && wr.error.message) || "");
    if (errMsg.includes("parent_mobile") || errMsg.includes("column") || errMsg.includes("No valid columns")) {
      return res.status(400).json({ error: "Database upgrade pending: Run supabase/add_parent_alerts.sql in Supabase SQL Editor first." });
    }
    return res.status(400).json({ error: errMsg || "Failed to save parent contact number." });
  }

  return res.status(200).json({
    success: true,
    parent_mobile: parentMobile,
    parent_name: parentName || null,
    message: "Parent/Guardian mobile saved successfully."
  });
}

module.exports = async function handler(req, res) {
  applySecurityHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();

  const route = extractRoute(req);
  const method = req.method;
  const body = parseJsonBody(req);
  if (body === null) {
    return res.status(400).json({ error: "Invalid JSON request body." });
  }

  try {
    // 1. POST /api/student/login
    if (route === "login" && method === "POST") {
      if (!enforceRateLimit(req, res, "student_login", 15)) return;
      if (!getSessionSecret("student")) {
        return res.status(503).json({ error: "Server session signing is not configured." });
      }

      const rawId = normalizeEnrollmentId(body.enrollmentId || body.enrollment_id);
      const cleanMob = normalizeIndianMobile(body.mobile);
      if (!rawId || !cleanMob) {
        return res.status(400).json({ error: "Please enter a valid Enrollment ID and 10-digit registered mobile number." });
      }

      const stripped = rawId.replace(/^OAV-/, "");
      const candidates = [...new Set([rawId, stripped, `OAV-${stripped}`].map(encodeURIComponent))].join(",");
      const mobileCandidates = [cleanMob, `+91${cleanMob}`, `91${cleanMob}`].map(encodeURIComponent).join(",");
      const rows = await sbSelect(
        `students?enrollment_id=in.(${candidates})&mobile=in.(${mobileCandidates})&limit=1&select=*`
      );
      if (!rows.length) {
        return res.status(401).json({ error: "Invalid Enrollment ID or Registered Mobile Number." });
      }

      const student = rows[0];
      const status = String(student.status || "").toLowerCase();

      if (status === "payment_review" || status === "pending_verification") {
        return res.status(403).json({
          code: "PAYMENT_UNDER_REVIEW",
          status,
          error: "Verification Pending: Your payment has been submitted and is currently under admin review."
        });
      }
      if (status === "pending_payment") {
        return res.status(403).json({
          code: "PAYMENT_REQUIRED",
          status,
          error: "Payment Required: Please complete your Rs. 500 registration fee and submit proof on the homepage."
        });
      }
      if (status === "rejected") {
        return res.status(403).json({
          code: "PAYMENT_REJECTED",
          status,
          error: "Payment Rejected: Your payment proof could not be verified. Contact helpline +91 89175 31123."
        });
      }
      if (status !== "active" && status !== "verified") {
        return res.status(403).json({
          code: "ACCOUNT_SUSPENDED",
          status,
          error: "Account Suspended: Portal access has been paused by the administrator. Contact +91 89175 31123."
        });
      }

      const cookieStr = makeStudentCookie(req, student.enrollment_id);
      if (!cookieStr) {
        return res.status(503).json({ error: "Could not issue secure session token." });
      }
      res.setHeader("Set-Cookie", cookieStr);

      const allIds = await sbSelect("students?order=id.asc&limit=10000&select=id,enrollment_id").catch(() => [student]);
      const withRoll = assignRollNumbers(allIds.length ? allIds : [student]).find(
        r => String(r.enrollment_id).toUpperCase() === String(student.enrollment_id).toUpperCase()
      );
      const safeStudent = sanitizeStudent(student, withRoll ? withRoll.roll_no : null);

      // Fire non-blocking login alert email
      sendAdminNotificationEmail({
        eventType: "student_login",
        student: safeStudent,
        clientIp: String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "Vercel")
      }).catch(() => {});

      return res.status(200).json({
        success: true,
        student: safeStudent,
        redirect: "dashboard.html"
      });
    }

    // 2. POST /api/student/logout
    if (route === "logout" && method === "POST") {
      res.setHeader("Set-Cookie", clearStudentCookie(req));
      return res.status(200).json({ success: true });
    }

    // 3. GET /api/student/me
    if (route === "me" && method === "GET") {
      const student = await resolveSessionStudent(req);
      if (!student) {
        return res.status(401).json({ authenticated: false, error: "Not logged in." });
      }
      const stLower = String(student.status || "").toLowerCase();
      if (stLower !== "active" && stLower !== "verified") {
        res.setHeader("Set-Cookie", clearStudentCookie(req));
        return res.status(403).json({ authenticated: false, status: stLower, error: "Account is not active." });
      }
      return res.status(200).json({ authenticated: true, student });
    }

    // 4. POST /api/student/photo
    if (route === "photo" && method === "POST") {
      if (!enforceRateLimit(req, res, "student_photo", 15)) return;
      const student = await resolveSessionStudent(req);
      if (!student) {
        return res.status(401).json({ error: "Please log in to update your ID card photo." });
      }
      const stLower = String(student.status || "").toLowerCase();
      if (stLower !== "active" && stLower !== "verified") {
        return res.status(403).json({ error: "Active enrollment required." });
      }

      const rawPhoto = typeof body.highResPhoto === "string" && body.highResPhoto.startsWith("data:")
        ? body.highResPhoto
        : (typeof body.photo === "string" ? body.photo : "");
      const safeDriveUrl = safeDriveAssetUrl(body.driveFileUrl || "");

      if (!rawPhoto && !safeDriveUrl) {
        return res.status(400).json({ error: "A valid JPEG, PNG, or WebP photo is required." });
      }

      let validatedImg = null;
      if (rawPhoto) {
        validatedImg = validateImagePayload(rawPhoto, 5 * 1024 * 1024);
        if (!validatedImg.valid) {
          return res.status(400).json({ error: validatedImg.error });
        }
      }

      let drivePhotoUrl = safeDriveUrl;
      let driveError = null;
      if (!drivePhotoUrl && validatedImg) {
        const safeId = String(student.enrollment_id).replace(/[^A-Za-z0-9_-]/g, "_");
        const safeName = clean(student.full_name, 50).replace(/[^A-Za-z0-9_-]/g, "_");
        const safeGrade = clean(student.student_class, 10).replace(/[^A-Za-z0-9_-]/g, "_");
        const driveRes = await uploadToConfiguredDrive({
          action: "upload_photo",
          folderType: "photos",
          mimeType: validatedImg.mimeType,
          fileName: `PHOTO_${safeId}_${safeName}_Class_${safeGrade}.${validatedImg.ext}`,
          base64Data: validatedImg.dataUrl,
          studentName: clean(student.full_name, 100),
          enrollmentId: student.enrollment_id,
          studentClass: student.student_class
        });
        if (driveRes.ok) {
          drivePhotoUrl = driveRes.webViewLink || driveRes.fileUrl;
        } else if (driveRes.attempted) {
          driveError = driveRes.error;
        }
      }

      const patch = {};
      if (drivePhotoUrl) {
        patch.drive_photo_url = drivePhotoUrl;
        patch.photo = drivePhotoUrl;
      } else if (validatedImg) {
        if (validatedImg.dataUrl.length > 350_000) {
          return res.status(400).json({
            error: "Photo exceeds inline database fallback size while Google Drive is unavailable. Please upload a smaller cropped photo (<250 KB)."
          });
        }
        patch.photo = validatedImg.dataUrl;
      }

      const wr = await sbWriteSchemaSafe(
        `students?enrollment_id=eq.${encodeURIComponent(student.enrollment_id)}`,
        "PATCH",
        patch
      );
      if (!wr.ok) {
        return res.status(400).json({ error: (wr.error && wr.error.message) || "Failed to save student photo." });
      }

      return res.status(200).json({
        success: true,
        photo: patch.photo,
        driveUploaded: Boolean(drivePhotoUrl),
        driveFileUrl: drivePhotoUrl || null,
        driveError
      });
    }

    // 5. POST /api/student/parent-contact
    if (route === "parent-contact" && method === "POST") {
      if (!enforceRateLimit(req, res, "parent_contact", 20)) return;
      return await handleParentContact(req, res, body);
    }

    return res.status(404).json({ error: `Unknown student route: ${route}` });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Student portal service error." });
  }
};

module.exports.resolveSessionStudent = resolveSessionStudent;
module.exports.handleParentContact = handleParentContact;
