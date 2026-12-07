"use strict";

const {
  applySecurityHeaders,
  enforceRateLimit,
  isAdminRequest,
  parseJsonBody,
  clean,
  normalizeEnrollmentId,
  normalizeGrade,
  validateImagePayload,
  getDriveConfigFromEnv,
  uploadToConfiguredDrive
} = require("./_security");
const { resolveSessionStudent } = require("./_session");

module.exports = async function handler(req, res) {
  applySecurityHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }
  if (!enforceRateLimit(req, res, "drive_upload", 20)) return;

  try {
    // Require either an authenticated admin OR an active single-session authenticated student
    const adminOk = isAdminRequest(req);
    let student = null;
    if (!adminOk) {
      const resolved = await resolveSessionStudent(req);
      const stLower = String(resolved && resolved.status || "").toLowerCase();
      if (resolved && (stLower === "active" || stLower === "verified")) {
        student = resolved;
      }
    }

    if (!adminOk && !student) {
      return res.status(401).json({ error: "Authentication required to upload files to Google Drive." });
    }

    const body = parseJsonBody(req);
    if (body === null) {
      return res.status(400).json({ error: "Invalid JSON request body." });
    }

    if (!adminOk && body.folderType === "payments") {
      return res.status(403).json({ error: "Payment proof uploads must be submitted via /api/payments." });
    }

    const driveCfg = getDriveConfigFromEnv();
    if (!driveCfg.configured) {
      return res.status(503).json({
        success: false,
        error: "Google Drive server webhook and secret key are not configured in environment variables."
      });
    }

    const rawData = typeof body.base64Data === "string" ? body.base64Data : (typeof body.photo === "string" ? body.photo : "");
    const validated = validateImagePayload(rawData, 5 * 1024 * 1024);
    if (!validated.valid) {
      return res.status(400).json({ success: false, error: validated.error });
    }

    const folderType = body.folderType === "payments" ? "payments" : "photos";
    const action = folderType === "payments" ? "upload_payment" : "upload_photo";
    const enrollmentId = student
      ? student.enrollment_id
      : (normalizeEnrollmentId(body.enrollmentId || body.enrollment_id) || "ADMIN-UPLOAD");
    const studentName = student ? clean(student.full_name, 80) : clean(body.studentName || "Admin Upload", 80);
    const studentClass = student ? normalizeGrade(student.student_class) : (normalizeGrade(body.studentClass) || "VI");

    const safeId = enrollmentId.replace(/[^A-Za-z0-9_-]/g, "_");
    const safeName = studentName.replace(/[^A-Za-z0-9_-]/g, "_");
    const defaultFileName = folderType === "payments"
      ? `PAYMENT_${safeId}_${safeName}.${validated.ext}`
      : `PHOTO_${safeId}_${safeName}_Class_${studentClass}.${validated.ext}`;

    const result = await uploadToConfiguredDrive({
      action,
      folderType,
      mimeType: validated.mimeType,
      fileName: clean(body.fileName, 100).replace(/[^A-Za-z0-9._-]/g, "_") || defaultFileName,
      base64Data: validated.dataUrl,
      studentName,
      enrollmentId,
      studentClass,
      transactionId: clean(body.transactionId, 60),
      description: clean(body.description, 250)
    });

    if (!result.ok) {
      return res.status(502).json({
        success: false,
        error: result.error || "Google Drive upload failed."
      });
    }

    return res.status(200).json({
      success: true,
      fileId: result.fileId,
      fileName: result.fileName,
      fileUrl: result.fileUrl,
      webViewLink: result.webViewLink,
      directUrl: result.directUrl,
      embedUrl: result.embedUrl
    });
  } catch (err) {
    const statusCode = Number.isInteger(err && err.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
    return res.status(statusCode).json({ success: false, error: (err && err.message) || "Google Drive upload service error." });
  }
};
