# Mozilla Foundation 2027–2028 Embedded Fellowship alignment

**Track:** Embedded Fellow (Track I)  
**Proposed host:** Slum & Rural Health Initiative (SRHIN), Nigeria  
**Project:** MINDCOMMON — Community-owned mental health data governance infrastructure

This is a project strategy document based on Mozilla Foundation's published 2027–2028 Fellowship RFP and the public information available from SRHIN. It is not an application submission, host agreement, endorsement, ethics approval or permission to run a field pilot.

## The host challenge

Mozilla's RFP identifies a specific problem for SRHIN: mental-health data from African communities is increasingly used to build AI, often without meaningful consent, community control or a share of the benefits. The RFP calls for exploring community-owned tools for governance, consent, privacy and benefit-sharing, and for piloting the approach with young people, people with lived experience and community health workers.

MINDCOMMON should respond directly to that challenge.

**Core proposition:** Communities should be able to set and enforce the terms under which their mental-health information may be used for research and AI—not merely be asked to contribute information after the important decisions have already been made.

MINDCOMMON is an open-source governance and accountability infrastructure. It is not a mental-health screening, diagnosis, therapy, chatbot, clinical-record or treatment application.

## Why SRHIN is a relevant host

The Mozilla RFP names SRHIN as the Nigerian Embedded Fellowship host, gives Nigeria as its location preference, and identifies Ibadan or Abuja (WAT, UTC+1) as its time-zone preference.

SRHIN's public materials describe work across mental health and wellbeing, digital health and AI, community organising, research and evidence generation, and partnership with people with lived experience. Its public website describes youth mental-health programmes and AI-enabled initiatives including BraveHeart and GENSCORE.

The product boundary should be clear:

- SRHIN's existing programmes focus on mental-health information, services, screening and support.
- MINDCOMMON should focus on governance around information used in programmes, research and AI: consent, permissions, decision-making, accountability, revocation and benefit-sharing.
- MINDCOMMON should complement those programmes, not duplicate them.
- The repository does not assume access to SRHIN datasets, internal systems, participants or programmes.
- Any integration, pilot, community access or use of host resources must be agreed with SRHIN and the affected communities.

The RFP identifies a host challenge; it does not mean SRHIN has approved this repository, the MINDCOMMON name, its architecture or a particular implementation. Those details must be refined with the host if the application is shortlisted and selected.

