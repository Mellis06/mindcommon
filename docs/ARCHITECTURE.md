# Architecture overview

## Current prototype

The first demonstration is a static browser application:

- `index.html`: page structure and navigation.
- `src/styles.css`: responsive presentation.
- `src/app.js`: synthetic in-memory state and demo interactions.

There is no API, authentication, server, database, or server-enforced access control in this version. Browser-local state is not a source of truth.

## Proposed service boundaries

The backend may be developed as a modular Node.js service once requirements and governance rules have been co-designed.

| Module | Responsibility | Required controls |
| --- | --- | --- |
| Identity and roles | Authenticate staff and participant-facing identities | Strong password hashing, session/token lifecycle, MFA for privileged roles |
| Consent registry | Store purpose-specific, versioned consent records | Actor, timestamp, notice version, scope, status, withdrawal |
| Access workflow | Submit, review, approve, deny, and expire access requests | Separation of duties, purpose checks, least privilege |
| Policy enforcement | Check authorisation at every protected operation | Server-side checks, deny by default, no UI-only controls |
| Audit service | Record security- and governance-relevant events | Restricted write path, monitoring, integrity strategy |
| Community governance | Record policies, membership, decisions, and appeals | Transparent process, representation, conflict declarations |

## Illustrative request flow

1. A requester submits a purpose, requested fields, duration, and protocol reference.
2. The service validates the request and records it as pending.
3. An authorised reviewer checks policy, consent, scope, and conflicts.
4. The decision and rationale are recorded.
5. A separate access-enforcement layer checks the approved scope at retrieval time.
6. Expiry, withdrawal, policy change, or revocation blocks future access as applicable.

An approved request record must not itself be treated as an access token. Do not return participant data from a demo endpoint.

## Data separation

A future design should assess whether identity information can be kept separately from programme or research records, using scoped identifiers and carefully controlled linkage. Re-identification risk must be considered even for data described as de-identified.

## Design constraints

- No real health or mental-health data during prototype development.
- No AI diagnosis, triage, treatment recommendation, or clinical decision support.
- No production deployment before governance, legal, ethics, privacy, and security review.
- Community and host approval are prerequisites to any proposed field pilot.


## Community governance deliberation module

The governance module separates three concepts:

1. **Proposal:** a policy question or safeguard raised by a signed-in member. It is visible to authenticated members and begins open for feedback.
2. **Response:** one current structured contribution per account and proposal. Responses can be revised while the proposal is open. All members see aggregate counts and their own contribution; reviewers/admins can inspect anonymous comment text.
3. **Moderation:** reviewers/admins can close or reopen a discussion with a written reason. The status change and reason are retained in moderation history and the audit trail.

This is a deliberation record, not a voting or consent mechanism. Aggregate counts are descriptive only. No proposal status automatically changes a consent record, grants data access, authorises research, or binds a community.

Contributor identity is not included in the individual feedback response returned to reviewers/admins. The database still retains the account reference for uniqueness, moderation integrity, and abuse investigation. This prototype does not yet implement reporting, appeals, moderator assignment, conflict declarations, or a community-defined representative-selection process.


## Community representation and accountability module

The v0.6 module separates five records:

1. **Community membership:** a self-requested association with a named community label, reviewed by an administrator. The label and participation type are self-declared and are not verification of identity or authority.
2. **Representative nomination:** a member with an active membership may self-nominate for a role and document the selection method and proposed mandate. The software supports multiple community-defined methods but does not conduct or mandate elections.
3. **Conflict-of-interest declaration:** private information associated with a nomination. It is visible to the candidate and authorised reviewers/admins, not ordinary community members or the public decision register.
4. **Governance decision:** an append-only public-safe record of membership, representative, conflict-review, or appeal outcomes. The record contains a public summary, outcome, decision-maker role, and affected-party linkage kept internal for appeal eligibility.
5. **Governance appeal:** submitted only by the account recorded as directly affected. The adjudicator cannot be the appellant or original decision-maker. An appeal outcome is recorded as a new decision rather than overwriting the original.

A "varied" appeal outcome records a required follow-up action, but it does not automatically mutate the underlying membership or nomination. An authorised administrator must implement and verify the change separately.

### Trust boundaries

- Member-submitted community names and selection descriptions are unverified.
- A role/appointment record is not proof of community legitimacy.
- Conflict disclosure text is sensitive governance information and should remain in the restricted route.
- The public decision register must use public summaries, not internal review notes or conflict details.
- Appeal eligibility is determined from the internal affected-account reference, which is never included in the public response.


## Community representation and accountability module

The v0.6 module separates five records:

