const crypto = require("node:crypto");
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");
const { rateLimit } = require("express-rate-limit");
const { validateEnvironment } = require("./config/env");
const authRoutes = require("./routes/auth");
const consentRoutes = require("./routes/consents");
const accessRequestRoutes = require("./routes/accessRequests");
const auditRoutes = require("./routes/audit");
const adminRoutes = require("./routes/admin");
const governanceRoutes = require("./routes/governance");
const representationRoutes = require("./routes/representation");
const communityPolicyRoutes = require("./routes/communityPolicies");
const operationsRoutes = require("./routes/operations");
const researchRoutes = require("./routes/research");
const { getJwtSecret } = require("./middleware/auth");

function requestTelemetry(req, res, next) {
  const requestId = crypto.randomUUID();
  const startedAt = process.hrtime.bigint();
  req.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");

  res.on("finish", () => {
    const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const routePath = req.route && req.route.path
      ? String(req.baseUrl || "") + String(req.route.path)
      : req.path;

    // Deliberately exclude IP addresses, query strings, cookies, tokens, headers,
    // request bodies, account identifiers and health/research content.
    const event = {
      level: "info",
      event: "http.request",
      requestId,
      method: req.method,
      route: routePath,
      status: res.statusCode,
      durationMs: Math.round(elapsedMs * 100) / 100
    };
    process.stdout.write(JSON.stringify(event) + "\n");
  });

  next();
}

function createApp() {
  const config = validateEnvironment();
  getJwtSecret();

  const app = express();
  app.disable("x-powered-by");
  app.set("query parser", "simple");
  if (config.trustProxy > 0) app.set("trust proxy", config.trustProxy);

  app.use(requestTelemetry);
  app.use(helmet({
    hsts: config.production
      ? { maxAge: 31536000, includeSubDomains: true, preload: false }
      : false
  }));

  app.use(cors({
    origin(origin, callback) {
      if (!origin || config.corsOrigins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 600
  }));

  app.use("/api", (req, res, next) => {
    const origin = req.get("origin");
    if (origin && !config.corsOrigins.includes(origin)) {
      return res.status(403).json({
        error: "UNTRUSTED_ORIGIN",
        message: "This origin is not authorised to access the API.",
        requestId: req.requestId
      });
    }

    // Browser state-changing requests must carry an explicitly allowed Origin.
    // Origin-less calls remain available for controlled CLI/server-to-server use.
    if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && origin && !config.corsOrigins.includes(origin)) {
      return res.status(403).json({
        error: "UNTRUSTED_ORIGIN",
        message: "This browser origin is not allowed to change data.",
        requestId: req.requestId
      });
    }
    next();
  });

  const apiLimiter = rateLimit({
    windowMs: config.apiRateLimitWindowMs,
    limit: config.apiRateLimitMax,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: (req) => /^\/health(?:\/|$)/.test(req.path),
    handler: (req, res) => res.status(429).json({
      error: "API_RATE_LIMITED",
      message: "Too many requests. Wait before trying again.",
      requestId: req.requestId
    })
  });
  app.use("/api", apiLimiter);

  app.use(express.json({ limit: "100kb", strict: true }));
  app.use(cookieParser());

  // Liveness is independent of MongoDB so an orchestrator can distinguish a
  // running process from a process ready to accept application traffic.
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", service: "mindcommon-api", mode: "prototype" });
  });
  app.get("/api/health/live", (req, res) => {
    res.json({ status: "ok" });
  });
  app.get("/api/health/ready", (req, res) => {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ status: "not-ready", error: "DATABASE_UNAVAILABLE", requestId: req.requestId });
    }
    res.json({ status: "ready" });
  });

  const authLimiter = rateLimit({
    windowMs: config.authRateLimitWindowMs,
    limit: config.authRateLimitMax,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (req, res) => res.status(429).json({
      error: "RATE_LIMITED",
      message: "Too many unsuccessful authentication attempts. Wait for the limit window to reset.",
      requestId: req.requestId
    })
  });

  // Separate counters prevent registration attempts from consuming the login allowance.
  app.post("/api/auth/register", authLimiter);
  app.post("/api/auth/login", authLimiter);
  app.use("/api/auth", authRoutes);
  app.use("/api/consents", consentRoutes);
  app.use("/api/access-requests", accessRequestRoutes);
  app.use("/api/audit-events", auditRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/governance", governanceRoutes);
  app.use("/api/representation", representationRoutes);
  app.use("/api/community-policies", communityPolicyRoutes);
  app.use("/api/operations", operationsRoutes);
  app.use("/api/research", researchRoutes);

  app.use((req, res) => {
    res.status(404).json({
      error: "NOT_FOUND",
      message: "API route not found.",
      requestId: req.requestId
    });
  });

  app.use((error, req, res, next) => {
    const rawStatus = Number(error.status || error.statusCode || 500);
    const status = Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus <= 599 ? rawStatus : 500;
    const isBadJson = error instanceof SyntaxError && Object.prototype.hasOwnProperty.call(error, "body");
    const message = status === 413
      ? "The request body is too large."
      : (isBadJson ? "The request body is not valid JSON." : "The request could not be processed.");

    // Never log exception messages, request data, database errors or secrets.
    process.stderr.write(JSON.stringify({
      level: "error",
      event: "http.request_failed",
      requestId: req.requestId || null,
      status,
      errorType: String(error.name || "Error").slice(0, 80)
    }) + "\n");

    res.status(status).json({
      error: status >= 500 ? "INTERNAL_ERROR" : "BAD_REQUEST",
      message,
      requestId: req.requestId || null
    });
  });

  return app;
}

module.exports = { createApp, requestTelemetry };
