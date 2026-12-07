"use strict";

const { sbSelect, sbSelectAll, sbQuery, sbWriteSchemaSafe, assignRollNumbers } = require("./_supabase");
const {
  safeCompare,
  clearStudentCookie,
  readStudentSessionToken,
  clean,
  normalizeIndianMobile
} = require("./_security");

const SINGLE_SESSION_IDLE_MS = 30 * 60 * 1000; // 30 minutes sliding lock
const fallbackSessionLocks = new Map();

function isMissingSessionColumnErr(errOrMsg) {
  const msg = String(errOrMsg && (errOrMsg.message || errOrMsg.details || errOrMsg) || "");
  return /active_session_nonce|active_session_expires_at/i.test(msg);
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

  const hasDbLockCols = Object.prototype.hasOwnProperty.call(student, "active_session_nonce");
  if (hasDbLockCols) {
    const dbNonce = String(student.active_session_nonce || "").trim();
    const dbExpMs = student.active_session_expires_at ? Date.parse(student.active_session_expires_at) : 0;
    if (!dbNonce || !safeCompare(token.nonce, dbNonce) || !Number.isFinite(dbExpMs) || dbExpMs <= Date.now()) {
      return null;
    }
    if (dbExpMs - Date.now() < 25 * 60 * 1000 && /^[a-f0-9]{16,64}$/i.test(dbNonce)) {
      const nextExpIso = new Date(Date.now() + SINGLE_SESSION_IDLE_MS).toISOString();
      try {
        await sbQuery(
          `students?enrollment_id=eq.${encodeURIComponent(student.enrollment_id)}&active_session_nonce=eq.${encodeURIComponent(dbNonce)}`,
          { method: "PATCH", body: JSON.stringify({ active_session_expires_at: nextExpIso }) }
        );
      } catch { }
    }
  } else {
    const mem = fallbackSessionLocks.get(String(student.enrollment_id).toUpperCase());
    if (mem) {
      if (!safeCompare(token.nonce, mem.nonce) || mem.expiresAt <= Date.now()) {
        return null;
      }
      mem.expiresAt = Date.now() + SINGLE_SESSION_IDLE_MS;
    }
  }

  const allIds = await sbSelectAll("students?order=id.asc&select=id,enrollment_id").catch(() => [student]);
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

  const rawParent = String(body.parentMobile ?? body.parent_mobile ?? "").trim();
  const clearRequested = body.clear === true || rawParent === "";
  const parentName = clean(body.parentName || body.parent_name, 100);
  const suppliedStudentMobile = normalizeIndianMobile(body.studentMobile || body.student_mobile || body.mobile);
  const registeredMob = normalizeIndianMobile(sessionStudent.mobile);

  if (suppliedStudentMobile && registeredMob && suppliedStudentMobile !== registeredMob) {
    return res.status(403).json({ error: "Registered student mobile number verification failed." });
  }

  let parentMobile = null;
  if (!clearRequested) {
    parentMobile = normalizeIndianMobile(rawParent);
    if (!parentMobile) {
      return res.status(400).json({ error: "Please enter a valid 10-digit Indian mobile number starting with 6-9 for Parent/Guardian, or leave empty to clear." });
    }
    if (registeredMob && parentMobile === registeredMob) {
      return res.status(400).json({ error: "Parent/Guardian number must be different from your student mobile number." });
    }
  }

  const patch = clearRequested
    ? { parent_mobile: null, parent_name: null }
    : { parent_mobile: parentMobile, ...(parentName ? { parent_name: parentName } : {}) };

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
    cleared: clearRequested,
    parent_mobile: parentMobile,
    parent_name: clearRequested ? null : (parentName || null),
    message: clearRequested
      ? "Optional parent/guardian contact removed."
      : "Optional parent/guardian mobile saved successfully."
  });
}

module.exports = {
  SINGLE_SESSION_IDLE_MS,
  fallbackSessionLocks,
  isMissingSessionColumnErr,
  sanitizeStudent,
  resolveSessionStudent,
  handleParentContact
};

