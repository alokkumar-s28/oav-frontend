"use strict";

const { applySecurityHeaders, enforceRateLimit, parseJsonBody } = require("./_security");
const { handleParentContact } = require("./_session");

module.exports = async function handler(req, res) {
  applySecurityHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }
  if (!enforceRateLimit(req, res, "parent_contact", 20)) return;

  const body = parseJsonBody(req);
  if (body === null) {
    return res.status(400).json({ error: "Invalid JSON request body." });
  }
  try {
    return await handleParentContact(req, res, body);
  } catch (err) {
    return res.status(500).json({ error: err.message || "Internal server error." });
  }
};
