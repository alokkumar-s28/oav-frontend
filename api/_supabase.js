"use strict";

const crypto = require("crypto");

const SUPABASE_URL = String(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "https://bnlymzocydhmpuzmiwlz.supabase.co").replace(/\/+$/, "");

function getSupabaseServiceKey() {
  return String(
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    ""
  ).trim();
}

function getEdgeBridgeKey() {
  return String(process.env.VERCEL_EDGE_BRIDGE_KEY || "").trim();
}

function hasEdgeBridgeKey() {
  return Boolean(getEdgeBridgeKey());
}

function getSupabaseKey() {
  return getSupabaseServiceKey() || String(process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();
}

function hasServiceRoleKey() {
  return Boolean(getSupabaseServiceKey());
}

function isDbConfigured() {
  return Boolean(getSupabaseServiceKey() || hasEdgeBridgeKey() || String(process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim());
}

let cachedBridgeKeySrc = "";
let cachedBridgeKeyObj = null;

function getEdgeBridgePrivateKeyObj() {
  const raw = getEdgeBridgeKey();
  if (!raw) return null;
  if (cachedBridgeKeyObj && cachedBridgeKeySrc === raw) return cachedBridgeKeyObj;
  const parsed = raw.includes("BEGIN ")
    ? crypto.createPrivateKey({ key: raw, format: "pem" })
    : crypto.createPrivateKey({ key: Buffer.from(raw, "base64"), format: "der", type: "pkcs8" });
  cachedBridgeKeySrc = raw;
  cachedBridgeKeyObj = parsed;
  return parsed;
}

async function sbBridgeQuery(endpoint, options = {}) {
  const privateKey = getEdgeBridgePrivateKeyObj();
  if (!privateKey) {
    const err = new Error("Signed database bridge private key is not configured.");
    err.status = 503;
    err.code = "DB_NOT_CONFIGURED";
    throw err;
  }
  const cleanEndpoint = String(endpoint || "").replace(/^\/+/, "");
  const method = String(options.method || "GET").toUpperCase();
  const inHeaders = options.headers || {};
  let prefer = "";
  let range = "";
  for (const [k, v] of Object.entries(inHeaders)) {
    const lk = String(k).toLowerCase();
    if (lk === "prefer" && v !== undefined && v !== null) prefer = String(v);
    else if (lk === "range" && v !== undefined && v !== null) range = String(v);
  }
  const bodyText = options.body !== undefined && options.body !== null ? String(options.body) : "";
  const reqHash = crypto
    .createHash("sha256")
    .update(`${method}\n${cleanEndpoint}\n${prefer}\n${range}\n${bodyText}`, "utf8")
    .digest("hex");
  const executeSignedFetch = async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const claimsObj = {
      v: 1,
      iss: "oav-vercel-api",
      aud: "oav-supabase-db-bridge",
      iat: nowSec,
      exp: nowSec + 45,
      jti: crypto.randomBytes(16).toString("base64url"),
      reqHash
    };
    const claimsB64 = Buffer.from(JSON.stringify(claimsObj), "utf8").toString("base64url");
    const sigB64 = crypto
      .sign("sha256", Buffer.from(claimsB64, "ascii"), {
        key: privateKey,
        dsaEncoding: "ieee-p1363"
      })
      .toString("base64url");

    const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 15000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(`${SUPABASE_URL}/functions/v1/db-bridge`, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-oav-bridge-claims": claimsB64,
          "x-oav-bridge-sig": sigB64
        },
        body: JSON.stringify({
          method,
          endpoint: cleanEndpoint,
          prefer,
          range,
          bodyText
        })
      });
    } finally {
      clearTimeout(timer);
    }
  };

  let res = await executeSignedFetch();
  if (method === "GET" && (res.status === 502 || res.status === 503 || res.status === 504)) {
    await new Promise(r => setTimeout(r, 250));
    res = await executeSignedFetch();
  }
  return res;
}

