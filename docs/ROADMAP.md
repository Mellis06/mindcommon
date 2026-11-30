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

- [x] Add structured community research proposals with purpose, methods, synthetic data categories and safeguards.
- [x] Record independent community review against the proposal's policy version.
- [x] Record external ethics-body determinations and evidence references separately from community review.
- [x] Add requester acknowledgement and independent countersignature for prototype data-use conditions.
- [x] Add a separate final access review and independent grant activation.
- [x] Issue time-limited synthetic-demo grants with policy-controlled duration and usage reporting interval.
- [x] Add expiry, revocation, suspension and automatic suspension when a grantee leaves the community.
- [x] Add periodic usage reports and automatic suspension when an incident is reported.
- [x] Add benefit-sharing commitments with beneficiaries, due dates and progress history.
- [x] Add community research governance summaries and tests for key request constraints.
- [ ] Add MongoDB-backed integration tests for the full review/activation/expiry lifecycle.
- [ ] Add browser end-to-end tests covering applicant, community reviewer, ethics evidence recorder, countersigner, access reviewer and grantee roles.
- [ ] Co-design research review procedures, benefit-sharing commitments, report intervals and appeals with participating communities.
- [ ] Commission independent legal, ethics, privacy, safeguarding, accessibility and security review before any real-data pilot.