References: [SRHIN](https://srhin.org/), [SRHIN's work](https://srhin.org/our-work/), [SRHIN's projects](https://srhin.org/our-project/).

## What we should build

MINDCOMMON should become a community-centred mental health data commons: reusable software and governance practices that allow people and communities to define and apply conditions for data use.

The system should connect four layers:

1. **Individual agency:** understandable notices, purpose-specific choices, permission history, withdrawal and visibility into relevant decisions.
2. **Community governance:** community-defined policies, membership and representation processes, deliberation, independent review, appeals, conflicts of interest and public-safe decisions.
3. **Technical enforcement:** the approved purpose, data categories, actor, duration and consent state are checked at the point of access or computation—not only recorded in an approval screen.
4. **Shared benefit and accountability:** commitments, responsible owners, progress records, community review and transparent reporting.

The current prototype should remain safe and useful with synthetic records. A future connection to a host-controlled data environment requires community, privacy, ethics, safeguarding, legal and security conditions to be agreed and evidenced.

## Fit with Mozilla's assessment

The RFP asks six questions. MINDCOMMON should answer them through evidence:

| Mozilla question | What the project must demonstrate |
| --- | --- |
| Is it early? | Community-controlled mental-health data governance is still being shaped; this is an early public-interest infrastructure effort. |
| Who is it for? | Young people, people with lived experience, community health workers, community organisations, researchers and responsible AI developers. |
| Can you build it? | A working browser/API prototype, tested governance workflows, a credible architecture and a deliverable 12-month plan. |
| Who holds the power? | Affected people and communities shape notices, categories, policy, review, representation, appeals and benefit-sharing. |
| What do you bring to the cohort? | A combination of Nigerian mental-health advocacy experience and hands-on software engineering. |
| Could you become a defining voice? | Publish reusable implementation patterns, technical controls, governance resources and evidence about community-led data governance in African AI and health contexts. |

The wider Mozilla tests are **agency, commons and economic conditions**. Agency requires understandable choices and enforceable withdrawal. Commons requires open, independently reusable components and documentation. Economic conditions require communities to influence the terms and benefits of value created using their information.

## Current implementation and honest limitations

The latest development branch includes:

- Browser workspace connected to a Node.js/Express API.
- Registration, login, server-side roles and HttpOnly browser sessions.
- Purpose-specific consent and withdrawal history.
- Access requests and independent reviewer workflows.
- Community proposals, deliberation, membership, representation, conflict declarations and appeals.
- Versioned community policies, meetings, attendance, resolutions and action tracking.
- Research protocols, feedback, protocol-specific consent and synthetic-only access requests.
- Consent re-checks, access expiry, revocation, synthetic-only usage declarations and benefit commitments.
- Security hardening, request IDs, no-store API responses, bounded bodies, rate limiting, health probes and security documentation.
- Initial MongoDB-backed integration coverage for withdrawal, membership eligibility, concurrent review, expiry, revocation and usage revalidation.

It remains a **working synthetic-data governance prototype**. It does not store or expose real patient or mental-health records, retrieve or export participant data, run research or AI training, verify applicant-reported ethics positions, independently verify community membership, or technically enforce permissions inside an external dataset. Audit events are append-only through application routes but are not cryptographically immutable. Consent records do not prove identity, comprehension or legally sufficient informed consent.

An approved access request is a governance record, not a data access token. This is the most important technical boundary to preserve.

## The next technical milestone

Move from governance records to a formally designed and tested enforcement boundary.

Separate:
- **Governance plane:** people, communities, notices, policy, consent, protocols, access decisions, appeals, benefits and audit metadata.
- **Data plane:** the actual dataset or research environment, controlled by the responsible organisation.
- **Policy enforcement point:** a server-side adapter that checks identity, protocol, purpose, categories, consent, membership, expiry, revocation and policy before a protected operation.

A first adapter should operate only against synthetic data. A host-specific integration should be designed only after direct agreement with SRHIN and the responsible data controller.

See [Product strategy](PRODUCT-STRATEGY.md) and [Policy enforcement design](POLICY-ENFORCEMENT-DESIGN.md).

## Proposed 12-month fellowship plan

This sequence is provisional and must be refined with SRHIN, Mozilla and affected communities.

### June–August 2027: community research and co-design
Agree the problem scope, stakeholders and safeguarding approach; co-design with young people, people with lived experience and community health workers; map data flows and consent practices; define accessibility, representation, review, appeals, retention and benefit-sharing requirements; produce a jointly reviewed requirements baseline and threat model.

### September–November 2027: build the governed workflow and enforcement prototype
Improve participant-facing consent and transparency; publish a stable API contract; implement policy decisions and an enforcement adapter against synthetic datasets; add object-level authorisation, browser end-to-end, accessibility and security regression tests; publish the first open technical release.

### December 2027–February 2028: controlled evaluation
Test the workflows using methods and materials approved for the activity; evaluate comprehension, consent, review and withdrawal; test denied access, expiry, revocation, policy changes and audit reconstruction. Consider real-data activity only after relevant community approval, ethics determination, privacy review, safeguarding and independent security assurance. A synthetic workflow pilot remains valid if approvals are not in place.

### March–May 2028: improve, evaluate and release
Resolve findings; publish the platform, deployment guidance, API specification and governance templates; publish non-confidential evaluation findings; agree maintenance and adoption pathways; provide an operator guide for other civil-society organisations.

## Candidate success measures

Measures must be agreed with SRHIN and affected communities. They should measure practical control, not just software activity:

- Participant comprehension of purpose, scope, choice and withdrawal.
- Time and steps needed to review or change permission.
- Whether simulated or approved operations are denied after withdrawal, expiry or revocation.
- Whether access decisions document purpose, scope, reviewer, reason and duration.
- Whether community members can understand and challenge decisions.
- Whether conflicts and appeals follow community-agreed procedures.
- Whether benefit commitments have owners, evidence and community review.
- Accessibility, usability and performance under low-bandwidth and shared-device conditions.
- Severity and closure of privacy and security issues.

Earlier planning figures of two to three workshops, 20–30 co-design participants and five to ten community health workers are indicative ideas only—not Mozilla requirements, existing achievements or SRHIN commitments. Agree final targets with the host and communities.

## Application facts and timing

The official call states:

- Track I — Embedded Fellow; proposed host selection: Slum & Rural Health Initiative (Nigeria).
- USD 100,000 total: USD 75,000 stipend and USD 25,000 project budget.
- 12 months, beginning June 1, 2027.
- Host time-zone preference: Ibadan or Abuja, WAT (UTC+1); location preference: Nigeria.
- Letter of Intent deadline: December 17, 2026, 11:59 PM Pacific (UTC-8) = December 18, 2026, 8:59 AM Nigeria time (WAT).
- Full-application invitation: February 16, 2027.
- Full-application deadline: March 12, 2027.
- Final applicants notified: April 30, 2027.

Official resources:
- [2027 Fellowship call and application entry point](https://www.mozillafoundation.org/en/what-we-do/grantmaking/fellowship/2027-call-for-applications/)
- [Full 2027–2028 Fellowship RFP](https://assets.mofoprod.net/network/documents/PUBLIC_2027_2028_Fellowship_RFP-3.pdf)
- [2027 application FAQs](https://www.mozillafoundation.org/en/what-we-do/grantmaking/fellowship/2027-call-for-applications/faqs/)

Use the official call page to open the live Letter of Intent portal rather than relying on an old session-specific form URL.

The LOI form has strict limits, including: why this host (100 words), project title (10 words), summary (200), one-liner (30), target users (50), traction (50), impact (150), disruption (50), milestones (150), public benefit (150), relevant experience (150), technical expertise (100), role in the field (150), what's next (150), and external support (100). It also asks for builder evidence, availability and legal eligibility, public benefit, open-work plans, motivation and AI/translation disclosure.

**Mozilla's AI-use policy matters:** tools may support brainstorming, clarity and translation, but the submitted application must reflect the applicant's own ideas, original work and voice. AI must not replace the applicant's personal engagement or generate the entire submission.

## Evidence priorities before submission

1. Consolidate and review the stacked feature branches so the complete implementation is easy to inspect from the repository's default branch.
2. Record a short synthetic-data demonstration showing participant choice, protocol review, access limits, withdrawal and audit evidence.
3. Explain clearly what is implemented versus what remains a design or future integration.
4. Obtain a reference confirming the applicant's previous mental-health advocacy role and responsibilities, if available.
5. Seek direct clarification from SRHIN about the host problem, community needs and collaboration. Do not describe a relationship or approval that has not been confirmed.
6. Keep screenshots, test fixtures, logs and demonstrations free of real participant or mental-health information.

## Guardrails

Do not introduce real patient or mental-health records into development, public demos, GitHub issues, screenshots or fixtures. Do not claim clinical capability, research approval, external dataset enforcement or SRHIN endorsement that does not exist. Do not treat a community vote, administrator action or software record as valid participant consent or ethics approval. Do not decide benefit-sharing on behalf of communities.

MINDCOMMON should become more ambitious in what it makes possible, but more careful in what it claims.
