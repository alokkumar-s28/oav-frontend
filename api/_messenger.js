const { sbQuery, sbSelectAll, sbWriteSchemaSafe } = require("./_supabase");
const { transporter, SMTP_USER, escHtml, wrapEmailLayout } = require("./_mailer");
const { normalizeIndianMobile, isValidEmail } = require("./_security");

function getProviderStatus() {
  const fast2sms = Boolean(process.env.FAST2SMS_API_KEY);
  const twilio = Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && (process.env.TWILIO_FROM_NUMBER || process.env.TWILIO_WHATSAPP_FROM));
  const whatsappCloud = Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
  const smtpBackup = Boolean(transporter && SMTP_USER && process.env.SMTP_PASS);
  const activeChannels = [];
  if (fast2sms) activeChannels.push("Fast2SMS");
  if (twilio) activeChannels.push("Twilio");
  if (whatsappCloud) activeChannels.push("WhatsApp Cloud API");
  if (smtpBackup) activeChannels.push("Email Fallback");
  return { fast2sms, twilio, whatsappCloud, smtpBackup, activeChannels };
}

async function fetchWithTimeout(url, options, timeoutMs = 10_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaFast2Sms(phone10, text) {
  const apiKey = process.env.FAST2SMS_API_KEY;
  if (!apiKey) return { attempted: false };
  try {
    const res = await fetchWithTimeout("https://www.fast2sms.com/dev/bulkV2", {
      method: "POST",
      headers: {
        "authorization": apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        route: process.env.FAST2SMS_ROUTE || "q",
        message: text,
        language: "english",
        flash: 0,
        numbers: phone10
      })
    });
    const data = await res.json().catch(() => ({}));
    return {
      attempted: true,
      channel: "fast2sms",
      ok: Boolean(res.ok && data.return !== false),
      detail: data.message ? String(data.message) : `HTTP ${res.status}`
    };
  } catch (err) {
    return { attempted: true, channel: "fast2sms", ok: false, detail: err.message };
  }
}

async function sendTwilioSingle(sid, authHeader, to, from, channel, text) {
  try {
    const params = new URLSearchParams({ To: to, From: from, Body: text });
    const res = await fetchWithTimeout(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: "POST",
      headers: {
        "Authorization": authHeader,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: params.toString()
    });
    const data = await res.json().catch(() => ({}));
    return {
      attempted: true,
      channel,
      ok: Boolean(res.ok && !data.error_code),
      detail: data.sid || data.message || `HTTP ${res.status}`
    };
  } catch (err) {
    return { attempted: true, channel, ok: false, detail: err.message };
  }
}

async function sendViaTwilio(phone10, text) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const auth = process.env.TWILIO_AUTH_TOKEN;
  const smsFrom = process.env.TWILIO_FROM_NUMBER;
  const waFrom = process.env.TWILIO_WHATSAPP_FROM;
  if (!sid || !auth || (!smsFrom && !waFrom)) return [];

  const authHeader = "Basic " + Buffer.from(`${sid}:${auth}`).toString("base64");
  const jobs = [];
  if (smsFrom) {
    jobs.push(sendTwilioSingle(sid, authHeader, `+91${phone10}`, smsFrom, "twilio_sms", text));
  }
  if (waFrom) {
    const formattedWaFrom = waFrom.startsWith("whatsapp:") ? waFrom : `whatsapp:${waFrom}`;
    jobs.push(sendTwilioSingle(sid, authHeader, `whatsapp:+91${phone10}`, formattedWaFrom, "twilio_whatsapp", text));
  }
  return await Promise.all(jobs);
}

async function sendViaWhatsAppCloud(phone10, text, student, lesson) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) return { attempted: false };

  const templateName = process.env.WHATSAPP_TEMPLATE_NAME || "";
  const payload = templateName
    ? {
      messaging_product: "whatsapp",
      to: `91${phone10}`,
      type: "template",
      template: {
        name: templateName,
        language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "en" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: String(student.full_name || "Student").slice(0, 60) },
              { type: "text", text: `Class ${student.student_class || ""} - ${lesson.title || "Class"}`.slice(0, 80) }
            ]
          }
        ]
      }
    }
    : {
      messaging_product: "whatsapp",
      to: `91${phone10}`,
      type: "text",
      text: { preview_url: false, body: text }
    };

  try {
    const res = await fetchWithTimeout(`https://graph.facebook.com/v19.0/${encodeURIComponent(phoneId)}/messages`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    return {
      attempted: true,
      channel: "whatsapp_cloud",
      ok: Boolean(res.ok && data.messages && data.messages.length),
      detail: data.error ? data.error.message : `HTTP ${res.status}`
    };
  } catch (err) {
    return { attempted: true, channel: "whatsapp_cloud", ok: false, detail: err.message };
  }
}

