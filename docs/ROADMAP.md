# Roadmap

The roadmap is provisional and should be revised through community and prospective-host co-design. Dates and deliverables are planning assumptions, not commitments by partner organisations.

## Stage 0 — Safe public foundation

- [x] Explain purpose, status, and prototype limitations.
- [x] Publish governance, architecture, and initial threat-model notes.
- [ ] Invite feedback from people with lived experience and relevant civil-society stakeholders.
- [ ] Identify independent privacy, security, legal, and ethics advisers.

## Stage 1 — Requirements and co-design

- [ ] Map stakeholders, power relationships, risks, and intended beneficiaries.
- [ ] Co-design consent language and governance procedures.
- [x] Implement an initial member proposal and structured feedback workflow with reviewer/admin moderation.
- [ ] Define community representation, appeals, moderation standards, and benefit-sharing rules with affected communities.
- [ ] Agree measurable outcomes and safe evaluation methods.
- [ ] Confirm any host or community partnership in writing before describing it as established.

## Stage 2 — Synthetic-data software foundation

- [x] Define initial API contracts and publish the threat model.
- [x] Implement member identity and server-side role checks.
- [x] Implement versioned, purpose-specific consent records and withdrawal history.
- [x] Implement participant-submitted access proposals and reviewer decisions.
- [x] Add initial server-side audit event recording.
- [x] Restrict proposals to synthetic-demo scope; no participant health-data retrieval or export endpoint.
- [x] Connect browser registration, login, consent, access-request, review, audit, and initial community-governance screens to the API.
- [x] Add baseline validation tests, syntax checks, and GitHub Actions CI.
- [ ] Add MongoDB integration tests, OpenAPI specification, and a formal policy-enforcement design.
- [ ] Complete independent code, privacy, and security review before any pilot.

## Stage 2b — Community representation and accountability scaffolding

- [x] Add self-requested community membership records and administrator review.
- [x] Add member self-nomination with configurable selection-method recording.
- [x] Add restricted conflict-of-interest declarations and reviewer assessment.
- [x] Add a public-safe formal decision register.
- [x] Add appeals by the account recorded as directly affected, with independent adjudicator checks.
- [ ] Co-design membership criteria, representative selection, terms, appeals, and conflict-management policy with affected communities.
- [ ] Implement community-approved policy configuration and an audited process for executing varied appeal outcomes.

## Stage 3 — Independent review and controlled usability testing

- [ ] Accessibility and plain-language review.
- [ ] Security and privacy review.
- [ ] Community review of governance and benefit-sharing.
- [ ] Test only with synthetic or otherwise approved non-sensitive materials.
- [ ] Publish findings and limitations.

## Stage 4 — Any proposed field pilot

No field pilot is authorised by this roadmap. Proceed only after written host and community approval, applicable ethics review, data protection/legal review, safeguarding arrangements, independent security assessment, and a documented decision that the proposed design is appropriate.

## Measures to consider

- Participant comprehension of purposes and choices.
- Time and effort required to review or withdraw permissions.
- Percentage of access requests with documented purpose, scope, reviewer, and rationale.
- Time to resolve appeals or governance questions.
- Community assessment of representation, transparency, and perceived control.
- Number and severity of unresolved security/privacy issues.

Measures should be agreed with affected communities and must not create pressure to disclose sensitive information.


## Stage 2c — Configurable community governance policies

- [x] Add per-community policy proposals and active policy versions.
- [x] Require a different authorised reviewer to activate or reject a proposal.
- [x] Preserve activated, rejected, and withdrawn proposal history.
- [x] Enforce membership participation types and approval mode.
- [x] Enforce representative nomination methods and term requirements/limits.
- [x] Enforce configured decision methods and new-decision appeal settings.
- [x] Record the active policy version on formal governance decisions.
- [ ] Co-design policy defaults, membership criteria, decision methods, appeal rules, and adoption evidence with each participating community.
- [ ] Add independent accessibility, privacy, safeguarding, legal, ethics, and security review before any real-world use.


## Stage 2d — Governance operations and transparency

- [x] Add meeting proposal and schedule workflows.
- [x] Add community-policy-controlled agenda and minimum notice checks.
- [x] Add restricted individual attendance records and aggregate member views.
- [x] Require a complete active-member roster before finalising attendance.
- [x] Add public minutes summaries and policy-controlled meeting completion.
- [x] Add meeting-linked resolutions with historical decision-method and agenda checks.
- [x] Add action assignment to active community members, due dates, and progress history.
- [x] Add community operations summaries and policy-version-aware workflow findings.
- [ ] Add database-backed integration tests and browser end-to-end tests for all moderator/member roles.
- [ ] Co-design meeting notice, attendance, minutes publication, action ownership and reporting procedures with participating communities.
- [ ] Complete independent accessibility, privacy, safeguarding, legal, ethics and security reviews before real-world use.


## Stage 2e — Community research and data access governance (v0.9)

