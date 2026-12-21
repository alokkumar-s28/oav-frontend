"use strict";

const crypto = require("crypto");

const ADMIN_COOKIE_NAME = "oav_admin_session";
const STUDENT_COOKIE_NAME = "oav_student_session";
const ADMIN_SESSION_TTL_SEC = 12 * 60 * 60; // 12 hours
const STUDENT_SESSION_TTL_SEC = 7 * 24 * 60 * 60; // 7 days

// Best-effort sliding window limiter for warm serverless instances
const rateBuckets = new Map();
const MAX_RATE_BUCKETS = 2000;
let rateCleanupTick = 0;

function allowRateLimit(req, bucketName, maxPerMinute = 30) {
  const realIp = String(req.headers["x-real-ip"] || "").trim();
  const vercelFwd = String(req.headers["x-vercel-forwarded-for"] || "").split(",")[0].trim();
  const fwd = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  const ip = realIp || vercelFwd || fwd || req.socket?.remoteAddress || "unknown";
  const key = `${bucketName}:${ip}`;
  const now = Date.now();
  const windowMs = 60_000;
  rateCleanupTick = (rateCleanupTick + 1) % 250;

  if (rateCleanupTick === 0 || rateBuckets.size >= MAX_RATE_BUCKETS) {
    for (const [k, stamps] of rateBuckets.entries()) {
      const fresh = stamps.filter(t => now - t < windowMs);
      if (fresh.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, fresh);
    }
    while (rateBuckets.size >= MAX_RATE_BUCKETS) {
      const oldestKey = rateBuckets.keys().next().value;
      if (oldestKey === undefined) break;
      rateBuckets.delete(oldestKey);
    }
  }

  const recent = (rateBuckets.get(key) || []).filter(t => now - t < windowMs);
  recent.push(now);
  rateBuckets.set(key, recent);
  return recent.length <= maxPerMinute;
}

function enforceRateLimit(req, res, bucketName, maxPerMinute = 30) {
  if (allowRateLimit(req, bucketName, maxPerMinute)) return true;
  res.setHeader("Retry-After", "60");
  res.status(429).json({ error: "Too many requests. Please wait a minute and try again." });
  return false;
}

function getAllowedOrigins() {
  const base = ["https://oavmantra.vercel.app"];
  const extra = String(process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);
  for (const item of extra) {
    if (!base.includes(item)) base.push(item);
  }
  if (process.env.VERCEL_ENV !== "production") {
    base.push("http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5500", "http://127.0.0.1:5500");
  }
  return base;
}

function applySecurityHeaders(req, res) {
  const origin = req.headers.origin || "";
  const allowed = getAllowedOrigins();
  res.setHeader("Vary", "Origin");
  if (origin && allowed.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
}

function safeCompare(a, b) {
  const sa = String(a ?? "");
  const sb = String(b ?? "");
  const ha = crypto.createHash("sha256").update(sa).digest();
  const hb = crypto.createHash("sha256").update(sb).digest();
  return crypto.timingSafeEqual(ha, hb) && sa.length === sb.length;
}

function getAdminToken() {
  return String(process.env.ADMIN_TOKEN || "").trim();
}

function getSessionSecret(kind = "student") {
  if (kind === "admin") {
    return getAdminToken();
  }
  const explicit = String(process.env.STUDENT_SESSION_SECRET || process.env.SESSION_SECRET || "").trim();
  if (explicit) return explicit;
  // Derive an isolated domain-separated signing key from server-side secrets only
  const material = String(
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    process.env.ADMIN_TOKEN ||
    ""
  ).trim();
  if (!material) return "";
  return crypto.createHmac("sha256", "oav_student_session_kdf_v1").update(material).digest("hex");
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (key) {
        try {
          out[key] = decodeURIComponent(val);
        } catch {
          out[key] = val;
        }
      }
    }
  }
  return out;
}

function isHttpsRequest(req) {
  const proto = String(req.headers["x-forwarded-proto"] || "").toLowerCase();
  const host = String(req.headers.host || "").toLowerCase();
  return proto === "https" || (!host.startsWith("localhost") && !host.startsWith("127.0.0.1") && !host.startsWith("[::1]") && host !== "::1");
}

function buildCookieString(name, value, maxAgeSec, req) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    `Max-Age=${maxAgeSec}`
  ];
  if (isHttpsRequest(req)) parts.push("Secure");
  return parts.join("; ");
}

