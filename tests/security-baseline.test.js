const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "security-baseline-test-secret-at-least-32-characters";
process.env.CORS_ORIGINS = "http://localhost:5500";
process.env.COOKIE_SAME_SITE = "strict";
process.env.COOKIE_SECURE = "false";
process.env.API_RATE_LIMIT_MAX = "100";
process.env.AUTH_RATE_LIMIT_MAX = "50";

const { createApp } = require("../server/app");

let server;
let baseUrl;

test.before(async () => {
  server = createApp().listen(0);
  await once(server, "listening");
  const address = server.address();
  baseUrl = "http://127.0.0.1:" + address.port;
});

test.after(async () => {
  if (!server) return;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("liveness probe responds without requiring a database connection", async () => {
  const response = await fetch(baseUrl + "/api/health/live");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("readiness probe reports unavailable database without exposing connection details", async () => {
  const response = await fetch(baseUrl + "/api/health/ready");
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.equal(body.status, "not-ready");
  assert.equal(body.error, "DATABASE_UNAVAILABLE");
  assert.equal(JSON.stringify(body).includes("mongodb"), false);
});

test("API responses include a generated request ID and disable caching", async () => {
  const response = await fetch(baseUrl + "/api/health");
  assert.match(response.headers.get("x-request-id") || "", /^[0-9a-f-]{36}$/i);
  assert.match(response.headers.get("cache-control") || "", /no-store/i);
  assert.equal(response.headers.get("pragma"), "no-cache");
});

test("Helmet security headers are present", async () => {
  const response = await fetch(baseUrl + "/api/health");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.ok(response.headers.get("referrer-policy"));
  assert.ok(response.headers.get("x-frame-options"));
});

test("allowed frontend origin receives credentialed CORS headers", async () => {
  const response = await fetch(baseUrl + "/api/health", {
    headers: { Origin: "http://localhost:5500" }
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), "http://localhost:5500");
  assert.equal(response.headers.get("access-control-allow-credentials"), "true");
});

test("untrusted browser origins are rejected before the route executes", async () => {
  const response = await fetch(baseUrl + "/api/health", {
    headers: { Origin: "https://attacker.example" }
  });
  const body = await response.json();
  assert.equal(response.status, 403);
  assert.equal(body.error, "UNTRUSTED_ORIGIN");
  assert.ok(body.requestId);
});

test("untrusted origins cannot submit state-changing API requests", async () => {
  const response = await fetch(baseUrl + "/api/auth/login", {
    method: "POST",
    headers: {
      Origin: "https://attacker.example",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ email: "demo@example.test", password: "not-a-real-password" })
  });
  assert.equal(response.status, 403);
});

test("browser mutations require a matching CSRF cookie and header", async () => {
  const tokenResponse = await fetch(baseUrl + "/api/auth/csrf", {
    headers: { Origin: "http://localhost:5500" }
  });
  assert.equal(tokenResponse.status, 200);
  const tokenBody = await tokenResponse.json();
  assert.match(tokenBody.csrfToken || "", /^[A-Za-z0-9_-]{43}$/);
  const csrfCookie = (tokenResponse.headers.get("set-cookie") || "").split(";")[0];
  assert.match(csrfCookie, /^mindcommon_csrf=/);

  const missing = await fetch(baseUrl + "/api/auth/register", {
    method: "POST",
    headers: {
      Origin: "http://localhost:5500",
      Cookie: csrfCookie,
      "Content-Type": "application/json"
    },
    body: "{}"
  });
  assert.equal(missing.status, 403);
  assert.equal((await missing.json()).error, "CSRF_INVALID");

  const mismatched = await fetch(baseUrl + "/api/auth/register", {
    method: "POST",
    headers: {
      Origin: "http://localhost:5500",
      Cookie: csrfCookie,
      "X-CSRF-Token": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      "Content-Type": "application/json"
    },
    body: "{}"
  });
  assert.equal(mismatched.status, 403);
  assert.equal((await mismatched.json()).error, "CSRF_INVALID");

  const accepted = await fetch(baseUrl + "/api/auth/register", {
    method: "POST",
    headers: {
      Origin: "http://localhost:5500",
      Cookie: csrfCookie,
      "X-CSRF-Token": tokenBody.csrfToken,
      "Content-Type": "application/json"
    },
    body: "{}"
  });
  assert.equal(accepted.status, 400);
  assert.notEqual((await accepted.json()).error, "CSRF_INVALID");
});

test("cookie-authenticated mutations without a CSRF proof are rejected even without Origin", async () => {
  const response = await fetch(baseUrl + "/api/auth/logout", {
    method: "POST",
    headers: { Cookie: "mindcommon_session=fake-session" }
  });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "CSRF_INVALID");
});

test("malformed JSON errors do not expose parser internals", async () => {
  const tokenResponse = await fetch(baseUrl + "/api/auth/csrf", {
    headers: { Origin: "http://localhost:5500" }
  });
  const tokenBody = await tokenResponse.json();
  const csrfCookie = (tokenResponse.headers.get("set-cookie") || "").split(";")[0];
  const response = await fetch(baseUrl + "/api/auth/login", {
    method: "POST",
    headers: {
      Origin: "http://localhost:5500",
      Cookie: csrfCookie,
      "X-CSRF-Token": tokenBody.csrfToken,
      "Content-Type": "application/json"
    },
    body: "{"
  });
  const text = await response.text();
  assert.equal(response.status, 400);
  assert.match(text, /not valid JSON/i);
  assert.equal(/SyntaxError|Unexpected end|at JSON/i.test(text), false);
});
