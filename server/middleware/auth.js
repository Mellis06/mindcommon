const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { clearCsrfCookie } = require("./csrf");

const SESSION_COOKIE = "mindcommon_session";

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must contain at least 32 characters");
  }
  return secret;
}

function cookieOptions() {
  const sameSite = (process.env.COOKIE_SAME_SITE || "strict").toLowerCase();
  const secure = process.env.COOKIE_SECURE === "true" || process.env.NODE_ENV === "production";
  if (!["strict", "lax", "none"].includes(sameSite)) {
    throw new Error("COOKIE_SAME_SITE must be strict, lax, or none");
  }
  if (sameSite === "none" && !secure) {
    throw new Error("COOKIE_SECURE=true is required when COOKIE_SAME_SITE=none");
  }

  const options = {
    httpOnly: true,
    secure,
    sameSite,
    path: "/api",
    maxAge: Number(process.env.JWT_COOKIE_MAX_AGE_MS || 60 * 60 * 1000)
  };
  if (process.env.COOKIE_DOMAIN) options.domain = process.env.COOKIE_DOMAIN;
  return options;
}

function setSessionCookie(res, user) {
  const token = jwt.sign(
    { sub: user._id.toString(), sv: Number(user.sessionVersion || 0) },
    getJwtSecret(),
    {
      expiresIn: process.env.JWT_EXPIRES_IN || "1h",
      issuer: "mindcommon-api",
      audience: "mindcommon-client"
    }
  );
  res.cookie(SESSION_COOKIE, token, cookieOptions());
}

function clearSessionCookie(res) {
  const options = cookieOptions();
  delete options.maxAge;
  res.clearCookie(SESSION_COOKIE, options);
  clearCsrfCookie(res);
}

function extractBearerToken(header) {
  if (typeof header !== "string" || header.length > 8192) return null;
  const prefix = "Bearer ";
  if (header.slice(0, prefix.length).toLowerCase() !== prefix.toLowerCase()) return null;
  const candidate = header.slice(prefix.length).trim();
  if (!candidate || candidate.length > 4096) return null;
  const segments = candidate.split(".");
  if (segments.length !== 3) return null;
  if (segments.some((segment) => !segment || !/^[A-Za-z0-9_-]+$/.test(segment))) return null;
  return candidate;
}

async function requireAuth(req, res, next) {
  try {
    const header = req.get("authorization") || "";
    const bearerToken = extractBearerToken(header);
    const cookieToken = req.cookies?.[SESSION_COOKIE];
    const token = cookieToken || bearerToken || "";

    const payload = jwt.verify(token, getJwtSecret(), {
      issuer: "mindcommon-api",
      audience: "mindcommon-client"
    });
    // Roles and session version are always read from the database, not trusted from the browser.
    const user = await User.findById(payload.sub)
      .select("_id name email role mustChangePassword sessionVersion");
    if (!user) return res.status(401).json({ error: "UNAUTHENTICATED", message: "The account is unavailable." });

    if (!Number.isSafeInteger(payload.sv) || payload.sv !== Number(user.sessionVersion || 0)) {
      return res.status(401).json({ error: "SESSION_REVOKED", message: "Your session has been revoked. Please sign in again." });
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
      return res.status(401).json({ error: "UNAUTHENTICATED", message: "Your session is invalid or expired. Please sign in again." });
    }
    next(error);
  }
}

function requirePasswordUpdated(req, res, next) {
  if (req.user?.mustChangePassword && req.path !== "/change-password") {
    return res.status(403).json({
      error: "PASSWORD_CHANGE_REQUIRED",
      message: "Your password was reset by an administrator. Change it before using the application."
    });
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "FORBIDDEN", message: "This role is not authorised for the requested action." });
    }
    next();
  };
}

module.exports = {
  requireAuth,
  requirePasswordUpdated,
  requireRole,
  setSessionCookie,
  clearSessionCookie,
  cookieOptions,
  getJwtSecret,
  extractBearerToken
};
