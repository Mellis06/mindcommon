const test = require("node:test");
const assert = require("node:assert/strict");
const { validateEnvironment, parseOrigins } = require("../server/config/env");

const productionEnv = () => ({
  NODE_ENV: "production",
  JWT_SECRET: "v1-production-test-secret-with-more-than-32-characters",
  MONGODB_URI: "mongodb+srv://demo:demo@cluster.example.test/mindcommon",
  CORS_ORIGINS: "https://app.example.org"
});

test("development configuration uses bounded secure defaults", () => {
  const config = validateEnvironment({
    NODE_ENV: "development",
    JWT_SECRET: "development-test-secret-with-more-than-32-characters",
    CORS_ORIGINS: "http://localhost:5500"
  });
  assert.equal(config.production, false);
  assert.equal(config.cookieSameSite, "strict");
  assert.equal(config.cookieSecure, false);
  assert.equal(config.authRateLimitMax, 50);
  assert.equal(config.apiRateLimitMax, 1000);
});

test("production configuration requires exact HTTPS origins and a TLS MongoDB URI", () => {
  const config = validateEnvironment(productionEnv());
  assert.equal(config.production, true);
  assert.equal(config.cookieSecure, true);
  assert.deepEqual(config.corsOrigins, ["https://app.example.org"]);
});

test("production refuses to start without an allowed frontend origin", () => {
  const env = productionEnv();
  env.CORS_ORIGINS = "";
  assert.throws(() => validateEnvironment(env), /CORS_ORIGINS/);
});

test("production refuses non-HTTPS browser origins", () => {
  const env = productionEnv();
  env.CORS_ORIGINS = "http://app.example.org";
  assert.throws(() => validateEnvironment(env), /HTTPS/);
});

test("production refuses MongoDB URIs without TLS", () => {
  const env = productionEnv();
  env.MONGODB_URI = "mongodb://db.example.test:27017/mindcommon";
  assert.throws(() => validateEnvironment(env), /TLS/);
});

test("weak and placeholder JWT secrets are rejected", () => {
  const env = productionEnv();
  env.JWT_SECRET = "short";
  assert.throws(() => validateEnvironment(env), /32 characters/);
  env.JWT_SECRET = "replace-with-a-random-secret-at-least-32-characters";
  assert.throws(() => validateEnvironment(env), /unique random secret/);
});

test("common copy-paste JWT placeholders are rejected", () => {
  const env = productionEnv();
  env.JWT_SECRET = "replace-this-with-a-unique-random-secret-of-at-least-32-characters";
  assert.throws(() => validateEnvironment(env), /unique random secret/);
});

test("SameSite=None requires Secure cookies", () => {
  const env = productionEnv();
  env.COOKIE_SAME_SITE = "none";
  env.COOKIE_SECURE = "false";
  assert.throws(() => validateEnvironment(env), /COOKIE_SECURE=true/);
});

test("rate limits and proxy trust settings reject out-of-range values", () => {
  const env = productionEnv();
  env.API_RATE_LIMIT_MAX = "1";
  assert.throws(() => validateEnvironment(env), /API_RATE_LIMIT_MAX/);
  env.API_RATE_LIMIT_MAX = "300";
  env.TRUST_PROXY = "99";
  assert.throws(() => validateEnvironment(env), /TRUST_PROXY/);
});

test("origin parser rejects paths, wildcard and invalid entries", () => {
  assert.throws(() => parseOrigins("https://app.example.org/dashboard"), /exact origin/);
  assert.throws(() => parseOrigins("*"), /exact origin|wildcard/i);
  assert.throws(() => parseOrigins("not-a-url"), /exact origin/);
});
