"use strict";

const nodemailer = (() => {
  try {
    return require("nodemailer");
  } catch (e) {
    return null;
  }
})();
const { stripNewlines, isValidEmail } = require("./_security");

const ADMIN_NOTIFICATION_EMAIL = String(process.env.ADMIN_NOTIFICATION_EMAIL || "oavmantra@gmail.com").trim();
const SMTP_USER = String(process.env.SMTP_USER || "").trim();
const SMTP_PASS = String(process.env.SMTP_PASS || "").trim();
const PORTAL_BASE_URL = "https://oavmantra.vercel.app";

let cachedTransporter = null;
function getTransporter() {
  if (!nodemailer || !SMTP_USER || !SMTP_PASS) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: Number(process.env.SMTP_PORT || 465),
      secure: Number(process.env.SMTP_PORT || 465) === 465,
      pool: true,
      maxConnections: 3,
      maxMessages: 50,
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 8000,
      auth: { user: SMTP_USER, pass: SMTP_PASS }
    });
  }
  return cachedTransporter;
}

const transporter = {
  async sendMail(mailOptions) {
    const t = getTransporter();
    if (!t) throw new Error("SMTP credentials are not configured.");
    try {
      return await t.sendMail(mailOptions);
    } catch (err) {
      cachedTransporter = null;
      console.error("[Mailer Error]:", err && err.message ? err.message : err);
      throw err;
    }
  }
};

function parseEmailList(raw) {
  return String(raw || "")
    .split(/[,;]+/)
    .map(s => String(s || "").replace(/[\r\n\0]/g, "").trim().toLowerCase())
    .filter(addr => addr && isValidEmail(addr));
}

function escHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function safeSubject(str) {
  return String(str ?? "").replace(/[\r\n\0]+/g, " ").trim().slice(0, 180);
}

function safeDriveLink(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  try {
    const u = new URL(s);
    if (u.protocol !== "https:") return "";
    if (u.hostname === "drive.google.com" || u.hostname.endsWith(".googleusercontent.com")) {
      return u.href;
    }
    return "";
  } catch {
    return "";
  }
}