// Legacy cohort roll numbers kept strictly server-side (never exposed in client JS)
const LEGACY_ROLL_MAP = {
  "OAV-615491-TO96": "01",
  "OAV-699191-TSUP": "02",
  "OAV-512545-LJ7A": "03",
  "OAV-218090-U740": "04",
  "OAV-374592-88KA": "05",
  "OAV-104940-GD46": "06",
  "OAV-243298-UH9P": "07",
  "OAV-171129-PS3Q": "08",
  "OAV-421505-OUVS": "09",
  "OAV-727490-S3SJ": "10",
  "OAV-783213-TZTQ": "11",
  "OAV-726311-2C0R": "12",
  "OAV-905222-6JKY": "13",
  "OAV-056313-4OWX": "14",
  "OAV-212980-GDFK": "15",
  "OAV-420919-ZQPI": "16",
  "OAV-234552-HH0C": "17",
  "OAV-090507-K0AM": "18",
  "OAV-934626-MYFU": "19",
  "OAV-702404-ZD73": "20",
  "OAV-820657-4HAP": "21",
  "OAV-397651-KLLU": "22",
  "OAV-404602-4JBQ": "23",
  "OAV-434496-6TBM": "24",
  "OAV-301029-DI5B": "25",
  "OAV-559111-PN6D": "26",
  "OAV-274684-R8T6": "27",
  "OAV-835588-XHML": "28",
  "OAV-416435-FFTX": "29",
  "OAV-413472-U76T": "30",
  "OAV-588563-GPKI": "31",
  "OAV-223455-QT71": "32"
};

function getLegacyRoll(enrollmentId) {
  return LEGACY_ROLL_MAP[String(enrollmentId || "").trim().toUpperCase()] || null;
}

