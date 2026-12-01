# MINDCOMMON

**Community-owned mental health data and responsible AI governance infrastructure.**

MINDCOMMON is an early-stage, open-source public-interest technology project exploring how communities in Nigeria can exercise meaningful control over mental-health-related data: why it is collected, who can access it, how it may be shared, and whether it may be used in research or AI development.

> **Status: prototype / research and co-design stage.** This repository is not a clinical system, health-record platform, or production data service. Do not enter real personal, patient, or mental-health information. The application is restricted to synthetic/demo governance metadata.

### Fail-closed synthetic policy decision engine

A pure policy decision engine now evaluates a future synthetic data-plane request against requester membership, protocol and policy versions, purpose, resource, allowed operation, category scope, expiry, revocation and current participant consent. A separate in-memory synthetic aggregate adapter checks that decision before reading mock metadata and returns counts only. Neither component is wired to the live access-request API or any external dataset. See [policy enforcement design](docs/POLICY-ENFORCEMENT-DESIGN.md).

## Mozilla Embedded Fellowship direction (2027–2028)

MINDCOMMON is being developed as an independent open-source public-interest project aligned with the Slum & Rural Health Initiative (SRHIN) host challenge in Mozilla Foundation's 2027–2028 Embedded Fellowship RFP. The challenge is to explore community-owned tools for mental-health data governance, consent, privacy and benefit-sharing.

MINDCOMMON is the governance layer around mental-health data and AI use. It is not a clinical service, screening tool or replacement for a host programme. The current implementation is a synthetic-data governance prototype; it does not retrieve, export or process real participant records, and it does not yet enforce permissions inside an external data environment.

The SRHIN relationship is a proposed Fellowship alignment, not a claim of endorsement, partnership or pilot approval. Any host integration and community activity must be agreed with SRHIN and the people affected.

Read:
- [Mozilla/SRHIN Fellowship alignment](docs/MOZILLA-SRHIN-ALIGNMENT.md)
- [Product strategy](docs/PRODUCT-STRATEGY.md)
- [Policy enforcement design](docs/POLICY-ENFORCEMENT-DESIGN.md)

## What is in the repository

- A responsive browser workspace with sign-in and registration.
- API-backed, purpose-specific consent records and withdrawal history.
- Participant-initiated synthetic-data access proposals.
- Reviewer/admin queue with rationale and recorded decisions.
- API-backed audit history visible to the person concerned.
- Architecture, data-governance, API, threat-model, and roadmap documentation.

These are prototype workflows, not legally sufficient consent or production-grade security guarantees.

## Local development

Requirements: Node.js 20+ and a local MongoDB instance.

