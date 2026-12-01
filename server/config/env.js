const PLACEHOLDER_SECRETS = new Set([
  "replace-with-a-random-secret-at-least-32-characters",
  "change-me",
  "secret",
  "password"
]);

function integerSetting(env, name, fallback, minimum, maximum) {
  const raw = env[name];
  const value = raw === undefined || raw === "" ? fallback : Number(raw);
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new Error(name + " must be an integer between " + minimum + " and " + maximum);
  }
  return value;
}

function booleanSetting(env, name, fallback) {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  if (raw === "true") return true;
  if (raw === "false") return false;
  throw new Error(name + " must be true or false");
}

function parseOrigins(raw) {
  const origins = String(raw || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const unique = Array.from(new Set(origins));

  for (const origin of unique) {
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error("CORS_ORIGINS must contain exact origin URLs, not paths or wildcard values");
    }
    if (parsed.origin !== origin || parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) {
      throw new Error("Each CORS_ORIGINS entry must be an exact origin, for example https://app.example.org");
    }
    if (origin === "*" || parsed.hostname === "*") {
      throw new Error("Wildcard browser origins are not allowed");
    }
  }
  return unique;
}

function validateEnvironment(env = process.env) {
  const nodeEnv = env.NODE_ENV || "development";
  if (!["development", "test", "production"].includes(nodeEnv)) {
    throw new Error("NODE_ENV must be development, test, or production");
  }

  const jwtSecret = env.JWT_SECRET || "";
  const looksLikePlaceholder = /(?:replace[-_ ]?(?:with|this|me)|your[-_ ]?secret|example[-_ ]?secret|change[-_ ]?me)/i.test(jwtSecret);
  if (jwtSecret.length < 32 || PLACEHOLDER_SECRETS.has(jwtSecret.toLowerCase()) || looksLikePlaceholder) {
    throw new Error("JWT_SECRET must be a unique random secret of at least 32 characters");
  }

  const production = nodeEnv === "production";
  const corsOrigins = parseOrigins(env.CORS_ORIGINS);
  if (production && corsOrigins.length === 0) {
    throw new Error("CORS_ORIGINS must contain at least one exact HTTPS frontend origin in production");
  }
  if (production && corsOrigins.some((origin) => !origin.startsWith("https://"))) {
    throw new Error("Every CORS_ORIGINS entry must use HTTPS in production");
  }

  const mongodbUri = String(env.MONGODB_URI || "").trim();
  if (production) {
    if (!mongodbUri) throw new Error("MONGODB_URI is required in production");
    const hasTls = /^mongodb\+srv:\/\//i.test(mongodbUri) || /[?&](?:tls|ssl)=true(?:&|$)/i.test(mongodbUri);
    if (!hasTls) throw new Error("Production MONGODB_URI must use MongoDB TLS (mongodb+srv or tls=true)");
  }

  const cookieSameSite = String(env.COOKIE_SAME_SITE || "strict").toLowerCase();
  if (!["strict", "lax", "none"].includes(cookieSameSite)) {
    throw new Error("COOKIE_SAME_SITE must be strict, lax, or none");
  }
  const cookieSecure = booleanSetting(env, "COOKIE_SECURE", production);
  if (production && !cookieSecure) {
    throw new Error("COOKIE_SECURE=true is required in production");
  }
  if (cookieSameSite === "none" && !cookieSecure) {
    throw new Error("COOKIE_SECURE=true is required when COOKIE_SAME_SITE=none");
  }

  const port = integerSetting(env, "PORT", 4000, 1, 65535);
  const trustProxy = integerSetting(env, "TRUST_PROXY", 0, 0, 3);
  const authRateLimitMax = integerSetting(env, "AUTH_RATE_LIMIT_MAX", production ? 10 : 50, 5, 200);
  const authRateLimitWindowMs = integerSetting(env, "AUTH_RATE_LIMIT_WINDOW_MS", 900000, 60000, 3600000);
  const apiRateLimitMax = integerSetting(env, "API_RATE_LIMIT_MAX", production ? 300 : 1000, 30, 10000);
  const apiRateLimitWindowMs = integerSetting(env, "API_RATE_LIMIT_WINDOW_MS", 60000, 10000, 3600000);
  const cookieMaxAgeMs = integerSetting(env, "JWT_COOKIE_MAX_AGE_MS", 3600000, 300000, 86400000);

  return Object.freeze({
    nodeEnv,
    production,
    port,
    trustProxy,
    mongodbUri,
    corsOrigins,
    cookieSameSite,
    cookieSecure,
    cookieDomain: String(env.COOKIE_DOMAIN || "").trim(),
    cookieMaxAgeMs,
    authRateLimitMax,
    authRateLimitWindowMs,
    apiRateLimitMax,
    apiRateLimitWindowMs
  });
}

module.exports = { validateEnvironment, integerSetting, booleanSetting, parseOrigins };