async function sbQuery(endpoint, options = {}) {
  let key = getSupabaseServiceKey();
  if (!key && hasEdgeBridgeKey()) {
    return await sbBridgeQuery(endpoint, options);
  }
  if (!key) key = getSupabaseKey();
  if (!key) {
    const err = new Error("Database credentials (SUPABASE_SERVICE_ROLE_KEY or VERCEL_EDGE_BRIDGE_KEY) are not configured on Vercel. Add SUPABASE_SERVICE_ROLE_KEY in Vercel Settings -> Environment Variables.");
    err.status = 503;
    err.code = "DB_NOT_CONFIGURED";
    throw err;
  }
  let url = "";
  try {
    url = new URL(`${SUPABASE_URL}/rest/v1/${endpoint}`).href;
  } catch {
    const err = new Error("Invalid SUPABASE_URL configuration on server.");
    err.status = 503;
    err.code = "DB_NOT_CONFIGURED";
    throw err;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  const authHeaders = key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` };
  const fetchOptions = {
    ...options,
    signal: options.signal || controller.signal,
    headers: {
      apikey: key,
      ...authHeaders,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  };
  try {
    return await fetch(url, fetchOptions);
  } finally {
    clearTimeout(timer);
  }
}

async function sbSelect(endpoint) {
  const res = await sbQuery(endpoint);
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (data && (data.message || data.error || data.hint)) || `Database query failed (HTTP ${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return Array.isArray(data) ? data : [];
}

async function sbSelectAll(endpoint, pageSize = 1000, maxRows = 25000) {
  const safePageSize = Math.max(1, Math.min(1000, Number(pageSize) || 1000));
  const cleanedBase = String(endpoint || "")
    .replace(/([?&])limit=[^&]*&?/gi, "$1")
    .replace(/([?&])offset=[^&]*&?/gi, "$1")
    .replace(/[?&]$/, "");
  const sep = cleanedBase.includes("?") ? "&" : "?";
  const all = [];
  for (let offset = 0; offset < maxRows; offset += safePageSize) {
    const rows = await sbSelect(`${cleanedBase}${sep}limit=${safePageSize}&offset=${offset}`);
    if (!rows.length) break;
    all.push(...rows);
    if (rows.length < safePageSize) break;
  }
  return all;
}

async function sbWriteSchemaSafe(endpoint, method, payload, extraHeaders = {}) {
  const cleanPayload = { ...payload };
  for (let attempt = 0; attempt < 5; attempt++) {
    if (Object.keys(cleanPayload).length === 0) {
      return { ok: false, error: { message: "No valid columns remain for database write." } };
    }
    const res = await sbQuery(endpoint, {
      method,
      headers: { Prefer: "return=representation", ...extraHeaders },
      body: JSON.stringify(cleanPayload)
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      return { ok: true, data };
    }
    const err = await res.json().catch(() => ({}));
    const msg = String(err.message || err.details || "");
    const colMatch = msg.match(/column ['"]([\w_]+)['"]|Could not find the '([\w_]+)' column/i);
    const badCol = colMatch ? (colMatch[1] || colMatch[2]) : null;
    if (badCol && badCol in cleanPayload) {
      delete cleanPayload[badCol];
      continue;
    }
    return { ok: false, error: err, status: res.status };
  }
  return { ok: false, error: { message: "Database write failed after retries." } };
}

function assignRollNumbers(students) {
  const asc = [...students].sort((a, b) => Number(a.id || 0) - Number(b.id || 0));
  const used = new Set(Object.values(LEGACY_ROLL_MAP).map(n => Number(n)));
  const idToRoll = new Map();
  for (const s of asc) {
    const rawId = String(s.enrollment_id || "").trim().toUpperCase();
    if (LEGACY_ROLL_MAP[rawId]) {
      idToRoll.set(rawId, LEGACY_ROLL_MAP[rawId]);
      continue;
    }
    const numId = Number(s.id || 0);
    let candidate = numId > 0 && numId <= 32 ? numId + 32 : (numId || 1);
    while (used.has(candidate)) candidate++;
    used.add(candidate);
    idToRoll.set(rawId, String(candidate).padStart(2, "0"));
  }
  return students.map(s => ({
    ...s,
    roll_no: idToRoll.get(String(s.enrollment_id || "").trim().toUpperCase()) || null
  }));
}

let vercelWaitUntil = null;
try {
  ({ waitUntil: vercelWaitUntil } = require("@vercel/functions"));
} catch (_) {}

function runInBackground(promise) {
  const safePromise = Promise.resolve(promise).catch(() => {});
  if (typeof vercelWaitUntil === "function") {
    try {
      vercelWaitUntil(safePromise);
    } catch (_) {}
  }
  return safePromise;
}

const _ttlCache = new Map();
const MAX_TTL_CACHE_ENTRIES = 120;

function cacheGet(key) {
  const hit = _ttlCache.get(key);
  if (!hit) return undefined;
  if (Date.now() > hit.expiresAt) {
    _ttlCache.delete(key);
    return undefined;
  }
  return hit.value;
}

function cacheSet(key, value, ttlMs = 30000) {
  if (_ttlCache.size >= MAX_TTL_CACHE_ENTRIES) {
    const firstKey = _ttlCache.keys().next().value;
    if (firstKey !== undefined) _ttlCache.delete(firstKey);
  }
  _ttlCache.set(key, { value, expiresAt: Date.now() + Math.max(500, Number(ttlMs) || 30000) });
  return value;
}

function cacheInvalidatePrefix(prefix = "") {
  if (!prefix) {
    _ttlCache.clear();
    return;
  }
  for (const k of _ttlCache.keys()) {
    if (String(k).startsWith(prefix)) _ttlCache.delete(k);
  }
}

module.exports = {
  SUPABASE_URL,
  getSupabaseKey,
  hasServiceRoleKey,
  hasEdgeBridgeKey,
  isDbConfigured,
  getLegacyRoll,
  sbQuery,
  sbSelect,
  sbSelectAll,
  sbWriteSchemaSafe,
  assignRollNumbers,
  runInBackground,
  cacheGet,
  cacheSet,
  cacheInvalidatePrefix
};