function signAdminSession(exp) {
  const secret = getSessionSecret("admin");
  if (!secret) return "";
  return crypto.createHmac("sha256", secret).update(`admin:${exp}`).digest("hex");
}

function makeAdminCookie(req, expSec) {
  const exp = String(expSec || (Math.floor(Date.now() / 1000) + ADMIN_SESSION_TTL_SEC));
  const sig = signAdminSession(exp);
  if (!sig) return "";
  return buildCookieString(ADMIN_COOKIE_NAME, `${exp}.${sig}`, ADMIN_SESSION_TTL_SEC, req);
}

function clearAdminCookie(req) {
  return buildCookieString(ADMIN_COOKIE_NAME, "", 0, req);
}

function isAdminRequest(req) {
  const adminToken = getAdminToken();
  if (!adminToken) return false;

  const auth = req.headers.authorization || "";
  const suppliedBearer = auth.replace(/^Bearer\s+/i, "").trim();
  if (suppliedBearer && safeCompare(suppliedBearer, adminToken)) return true;

  const cookies = parseCookies(req);
  const rawCookie = cookies[ADMIN_COOKIE_NAME];
  if (!rawCookie || !rawCookie.includes(".")) return false;
  const [expStr, sig] = rawCookie.split(".");
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = signAdminSession(expStr);
  return Boolean(expected && sig && safeCompare(sig, expected));
}

function signStudentPayload(exp, enrollmentId, nonce) {
  const secret = getSessionSecret("student");
  if (!secret) return "";
  return crypto.createHmac("sha256", secret).update(`student:${exp}:${enrollmentId}:${nonce}`).digest("hex");
}

function generateSessionNonce() {
  return crypto.randomBytes(8).toString("hex");
}

function makeStudentCookie(req, enrollmentId, expSec, nonceOverride) {
  const cleanId = normalizeEnrollmentId(enrollmentId);
  if (!cleanId) return "";
  const exp = String(expSec || (Math.floor(Date.now() / 1000) + STUDENT_SESSION_TTL_SEC));
  const nonce = String(nonceOverride || "").trim() || generateSessionNonce();
  const sig = signStudentPayload(exp, cleanId, nonce);
  if (!sig) return "";
  return buildCookieString(STUDENT_COOKIE_NAME, `${exp}.${cleanId}.${nonce}.${sig}`, STUDENT_SESSION_TTL_SEC, req);
}

function clearStudentCookie(req) {
  return buildCookieString(STUDENT_COOKIE_NAME, "", 0, req);
}

function readStudentSessionToken(req) {
  if (!getSessionSecret("student")) return null;
  const cookies = parseCookies(req);
  const raw = cookies[STUDENT_COOKIE_NAME];
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 4) return null;
  const [expStr, enrollmentId, nonce, sig] = parts;
  const exp = Number(expStr);
  const cleanId = normalizeEnrollmentId(enrollmentId);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000) || !cleanId || !nonce || !sig) {
    return null;
  }
  const expected = signStudentPayload(expStr, cleanId, nonce);
  if (!expected || !safeCompare(sig, expected)) return null;
  return { enrollmentId: cleanId, exp, nonce };
}

