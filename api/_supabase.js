const SUPABASE_URL = process.env.SUPABASE_URL || "https://bnlymzocydhmpuzmiwlz.supabase.co";
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || "sb_publishable_K9N6nBr03U4ZgtX1cFdERQ_1uppv6uO";

const ENROLLMENT_ROLL_MAP = {
  "OAV-615491-TO96": "01", "OAV-699191-TSUP": "02", "OAV-512545-LJ7A": "03", "OAV-218090-U740": "04",
  "OAV-374592-88KA": "05", "OAV-104940-GD46": "06", "OAV-243298-UH9P": "07", "OAV-171129-PS3Q": "08",
  "OAV-421505-OUVS": "09", "OAV-727490-S3SJ": "10", "OAV-783213-TZTQ": "11", "OAV-726311-2C0R": "12",
  "OAV-905222-6JKY": "13", "OAV-056313-4OWX": "14", "OAV-212980-GDFK": "15", "OAV-420919-ZQPI": "16",
  "OAV-234552-HH0C": "17", "OAV-090507-K0AM": "18", "OAV-934626-MYFU": "19", "OAV-702404-ZD73": "20",
  "OAV-820657-4HAP": "21", "OAV-397651-KLLU": "22", "OAV-404602-4JBQ": "23", "OAV-434496-6TBM": "24",
  "OAV-301029-DI5B": "25", "OAV-559111-PN6D": "26", "OAV-274684-R8T6": "27", "OAV-835588-XHML": "28",
  "OAV-416435-FFTX": "29", "OAV-413472-U76T": "30", "OAV-588563-GPKI": "31", "OAV-223455-QT71": "32"
};

/**
 * Queries Supabase PostgREST using the highest-privilege key configured on the server.
 */
async function sbQuery(endpoint, options = {}) {
  const url = endpoint.startsWith("http") ? endpoint : `${SUPABASE_URL}/rest/v1/${endpoint.replace(/^\//, "")}`;
  const headers = {
    "apikey": SUPABASE_KEY,
    "Authorization": `Bearer ${SUPABASE_KEY}`,
    "Content-Type": "application/json",
    "Prefer": options.prefer || "return=representation",
    ...(options.headers || {})
  };
  return fetch(url, { ...options, headers });
}

/**
 * Strips unknown columns reported by PostgREST (PGRST204) and retries up to 4 times
 * so writes succeed even before optional SQL migrations are executed.
 */
async function sbWriteSchemaSafe(endpoint, method, payload) {
  const cleanPayload = { ...payload };
  let res = null;
  let lastErr = null;

  for (let attempt = 0; attempt < 4; attempt++) {
    res = await sbQuery(endpoint, { method, body: JSON.stringify(cleanPayload) });
    if (res.ok) return { ok: true, data: await res.json().catch(() => null) };

    lastErr = await res.json().catch(() => ({ message: `HTTP ${res.status}` }));
    const msg = String(lastErr && lastErr.message ? lastErr.message : "");
    const colMatch = msg.match(/Could not find the '([^']+)' column/);
    if (colMatch && colMatch[1] && Object.prototype.hasOwnProperty.call(cleanPayload, colMatch[1])) {
      delete cleanPayload[colMatch[1]];
      if (Object.keys(cleanPayload).length === 0) {
        return { ok: true, data: null, schemaWarning: true };
      }
      continue;
    }
    break;
  }
  return { ok: false, status: res ? res.status : 400, error: lastErr };
}

/**
 * Assigns non-colliding roll numbers across mapped legacy students and newer registrations.
 */
function assignRollNumbers(students = []) {
  const unmapped = students
    .filter(s => !s.roll_no && !ENROLLMENT_ROLL_MAP[String(s.enrollment_id || "").trim().toUpperCase()])
    .slice()
    .sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));

  const unmappedIndex = new Map();
  unmapped.forEach((s, idx) => {
    unmappedIndex.set(String(s.enrollment_id || "").trim().toUpperCase(), String(33 + idx).padStart(2, "0"));
  });

  return students.map(s => {
    const key = String(s.enrollment_id || "").trim().toUpperCase();
    const roll = s.roll_no
      ? String(s.roll_no).padStart(2, "0")
      : (ENROLLMENT_ROLL_MAP[key] || unmappedIndex.get(key) || "—");
    return { ...s, roll_no: roll };
  });
}

module.exports = {
  SUPABASE_URL,
  SUPABASE_KEY,
  ENROLLMENT_ROLL_MAP,
  sbQuery,
  sbWriteSchemaSafe,
  assignRollNumbers
};