async function sendPhoneMessage({ phone, text, student, lesson }) {
  const phone10 = normalizeIndianMobile(phone);
  if (!phone10) return { phone: "", attemptedAny: false, ok: false, results: [], detail: "Invalid phone" };

  const [fastRes, twilioRes, waRes] = await Promise.all([
    sendViaFast2Sms(phone10, text),
    sendViaTwilio(phone10, text),
    sendViaWhatsAppCloud(phone10, text, student, lesson)
  ]);

  const results = [];
  if (fastRes && fastRes.attempted) results.push(fastRes);
  if (Array.isArray(twilioRes)) {
    for (const r of twilioRes) if (r && r.attempted) results.push(r);
  }
  if (waRes && waRes.attempted) results.push(waRes);

  return {
    phone: phone10,
    attemptedAny: results.length > 0,
    ok: results.some(r => r.ok),
    results
  };
}

async function sendEmailBackupAlert({ student, lesson, alertType, parentMobile }) {
  if (!SMTP_USER || !process.env.SMTP_PASS || !isValidEmail(student.email)) {
    return { sent: false, reason: "Email transport or student email unavailable" };
  }
  const statusLabel = alertType === "not_viewed" ? "Not Opened Yet" : "Started But Not Completed";
  const subject = `[OAV Mantra Alert] Class ${student.student_class} Lesson Pending: ${String(lesson.title || "").replace(/[\r\n\0]+/g, " ")}`;
  const html = wrapEmailLayout({
    badgeText: alertType === "not_viewed" ? "MISSED CLASS REMINDER" : "INCOMPLETE LESSON REMINDER",
    badgeColor: "#dc2626",
    subtitle: "OAV Mantra Academic Attendance & Parent Notification",
    title: `${student.full_name} has a pending class`,
    rowsHtml: `
      <p style="color:#334155; font-size:14px; line-height:1.6;">
        Dear <strong>${escHtml(student.full_name)}</strong>${parentMobile ? ` &amp; Guardian (${escHtml(student.parent_name || "Parent")})` : ""},<br>
        The following Class <strong>${escHtml(student.student_class)}</strong> lesson has not been completed within 24 hours of publishing:
      </p>
      <div style="background:#fff7ed; border:1px solid #fed7aa; border-radius:10px; padding:14px; margin:14px 0; font-size:14px;">
        <div><strong>Subject:</strong> ${escHtml(lesson.subject || "General")}</div>
        <div><strong>Lesson:</strong> ${escHtml(lesson.title)}</div>
        <div><strong>Status:</strong> <span style="color:#c2410c; font-weight:700;">${statusLabel}</span></div>
        <div><strong>Student Phone:</strong> ${escHtml(student.mobile)}</div>
        ${parentMobile ? `<div><strong>Parent Phone:</strong> ${escHtml(parentMobile)}</div>` : ""}
      </div>
      <div style="text-align:center; margin-top:16px;">
        <a href="https://oavmantra.vercel.app/login" style="display:inline-block; background:#2563eb; color:#fff; padding:11px 22px; border-radius:8px; text-decoration:none; font-weight:700;">
          Open Class &amp; Complete Now
        </a>
      </div>
    `,
    footerText: "Automated OAV Mantra Class Completion Reminder"
  });

  try {
    await transporter.sendMail({
      from: `"OAV Mantra Attendance" <${SMTP_USER}>`,
      to: String(student.email).replace(/[\r\n\0]+/g, "").trim(),
      subject,
      html
    });
    return { sent: true };
  } catch (err) {
    return { sent: false, error: err.message };
  }
}

/**
 * Dispatches an automated SMS/WhatsApp alert (plus Email backup) to both student and parent numbers.
 */
