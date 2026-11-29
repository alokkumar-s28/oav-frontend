const { sbQuery, sbWriteSchemaSafe, assignRollNumbers } = require("./_supabase");
const { normalizeIndianMobile } = require("./_messenger");

module.exports = async function handler(req, res) {
  const allowed = ["https://oavmantra.vercel.app", "http://localhost:3000", "http://127.0.0.1:3000"];
  const origin = req.headers.origin || "";
  if (allowed.includes(origin)) res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const rawId = String(body.enrollmentId || body.enrollment_id || "").trim().toUpperCase();
    const studentMob = normalizeIndianMobile(body.studentMobile || body.mobile || body.registeredMobile);
    const parentMob = normalizeIndianMobile(body.parentMobile || body.parent_mobile);
    const parentName = String(body.parentName || body.parent_name || "").trim().replace(/\s+/g, " ").slice(0, 120);

    if (!rawId) {
      return res.status(400).json({ error: "Enrollment ID is required." });
    }
    if (!parentMob) {
      return res.status(400).json({ error: "Please enter a valid 10-digit Indian Parent/Guardian mobile number (starting with 6-9)." });
    }

    const stripped = rawId.replace(/^OAV-/i, "");
    const prefixed = `OAV-${stripped}`;
    const sRes = await sbQuery(`students?or=(enrollment_id.eq.${encodeURIComponent(rawId)},enrollment_id.eq.${encodeURIComponent(prefixed)})&select=*`);
    if (!sRes.ok) return res.status(502).json({ error: "Failed to query student profile." });

    const students = (await sRes.json().catch(() => [])) || [];
    if (!students.length) {
      return res.status(404).json({ error: "Student profile not found." });
    }

    const student = students[0];
    const registeredMob = normalizeIndianMobile(student.mobile);

    // Require matching registered student mobile so arbitrary callers cannot alter another student's parent number
    if (studentMob && registeredMob && studentMob !== registeredMob) {
      return res.status(403).json({ error: "Registered student mobile verification failed." });
    }
    if (!studentMob) {
      return res.status(401).json({ error: "Active student session required to save Parent/Guardian mobile." });
    }

    if (parentMob === registeredMob) {
      return res.status(400).json({ error: "Parent/Guardian mobile number must be different from your own registered mobile number." });
    }

    const patch = { parent_mobile: parentMob };
    if (parentName) patch.parent_name = parentName;

    const wr = await sbWriteSchemaSafe(
      `students?enrollment_id=eq.${encodeURIComponent(student.enrollment_id)}`,
      "PATCH",
      patch
    );
    if (!wr.ok) {
      return res.status(400).json({ error: (wr.error && wr.error.message) || "Failed to save parent mobile number." });
    }

    const updatedRaw = Array.isArray(wr.data) && wr.data[0] ? wr.data[0] : { ...student, ...patch };
    const [enriched] = assignRollNumbers([{ ...updatedRaw, parent_mobile: parentMob, parent_name: parentName || updatedRaw.parent_name || "" }]);

    return res.status(200).json({
      success: true,
      parent_mobile: parentMob,
      parent_name: enriched.parent_name || "",
      student: enriched,
      schemaWarning: Boolean(wr.schemaWarning || !Object.prototype.hasOwnProperty.call(updatedRaw, "parent_mobile"))
    });
  } catch (err) {
    console.error("[Parent Contact API Error]:", err);
    return res.status(500).json({ error: err.message || "Internal server error." });
  }
};