function parseJsonBody(req) {
  let raw;
  try {
    raw = req.body;
  } catch {
    return null;
  }
  if (raw === undefined || raw === null || raw === "") return {};
  if (Buffer.isBuffer(raw)) {
    const text = raw.toString("utf8").trim();
    if (!text) return {};
    try {
      const parsed = JSON.parse(text);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  if (typeof raw === "object") {
    return Array.isArray(raw) ? null : raw;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

function clean(value, maxLen = 200) {
  return String(value ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function stripNewlines(value, maxLen = 200) {
  return String(value ?? "").replace(/[\r\n\0]+/g, " ").trim().slice(0, maxLen);
}

function isValidEmail(raw) {
  const email = stripNewlines(raw, 120).toLowerCase();
  if (!email || email.length > 120) return false;
  if (/[,;<>\"'\s\\]|\.\./.test(email)) return false;
  const parts = email.split("@");
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || local.length > 64 || !domain || domain.length > 100) return false;
  if (local.startsWith(".") || local.endsWith(".")) return false;
  if (/\.(con|cmo|ocm|cim)$/i.test(domain)) return false;
  return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local) &&
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(domain);
}

function normalizeIndianMobile(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (/^[6-9]\d{9}$/.test(digits)) return digits;
  if (/^0([6-9]\d{9})$/.test(digits)) return digits.slice(1);
  if (/^91([6-9]\d{9})$/.test(digits)) return digits.slice(2);
  if (/^0091([6-9]\d{9})$/.test(digits)) return digits.slice(4);
  return "";
}

function normalizeGrade(raw) {
  const s = String(raw || "").trim().toUpperCase().replace(/^CLASS\s*/i, "");
  const map = { "6": "VI", "7": "VII", "8": "VIII", "9": "IX", "10": "X", "VI": "VI", "VII": "VII", "VIII": "VIII", "IX": "IX", "X": "X" };
  return map[s] || "";
}

function normalizeEnrollmentId(raw) {
  const val = String(raw || "").trim().toUpperCase();
  return /^[A-Z0-9-]{3,50}$/.test(val) ? val : "";
}

function isPrivateHost(hostname) {
  let h = String(hostname || "").trim().toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  if (!h) return true;
  if (h.startsWith("::ffff:")) {
    const mapped = h.slice(7);
    if (/^\d+\.\d+\.\d+\.\d+$/.test(mapped)) {
      h = mapped;
    } else {
      const hexParts = mapped.split(":");
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (Number.isFinite(hi) && Number.isFinite(lo)) {
          h = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
        }
      }
    }
  }
  if (h === "localhost" || h === "::1" || h === "::" || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".localhost")) return true;
  if (/^0\./.test(h) || /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h)) return true;
  if (/^(f[cd]|fe[89ab])/i.test(h)) return true;
  return false;
}

function safeExternalHttpUrl(rawUrl, allowedHosts = null) {
  const str = String(rawUrl || "").trim();
  if (!str) return "";
  try {
    const parsed = new URL(str);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
    if (isPrivateHost(parsed.hostname)) return "";
    if (Array.isArray(allowedHosts) && allowedHosts.length > 0) {
      const host = parsed.hostname.toLowerCase();
      if (!allowedHosts.some(h => host === h || host.endsWith("." + h))) return "";
    }
    return parsed.href;
  } catch {
    return "";
  }
}

function safeDriveAssetUrl(rawUrl) {
  const safe = safeExternalHttpUrl(rawUrl, ["drive.google.com", "googleusercontent.com", "docs.google.com"]);
  return safe && safe.startsWith("https://") ? safe : "";
}

function validateImagePayload(dataUrl, maxBytes = 5 * 1024 * 1024) {
  const raw = String(dataUrl || "").trim();
  const match = raw.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\r\n]+)$/i);
  if (!match) {
    return { valid: false, error: "Unsupported image format. Only JPEG, PNG, and WebP images are allowed." };
  }
  const declared = match[1].toLowerCase() === "jpg" ? "jpeg" : match[1].toLowerCase();
  const cleanB64 = match[2].replace(/\s+/g, "");
  if (!cleanB64 || cleanB64.length % 4 === 1) {
    return { valid: false, error: "Invalid base64 image payload." };
  }
  const padChars = cleanB64.endsWith("==") ? 2 : (cleanB64.endsWith("=") ? 1 : 0);
  const byteLen = Math.floor((cleanB64.length * 3) / 4) - padChars;
  if (byteLen < 16) {
    return { valid: false, error: "Uploaded image is empty or corrupted." };
  }
  if (byteLen > maxBytes) {
    return { valid: false, error: "Image exceeds the 5 MB maximum upload size." };
  }

  let head;
  try {
    head = Buffer.from(cleanB64.slice(0, 48), "base64");
  } catch {
    return { valid: false, error: "Invalid base64 image payload." };
  }
  if (!head || head.length < 12) {
    return { valid: false, error: "Uploaded image is empty or corrupted." };
  }

  const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
  const isWebp = head.length >= 12 && head.toString("ascii", 0, 4) === "RIFF" && head.toString("ascii", 8, 12) === "WEBP";

  if ((declared === "jpeg" && !isJpeg) || (declared === "png" && !isPng) || (declared === "webp" && !isWebp)) {
    return { valid: false, error: "Image binary signature does not match the declared file type." };
  }

  return {
    valid: true,
    mimeType: `image/${declared}`,
    ext: declared === "jpeg" ? "jpg" : declared,
    base64: cleanB64,
    dataUrl: `data:image/${declared};base64,${cleanB64}`,
    bytes: byteLen
  };
}