async function dispatchStudentAndParentAlert({ student, lesson, alertType }) {
  const studentMobile = normalizeIndianMobile(student.mobile);
  const parentMobile = normalizeIndianMobile(student.parent_mobile);
  const actionWord = alertType === "not_viewed" ? "not opened/watched" : "not completed";
  const text = `OAV Mantra Alert: ${student.full_name} (Class ${student.student_class}, ID: ${student.enrollment_id}) has ${actionWord} the lesson "${lesson.title}" (${lesson.subject || "Class " + student.student_class}). Please open oavmantra.vercel.app and complete it today.`;

  const [studentRes, parentRes, emailRes] = await Promise.all([
    sendPhoneMessage({ phone: studentMobile, text, student, lesson }),
    sendPhoneMessage({ phone: parentMobile, text, student, lesson }),
    sendEmailBackupAlert({ student, lesson, alertType, parentMobile })
  ]);

  const anyGatewayConfigured = studentRes.attemptedAny || parentRes.attemptedAny;
  const studentTargetOk = !studentMobile || studentRes.ok;
  const parentTargetOk = !parentMobile || parentRes.ok;
  const allTargetsDelivered = Boolean((studentMobile || parentMobile) && studentTargetOk && parentTargetOk);
  const partialDelivered = Boolean(studentRes.ok || parentRes.ok);

  let deliveryStatus = "queued_unconfigured";
  if (anyGatewayConfigured) {
    deliveryStatus = allTargetsDelivered ? "sent" : (partialDelivered ? "partial" : (emailRes.sent ? "email_fallback" : "failed"));
  } else if (emailRes.sent) {
    deliveryStatus = "email_fallback";
  }

  const channelsUsed = [];
  if (studentRes.ok || parentRes.ok) {
    const ch = [...studentRes.results, ...parentRes.results].filter(r => r.ok).map(r => r.channel);
    channelsUsed.push(...new Set(ch));
  }
  if (emailRes.sent) channelsUsed.push("email");

  const summary = JSON.stringify({
    student: { phone: studentMobile, ok: studentRes.ok, results: studentRes.results },
    parent: { phone: parentMobile, ok: parentRes.ok, results: parentRes.results },
    emailFallback: emailRes
  }).slice(0, 800);

  return {
    studentMobile,
    parentMobile,
    channel: channelsUsed.join("+") || "none",
    deliveryStatus,
    summary
  };
}

/**
 * Finds overdue unviewed or incomplete classes (default 24h after lesson publish)
 * for active students who have a verified parent number, avoiding duplicate alerts.
 */
