let nodemailer = null;
try {
  nodemailer = require("nodemailer");
} catch (e) {
  nodemailer = null;
}

const ADMIN_NOTIFICATION_EMAIL = process.env.ADMIN_NOTIFICATION_EMAIL || "alokkumar413q@gmail.com, oavmantra@gmail.com";
const SMTP_USER = process.env.SMTP_USER || "oavmantra@gmail.com";
const SMTP_PASS = process.env.SMTP_PASS || "gsyggklkutelrugq";
const PORTAL_BASE_URL = "https://oavmantra.vercel.app";

const transporter = nodemailer ? nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: Number(process.env.SMTP_PORT || 587),
  secure: Number(process.env.SMTP_PORT || 587) === 465,
  auth: {
    user: SMTP_USER,
    pass: SMTP_PASS
  }
}) : null;

function escHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
  }[c]));
}

function wrapEmailLayout({ badgeText, badgeColor, subtitle, title, rowsHtml, footerText }) {
  return `
    <div style="font-family: Arial, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; background: #ffffff;">
      <div style="background: linear-gradient(135deg, #1e293b, #0f172a); padding: 24px; text-align: center; color: #ffffff;">
        <h1 style="margin: 0; font-size: 22px; letter-spacing: 0.5px;">OAV MANTRA</h1>
        <p style="margin: 6px 0 0; color: #94a3b8; font-size: 13px;">${escHtml(subtitle)}</p>
      </div>
      <div style="padding: 24px;">
        <div style="display: inline-block; padding: 6px 14px; background: ${badgeColor}; color: #ffffff; border-radius: 20px; font-size: 12px; font-weight: bold; margin-bottom: 16px;">
          ${escHtml(badgeText)}
        </div>
        <h2 style="margin: 0 0 16px; color: #1e293b; font-size: 18px;">${escHtml(title)}</h2>
        ${rowsHtml}
        <div style="background: #f8fafc; border-radius: 8px; padding: 14px; font-size: 12px; color: #64748b; text-align: center; margin-top: 20px;">
          ${footerText}
        </div>
      </div>
    </div>
  `;
}

/**
 * Sends account approval or rejection updates directly to the student's email.
 */
async function sendStudentStatusEmail({ toEmail, studentName, enrollmentId, studentClass, mobile, approved, reason }) {
  if (!toEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(toEmail).trim())) {
    return { sent: false, reason: "Student email not available" };
  }

  const cleanName = escHtml(studentName || "Student");
  const cleanId = escHtml(enrollmentId || "N/A");
  const cleanClass = escHtml(studentClass || "VI");
  const loginUrl = `${PORTAL_BASE_URL}/login?enrollment=${encodeURIComponent(enrollmentId || "")}${mobile ? `&mobile=${encodeURIComponent(mobile)}` : ""}`;

  const subject = approved
    ? `[OAV Mantra] Admission Verified! Study Portal Unlocked (${enrollmentId})`
    : `[OAV Mantra] Payment Verification Update (${enrollmentId})`;

  const bodyBlock = approved
    ? `
      <p style="color:#334155; font-size:15px; line-height:1.6;">Dear <strong>${cleanName}</strong>,</p>
      <p style="color:#334155; font-size:15px; line-height:1.6;">
        Your ₹500 registration payment has been verified and your <strong>Class ${cleanClass}</strong> study portal is now active!
      </p>
      <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:10px; padding:16px; margin:16px 0; font-size:14px; line-height:1.7;">
        <strong>Enrollment ID:</strong> <code style="font-size:15px; color:#15803d;">${cleanId}</code><br>
        <strong>Registered Mobile:</strong> ${escHtml(mobile || "Registered number")}<br>
        <strong>Access Status:</strong> Active &amp; Verified
      </div>
      <div style="text-align:center; margin:22px 0;">
        <a href="${loginUrl}" style="background:#2563eb; color:#ffffff; padding:12px 26px; border-radius:8px; text-decoration:none; font-weight:bold; display:inline-block;">
          Log In to Study Room
        </a>
      </div>
    `
    : `
      <p style="color:#334155; font-size:15px; line-height:1.6;">Dear <strong>${cleanName}</strong>,</p>
      <p style="color:#334155; font-size:15px; line-height:1.6;">
        We could not verify the payment claim for Enrollment ID <strong>${cleanId}</strong>.
      </p>
      <div style="background:#fef2f2; border:1px solid #fecaca; border-radius:10px; padding:14px; margin:16px 0; color:#991b1b; font-size:14px;">
        <strong>Reason:</strong> ${escHtml(reason || "Payment transaction could not be confirmed.")}
      </div>
      <p style="color:#475569; font-size:14px;">Need help? Call or WhatsApp Helpline at <strong>+91 89175 31123</strong> or reply to <strong>oavmantra@gmail.com</strong>.</p>
    `;

  const html = wrapEmailLayout({
    badgeText: approved ? "ACCOUNT VERIFIED & ACTIVE" : "VERIFICATION REQUIRED",
    badgeColor: approved ? "#16a34a" : "#dc2626",
    subtitle: "Odisha Adarsha Vidyalaya & CBSE Learning Portal",
    title: approved ? `Welcome to Class ${studentClass || "OAV"}!` : "Payment Proof Needs Attention",
    rowsHtml: bodyBlock,
    footerText: `OAV Mantra Academic Support · <a href="${PORTAL_BASE_URL}" style="color:#2563eb;">oavmantra.vercel.app</a>`
  });

  if (!transporter) {
    return { sent: false, error: "Email transport unavailable" };
  }
  try {
    const info = await transporter.sendMail({
      from: `"OAV Mantra" <${SMTP_USER}>`,
      to: String(toEmail).trim(),
      subject,
      html
    });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.warn("[Student Email] Failed:", err.message);
    return { sent: false, error: err.message };
  }
}

module.exports = {
  ADMIN_NOTIFICATION_EMAIL,
  SMTP_USER,
  transporter,
  escHtml,
  wrapEmailLayout,
  sendStudentStatusEmail
};
