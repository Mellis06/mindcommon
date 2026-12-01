# Security controls and deployment boundaries (v1.0)

This document records controls implemented in the MINDCOMMON v1.0 development branch and distinguishes them from controls that remain operational or externally dependent.

## Authentication and sessions

- Browser authentication uses an HttpOnly session cookie. Browser JavaScript does not read or store the JWT in Web Storage.
- Cookies are path-scoped to \`/api\` and use SameSite Strict by default.
- Production requires Secure cookies. SameSite None is rejected unless Secure is enabled.
- Passwords are hashed with bcryptjs using a work factor of 12.
- Public registration can create member accounts only.
- Roles are read from the database on authenticated requests; role values in a signed token are not treated as authoritative.
- A session-version value invalidates existing JWT sessions after password change or administrative password reset.
- Password reset forces the account to change its temporary password at the next sign-in.
- Password recovery for administrators is deliberately a separate, verified process.

## Request origin, headers and caching

- CORS uses an explicit exact-origin allow-list with credentials enabled only for those origins.
- Unlisted browser origins are rejected by the API origin gate.
- State-changing browser requests from unlisted origins are rejected. Origin-less requests remain available for controlled command-line/server-to-server development.
- Helmet sets standard security headers.
- API responses are marked \`Cache-Control: no-store\` and \`Pragma: no-cache\`.
- JSON requests are limited to 100 KB.
- Query-string parsing uses Express's simple parser.

This design uses SameSite cookies and Origin validation as browser request protections. It is not a substitute for an independent CSRF assessment, especially if a future deployment uses cross-site cookies.

## Throttling

- Registration and login have distinct rate-limit stores.
- Only unsuccessful authentication attempts count against those route-specific limits.
- A general API limiter also limits requests per client IP.
- Liveness and readiness probes are excluded from the general API limit.
- Limits are configurable through environment variables and use in-memory stores in this prototype.

**Production scaling limitation:** the built-in in-memory rate-limit store is per process. A multi-instance deployment must use a shared store such as Redis, configure trusted proxy hops correctly, and test rate-limit behaviour before exposure.

## Database connection

- Production requires a MongoDB URI using TLS (\`mongodb+srv\` or explicit \`tls=true\`).
- Production disables automatic index creation; deployment operators must create and verify required indexes as part of a controlled migration.
- Connection and socket timeouts and pool bounds are set explicitly.
- The application does not log database connection strings or request payloads.

## Logging and errors

- Each request receives a server-generated request ID returned in \`X-Request-Id\).
- Structured request logs contain request ID, method, route template/path, status and elapsed time.
- Request IP addresses, query strings, cookies, authorization headers, request bodies, passwords, and health/research narratives are excluded from request logs.
- Error logs include request ID, status and error type only. Internal exception messages are not returned to clients or written to application logs.
- A request ID is a correlation identifier, not an authentication credential.

## Health endpoints

- \`GET /api/health/live\` reports process liveness.
- \`GET /api/health/ready\` reports whether the MongoDB connection is ready. A failed check does not reveal connection details.
- \`GET /api/health\` remains available for compatibility.

Health endpoints should be protected by network policy or an ingress allow-list if deployment requirements demand it. They intentionally disclose no database host or credentials.

## Governance and health-data boundary

- The application currently does not expose a participant health-record retrieval, download, export, or data-release endpoint.
- Research and access records are synthetic-demo governance workflow records, not data access credentials.
- Consent counts and usage declarations are workflow checks and participant/applicant attestations, not evidence that an external data system enforced access restrictions.
- Ethics positions and benefit delivery are self-reported in the prototype.
- Do not connect these workflows to real mental-health data until a separate data plane, revocation enforcement, audit architecture, privacy assessment, ethics approvals, and security review exist.

## Remaining security work

- Shared rate-limit storage and centralised, access-controlled logging for multi-instance deployments.
- MFA and verified recovery for privileged accounts.
- An approved privileged-account lifecycle and break-glass recovery procedure.
- External secret-manager integration, secret rotation and key-management procedures.
- Database backup/restore tests, encryption-at-rest verification and retention/deletion runbooks.
- Independent penetration testing, threat-model review and data protection impact assessment.
- Browser end-to-end and MongoDB-backed integration tests.
- Review and pin GitHub Actions to verified commit SHAs; review CI permissions and dependency alerts.

## Browser CSRF protection

Cookie-authenticated browser mutations use a double-submit CSRF token. The API issues a random mindcommon_csrf cookie and returns the corresponding value through GET /api/auth/csrf. The browser sends that value in X-CSRF-Token; the middleware validates the fixed-length token format and compares the two values in constant time.

Browser-origin login and registration requests also require the token, preventing cross-site login submission. Cookie-authenticated mutations require it even when the request does not include Origin. Safe methods (GET, HEAD, OPTIONS) are excluded. Origin-less bearer/server clients without cookie authentication remain supported.

The session cookie remains HttpOnly. The CSRF cookie is not an authentication credential; it is readable by the frontend and scoped to /api. Review SameSite, Secure, domain and frontend/API topology settings for the actual deployment.