1. **Community membership:** a self-requested association with a named community label, reviewed by an administrator. The label and participation type are self-declared and are not verification of identity or authority.
2. **Representative nomination:** a member with an active membership may self-nominate for a role and document the selection method and proposed mandate. The software supports multiple community-defined methods but does not conduct or mandate elections. Terms are optional and can be recorded; a representative may resign and an authorised moderator may record an end of appointment.
3. **Conflict-of-interest declaration:** private information associated with a nomination. It is visible to the candidate and authorised reviewers/admins, not ordinary community members or the public decision register.
4. **Governance decision:** an append-only public-safe record of membership, representative, conflict-review, or appeal outcomes. The record contains a public summary, outcome, decision-maker role, and affected-party linkage kept internal for appeal eligibility.
5. **Governance appeal:** submitted only by the account recorded as directly affected. The adjudicator cannot be the appellant or original decision-maker. An appeal outcome is recorded as a new decision rather than overwriting the original.

A "varied" appeal outcome records a required follow-up action, but it does not automatically mutate the underlying membership or nomination. An authorised administrator must implement and verify the change separately.

### Trust boundaries

- Member-submitted community names and selection descriptions are unverified.
- A role/appointment record is not proof of community legitimacy.
- Conflict disclosure text is sensitive governance information and should remain in the restricted route.
- The public decision register must use public summaries, not internal review notes or conflict details.
- Appeal eligibility is determined from the internal affected-account reference, which is never included in the public response.


## Community governance policy engine (v0.7)

The policy engine is per-community and versioned. Each community has one policy root record containing:
- the active version and active configuration;
- at most one pending proposal with the active version it was based on;
- activated version history;
- withdrawn/rejected proposal history.

A member with active membership can propose a configuration. Activation or rejection requires a different reviewer/admin and a recorded adoption/rejection explanation. Activation uses a conditional update against the proposal's base version. The pending proposal and active policy are updated in one MongoDB document operation, so a stale proposal cannot replace a newer active version.

### Policy enforcement boundaries

The active configuration is used by server routes, not only by form controls:
- membership request type and approval workflow;
- representative self-nomination and permitted selection method;
- required appointment dates and term duration limits;
- permitted decision methods;
- appeal availability and deadlines for decisions created after activation.

A decision stores the active policy version at the time it is created, along with the appeal state/deadline. A later policy version does not retroactively change the appeal eligibility already stored on a prior decision.

The conflict-of-interest declaration and independent reviewer requirements are fixed safeguards in this prototype, not configurable switches. The system does not verify the truth of eligibility statements, the legitimacy of a selection process, or the evidence of community adoption.

If no policy is active, the v0.6 fallback workflow remains in effect. Policy configuration does not create representative authority or grant application-admin privileges.


## Governance operations and transparency module (v0.8)

The operations module records five related resource types:

1. **Governance meeting:** proposed/scheduled/completed/cancelled lifecycle; purpose, schedule, format, agenda, policy version and public minutes summary.
2. **Attendance record:** one record per meeting and active member; changes are appended to its history. Individual attendance data is restricted to reviewers/admins, while members receive aggregate counts and may see their own record.
3. **Resolution:** a public-safe decision summary linked to a completed meeting and, where required by the policy, a specific agenda item. It records the policy version and decision method used.
4. **Action item:** a resolution-linked task assigned to an active member with a due date and append-only progress updates.
5. **Operations report:** aggregate counts plus policy-version-aware findings.

### Policy versioning

A meeting records the policy version active when it is scheduled. A resolution inherits the meeting's policy version. Compliance checks therefore use the historical policy configuration rather than applying a later policy retroactively.

### Access boundaries

- Active members can propose meetings and view published meeting information, public resolutions, action records, and aggregate attendance.
- Reviewers/admins schedule proposals, record attendance, publish minutes, record resolutions, assign actions, and moderate action updates.
- Only authorised reviewers/admins see individual attendance records.
- Only the assigned action owner or a reviewer/admin can update an action.
- The assigned action owner must be an active member of the community when the action is created.

### Public information and sensitive data

Meeting agendas, published minutes, resolutions, and progress notes are visible to community members. The interface instructs users not to include personal or mental-health case information, but automated sensitive-content detection is not implemented. This is a synthetic/demo prototype and should not receive real participant information.

### Limits of the compliance report

The report checks workflow records against configured meeting and decision rules. It does not establish quorum, verify attendance identity, authenticate elections or consensus, validate the legitimacy of a representative, certify legal compliance, or replace ethics review. Reports are limited to the first 200 meetings, 300 resolutions, and 500 action items for a community.


