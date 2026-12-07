"use strict";

const {
  applySecurityHeaders,
  enforceRateLimit,
  isAdminRequest,
  parseJsonBody,
  clean
} = require("./_security");
const { resolveSessionStudent } = require("./_session");
const { sendAdminNotificationEmail, SMTP_USER } = require("./_mailer");

module.exports = async function handler(req, res) {
  applySecurityHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }
  if (!enforceRateLimit(req, res, "notify_admin", 10)) return;

  // Prevent anonymous open SMTP relay / email flooding:
  // Server-side enroll, payment, and login handlers trigger notifications automatically.
  // Direct /api/notify-admin calls require an authenticated admin or verified single-session student.
  const adminOk = isAdminRequest(req);
  const studentSession = adminOk ? null : await resolveSessionStudent(req);
  if (!adminOk && !studentSession) {
    return res.status(401).json({
      error: "Direct admin alerts require an authenticated session. Portal notifications are sent automatically on submission."
    });
  }

  const body = parseJsonBody(req);
  if (body === null) {
    return res.status(400).json({ error: "Invalid JSON request body." });
  }
  if (!body || (!body.student && !body.payment)) {
    return res.status(400).json({ error: "Missing student or payment payload." });
  }

  if (!SMTP_USER || !process.env.SMTP_PASS) {
    return res.status(200).json({
      success: true,
      emailSent: false,
      message: "Email transport not configured."
    });
  }

  try {
    const mailRes = await sendAdminNotificationEmail({
      eventType: clean(body.event || "admin_alert", 40),
      student: body.student || {},
      payment: body.payment || null,
      clientIp: String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "Vercel").split(",")[0].trim()
    });
    return res.status(200).json({ success: true, emailSent: Boolean(mailRes && mailRes.sent) });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to send admin notification." });
  }
};