function getDriveConfigFromEnv() {
  const rawWebhook = String(process.env.GOOGLE_DRIVE_WEBHOOK_URL || "").trim();
  const webhookUrl = safeExternalHttpUrl(rawWebhook, ["script.google.com", "script.googleusercontent.com"]);
  const secretKey = String(process.env.OAV_DRIVE_SECRET_KEY || "").trim();
  return {
    webhookUrl,
    secretKey,
    configured: Boolean(webhookUrl && secretKey)
  };
}

async function uploadToConfiguredDrive(payload) {
  const { webhookUrl, secretKey, configured } = getDriveConfigFromEnv();
  if (!configured) {
    return { attempted: false, ok: false, error: "Google Drive server integration is not configured." };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    let targetUrl = webhookUrl;
    let method = "POST";
    let body = JSON.stringify({ ...payload, secretKey });
    let headers = { "Content-Type": "text/plain;charset=utf-8" };
    let driveRes = null;

    for (let hop = 0; hop < 5; hop++) {
      driveRes = await fetch(targetUrl, {
        method,
        headers,
        body: method === "POST" ? body : undefined,
        redirect: "manual",
        signal: controller.signal
      });
      if (driveRes.status >= 300 && driveRes.status < 400) {
        const loc = driveRes.headers.get("location");
        if (!loc) {
          return { attempted: true, ok: false, error: "Drive webhook redirect missing target location." };
        }
        const resolvedLoc = (() => {
          try { return new URL(loc, targetUrl).href; } catch { return ""; }
        })();
        const safeLoc = safeExternalHttpUrl(resolvedLoc, ["script.google.com", "script.googleusercontent.com"]);
        if (!safeLoc || !safeLoc.startsWith("https://")) {
          return { attempted: true, ok: false, error: "Drive webhook redirected to an untrusted host." };
        }
        targetUrl = safeLoc;
        if (driveRes.status !== 307 && driveRes.status !== 308) {
          method = "GET";
          body = undefined;
          headers = {};
        }
        continue;
      }
      break;
    }
    if (!driveRes) {
      return { attempted: true, ok: false, error: "Drive upload did not complete." };
    }
    if (driveRes.status >= 300 && driveRes.status < 400) {
      return { attempted: true, ok: false, error: "Too many redirects from Google Drive webhook." };
    }
    const text = await driveRes.text();
    let parsed = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      return { attempted: true, ok: false, error: `Google Apps Script returned invalid JSON (HTTP ${driveRes.status}).` };
    }
    const fileUrl = safeDriveAssetUrl(parsed.fileUrl || parsed.webViewLink || parsed.url || "");
    if (!driveRes.ok || parsed.success === false || !fileUrl) {
      return {
        attempted: true,
        ok: false,
        error: String(parsed.error || `Drive upload failed with status ${driveRes.status}`).slice(0, 200)
      };
    }
    return {
      attempted: true,
      ok: true,
      fileId: String(parsed.fileId || ""),
      fileName: String(parsed.fileName || ""),
      fileUrl,
      webViewLink: fileUrl,
      directUrl: safeDriveAssetUrl(parsed.directUrl || "") || (parsed.fileId ? `https://lh3.googleusercontent.com/d/${encodeURIComponent(parsed.fileId)}` : ""),
      embedUrl: safeDriveAssetUrl(parsed.embedUrl || "")
    };
  } catch (err) {
    return { attempted: true, ok: false, error: err.message || "Google Drive connection error." };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  ADMIN_COOKIE_NAME,
  STUDENT_COOKIE_NAME,
  ADMIN_SESSION_TTL_SEC,
  STUDENT_SESSION_TTL_SEC,
  applySecurityHeaders,
  enforceRateLimit,
  safeCompare,
  getAdminToken,
  getSessionSecret,
  makeAdminCookie,
  clearAdminCookie,
  isAdminRequest,
  makeStudentCookie,
  clearStudentCookie,
  readStudentSessionToken,
  generateSessionNonce,
  parseJsonBody,
  clean,
  stripNewlines,
  isValidEmail,
  normalizeIndianMobile,
  normalizeGrade,
  normalizeEnrollmentId,
  safeExternalHttpUrl,
  safeDriveAssetUrl,
  validateImagePayload,
  getDriveConfigFromEnv,
  uploadToConfiguredDrive
};