1. Install dependencies: \`npm install\`
2. Copy \`.env.example\` to \`.env\`.
3. Set a unique random \`JWT_SECRET\` of at least 32 characters.
4. Confirm \`MONGODB_URI\` points only to a development database.
5. Keep \`CORS_ORIGINS\` set to the exact frontend origin used below.
6. Start the API: \`npm run dev\`
7. In a second terminal, serve the repository root: \`python3 -m http.server 5500\`
8. Open \`http://localhost:5500\` in your browser.

The frontend reads its API base URL from the \`mindcommon-api-base\` meta tag in \`index.html\`. The default is \`http://localhost:4000/api\`. Change this value for your own environment.

Run checks with \`npm run check\` and \`npm test\`.

## Test participant and reviewer workflows

1. Create a fictional demo account through the browser registration form.
2. Use the Consent page to grant the purpose you intend to propose.
3. Submit an access proposal. The scope is fixed to \`synthetic-demo\`.
4. To test the review queue locally, sign out and create or use a second fictional account.
5. Promote that second account in your isolated development database with the guarded local helper:

\`\`\`bash
ALLOW_LOCAL_ROLE_PROMOTION=true npm run promote:local-role -- reviewer@example.test reviewer
\`\`\`

The account must already exist. The helper refuses to run in \`NODE_ENV=production\` and requires an explicit local opt-in. Public registration cannot create reviewer or administrator accounts.

## Browser authentication

The browser uses an HttpOnly session cookie with credentialed requests. Browser mutations use a double-submit CSRF token obtained from GET /api/auth/csrf and sent as X-CSRF-Token. The JWT is not exposed to browser JavaScript or placed in Web Storage. Browser mutation requests must originate from an origin listed in \`CORS_ORIGINS\`. For deployments on genuinely cross-site frontend/API domains, configure HTTPS, \`COOKIE_SECURE=true\`, \`COOKIE_SAME_SITE=none\`, and the exact frontend origin; review the deployment threat model before doing so.

## Safety and data handling

- Use synthetic data for development, screenshots, tests, and demos.
- Never commit personal data, patient data, credentials, API keys, private keys, or production database dumps.
- Do not connect this prototype to a real mental-health programme or dataset.
- This API does not expose a participant health-record retrieval or export endpoint.
- A future pilot requires documented community participation, appropriate consent processes, safeguarding, an assessment of applicable Nigerian data-protection obligations, independent security review, and relevant ethics approvals.
- A consent withdrawal must be applied to future processing covered by that consent, subject to properly reviewed legal retention requirements. It does not automatically erase all historical audit evidence.

## Project principles

1. Human dignity and meaningful participation.
2. Data minimisation and purpose limitation.
3. Privacy and security by design.
4. Clear accountability and explainability.
5. Community oversight and fair benefit-sharing.
6. Open documentation and reusable public-interest infrastructure.
7. No automated diagnosis or clinical decision-making.

## Contributing

Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Early contributions should focus on documentation, threat modelling, accessibility, synthetic-data tests, and governance design.

## License

The source code is released under the MIT License. See [LICENSE](LICENSE).

## Contact and collaboration

MINDCOMMON is being developed as an independent public-interest project. Any proposed institutional host, community partner, or pilot site remains subject to direct discussion and written agreement. No organisation should be understood as endorsing this repository unless it has explicitly said so.


## Admin account management (v0.4)

Accounts are visible only to users with the \`admin\` role. To enable the local admin screen for a trusted development account, first register that account, then run the local-only role helper against the development database:

\`\`\`bash
ALLOW_LOCAL_ROLE_PROMOTION=true npm run promote:local-role -- admin@example.test admin
\`\`\`

Sign out and sign back in. The **User management** navigation item will then appear. The admin screen supports paginated account listing and name/email search. Password hashes and passwords are never included in the user-list response.

An administrator may reset a member or reviewer account. The API invalidates that account's existing sessions, generates a random temporary password, and shows it once to the administrator. The target account must set a new password at the next sign-in. The administrator must deliver the temporary password using a verified private channel. It is not emailed automatically.

For safety, the admin UI does not allow an administrator to reset their own password or another administrator's password. Use a separately verified recovery procedure for admin account recovery.

The local helper and admin role are for controlled development only. Do not promote accounts or issue temporary passwords on an internet-accessible demo deployment.

## Authentication throttling

Registration and login use separate rate-limit counters. Successful requests do not consume the failed-attempt allowance. The defaults are 50 unsuccessful attempts per route per 15 minutes in development and 10 per route per 15 minutes in production. Configure \`AUTH_RATE_LIMIT_MAX\` and \`AUTH_RATE_LIMIT_WINDOW_MS\` in \`.env\` for a local test environment; restart the API after changing them.


### Forgot the only local admin password?

For a development database only, reset the account password interactively without putting the new password in shell history:

\`\`\`bash
ALLOW_LOCAL_PASSWORD_RESET=true npm run reset:local-password -- "registered-email@example.com"
\`\`\`

Confirm the account email and type \`RESET\`; enter the new password twice when prompted (the characters are hidden). This does not change the account role. It is disabled when \`NODE_ENV=production\`.


## Community governance workflows (v0.5)

The Community governance workspace now supports:
- Member-created proposals about data use, consent, representation, benefit-sharing, transparency, and safeguarding.
- Structured feedback: support, concern, question, or suggestion.
- One current, revisable response per account for each open proposal.
- Aggregate response summaries for all signed-in members.
- Reviewer/admin-only inspection of individual comments without contributor name or email.
- Reviewer/admin close and reopen actions with a written moderation reason and a visible moderation history.

These responses are deliberative contributions, **not votes**. Counts must not be interpreted as community-wide agreement, consent, ethics approval, or authorisation to use data. Proposals and comments are visible to signed-in accounts; do not include personal, identifying, patient, or mental-health information. The project still requires real community co-design to define representation, appeals, moderation standards, and benefit-sharing rules.


## Community representation and accountability (v0.6)

The v0.6 prototype adds:
- Self-requested community membership records, with administrator review.
- Self-nomination for a representative role by a member with an active membership.
- A recorded selection method chosen by the applicant/community (community-defined, open call, consensus, election, appointment, or other). No selection method is imposed by the software.
- A conflict-of-interest declaration for each nomination. Details are visible only to the candidate and authorised reviewers/admins.
- Reviewer/admin nomination decisions, with a separate public summary and internal review note.
- A public-safe decision register with appeal eligibility shown only to the account recorded as directly affected.
- Appeals and an adjudication record. The original decision remains in the register; an appeal outcome is a subsequent record.

### Governance limitations

Community names and participation types are self-declared. A membership record does not verify identity, lived experience, or organisational authority. A representative appointment record does not prove that a community has endorsed the person or that the selection process was legitimate. Communities must define their own membership, representation, term, selection, and accountability rules.

The current prototype supports self-nomination, not third-party nomination. It does not conduct elections, count votes, select representatives automatically, or grant application-admin permissions to representatives.

Conflict declarations are restricted to the candidate and authorised reviewers/admins. The public decision register contains a generic outcome summary for conflict reviews, not the private declaration.

An appeal may be submitted by the account recorded as directly affected while the decision's appeal window is open. No community-wide appeal time limit is imposed by this prototype. If an appeal outcome is "varied", the follow-up action is recorded but the underlying membership or appointment record is not automatically changed; an authorised administrator must implement and verify it.

These features are workflow scaffolding, not a complete or independently validated community-governance model. Community co-design, safeguarding, representation criteria, conflict-management policy, appeal standards, accessibility, and legal/ethics review remain necessary before any real-world use.


## Community representation and accountability (v0.6)

The v0.6 prototype adds:
- Self-requested community membership records, with administrator review.
- Self-nomination for a representative role by a member with an active membership.
- A recorded selection method chosen by the applicant/community (community-defined, open call, consensus, election, appointment, or other). No selection method is imposed by the software.
- Optional appointment term start/end dates, representative resignation, and moderator-recorded end of appointment.
- A conflict-of-interest declaration for each nomination. Details are visible only to the candidate and authorised reviewers/admins.
- Reviewer/admin nomination decisions, with a separate public summary and internal review note.
- A public-safe decision register with appeal eligibility shown only to the account recorded as directly affected.
- Appeals and an adjudication record. The original decision remains in the register; an appeal outcome is a subsequent record.

### Governance limitations

Community names and participation types are self-declared. A membership record does not verify identity, lived experience, or organisational authority. A representative appointment record does not prove that a community has endorsed the person or that the selection process was legitimate. Communities must define their own membership, representation, term, selection, and accountability rules.

The current prototype supports self-nomination, not third-party nomination. It does not conduct elections, count votes, select representatives automatically, or grant application-admin permissions to representatives.

Conflict declarations are restricted to the candidate and authorised reviewers/admins. The public decision register contains a generic outcome summary for conflict reviews, not the private declaration.

An appeal may be submitted by the account recorded as directly affected while the decision's appeal window is open. No community-wide appeal time limit is imposed by this prototype. If an appeal outcome is "varied", the follow-up action is recorded but the underlying membership or appointment record is not automatically changed; an authorised administrator must implement and verify it.

These features are workflow scaffolding, not a complete or independently validated community-governance model. Community co-design, safeguarding, representation criteria, conflict-management policy, appeal standards, accessibility, and legal/ethics review remain necessary before any real-world use.


## Community governance policy engine (v0.7)

MINDCOMMON v0.7 adds versioned, per-community policy configuration.

A member with an active membership can propose a policy for that community. A different authorised reviewer must activate or reject the proposal and record the community adoption method and public explanation. A proposal is not active merely because it was submitted.

Each policy version can configure:
- Membership approval requirement, permitted participation types, and a published eligibility statement.
- Permitted representative-selection methods, whether self-nomination is allowed, and optional or required term dates with minimum/maximum durations.
- Permitted decision methods and a description of the community's decision procedure.
- Appeal availability and an optional 1–365 day deadline. A blank deadline means no fixed deadline.
- Conflict-of-interest declaration and independent review remain mandatory safeguards and cannot be disabled in this prototype.

The active policy version is recorded on subsequent governance decisions. A new version applies to future actions; previous decisions retain their recorded policy version and appeal settings.

When no active policy exists, MINDCOMMON retains the v0.6 prototype defaults. Eligibility statements and declared community processes are published policy text, not proof of identity, eligibility, consensus, election results, or community authority.

Policy proposals and policy history are visible to signed-in users. A community must review its policy before using it for any real governance process. No real participant or mental-health data should be used.


## Governance operations and transparency (v0.8)

MINDCOMMON v0.8 adds a community operations workspace for meeting proposals and schedules, attendance records, public minutes, resolutions, assigned follow-up actions, and operational policy checks.

### Meeting and accountability workflow

1. An active community member proposes a meeting with a purpose, proposed date/time, format, and agenda.
2. An authorised reviewer/admin schedules the proposal, subject to the active policy's meeting notice and agenda rules. Reviewers/admins may also schedule a meeting directly.
3. Authorised reviewers/admins record attendance for every currently active member and finalise the register. Individual attendance records are restricted; community members see aggregate counts.
4. An authorised reviewer/admin publishes a public minutes summary and completes the meeting. The active policy may require both minutes and a finalised attendance register.
5. Resolutions are recorded against a completed meeting. The system checks the decision method against the policy version recorded for the meeting and can require a link to a published agenda item.
6. Follow-up actions are assigned to active community members with due dates. The assigned owner or an authorised moderator records progress updates.

### Operations policy settings

Communities can configure whether an agenda, public minutes summary, attendance register, and agenda-linked resolutions are required, plus a minimum meeting notice period from 0 to 720 hours. Existing v0.7 policy records receive v0.8 operational defaults when the new fields are absent.

### Operations report

The community report summarises meetings, resolutions, and action-item status. It flags missing agenda/minutes/attendance records, short meeting notice, resolutions that do not match their recorded policy version, missing agenda links, overdue actions, and open actions assigned to accounts without current active membership.

These checks are workflow indicators, not a legal compliance certification, an ethics approval, proof of community legitimacy, or proof that a meeting's decisions were valid.

### Privacy boundary

Individual attendance details are visible only to authorised reviewers/admins; an ordinary member can see only their own attendance record and aggregate counts. Published minutes, resolution summaries, and action updates are community-facing, so contributors must not enter personal or mental-health case information. No real participant data should be used in this prototype.


## Community research and data access governance (v0.9)

MINDCOMMON v0.9 adds a research governance workflow for proposing community-scoped protocols, receiving community feedback, recording protocol-specific participant choices, reviewing time-limited access requests, recording synthetic-only usage declarations, and tracking community benefit-sharing commitments.

### Research governance workflow

1. An active community member submits a protocol with a public summary, research questions, methods, output plan, synthetic data categories, retention limit, applicant-reported ethics position, and proposed community benefit commitments.
2. Active community members can submit one current support, concern, question, or suggestion response. Feedback totals are visible to community members; individual comments are limited to authorised reviewers/admins.
3. A different authorised reviewer/admin who is also an active member of the affected community records the decision, method, internal note, and public summary.
4. After approval, active community members can grant or withdraw consent for the approved protocol version and selected synthetic categories.
5. The protocol owner can request a purpose- and category-bound access authorisation. Current protocol-specific consent is checked before submission, before approval, and before each usage declaration.
6. An approved access authorisation has a fixed expiry, capped by both the community policy and protocol retention limit. It can be revoked by the applicant or an authorised moderator.
7. The protocol owner records usage declarations and progress against community benefit commitments. These are applicant reports, not independently verified activity or benefit delivery.
8. Community members can see aggregate protocol, access, usage and benefit-sharing counts for their community.

### Synthetic-only boundary

The only data scope supported in v0.9 is \`synthetic-demo\`. Permitted category labels are synthetic demographic, synthetic programme activity, synthetic consent metadata, and synthetic governance metadata. The API does not include a participant-record retrieval, export, download, or data-release endpoint. Approval is therefore a governance authorisation record for the prototype, not an actual release of participant data.

### Community research policy

The versioned community policy now includes mandatory community review, benefit-sharing requirements, ethics-reference recording requirements, maximum access duration, and a minimum protocol review period. Community review cannot be disabled. Older policy versions receive defaults when the new research settings are absent.

### Ethics and benefit reporting

Ethics positions are recorded as reported by the applicant. A reference supplied by an applicant is not independently verified by this software. A community protocol approval is not an ethics committee approval, regulatory permission, clinical approval, or endorsement of a real-world study. Benefit commitment progress, including a "reported delivered" status, is likewise a statement by the protocol owner and is not independently verified.

See [docs/API.md](docs/API.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and [docs/DATA-GOVERNANCE.md](docs/DATA-GOVERNANCE.md) for details.


## Privacy, security and production readiness (v1.0)

MINDCOMMON v1.0 strengthens the application baseline with:
- fail-fast environment validation, including production HTTPS origin, secure cookie, JWT secret and MongoDB TLS requirements;
- request IDs, cache-control protections, redacted structured request/error logs and safer error responses;
- an API-wide request limiter plus independent registration and login throttles;
- liveness and readiness probes that do not expose connection details;
- bounded MongoDB connection settings and TLS in production;
- graceful shutdown;
- Node.js 20 and 22 CI coverage, CodeQL analysis configuration and Dependabot updates;
- a security policy, privacy inventory and production-readiness checklist.

This is a **security-hardening development milestone, not a production certification**. The API does not expose participant health-record retrieval or export. Real mental-health data remains out of scope until the required community, ethics, privacy, legal, safeguarding and independent security gates are completed.

### Runtime configuration

Copy \`.env.example\` to \`.env\` and set a unique random \`JWT_SECRET\`. For local development:

\`\`\`bash
npm install
npm run check
npm test
npm run dev
\`\`\`

The backend exposes:
- \`GET /api/health/live\` — process liveness;
- \`GET /api/health/ready\` — MongoDB readiness (returns HTTP 503 when the database is unavailable);
- \`GET /api/health\` — compatibility health response.

For production, set \`NODE_ENV=production\`, use a TLS-enabled MongoDB URI, exact HTTPS values in \`CORS_ORIGINS\`, \`COOKIE_SECURE=true\`, and a hosting-provider secret manager. See [docs/SECURITY-CONTROLS.md](docs/SECURITY-CONTROLS.md), [docs/PRIVACY-REVIEW.md](docs/PRIVACY-REVIEW.md), and [docs/PRODUCTION-READINESS.md](docs/PRODUCTION-READINESS.md).

Security issues should be reported privately as described in [SECURITY.md](SECURITY.md). Do not include real participant data, credentials or tokens in issues or pull requests.

### MongoDB-backed integration tests

The research-governance API integration suite uses a separate disposable MongoDB database. Set `MONGODB_TEST_URI` to a database with a distinct test name (for example, `mongodb://127.0.0.1:27017/mindcommon_test`) and explicitly set `MONGODB_TEST_ALLOW_DROP=true` before running `npm test` or `npm run test:integration`. The suite clears that database before running, and refuses to start without both safeguards, so **never point it at a shared, staging, production, or real-participant database**. When `MONGODB_TEST_URI` is absent, the database-backed suite is skipped; GitHub Actions supplies an isolated MongoDB service and the explicit opt-in automatically.
