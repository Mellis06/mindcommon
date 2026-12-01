const crypto = require("node:crypto");

const CSRF_COOKIE_NAME = "mindcommon_csrf";
const SESSION_COOKIE_NAME = "mindcommon_session";
const CSRF_HEADER_NAME = "x-csrf-token";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function csrfCookieOptions() {
  const sameSite = String(process.env.COOKIE_SAME_SITE || "strict").toLowerCase();
  const secure = process.env.COOKIE_SECURE === "true" || process.env.NODE_ENV === "production";
  if (!["strict", "lax", "none"].includes(sameSite)) {
    throw new Error("COOKIE_SAME_SITE must be strict, lax, or none");
  }
  if (sameSite === "none" && !secure) {
    throw new Error("COOKIE_SECURE=true is required when COOKIE_SAME_SITE=none");
  }
  const options = {
    httpOnly: false,
    secure,
    sameSite,
    path: "/api",
    maxAge: Number(process.env.JWT_COOKIE_MAX_AGE_MS || 60 * 60 * 1000)
  };
  if (process.env.COOKIE_DOMAIN) options.domain = process.env.COOKIE_DOMAIN;
  return options;
}

function isValidCsrfToken(value) {
  return typeof value === "string" && TOKEN_PATTERN.test(value);
}

function ensureCsrfCookie(req, res, next) {
  const existing = req.cookies && req.cookies[CSRF_COOKIE_NAME];
  if (isValidCsrfToken(existing)) {
    req.csrfToken = existing;
    return next();
  }
  const token = crypto.randomBytes(32).toString("base64url");
  req.csrfToken = token;
  res.cookie(CSRF_COOKIE_NAME, token, csrfCookieOptions());
  next();
}

function tokensMatch(cookieToken, headerToken) {
  if (!isValidCsrfToken(cookieToken) || !isValidCsrfToken(headerToken)) return false;
  const cookieBytes = Buffer.from(cookieToken, "utf8");
  const headerBytes = Buffer.from(headerToken, "utf8");
  return cookieBytes.length === headerBytes.length &&
    crypto.timingSafeEqual(cookieBytes, headerBytes);
}

function requireCsrf(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const hasSessionCookie = Boolean(req.cookies && req.cookies[SESSION_COOKIE_NAME]);
  const hasBrowserOrigin = Boolean(req.get("origin"));
  if (!hasSessionCookie && !hasBrowserOrigin) return next();
  const cookieToken = req.cookies && req.cookies[CSRF_COOKIE_NAME];
  const headerToken = req.get(CSRF_HEADER_NAME) || "";
  if (!tokensMatch(cookieToken, headerToken)) {
    return res.status(403).json({
      error: "CSRF_INVALID",
      message: "This request is missing a valid browser security token. Refresh the page and try again.",
      requestId: req.requestId || null
    });
  }
  next();
}

function clearCsrfCookie(res) {
  const options = csrfCookieOptions();
  delete options.maxAge;
  res.clearCookie(CSRF_COOKIE_NAME, options);
}

module.exports = { CSRF_COOKIE_NAME, ensureCsrfCookie, requireCsrf, clearCsrfCookie };
