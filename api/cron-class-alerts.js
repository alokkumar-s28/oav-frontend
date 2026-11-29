const crypto = require("node:crypto");
const { runIncompleteClassCheck } = require("./_messenger");

function safeCompare(a, b) {
  const b1 = Buffer.from(String(a || ""), "utf8");
  const b2 = Buffer.from(String(b || ""), "utf8");
  const len = Math.max(b1.length, b2.length, 1);
  const p1 = Buffer.alloc(len);
  const p2 = Buffer.alloc(len);
  b1.copy(p1);
  b2.copy(p2);
  return crypto.timingSafeEqual(p1, p2) && b1.length === b2.length;
}

module.exports = async function handler(req, res) {
  const auth = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  const cronSecret = process.env.CRON_SECRET || "";
  const adminToken = process.env.ADMIN_TOKEN || "";

  const isCronHeader = Boolean(req.headers["x-vercel-cron"]);
  const authorizedByCronSecret = cronSecret ? safeCompare(auth, cronSecret) : (isCronHeader || process.env.VERCEL !== "1");
  const authorizedByAdmin = Boolean(adminToken && safeCompare(auth, adminToken));

  if (!authorizedByCronSecret && !authorizedByAdmin) {
    return res.status(401).json({ error: "Unauthorized cron trigger." });
  }

  try {
    const url = new URL(req.url, "https://oavmantra.vercel.app");
    const dryRun = url.searchParams.get("dryRun") === "1";
    const minAgeHours = url.searchParams.has("minAgeHours") ? Number(url.searchParams.get("minAgeHours")) : 24;
    const summary = await runIncompleteClassCheck({ dryRun, minAgeHours });
    return res.status(200).json({ success: true, ...summary });
  } catch (err) {
    console.error("[Cron Class Alerts Error]:", err);
    return res.status(500).json({ error: err.message || "Cron execution failed." });
  }
};