## Community research governance and data-use controls (v0.9)

The research module separates five record classes:

1. **Research protocol:** purpose, methods, permitted synthetic categories, retention limit, output plan, applicant-reported ethics position, community policy version and benefit commitments.
2. **Protocol feedback:** one current stance/comment per active member while a protocol is pending. Aggregate counts are community-visible; individual comments are restricted to reviewers/admins.
3. **Participant consent:** append-only grant/withdrawal history for one protocol version and one account. Consent applies only to selected categories within the approved protocol.
4. **Research access request:** purpose-, category-, protocol-version- and time-bound synthetic-demo authorisation record with review, consent-count snapshot, expiry and revocation.
5. **Usage declaration:** applicant-reported description of a declared synthetic-only operation, current consent count and public summary. It records a declaration only; it does not execute the operation.

### Approval chain

A protocol owner submits a research protocol. Active community members can respond. A separate reviewer/admin who is also an active member of the affected community, and is not the proposer, records an approval or rejection. The system writes the decision to the shared governance decision register and audit trail.

After protocol approval, community members may grant or withdraw protocol-specific consent. The protocol owner can then request a bounded synthetic-demo authorisation. An independent community reviewer checks the approved protocol, policy version, access duration and current category-specific consents. A successful request creates an approval record with an expiry, not a token or data-release mechanism.

### Consent and withdrawal checks

Consent is version-bound to the research protocol. The latest consent record per participant/protocol is used for eligibility counts. Access request submission, access review and each later usage declaration recheck that at least one current participant consent covers every requested category. Withdrawal therefore removes that participant from subsequent eligibility calculations.

The prototype does not implement a real data-processing engine, and it does not automatically contact external data stores or erase external datasets. Any future real-data integration would need enforceable revocation propagation and evidence of how previously derived outputs are handled.

### Policy versioning and research review

Protocol submissions record the community policy version active at submission. Access request submission is limited by that protocol version's retention, while access review also checks the currently active community duration/benefit rules. Governance decisions record the policy version used at review. Historical policy configurations are retained by the community policy engine.

### Privacy and visibility

- Community members see public protocol summaries, aggregate feedback totals, public access-request summaries, benefit progress and usage summaries.
- Individual feedback comments and internal review notes are restricted to authorised reviewers/admins.
- Access request rationale and internal review notes are restricted to the applicant and reviewers/admins.
- An individual sees their own protocol consent history.
- The API has no endpoint for downloading participant records or real mental-health data.

### Ethics and benefit-sharing evidence limits

Ethics approval/not-required positions and references are self-reported by applicants. The application does not connect to an ethics committee or verify approval documents. Benefit commitments and reported delivery are also applicant declarations. The workflow provides a record for community oversight, not independent assurance.


For separation of roles in the prototype, the protocol submitter is excluded from participant consent eligibility for that protocol. Consent eligibility also requires current active community membership; a former member's historic grant does not count toward a later access approval or usage declaration.


## Privacy, security and operational hardening (v1.0)

The v1.0 baseline adds an environment-validation layer that is used both by application startup and API construction. It rejects weak/placeholder JWT secrets, malformed or wildcard CORS origins, insecure production origins/cookies, invalid rate-limit and proxy settings, and production MongoDB URIs that do not declare TLS.

### HTTP request pipeline

1. A server-generated request ID is attached to the request and response.
2. Response cache directives are set to no-store.
3. Helmet adds standard response security headers.
4. CORS and an exact-origin gate reject untrusted browser origins.
5. A general API rate limiter applies to non-health endpoints.
6. JSON parsing is bounded; the cookie parser is applied before authentication routes.
7. Route-specific authentication throttles are applied independently to registration and login.
8. Error handling returns generic messages and logs only error type/status/request ID.

### Observability and data minimisation

Request logs exclude IP addresses, query strings, cookies, authorization headers, request bodies and health/research content. Error logs exclude exception messages and database diagnostics. Request IDs support correlation without acting as a credential.

### Database and process lifecycle

Production MongoDB connections use TLS, bounded pool settings and explicit timeouts. Automatic index creation is disabled in production, so required indexes must be applied and checked through a controlled deployment process. The process responds to SIGTERM/SIGINT, stops accepting new connections, closes idle connections and disconnects from MongoDB.

### Deployment boundaries

The built-in rate-limit store is per process and is insufficient as a shared control in a multi-instance deployment. Production hosting needs a shared store, exact proxy trust configuration, external secret management, centralised protected logging, backup/restore exercises and independent security review. The liveness/readiness probes are operational signals; they do not attest to application security or privacy compliance.