- [x] Add community-scoped research protocol records with synthetic-only categories.
- [x] Add protocol-specific participant consent and withdrawal history.
- [x] Add community feedback and independent protocol review.
- [x] Record research protocol decisions in the shared governance decision register.
- [x] Add purpose/category/duration-bound synthetic-demo access requests.
- [x] Recheck current participant consent before access review and each usage declaration.
- [x] Add access expiry and applicant/moderator revocation.
- [x] Add applicant-declared synthetic-only usage events and community-facing summaries.
- [x] Add community benefit-sharing commitments and owner-reported progress.
- [x] Add community policy settings for research review, benefit sharing, ethics references and access duration.
- [x] Add initial MongoDB-backed API integration coverage for protocol approval, participant consent withdrawal, concurrent access review, access expiry, revocation and usage revalidation.
- [ ] Add browser end-to-end tests for member, protocol owner, reviewer and admin workflows.
- [ ] Co-design protocol notices, consent language, community review rules, appeals, retention and benefit-sharing with affected communities.
- [ ] Obtain appropriate external ethics, legal, data-protection, safeguarding and independent security reviews before any real-data proposal or pilot.


## Stage 2f — Privacy, security and production readiness (v1.0)

- [x] Add fail-fast validation for production JWT, CORS, cookie, proxy, MongoDB TLS and rate-limit settings.
- [x] Add request IDs, no-store API responses, bounded JSON bodies and generic error responses.
- [x] Add request/error logging that excludes IP addresses, query strings, credentials and request bodies.
- [x] Add general API throttling and independent registration/login throttles.
- [x] Add liveness/readiness probes and graceful shutdown.
- [x] Harden MongoDB TLS, pool settings and connection timeouts.
- [x] Add Node.js 20/22 CI matrix, CodeQL workflow and Dependabot configuration.
- [x] Add security policy, privacy inventory, security controls and production-readiness checklist.
- [ ] Configure a shared rate-limit store before multi-instance deployment.
- [x] Add the initial MongoDB-backed research-governance integration suite for consent withdrawal, membership eligibility, concurrent access review, expiry, revocation and usage revalidation.
- [ ] Complete remaining cross-feature MongoDB integration cases and browser end-to-end tests for member, applicant, reviewer and admin workflows.
- [ ] Pin third-party GitHub Actions to verified commit SHAs and review repository security settings.
- [ ] Add MFA and a separately verified privileged-account recovery process.
- [ ] Complete independent penetration test, privacy assessment, safeguarding, legal and ethics reviews.
- [ ] Define retention, deletion, backup expiry, incident response and disaster recovery with the responsible controller/community.
- [ ] Do not introduce real mental-health data until every applicable release gate is evidenced and approved.


## Stage 2g — Mozilla/SRHIN alignment and application-ready evidence

- [x] Document the SRHIN host challenge, Mozilla assessment criteria, project boundaries and proposed 12-month delivery plan.
- [x] Publish a product strategy that separates the governance plane from any future protected data plane.
- [x] Publish a policy-enforcement design that makes clear the difference between recording an approval and enforcing it at the point of data use.
- [ ] Consolidate and review the current stacked feature branches so the default repository branch presents the complete application rather than only the initial foundation.
- [ ] Publish a stable API contract/OpenAPI specification and an operator/deployment guide.
- [ ] Add browser end-to-end tests for participant, community, researcher, reviewer and administrator workflows.
- [ ] Publish a synthetic-data demonstration and a short walkthrough showing consent, protocol review, access limits, withdrawal, revocation and audit evidence.
- [ ] Review accessibility, low-bandwidth behaviour, shared-device risks and language requirements with intended users.
- [ ] Confirm the SRHIN problem scope, collaboration expectations and any proposed pilot boundaries directly with the host.
- [ ] Co-design notices, consent, governance, representation, appeals, retention and benefit-sharing with affected communities.
- [ ] Complete all applicable legal, privacy, ethics, safeguarding and independent security reviews before any real-data activity.

The Fellowship implementation plan is provisional until reviewed with the host and affected communities. No real participant or mental-health data may be introduced just to improve a demonstration or application score.

## Security regression follow-up

- [x] Add a double-submit CSRF token for browser login, registration and cookie-authenticated state-changing requests.
- [x] Add regression tests for absent, mismatched and valid CSRF proofs.
- [x] Bound and validate bearer-token header parsing; avoid the overlapping whitespace regular expression.
- [x] Replace request-body mass assignment with explicit MongoDB update fields and cast validated request identifiers to ObjectId.
- [ ] Re-run CodeQL on the consolidated review pull request and confirm the eight previously reported findings are resolved or documented with evidence.

## Stage 2h — Synthetic policy enforcement proof

- [x] Add a pure, fail-closed policy decision engine with requester, protocol, purpose, resource, action, category, policy-version, expiry, revocation and current-consent checks.
- [x] Add allow and deny unit tests using synthetic-only fixtures.
- [ ] Extend the access-request contract with explicit resources, operation types and the policy version captured at approval; design migration and compatibility before wiring the engine.
- [x] Add an in-memory synthetic aggregate adapter that consults the policy decision engine before inspecting fixture records and returns aggregate counts only.
- [x] Test deny-before-read, operation allowlists, category scope, unexpected fields and dataset size limits.
- [ ] Extend the synthetic adapter to a dedicated isolated test data store and demonstrate denied access after withdrawal, expiry and revocation.
- [ ] Independently review the adapter and policy model with the host, community, security and privacy stakeholders before any real data integration.
