const {
  ADMIN_NOTIFICATION_EMAIL,
  SMTP_USER,
  transporter,
  escHtml,
  wrapEmailLayout
} = require("./_mailer");

const DEFAULT_DRIVE_WEBHOOK = "https://script.google.com/macros/s/AKfycbyi9sbhUiJSupYRo-KfXC5XDOwbO3Jt9rEQ2baq53K6c5wtYoDwCPs8OpXmJ88gwTuVKQ/exec";

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const event = body.event || "alert";
    const student = body.student || {};
    const payment = body.payment || {};
    const nowIst = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " (IST)";

    let driveFileUrl = payment.driveFileUrl || student.drivePhotoUrl || null;
    const driveWebhookUrl = process.env.GOOGLE_DRIVE_WEBHOOK_URL || DEFAULT_DRIVE_WEBHOOK;
    if (driveWebhookUrl && !driveFileUrl) {
      try {
        const screenshotData = payment.paymentScreenshot || payment.screenshot;
        const photoData = student.photo || student.highResPhoto;
        const secretKey = process.env.OAV_DRIVE_SECRET_KEY || "oav_mantra_vault_secure_2026_9971";
        if (screenshotData && typeof screenshotData === "string" && screenshotData.startsWith("data:image/")) {
          const driveRes = await fetch(driveWebhookUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              secretKey,
              action: "upload_payment",
              folderType: "payments",
              base64Data: screenshotData,
              studentName: payment.studentName || student.name || "Student",
              enrollmentId: payment.enrollmentId || student.enrollmentId || "N/A",
              transactionId: payment.transactionId || "PROOF",
              studentClass: student.class || student.student_class || "VI",
              amount: 500,
              paymentDate: payment.paymentDate || new Date().toISOString().slice(0, 10)
            })
          });
          const driveJson = await driveRes.json().catch(() => ({}));
          if (driveJson && (driveJson.webViewLink || driveJson.fileUrl)) {
            driveFileUrl = driveJson.webViewLink || driveJson.fileUrl;
            payment.driveFileUrl = driveFileUrl;
          }
        } else if (photoData && typeof photoData === "string" && photoData.startsWith("data:image/")) {
          const driveRes = await fetch(driveWebhookUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              secretKey,
              action: "upload_photo",
              folderType: "photos",
              base64Data: photoData,
              studentName: student.name || "Student",
              enrollmentId: student.enrollmentId || "N/A",
              studentClass: student.class || student.student_class || "VI"
            })
          });
          const driveJson = await driveRes.json().catch(() => ({}));
          if (driveJson && (driveJson.webViewLink || driveJson.fileUrl)) {
            driveFileUrl = driveJson.webViewLink || driveJson.fileUrl;
            student.drivePhotoUrl = driveFileUrl;
          }
        }
      } catch (driveErr) {
        console.warn("[Vercel Google Drive Webhook] Upload error:", driveErr.message);
      }
    }

    let subject = "";
    let badgeText = "";
    let badgeColor = "#2563eb";
    let title = "";
    let tableRows = "";

    const row = (label, valHtml) => `
      <tr style="border-bottom: 1px solid #f1f5f9;">
        <td style="padding: 10px 0; color: #64748b; width: 150px;">${label}:</td>
        <td style="padding: 10px 0; color: #0f172a;">${valHtml}</td>
      </tr>`;

    if (event === "payment") {
      const hasScreenshot = Boolean(payment.hasScreenshot || payment.paymentScreenshot || payment.has_screenshot);
      const hasTx = payment.transactionId && payment.transactionId !== "N/A" && !String(payment.transactionId).includes("Screenshot");
      const proofSummary = hasScreenshot ? (hasTx ? `UTR: ${payment.transactionId} + Screenshot` : "Screenshot Attached") : `UTR: ${payment.transactionId || "N/A"}`;
      const sName = escHtml(payment.studentName || student.name || "N/A");
      const eId = escHtml(payment.enrollmentId || student.enrollmentId || "N/A");
      const proofUrl = payment.driveFileUrl && String(payment.driveFileUrl).startsWith("https://") ? escHtml(payment.driveFileUrl) : "";

      badgeText = "PAYMENT CLAIM SUBMITTED (₹500)";
      badgeColor = "#f59e0b";
      title = "Student Submitted ₹500 Payment Claim";
      subject = `[OAV Mantra] Payment Claim: ${payment.studentName || student.name || "Student"} (${payment.enrollmentId || student.enrollmentId || "N/A"}) - ${proofSummary}`;
      tableRows =
        row("Student Name", `<strong>${sName}</strong>`) +
        row("Enrollment ID", `<strong style="color:#2563eb; font-family:monospace; font-size:15px;">${eId}</strong>`) +
        row("Transaction / UTR", `<span style="color:#b45309; font-weight:bold; font-family:monospace; background:#fef3c7; padding:4px 8px; border-radius:6px;">${escHtml(payment.transactionId || (hasScreenshot ? "Not provided (Screenshot attached)" : "N/A"))}</span>`) +
        row("Payment Proof", hasScreenshot ? (proofUrl ? `<span style="color:#059669; font-weight:bold;">Screenshot Saved (<a href="${proofUrl}" target="_blank" rel="noopener">Open in Drive</a>)</span>` : `<span style="color:#059669; font-weight:bold;">Payment Screenshot Uploaded</span>`) : "UTR Reference Number") +
        row("Amount", `<strong style="color:#16a34a;">₹500.00</strong>`) +
        row("Payment Method", escHtml(String(payment.paymentMethod || "UPI").toUpperCase())) +
        row("Payment Date", escHtml(payment.paymentDate || nowIst)) +
        row("Action Required", `<strong style="color:#dc2626;">Verify proof in Admin Panel and approve account.</strong>`);
    } else if (event === "login") {
      const sName = escHtml(student.name || student.full_name || "N/A");
      const eId = escHtml(student.enrollmentId || student.enrollment_id || "N/A");
      badgeText = "STUDENT DASHBOARD LOGIN";
      badgeColor = "#10b981";
      title = "Student Logged Into Study Room";
      subject = `[OAV Mantra] Student Login: ${student.name || student.full_name || "Student"} (${student.enrollmentId || student.enrollment_id || "N/A"})`;
      tableRows =
        row("Student Name", `<strong>${sName}</strong>`) +
        row("Enrollment ID", `<strong style="color:#2563eb; font-family:monospace;">${eId}</strong>`) +
        row("Mobile", escHtml(student.mobile || "N/A")) +
        row("Class", `<strong>Class ${escHtml(student.class || student.student_class || "N/A")}</strong>`) +
        row("City / District", escHtml(student.city || "N/A")) +
        row("Login Time", escHtml(nowIst));
    } else {
      const sName = escHtml(student.name || "N/A");
      const eId = escHtml(student.enrollmentId || "N/A");
      badgeText = "NEW STUDENT ENROLLMENT";
      badgeColor = "#2563eb";
      title = "A New Student Has Enrolled!";
      subject = `[OAV Mantra] New Enrollment: ${student.name || "Student"} (${student.enrollmentId || "N/A"}) - Class ${student.class || "N/A"}`;
      tableRows =
        row("Student Name", `<strong>${sName}</strong>`) +
        row("Enrollment ID", `<strong style="color:#2563eb; font-family:monospace;">${eId}</strong>`) +
        row("Mobile", escHtml(student.mobile || "N/A")) +
        row("Email", escHtml(student.email || "N/A")) +
        row("Class", `<strong>Class ${escHtml(student.class || "N/A")}</strong>`) +
        row("School Board", escHtml(student.schoolType || "N/A")) +
        row("City / District", escHtml(student.city || "N/A")) +
        row("School Name", escHtml(student.school || "N/A")) +
        row("Registered At", escHtml(nowIst));
    }

    const html = wrapEmailLayout({
      badgeText,
      badgeColor,
      subtitle: "Real-time Automated Admin Alert",
      title,
      rowsHtml: `<table style="width: 100%; border-collapse: collapse; font-size: 14px;">${tableRows}</table>`,
      footerText: `Sent automatically to <strong>${escHtml(ADMIN_NOTIFICATION_EMAIL)}</strong>`
    });

    if (!transporter) {
      return res.status(503).json({ success: false, error: "SMTP email transport unavailable." });
    }

    const info = await transporter.sendMail({
      from: `"OAV Mantra Alerts" <${SMTP_USER}>`,
      to: ADMIN_NOTIFICATION_EMAIL,
      subject,
      html
    });

    return res.status(200).json({ success: true, messageId: info.messageId });
  } catch (err) {
    console.error("[Vercel Serverless Email] Error:", err);
    return res.status(500).json({ error: err.message });
  }
};