function wrapEmailLayout({ badgeColor = "#2563eb", badgeText, headerTitle, title, subtitle, bodyHtml, rowsHtml, footerText }) {
  const heading = headerTitle || title || "Notification";
  const content = bodyHtml || rowsHtml || "";
  const footer = footerText || "OAV Mantra Classes · Odisha Adarsha Vidyalaya & CBSE E-Learning · Automated Notification";
  const badgeMarkup = badgeText
    ? `<div style="display:inline-block; background:rgba(255,255,255,0.18); padding:4px 12px; border-radius:999px; font-size:11px; font-weight:800; letter-spacing:0.8px; margin-bottom:8px;">${escHtml(badgeText)}</div><br>`
    : "";
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06);">
      <div style="background: ${badgeColor}; color: #ffffff; padding: 24px 28px; text-align: center;">
        ${badgeMarkup}
        <h2 style="margin: 0; font-size: 20px; font-weight: 800; letter-spacing: 0.3px;">OAV MANTRA CLASSES</h2>
        <p style="margin: 6px 0 0; font-size: 13px; opacity: 0.92;">${escHtml(subtitle || "Student & Administration Portal")}</p>
      </div>
      <div style="padding: 26px 28px;">
        <h3 style="margin: 0 0 16px; color: #0f172a; font-size: 18px; border-bottom: 2px solid #f1f5f9; padding-bottom: 12px;">${escHtml(heading)}</h3>
        ${content}
      </div>
      <div style="background: #f8fafc; padding: 14px 20px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0;">
        ${escHtml(footer)}
      </div>
    </div>
  `;
}

async function sendStudentEnrollmentEmail({ toEmail, studentName, enrollmentId, studentClass, mobile, city, school }) {
  const cleanTo = parseEmailList(toEmail)[0];
  if (!cleanTo || !SMTP_USER || !SMTP_PASS) {
    return { sent: false, reason: "SMTP credentials or student email missing" };
  }
  const name = escHtml(studentName || "Student");
  const eId = escHtml(enrollmentId || "Pending");
  const grade = escHtml(studentClass || "VI");
  const mob = escHtml(mobile || "");
  const dist = escHtml(city || "");
  const sch = escHtml(school || "");

  const html = wrapEmailLayout({
    badgeColor: "#2563eb",
    badgeText: "ENROLLMENT SAVED",
    headerTitle: "Welcome to OAV Mantra Classes!",
    subtitle: "Your Student Enrollment ID Has Been Generated",
    bodyHtml: `
      <p style="color:#334155; font-size:15px; line-height:1.6;">Dear <strong>${name}</strong>,</p>
      <p style="color:#334155; font-size:15px; line-height:1.6;">
        Thank you for registering with <strong>OAV Mantra Classes</strong>. Save your Enrollment ID below — you will need it along with your registered mobile number to log in once your Rs. 500 registration fee is verified.
      </p>
      <div style="background:#eff6ff; border:1px solid #bfdbfe; border-radius:10px; padding:16px 18px; margin:18px 0;">
        <div style="font-size:13px; color:#1d4ed8; font-weight:700; margin-bottom:8px;">YOUR ENROLLMENT SUMMARY</div>
        <p style="margin:4px 0; font-size:14px; color:#0f172a;"><strong>Enrollment ID:</strong> <code style="background:#dbeafe; padding:2px 8px; border-radius:4px; font-weight:800; color:#1d4ed8;">${eId}</code></p>
        <p style="margin:4px 0; font-size:14px; color:#0f172a;"><strong>Class:</strong> Class ${grade}</p>
        <p style="margin:4px 0; font-size:14px; color:#0f172a;"><strong>Registered Mobile:</strong> ${mob}</p>
        ${dist ? `<p style="margin:4px 0; font-size:14px; color:#0f172a;"><strong>District / School:</strong> ${dist}${sch ? ` (${sch})` : ""}</p>` : ""}
      </div>
      <p style="color:#475569; font-size:14px; line-height:1.6;">
        <strong>Next Step:</strong> Complete the one-time Rs. 500 UPI registration payment on the portal and submit your UTR reference or payment screenshot. If you need help, call or WhatsApp <strong>+91 89175 31123</strong>.
      </p>
      <div style="text-align:center; margin-top:22px;">
        <a href="${PORTAL_BASE_URL}/login.html?enrollment=${encodeURIComponent(enrollmentId || "")}" target="_blank" rel="noopener" style="display:inline-block; background:#2563eb; color:#ffffff; padding:12px 26px; border-radius:8px; text-decoration:none; font-weight:800; font-size:14px;">
          Open Student Login
        </a>
      </div>
    `
  });

  await transporter.sendMail({
    from: `"OAV Mantra Classes" <${SMTP_USER}>`,
    to: cleanTo,
    subject: safeSubject(`[OAV Mantra] Enrollment Saved — ID: ${enrollmentId}`),
    html
  });
  return { sent: true };
}

async function sendStudentStatusEmail({ toEmail, studentName, enrollmentId, studentClass, mobile, approved, reason }) {
  const transporter = getTransporter();
  if (!transporter || !toEmail) {
    return { sent: false, reason: "SMTP credentials or recipient email missing" };
  }

  const cleanTo = String(toEmail).replace(/[\r\n\0]/g, "").trim();
  if (!isValidEmail(cleanTo)) {
    return { sent: false, reason: "Invalid recipient email address" };
  }

  const name = escHtml(studentName || "Student");
  const eId = escHtml(enrollmentId || "N/A");
  const grade = escHtml(studentClass || "");
  const mob = escHtml(mobile || "");

  if (approved) {
    const html = wrapEmailLayout({
      badgeColor: "#059669",
      headerTitle: "Payment Verified & Admission Approved!",
      subtitle: "Your OAV Mantra Batch Account is Now Active",
      bodyHtml: `
        <p style="color:#334155; font-size:15px; line-height:1.6;">Dear <strong>${name}</strong>,</p>
        <p style="color:#334155; font-size:15px; line-height:1.6;">
          Congratulations! Your fee payment of <strong>Rs. 500</strong> has been verified by the OAV Mantra administration team. Your Class ${grade} Study Room, video classes, PDF notes, and quizzes are now unlocked.
        </p>
        <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:10px; padding:16px 18px; margin:18px 0;">
          <div style="font-size:13px; color:#166534; font-weight:700; margin-bottom:8px;">YOUR STUDENT LOGIN DETAILS</div>
          <p style="margin:4px 0; font-size:14px; color:#0f172a;"><strong>Enrollment ID:</strong> <code style="background:#dcfce7; padding:2px 8px; border-radius:4px; font-weight:800;">${eId}</code></p>
          <p style="margin:4px 0; font-size:14px; color:#0f172a;"><strong>Registered Mobile:</strong> ${mob}</p>
          <p style="margin:4px 0; font-size:14px; color:#0f172a;"><strong>Batch:</strong> Class ${grade}</p>
        </div>
        <div style="text-align:center; margin-top:24px;">
          <a href="${PORTAL_BASE_URL}/login.html" target="_blank" rel="noopener" style="display:inline-block; background:#059669; color:#ffffff; padding:13px 28px; border-radius:8px; text-decoration:none; font-weight:800; font-size:14px;">
            Log In &amp; Open Study Room
          </a>
        </div>
      `
    });
    await transporter.sendMail({
      from: `"OAV Mantra Classes" <${SMTP_USER}>`,
      to: cleanTo,
      subject: safeSubject(`[OAV Mantra] Admission Approved! Enrollment ID: ${enrollmentId}`),
      html
    });
    return { sent: true };
  }

  const safeReason = escHtml(reason || "Payment transaction reference or screenshot could not be verified.");
  const html = wrapEmailLayout({
    badgeColor: "#dc2626",
    headerTitle: "Action Required: Payment Verification Update",
    subtitle: "OAV Mantra Fee Verification Notice",
    bodyHtml: `
      <p style="color:#334155; font-size:15px; line-height:1.6;">Dear <strong>${name}</strong>,</p>
      <p style="color:#334155; font-size:15px; line-height:1.6;">
        We could not approve your recent Rs. 500 payment submission for Enrollment ID <strong>${eId}</strong>.
      </p>
      <div style="background:#fef2f2; border-left:4px solid #dc2626; padding:12px 16px; border-radius:6px; margin:16px 0; color:#991b1b; font-size:14px;">
        <strong>Reason:</strong> ${safeReason}
      </div>
      <p style="color:#334155; font-size:14px; line-height:1.6;">
        If you have already completed the UPI payment, please call or WhatsApp our helpline at <strong>+91 89175 31123</strong> with your screenshot and Enrollment ID.
      </p>
    `
  });
  await transporter.sendMail({
    from: `"OAV Mantra Classes" <${SMTP_USER}>`,
    to: cleanTo,
    subject: safeSubject(`[OAV Mantra] Action Required: Payment Verification (${enrollmentId})`),
    html
  });
  return { sent: true };
}

async function sendAdminNotificationEmail({ eventType = "admin_alert", student = {}, payment = null, clientIp = "Server" }) {
  const recipients = parseEmailList(ADMIN_NOTIFICATION_EMAIL);
  if (!SMTP_USER || !SMTP_PASS || recipients.length === 0) {
    return { sent: false, reason: "SMTP credentials or admin notification email invalid" };
  }

  const name = escHtml(student?.name || student?.fullName || student?.full_name || payment?.studentName || "New Student");
  const enrollmentId = escHtml(student?.enrollmentId || student?.enrollment_id || payment?.enrollmentId || payment?.enrollment_id || "Pending");
  const rawId = stripNewlines(student?.enrollmentId || student?.enrollment_id || payment?.enrollmentId || payment?.enrollment_id || "Pending");
  const rawName = stripNewlines(student?.name || student?.fullName || student?.full_name || payment?.studentName || "New Student");
  const mobile = escHtml(student?.mobile || "N/A");
  const email = escHtml(student?.email || "N/A");
  const studentClass = escHtml(student?.class || student?.studentClass || student?.student_class || "N/A");
  const city = escHtml(student?.city || "N/A");
  const school = escHtml(student?.school || "N/A");
  const safeIp = escHtml(clientIp);
  const nowIst = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

  let badgeColor = "#2563eb";
  let headerTitle = "New Student Enrollment Submitted";
  let subject = safeSubject(`[OAV Mantra] Enrollment Alert: ${rawName} (${rawId})`);
  let rowsHtml = "";

  if (eventType === "payment_submitted" && payment) {
    const hasScreenshot = Boolean(payment.hasScreenshot || payment.paymentScreenshot || payment.driveFileUrl);
    const txVal = stripNewlines(payment.transactionId || payment.transaction_id || "N/A");
    const safeDrive = safeDriveLink(payment.driveFileUrl || "");
    badgeColor = "#f59e0b";
    headerTitle = "Student Submitted Rs. 500 Payment Claim";
    subject = safeSubject(`[OAV Mantra] Payment Claim: ${rawName} (${rawId}) - ${txVal}`);
    rowsHtml = `
      <tr><td style="padding:8px 0; color:#64748b; width:150px;">Student Name:</td><td style="padding:8px 0; font-weight:700;">${name}</td></tr>
      <tr><td style="padding:8px 0; color:#64748b;">Enrollment ID:</td><td style="padding:8px 0; font-family:monospace; color:#2563eb; font-weight:700;">${enrollmentId}</td></tr>
      <tr><td style="padding:8px 0; color:#64748b;">UTR / Txn ID:</td><td style="padding:8px 0; font-family:monospace; font-weight:700; color:#b45309;">${escHtml(txVal)}</td></tr>
      <tr><td style="padding:8px 0; color:#64748b;">Proof:</td><td style="padding:8px 0;">${hasScreenshot ? (safeDrive ? `<a href="${escHtml(safeDrive)}" target="_blank" rel="noopener" style="color:#2563eb;">Open Google Drive Proof</a>` : "Screenshot uploaded (Review in Admin Panel)") : "UTR Reference Only"}</td></tr>
      <tr><td style="padding:8px 0; color:#64748b;">Method:</td><td style="padding:8px 0;">${escHtml(String(payment.paymentMethod || payment.payment_method || "UPI").toUpperCase())}</td></tr>
      <tr><td style="padding:8px 0; color:#64748b;">Date:</td><td style="padding:8px 0;">${escHtml(payment.paymentDate || payment.payment_date || nowIst)}</td></tr>
    `;
  } else if (eventType === "student_login") {
    badgeColor = "#10b981";
    headerTitle = "Student Logged Into Portal";
    subject = safeSubject(`[OAV Mantra] Login Alert: ${rawName} (${rawId})`);
    rowsHtml = `
      <tr><td style="padding:8px 0; color:#64748b; width:150px;">Student Name:</td><td style="padding:8px 0; font-weight:700;">${name}</td></tr>
      <tr><td style="padding:8px 0; color:#64748b;">Enrollment ID:</td><td style="padding:8px 0; font-family:monospace; color:#2563eb; font-weight:700;">${enrollmentId}</td></tr>
      <tr><td style="padding:8px 0; color:#64748b;">Mobile:</td><td style="padding:8px 0;">${mobile}</td></tr>
      <tr><td style="padding:8px 0; color:#64748b;">Class:</td><td style="padding:8px 0;">Class ${studentClass}</td></tr>
    `;
  } else {
    rowsHtml = `
      <tr><td style="padding:8px 0; color:#64748b; width:150px;">Student Name:</td><td style="padding:8px 0; font-weight:700;">${name}</td></tr>
      <tr><td style="padding:8px 0; color:#64748b;">Enrollment ID:</td><td style="padding:8px 0; font-family:monospace; color:#2563eb; font-weight:700;">${enrollmentId}</td></tr>
      <tr><td style="padding:8px 0; color:#64748b;">Mobile:</td><td style="padding:8px 0; font-weight:700;">${mobile}</td></tr>
      <tr><td style="padding:8px 0; color:#64748b;">Email:</td><td style="padding:8px 0;">${email}</td></tr>
      <tr><td style="padding:8px 0; color:#64748b;">Class:</td><td style="padding:8px 0;">Class ${studentClass}</td></tr>
      <tr><td style="padding:8px 0; color:#64748b;">City / School:</td><td style="padding:8px 0;">${city} (${school})</td></tr>
    `;
  }

  const bodyHtml = `
    <table style="width:100%; border-collapse:collapse; font-size:14px;">
      ${rowsHtml}
      <tr><td style="padding:8px 0; color:#64748b;">Time (IST):</td><td style="padding:8px 0; color:#475569;">${escHtml(nowIst)}</td></tr>
      <tr><td style="padding:8px 0; color:#64748b;">Source IP:</td><td style="padding:8px 0; color:#64748b; font-size:12px;">${safeIp}</td></tr>
    </table>
    <div style="text-align:center; margin-top:22px;">
      <a href="${PORTAL_BASE_URL}/admin.html" target="_blank" rel="noopener" style="display:inline-block; background:#0f172a; color:#ffffff; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:700; font-size:14px;">
        Open Admin Dashboard
      </a>
    </div>
  `;

  await transporter.sendMail({
    from: `"OAV Mantra Portal" <${SMTP_USER}>`,
    to: recipients.join(", "),
    subject,
    html: wrapEmailLayout({
      badgeColor,
      headerTitle,
      subtitle: "Live Portal Administration Notification",
      bodyHtml
    })
  });
  return { sent: true };
}

module.exports = {
  ADMIN_NOTIFICATION_EMAIL,
  SMTP_USER,
  SMTP_PASS,
  transporter,
  getTransporter,
  escHtml,
    wrapEmailLayout,
  parseEmailList,
  sendStudentEnrollmentEmail,
  sendStudentStatusEmail,
  sendAdminNotificationEmail
};
