"use strict";

const { runIncompleteClassCheck } = require("./_messenger");
const { applySecurityHeaders, enforceRateLimit, isAdminRequest, safeCompare } = require("./_security");

module.exports = async function handler(req, res) {
  applySecurityHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }
  if (!enforceRateLimit(req, res, "cron_alerts", 10)) return;

  const cronSecret = String(process.env.CRON_SECRET || "").trim();
  const auth = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  const adminAuthorized = isAdminRequest(req);
  const cronAuthorized = Boolean(cronSecret && auth && safeCompare(auth, cronSecret));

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
