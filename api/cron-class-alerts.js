"use strict";

const { runIncompleteClassCheck } = require("./_messenger");
const { applySecurityHeaders, enforceRateLimit, getAdminToken, isAdminRequest, safeCompare } = require("./_security");

module.exports = async function handler(req, res) {
  applySecurityHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }
  if (!enforceRateLimit(req, res, "cron_alerts", 10)) return;

  const cronSecret = String(process.env.CRON_SECRET || "").trim();
  const adminToken = getAdminToken();
  const auth = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  const cronAuthorized = Boolean(cronSecret && auth && safeCompare(auth, cronSecret));
  const bearerAdminAuthorized = Boolean(adminToken && auth && safeCompare(auth, adminToken));
  const adminAuthorized = isAdminRequest(req);

  // Protect browser admin cookies from GET CSRF: GET is allowed only with explicit Bearer CRON_SECRET or ADMIN_TOKEN.
  if (req.method === "GET" && !cronAuthorized && !bearerAdminAuthorized) {
    if (!adminAuthorized) {
      return res.status(cronSecret ? 401 : 503).json({ error: "Unauthorized cron trigger." });
    }
    return res.status(405).json({ error: "Admin browser triggers must use POST." });
  }

  // Vercel Scheduled Crons send Authorization: Bearer <CRON_SECRET> automatically when CRON_SECRET is set.
  // Never trust unauthenticated x-vercel-cron headers because any client can forge request headers.
  if (!adminAuthorized && !cronAuthorized) {
    if (!cronSecret) {
      return res.status(503).json({
        error: "CRON_SECRET is not configured on the server and no valid admin session was provided."
      });
    }
    return res.status(401).json({ error: "Unauthorized cron trigger." });
  }

  try {
    const urlObj = new URL(req.url, "http://localhost");
    const dryRun = urlObj.searchParams.get("dryRun") === "1";
    const rawAge = urlObj.searchParams.get("minAgeHours");
    const parsedAge = rawAge !== null && rawAge !== "" ? Number(rawAge) : 24;
    const minAgeHours = Number.isFinite(parsedAge) ? Math.max(0, Math.min(720, parsedAge)) : 24;

    const summary = await runIncompleteClassCheck({ dryRun, minAgeHours });
    return res.status(200).json({ success: true, ...summary });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Cron execution failed." });
  }
};
