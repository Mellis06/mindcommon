# API and browser integration (v0.4)

This is a development prototype. It stores account credentials and governance workflow metadata for a synthetic-only demonstration. It does not store or serve mental-health records.

## Requirements and local setup

- Node.js 20 or later.
- MongoDB instance for local development.
- Environment variables from \`.env.example\`.

1. Run \`npm install\`.
2. Copy \`.env.example\` to \`.env\`.
3. Set \`JWT_SECRET\` to a random secret of at least 32 characters.
4. Point \`MONGODB_URI\` to a development-only database.
5. Start the API with \`npm run dev\`.
6. Serve the repository root on port 5500 using \`python3 -m http.server 5500\`.
7. Open \`http://localhost:5500\`.

The frontend API URL is configured by the \`mindcommon-api-base\` meta tag in \`index.html\`; the local default is \`http://localhost:4000/api\`. \`CORS_ORIGINS\` must contain the exact browser origin, such as \`http://localhost:5500\`.

## Authentication and browser sessions

Public registration creates a \`member\` account only. A client cannot select or assign its own role. Reviewer/admin accounts require a trusted provisioning process.

- \`POST /api/auth/register\` — \`{ name, email, password }\`; password minimum 12 characters.
- \`POST /api/auth/login\` — \`{ email, password }\`.
- \`GET /api/auth/me\` — returns the current authenticated account.
- \`POST /api/auth/logout\` — clears the session cookie.

Successful registration and login set the \`mindcommon_session\` HttpOnly cookie. The JWT is not returned in JSON, \`localStorage\`, or \`sessionStorage\`. The browser uses \`credentials: include\` for API calls.

Cookie settings are configured using \`COOKIE_SAME_SITE\`, \`COOKIE_SECURE\`, and optional \`COOKIE_DOMAIN\`. The local defaults are intended for the documented localhost setup. Production requires HTTPS and a reviewed cookie/CORS configuration. If frontend and API are on genuinely cross-site domains, \`SameSite=None\` requires \`COOKIE_SECURE=true\`.

State-changing browser requests with an Origin header are accepted only from an origin listed in \`CORS_ORIGINS\`. Requests without an Origin header are retained for controlled CLI/server-to-server development. Do not interpret CORS as a replacement for authentication or authorisation.

## Governance endpoints

### Consent records

- \`GET /api/consents/me\` — returns the signed-in account's consent history.
- \`POST /api/consents\` — append a record: \`{ purpose, status, noticeVersion }\`.
- Purpose: \`programme | research | ai\`.
- Status: \`granted | withdrawn\`.

A new consent choice appends a record; it does not overwrite prior history. Approval checks the latest record for the requested purpose.

### Access requests

In this demonstration, a signed-in member may propose a synthetic demo use for a named recipient organisation and purpose. A reviewer/community steward then reviews the proposal.

- \`GET /api/access-requests\` — members see their own requests; reviewers/admins see the review queue.
- \`POST /api/access-requests\` — submit \`{ recipientName, recipientOrganisation, purpose, scope, rationale }\`. Scope must be \`synthetic-demo\`.
- \`POST /api/access-requests/:id/review\` — reviewer/admin only; body: \`{ status, reviewNote }\`.

Approval is blocked unless the latest purpose-specific consent record is granted. Self-review is blocked, and the decision update is conditional on the request still being pending. Approval is a workflow decision only: **there is no data retrieval or data export endpoint**.

### Audit events

- \`GET /api/audit-events/me\` — returns up to 100 events performed by or concerning the signed-in account.
- Audit events are created by backend workflows. No application update/delete routes are exposed.

This is append-only at the application layer, not cryptographically immutable. Database administrators and infrastructure operators can still alter stored data.

## Reviewer setup for local testing

Create a second fictional account through the browser. In the local development environment only, use:

\`\`\`bash
ALLOW_LOCAL_ROLE_PROMOTION=true npm run promote:local-role -- reviewer@example.test reviewer
\`\`\`

The account must already exist. The helper refuses to run when \`NODE_ENV=production\`. Do not use this helper as a production role-management process. Production reviewer provisioning needs an authorised, audited administrative procedure with identity verification and separation of duties.

## Security controls included

- Helmet security headers.
- Explicit CORS origin allow-list with credential support.
- Origin checks for state-changing browser requests.
- HttpOnly session cookie; JWT not exposed to browser JavaScript.
- JSON request size limit and strict Zod body validation.
- bcrypt password hashing.
- Short-lived JWT with issuer/audience verification.
- Authentication rate limiting.
- Member role by default; privileged roles are not selectable through public registration.
- No real-data or data-export endpoint.

## Not yet implemented

- Password reset, email verification, MFA, session revocation, and rate-limited account recovery.
- Formal reviewer provisioning and organisational tenancy.
- Dedicated CSRF token mechanism; current browser protection combines SameSite cookie settings with Origin allow-list checks.
- Field-level policy engine and real data-release enforcement.
- Cryptographically tamper-evident audit architecture and external monitoring.
- Automated integration tests using an isolated MongoDB test database.
- Production deployment hardening, backups, incident response, privacy/legal/ethics review, and independent penetration testing.

Do not connect this service to real participants or health datasets.


## Admin user management

All endpoints below require an authenticated account with the \`admin\` role and no outstanding forced password change. A reviewer or member receives HTTP 403.

- \`GET /api/admin/users?page=1&limit=25&q=name-or-email&role=member\` — paginated account directory. The optional role filter accepts \`member\`, \`reviewer\`, or \`admin\`. The response includes user ID, name, email, role, registration date, and whether a password change is required. Passwords and hashes are never returned.
- \`POST /api/admin/users/:id/reset-password\` — resets a member or reviewer account.

### Administrative password reset behaviour

1. The API generates a random temporary password and stores only its bcrypt hash.
2. All existing sessions for that account are invalidated through a session-version increment.
3. The account is marked as requiring a password change.
4. The temporary password is returned once in the authenticated admin response and is not written to the audit record.
5. The user must sign in with the temporary password and set a new password before reaching the rest of the application.

The administrator must deliver the temporary password through a verified private channel. The application does not send email because no mail provider is configured. The interface blocks self-reset and resets of other admin accounts; administrator recovery needs a separate, verified process.

This is an administrative recovery feature, not self-service "forgot password". A production self-service flow requires verified email delivery, one-time expiring reset tokens stored as hashes, abuse controls, and appropriate notification.

## Authentication throttling

Registration and login have separate rate-limit counters. Only unsuccessful requests count towards the limit. Defaults are 50 failed attempts per route per 15 minutes in development and 10 in production.

- \`AUTH_RATE_LIMIT_MAX\` sets the maximum failed attempts for each route.
- \`AUTH_RATE_LIMIT_WINDOW_MS\` sets the time window in milliseconds.

The limits are in-memory for this single-process prototype. Restarting the API clears the in-memory counters; a multi-instance production service should use a shared rate-limit store.

## Local admin setup

Create an account through the app, then promote that account in the local development database:

\`\`\`bash
ALLOW_LOCAL_ROLE_PROMOTION=true npm run promote:local-role -- admin@example.test admin
\`\`\`

Sign out and back in to refresh the role shown in the session. The role-promotion helper refuses to run when \`NODE_ENV=production\`.


## Forgot-password recovery for local development

If the only administrator has forgotten their password and cannot use the authenticated admin reset endpoint, use the local recovery helper from an interactive development Terminal:

\`\`\`bash
ALLOW_LOCAL_PASSWORD_RESET=true npm run reset:local-password -- "registered-email@example.com"
\`\`\`

The script connects to the database in \`MONGODB_URI\`, confirms the account email and an explicit \`RESET\` phrase, then prompts twice for a new password without echoing it to the terminal. It stores only a bcrypt hash, clears any forced-change flag, increments the session version to invalidate previous sessions, and leaves the account role unchanged.

The command refuses to run when \`NODE_ENV=production\`, requires an explicit opt-in environment variable, and must be run directly in an interactive terminal. It does not expose a public HTTP endpoint. Verify the email address and database URI before running it. Never paste the password into a shell command or commit it to a file.


## Community governance API (v0.5)

All routes require an authenticated account and a completed required password change.

### Proposals

- \`GET /api/governance/proposals?status=all&page=1&limit=50\` — lists proposals. \`status\` may be \`all\`, \`open\`, or \`closed\`.
- \`POST /api/governance/proposals\` — creates an open proposal using \`{ title, category, description }\`.

Allowed categories: \`data-use\`, \`consent\`, \`community-representation\`, \`benefit-sharing\`, \`transparency\`, \`safeguarding\`, and \`other\`.

### Community feedback

- \`POST /api/governance/proposals/:id/responses\` — submits or revises the signed-in account's current response using \`{ stance, comment }\`.

Allowed stances: \`support\`, \`concern\`, \`question\`, and \`suggestion\`. Each account has one current response per proposal and may revise it while the discussion is open. A unique database index enforces that constraint.

All signed-in members see aggregate counts and their own response. Individual comments are returned only to reviewer/admin accounts, without contributor identity fields. The system does not display member names or email addresses beside feedback.

### Moderation

- \`POST /api/governance/proposals/:id/moderate\` — reviewer/admin only; body \`{ status, note }\`, where status is \`open\` or \`closed\`.

A status change requires a written note of at least 20 characters. Closing a discussion stops new or revised responses but preserves existing contributions and moderation history. Reopening requires a recorded reason.

### Interpretation and safeguards

The response categories and their counts are deliberation aids, not a poll or voting system. They do not establish community-wide agreement, collective consent, research ethics approval, or authorisation to process or share data. A real governance process still requires community-defined representation, accessibility, facilitation, conflict-of-interest rules, appeals, safeguarding, moderation procedures, and benefit-sharing agreements.

Proposal titles, descriptions, and comments are visible to signed-in accounts. The UI asks users not to include personal or health information, but automated detection/redaction is not implemented. This API must remain synthetic/demo-only.


## Community representation and accountability API (v0.6)

All routes below require authentication and a completed forced password change.

### Membership records

- \`GET /api/representation/memberships\` — members see their own records; reviewers/admins see the directory with account names and roles but not email addresses.
- \`POST /api/representation/memberships\` — request membership: \`{ communityName, participationType, reason }\`.
- \`POST /api/representation/memberships/:id/leave\` — member marks their own pending/active membership as left.
- \`POST /api/representation/memberships/:id/review\` — admin only; body: \`{ status, note, publicSummary }\`, status \`active | rejected\`.

Community names and participation types are self-declared. Membership is not identity verification or proof of community endorsement. Admins cannot approve or reject their own membership request.

### Representative nominations

- \`GET /api/representation/nominations\` — members see their own nominations and submitted/appointed nominations in their active community labels; reviewers/admins see all.
- \`POST /api/representation/nominations\` — self-nominate using \`{ membershipId, roleTitle, mandate, selectionMethod, selectionDescription }\`. An active membership is required.
- \`POST /api/representation/nominations/:id/withdraw\` — withdraw the member's own pending nomination.
- \`POST /api/representation/nominations/:id/decision\` — reviewer/admin only; body: \`{ status, note, publicSummary }\`, status \`appointed | not-appointed\`.

Selection methods include \`community-defined\`, \`open-call\`, \`consensus\`, \`election\`, \`appointment\`, and \`other\`. The applicant records the method the community says it used or proposes to use. The software does not impose or conduct any selection method. Reviewers cannot decide their own nomination. Appointment requires an active membership and a reviewed conflict-of-interest declaration; \`recusal-required\` blocks appointment under the current mandate.

### Conflict-of-interest declarations

- \`GET /api/representation/conflicts\` — a member sees only their own declarations; reviewers/admins can inspect declarations for review.
- \`POST /api/representation/nominations/:id/conflict-declaration\` — candidate declares \`{ hasConflict, category, description, mitigationPlan }\`.
- \`POST /api/representation/conflicts/:id/review\` — reviewer/admin only; body: \`{ status, note }\`, status \`cleared | mitigation-agreed | recusal-required\`.

A no-conflict declaration can only be marked cleared. A candidate cannot review their own declaration. Private disclosure detail is not copied into the public decision register.

### Decision register

- \`GET /api/representation/decisions\` — returns up to 100 public-safe decision summaries. It does not return account IDs, email addresses, or private conflict details. It indicates the role of the decision-maker, outcome, public summary, and whether the signed-in account can appeal.

Decision records are append-only through the application routes. An appeal creates a subsequent decision record; it does not overwrite the original record.

### Appeals

- \`GET /api/representation/appeals\` — members see their own appeals; reviewers/admins see submitted appeals.
- \`POST /api/representation/decisions/:id/appeals\` — only the account recorded as directly affected may appeal; body: \`{ grounds, statement, requestedOutcome }\`.
- \`POST /api/representation/appeals/:id/review\` — reviewer/admin only; body: \`{ status, note, implementationNote? }\`, status \`upheld | varied | dismissed\`. The original decision-maker and appellant cannot adjudicate the appeal. A varied outcome requires a follow-up action.

No appeal deadline is imposed unless a future community-approved policy sets one. For a varied appeal outcome, the administrator must implement and verify the follow-up action manually; the prototype does not automatically change the underlying membership or nomination record.

## Governance caveats

This module does not verify community identity, membership eligibility, lived experience, organisational authority, or representative legitimacy. It does not conduct elections or assign formal powers to representatives. Communities must define their own selection and accountability procedures through co-design. Do not use real personal or mental-health data in this prototype.


## Community representation and accountability API (v0.6)

All routes below require authentication and a completed forced password change.

### Membership records

- \`GET /api/representation/memberships\` — members see their own records; reviewers/admins see the directory with account names and roles but not email addresses.
- \`POST /api/representation/memberships\` — request membership: \`{ communityName, participationType, reason }\`.
- \`POST /api/representation/memberships/:id/leave\` — member marks their own pending/active membership as left.
- \`POST /api/representation/memberships/:id/review\` — admin only; body: \`{ status, note, publicSummary }\`, status \`active | rejected\`.

Community names and participation types are self-declared. Membership is not identity verification or proof of community endorsement. Admins cannot approve or reject their own membership request.

### Representative nominations and terms

- \`GET /api/representation/nominations\` — members see their own nominations and nominations in their active community labels; reviewers/admins see all.
- \`POST /api/representation/nominations\` — self-nominate using \`{ membershipId, roleTitle, mandate, selectionMethod, selectionDescription }\`. An active membership is required.
- \`POST /api/representation/nominations/:id/withdraw\` — withdraw the member's own pending nomination.
- \`POST /api/representation/nominations/:id/decision\` — reviewer/admin only; body: \`{ status, note, publicSummary, termStart?, termEnd? }\`, status \`appointed | not-appointed\`. Optional term dates use \`YYYY-MM-DD\`.
- \`POST /api/representation/nominations/:id/end-term\` — the appointed representative may resign; a reviewer/admin may record an end of appointment. Body: \`{ note, publicSummary }\`.

Selection methods include \`community-defined\`, \`open-call\`, \`consensus\`, \`election\`, \`appointment\`, and \`other\`. The applicant records the method the community says it used or proposes to use. The software does not impose or conduct any selection method. Reviewers cannot decide their own nomination. Appointment requires an active membership and a reviewed conflict-of-interest declaration; \`recusal-required\` blocks appointment under the current mandate.

### Conflict-of-interest declarations

- \`GET /api/representation/conflicts\` — a member sees only their own declarations; reviewers/admins can inspect declarations for review.
- \`POST /api/representation/nominations/:id/conflict-declaration\` — candidate declares \`{ hasConflict, category, description, mitigationPlan }\`.
- \`POST /api/representation/conflicts/:id/review\` — reviewer/admin only; body: \`{ status, note }\`, status \`cleared | mitigation-agreed | recusal-required\`.

A no-conflict declaration can only be marked cleared. A candidate cannot review their own declaration. Private disclosure detail is not copied into the public decision register.

### Decision register

- \`GET /api/representation/decisions\` — returns up to 100 public-safe decision summaries. It does not return account IDs, email addresses, or private conflict details. It indicates the role of the decision-maker, outcome, public summary, and whether the signed-in account can appeal.

Decision records are append-only through the application routes. An appeal creates a subsequent decision record; it does not overwrite the original record.

### Appeals

- \`GET /api/representation/appeals\` — members see their own appeals; reviewers/admins see submitted appeals.
- \`POST /api/representation/decisions/:id/appeals\` — only the account recorded as directly affected may appeal; body: \`{ grounds, statement, requestedOutcome }\`.
- \`POST /api/representation/appeals/:id/review\` — reviewer/admin only; body: \`{ status, note, implementationNote? }\`, status \`upheld | varied | dismissed\`. The original decision-maker and appellant cannot adjudicate the appeal. A varied outcome requires a follow-up action.

No appeal deadline is imposed unless a future community-approved policy sets one. For a varied appeal outcome, the administrator must implement and verify the follow-up action manually; the prototype does not automatically change the underlying membership or nomination record.

## Governance caveats

This module does not verify community identity, membership eligibility, lived experience, organisational authority, or representative legitimacy. It does not conduct elections or assign formal powers to representatives. Communities must define their own selection and accountability procedures through co-design. Do not use real personal or mental-health data in this prototype.


## Community governance policy API (v0.7)

All endpoints require authentication and a completed required password change.

### Read published policies

- \`GET /api/community-policies\` — returns community policy records visible to signed-in users, including the active configuration, active version, version history, and any pending proposal. Published rules can be read before a person requests membership.

### Submit a policy proposal

- \`POST /api/community-policies\` — requires an active membership in the named community.
- Body shape:

\`\`\`json
{
  "communityName": "Advocate Group",
  "rationale": "Why this policy is needed and how it was developed by the community.",
  "configuration": {
    "membership": {
      "approvalRequired": true,
      "allowedParticipationTypes": ["community-member", "community-worker"],
      "eligibilityStatement": "Published eligibility criteria for this community."
    },
    "representation": {
      "allowedSelectionMethods": ["community-defined", "consensus"],
      "selfNominationAllowed": true,
      "termRequired": false,
      "minimumTermMonths": null,
      "maximumTermMonths": null
    },
    "decisionMaking": {
      "allowedMethods": ["deliberation", "consensus"],
      "processDescription": "How decisions are discussed and recorded."
    },
    "conflicts": {
      "declarationRequired": true,
      "independentReviewRequired": true
    },
    "appeals": {
      "enabled": true,
      "windowDays": 30
    }
  }
}
\`\`\`

The configuration is validated strictly. At least one participation type, selection method, and decision method must be selected. Term minimums cannot exceed maximums. If appeals are disabled, \`windowDays\` must be null. The two conflict safeguards must both remain true.

### Activate a policy

- \`POST /api/community-policies/:id/activate\` — reviewer/admin only; the reviewer must be different from the proposer.
- Body: \`{ adoptionMethod, decisionMethod, adoptionSummary }\`.
- Adoption methods: \`community-deliberation | consensus | election | appointment | other\`.
- The adoption summary is published in the decision register. The active policy update is conditional on the version against which the proposal was drafted, preventing a stale proposal from overwriting a newer version.

### Reject or withdraw a proposal

- \`POST /api/community-policies/:id/reject\` — reviewer/admin only, and cannot be performed by the proposer; body: \`{ note, publicSummary, decisionMethod }\`.
- \`POST /api/community-policies/:id/cancel\` — the proposer may withdraw their own pending proposal.

Rejected and withdrawn proposals are preserved in proposal history. They do not change the active policy.

### What the active policy enforces

- Membership requests are checked against the allowed participation types. If approval is required, the request remains pending; otherwise it becomes active under the published policy.
- Self-nomination is blocked when disabled. A nominated representative's selection method must be allowed.
- Appointment term dates are required when the policy requires terms or defines a minimum/maximum duration. Duration limits are checked on the server.
- Decision methods are checked against the active policy for membership review, nomination decisions, conflict review, appointment end/resignation, and appeal adjudication.
- Appeal settings are copied to each new governance decision. An enabled appeal window sets a deadline; null means no fixed deadline. When appeals are disabled, new decisions are not appealable through this workflow.

### Versioning and safeguards

Each formal governance decision records the policy version in effect. Policy changes apply to future actions and do not silently rewrite past decisions. When no policy has been activated, the v0.6 prototype defaults remain in effect.

The eligibility statement and described decision process are community-published text. They are not automated verification of identity, membership eligibility, consensus, election results, or authority. Conflict-of-interest declaration and independent review remain required and cannot be disabled by policy configuration.


## Governance operations API (v0.8)

All operations endpoints require an authenticated account and a completed required password change.

### Meeting proposals and schedules

- \`GET /api/operations/meetings\` — members see meetings in their active communities. Reviewers/admins can see all meetings or filter with \`?communityKey=<key>\`.
- \`POST /api/operations/meetings\` — active member proposes a meeting; reviewer/admin may create it as scheduled directly.
- Body: \`{ communityName, title, purpose, startsAt, endsAt, format, venueDetails, agendaItems }\`.
- \`startsAt\` and \`endsAt\` are ISO date-time strings with an explicit timezone offset. Formats: \`in-person | online | hybrid\`.
- Agenda items use \`{ title, description }\`. Each agenda title must be 5–140 characters.
- Members' submissions start as \`proposed\`; reviewer/admin submissions are scheduled after policy checks.
- \`POST /api/operations/meetings/:id/schedule\` — reviewer/admin only; body \`{ startsAt, endsAt, format, venueDetails, agendaItems? }\`. Enforces future start time, policy notice period, and agenda rules.
- \`POST /api/operations/meetings/:id/cancel\` — proposer or reviewer/admin; body \`{ note }\`. Completed/cancelled meetings cannot be cancelled again.

### Attendance

- \`GET /api/operations/meetings/:id/attendance\` — reviewer/admin sees the roster; a member sees only their own attendance row and aggregate counts.
- \`POST /api/operations/meetings/:id/attendance\` — reviewer/admin only; body \`{ records: [{ userId, status }] }\`.
- Attendance statuses: \`present | apology | absent | observer\`.
- The submission must include every currently active community member exactly once. A successful save finalises the attendance register. Updating the attendance register again records a new change and refreshes the finalisation timestamp.

### Minutes and completion

- \`POST /api/operations/meetings/:id/minutes\` — reviewer/admin only; body \`{ minutesSummary }\`.
- The meeting becomes \`completed\`. The active policy version recorded with that meeting determines whether a substantive minutes summary and a finalised attendance register are required.
- Minutes are public to active community members. Do not include personal, identifiable health, or confidential case details.

### Resolutions

- \`GET /api/operations/resolutions[?communityKey=<key>]\` — active members see their community's public resolutions; reviewers/admins can view all or filter.
- \`POST /api/operations/meetings/:id/resolutions\` — reviewer/admin only and only after the meeting is completed.
- Body: \`{ agendaItemTitle, title, publicSummary, decisionMethod, outcome }\`.
- Outcomes: \`adopted | deferred | not-adopted | referred\`.
- Decision methods and agenda-link requirements are checked against the policy version attached to the meeting, not a later version.

### Active member directory and action register

- \`GET /api/operations/members?communityKey=<key>\` — returns active community account IDs, names, and participation types to active members of that community and authorised moderators. Email addresses are not returned.
- \`GET /api/operations/actions[?communityKey=<key>]\` — returns public action records and progress summaries.
- \`POST /api/operations/resolutions/:id/actions\` — reviewer/admin only; body \`{ ownerUserId, title, description, dueAt }\`. The assigned owner must have active membership in the resolution's community.
- \`POST /api/operations/actions/:id/update\` — assigned owner or reviewer/admin; body \`{ status, note }\`.
- Action statuses: \`open | in-progress | blocked | completed | cancelled\`. Only a reviewer/admin can cancel an action. Owners cannot reopen a completed/cancelled action; an authorised moderator may change its status with a recorded note.

### Operations and policy compliance report

- \`GET /api/operations/reports/:communityKey\` — active member or reviewer/admin.
- Returns aggregate meeting, resolution and action counts, the active policy version, and findings for missing required records, meeting notice, decision-method/agenda mismatches, inactive action owners, and overdue actions.
- The report examines up to 200 meetings, 300 resolutions, and 500 actions per community request. Findings are operational checks, not a legal or ethics compliance certification.

## v0.8 policy configuration

The community policy configuration adds an \`operations\` object:

\`\`\`json
{
  "operations": {
    "agendaRequired": true,
    "minutesRequired": true,
    "attendanceRecordRequired": true,
    "resolutionsRequireAgendaItem": true,
    "minimumMeetingNoticeHours": 24
  }
}
\`\`\`

The minimum notice may be set from 0 to 720 hours or to \`null\` for no fixed minimum. Older v0.7 policy versions receive v0.8 operational defaults where these fields are absent. Governance meetings record a policy version, and resolutions use that meeting's policy version for decision-method and agenda-link checks.


## Community research and data access governance API (v0.9)

All routes below require authentication and completion of any mandatory password change. Review actions require the reviewer/admin role and active membership in the affected community. A sponsor cannot review their own proposal. The workflow requires distinct people for community review, external ethics evidence recording, agreement countersignature, final access review and grant activation.

### Research proposals

- \`GET /api/research/proposals[?communityKey=<key>]\` — active members see proposal records for their communities; reviewers see communities where they have active membership; admins can view all.
- \`POST /api/research/proposals\` — active community member sponsors a proposal.
- Scope is fixed to \`synthetic-demo\`; purposes are \`research | ai\`; access modes are \`aggregate-only | synthetic-records\`.
- Data categories are limited to \`synthetic-governance-metadata | synthetic-consent-metadata | synthetic-operations-metadata\`.
- Requests contain a public summary, research question, methodology, retention/deletion plan, security/minimisation plan, participant safeguards, a fixed future-real-data acknowledgement, and a benefit-sharing plan with at least one dated commitment.
- Requested duration is subject to the community policy's maximum grant duration (up to 90 days).

### Independent review stages

- \`POST /api/research/proposals/:id/community-review\` — reviewer/admin with active membership; body \`{ outcome, decisionMethod, publicSummary, internalNote }\`. Outcome: \`approved | rejected\`. Decision method is checked against the proposal's recorded policy version.
- \`POST /api/research/proposals/:id/ethics-evidence\` — a different reviewer/admin records an external body's determination; body \`{ status, bodyName, evidenceReference, determinationSummary }\`. Status: \`evidence-confirmed | not-required-confirmed | rejected\`. MINDCOMMON records the evidence reference; it does not act as an ethics committee or decide that a project is exempt.
- \`POST /api/research/proposals/:id/agreement/accept\` — proposal sponsor acknowledges the standard prototype data-use conditions.
- \`POST /api/research/proposals/:id/agreement/countersign\` — a different reviewer/admin records the second acknowledgement; body \`{ acknowledgement }\`. This is a prototype acknowledgement, not an electronic legal signature or substitute for a negotiated agreement.
- \`POST /api/research/proposals/:id/access-review\` — a different reviewer/admin makes the final access decision; body \`{ outcome, decisionNote, publicSummary }\`. Outcome: \`approved | rejected\`.
- \`POST /api/research/proposals/:id/activate\` — a further independent reviewer/admin activates a time-limited synthetic-demo grant after all earlier gates have passed.
- \`POST /api/research/proposals/:id/withdraw\` — the proposal sponsor can withdraw the proposal. Any active or suspended grant attached to it is revoked.

### Grants and lifecycle controls

- \`GET /api/research/grants\` — community members see grant summaries for their communities; admins can view all.
- \`POST /api/research/grants/:id/revoke\` — grantee or authorised moderator; body \`{ reason }\`.
- \`POST /api/research/grants/:id/suspend\` — independent reviewer/admin with active community membership; body \`{ reason }\`.
- Grants are automatically marked expired when their expiry time is reached and the grant list/report is read.
- Leaving the sponsoring community automatically suspends the grantee's active grants. A suspended grant is not reactivated automatically.
- Grant scope is fixed to \`synthetic-demo\`. There is no data query, download, export, token or underlying-record endpoint.

### Usage reports and incident handling

- \`GET /api/research/usage-reports\` — grantees see their own reports; reviewers/admins see reports for their communities.
- \`POST /api/research/grants/:id/usage-reports\` — grantee only; body: \`{ periodStart, periodEnd, syntheticRecordsUsed, purposeComplianceConfirmed, publicOutputSummary, benefitProgressSummary, incidentReported, incidentSummary, containsPersonalData }\`.
- The reporting period must fall within the grant period and cannot overlap an earlier report.
- \`purposeComplianceConfirmed\` must be \`true\`; \`containsPersonalData\` must be \`false\`.
- If \`incidentReported\` is true, a substantive incident summary is required and the grant is automatically suspended.
- \`POST /api/research/usage-reports/:id/review\` — independent reviewer/admin with active membership; body \`{ status, reviewNote }\`. Status: \`accepted | follow-up-required\`.

### Benefit-sharing commitments

- \`GET /api/research/benefit-commitments\` — active members can see commitments for their communities; reviewers/admins can review them.
- \`POST /api/research/benefit-commitments/:id/update\` — responsible grantee or authorised moderator; body \`{ status, note }\`. Status: \`planned | in-progress | completed | blocked\`.
- Commitments are created from the approved proposal's benefit plan when the grant is activated.

### Community research report

- \`GET /api/research/report/:communityKey\` — active community member, or admin.
- Returns aggregate proposal, grant, report and benefit-commitment counts, overdue-report/commitment counts, and a fixed \`realDataAccessEnabled: false\` indicator.
- This is an operational summary, not legal, ethics, or community-legitimacy certification.

## v0.9 research policy configuration

The community policy gains:

\`\`\`json
{
  "research": {
    "communityReviewRequired": true,
    "ethicsEvidenceRequired": true,
    "benefitPlanRequired": true,
    "independentReviewRequired": true,
    "participantConsentRequiredForFutureRealData": true,
    "maximumGrantDays": 90,
    "usageReportIntervalDays": 30
  }
}
\`\`\`

The five safeguard flags are fixed to \`true\` and cannot be disabled. Communities may set the maximum grant duration from 1–90 days and usage-report interval from 7–90 days. Legacy policy records receive these defaults.