async function runIncompleteClassCheck({ dryRun = false, minAgeHours = 24 } = {}) {
  const [students, lessons, progressRows, logRes] = await Promise.all([
    sbSelectAll("students?status=in.(active,verified)&select=*"),
    sbSelectAll("lessons?order=id.desc&select=*"),
    sbSelectAll("lesson_progress?select=*"),
    sbQuery("class_alert_logs?order=id.desc&limit=100&select=*")
  ]);

  const existingLogs = logRes.ok ? ((await logRes.json().catch(() => [])) || []) : [];
  const logsTableReady = logRes.ok;
  if (!dryRun && !logsTableReady) {
    throw new Error("Live alert dispatch aborted: class_alert_logs table is missing. Run supabase/add_parent_alerts.sql first to prevent duplicate notifications.");
  }
  const dedupLogs = logsTableReady
    ? await sbSelectAll("class_alert_logs?order=id.desc&select=enrollment_id,lesson_id,alert_type,delivery_status").catch(() => existingLogs)
    : [];
  const hasParentColumn = students.length === 0 || Object.prototype.hasOwnProperty.call(students[0], "parent_mobile");

  // Map progress keyed by `${enrollment_id}:${lesson_id}`
  const progressMap = new Map();
  for (const row of progressRows) {
    const key = `${String(row.enrollment_id).trim().toUpperCase()}:${row.lesson_id}`;
    progressMap.set(key, row);
  }

  // Deduplication set over delivered alerts: `${enrollment_id}:${lesson_id}:${alert_type}`
  const sentSet = new Set();
  for (const log of dedupLogs) {
    const st = String(log.delivery_status || "").toLowerCase();
    if (st === "failed" || st === "queued_unconfigured") continue;
    const key = `${String(log.enrollment_id).trim().toUpperCase()}:${log.lesson_id}:${log.alert_type}`;
    sentSet.add(key);
  }

  const nowMs = Date.now();
  const cutoffMs = nowMs - (Math.max(0, Number(minAgeHours) || 0) * 60 * 60 * 1000);

  const overdueLessons = lessons.filter(l => {
    if (String(l.lesson_type || "").toLowerCase() === "live") return false;
    if (!l.created_at) return true;
    const t = new Date(l.created_at).getTime();
    return Number.isFinite(t) ? t <= cutoffMs : true;
  });

  const pendingItems = [];
  const sentRecords = [];
  let skippedAlreadyAlerted = 0;

  for (const student of students) {
    const parentMob = normalizeIndianMobile(student.parent_mobile);
    const studentMob = normalizeIndianMobile(student.mobile);
    const grade = String(student.student_class || "VI").trim().toUpperCase();
    const classLessons = overdueLessons.filter(l => String(l.student_class || "").trim().toUpperCase() === grade);

    for (const lesson of classLessons) {
      const eKey = String(student.enrollment_id || "").trim().toUpperCase();
      const prog = progressMap.get(`${eKey}:${lesson.id}`);
      const isCompleted = Boolean(prog && (prog.status === "completed" || (prog.status !== "viewed" && prog.completed_at)));
      if (isCompleted) continue;

      const alertType = prog && (prog.status === "viewed" || prog.viewed_at) ? "incomplete" : "not_viewed";
      const dedupeKey = `${eKey}:${lesson.id}:${alertType}`;
      const alreadySent = sentSet.has(dedupeKey);
      if (alreadySent) {
        skippedAlreadyAlerted++;
        continue;
      }

      const item = {
        enrollment_id: student.enrollment_id,
        full_name: student.full_name,
        student_class: grade,
        student_mobile: studentMob || student.mobile || "",
        parent_mobile: parentMob || "",
        parent_name: student.parent_name || "",
        lesson_id: lesson.id,
        lesson_title: lesson.title,
        subject: lesson.subject,
        alert_type: alertType,
        can_send: Boolean(parentMob || studentMob)
      };
      pendingItems.push(item);

      if (!dryRun && (parentMob || studentMob)) {
        const dispatch = await dispatchStudentAndParentAlert({ student, lesson, alertType });
        const succeeded = ["sent", "partial", "email_fallback"].includes(dispatch.deliveryStatus);
        if (logsTableReady && succeeded) {
          const logPayload = {
            enrollment_id: student.enrollment_id,
            lesson_id: lesson.id,
            student_mobile: dispatch.studentMobile,
            parent_mobile: dispatch.parentMobile,
            alert_type: alertType,
            channel: dispatch.channel,
            delivery_status: dispatch.deliveryStatus,
            provider_summary: dispatch.summary,
            sent_at: new Date().toISOString()
          };
          await sbWriteSchemaSafe("class_alert_logs", "POST", logPayload);
          sentSet.add(dedupeKey);
        }
        sentRecords.push({ ...item, delivery_status: dispatch.deliveryStatus, channel: dispatch.channel });
      }
    }
  }

  return {
    checkedAt: new Date().toISOString(),
    minAgeHours: Number(minAgeHours) || 0,
    activeStudents: students.length,
    studentsWithParentNumber: students.filter(s => Boolean(normalizeIndianMobile(s.parent_mobile))).length,
    studentsMissingParentNumber: students.filter(s => !normalizeIndianMobile(s.parent_mobile)).length,
    overdueLessonsCount: overdueLessons.length,
    pendingCount: pendingItems.length,
    alertsSentCount: sentRecords.length,
    skippedAlreadyAlerted,
    schemaReady: { hasParentColumn, logsTableReady },
    providerStatus: getProviderStatus(),
    pendingItems: pendingItems.slice(0, 100),
    recentLogs: existingLogs.slice(0, 100),
    sentRecords
  };
}

module.exports = {
  normalizeIndianMobile,
  getProviderStatus,
  dispatchStudentAndParentAlert,
  runIncompleteClassCheck
};
