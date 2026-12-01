# Data governance principles

This document is a starting point for co-design. It is not a legal opinion, ethics approval, privacy notice, or substitute for community agreement.

## Purpose limitation

Every proposed data use should have a defined purpose, responsible organisation, scope, retention period, and review pathway. A broad statement such as "future research" is not an adequate design substitute for explaining foreseeable uses.

## Consent and choice

A future consent record should capture at least:

- participant-facing notice identifier and version;
- purpose and scope of the permission;
- affirmative choice and timestamp;
- method and context of collection;
- current status and any withdrawal;
- language/accessibility format presented;
- responsible controller or programme;
- applicable expiry or review trigger.

Consent must be understandable, voluntary, specific to the relevant use, and supported by meaningful alternatives where possible. The system must not imply that consent alone resolves every legal or ethical obligation.

## Withdrawal

A withdrawal should block future processing that relies on the withdrawn permission, subject to review of applicable legal obligations and clearly explained exceptions. The system should preserve a minimal record needed to demonstrate the change and accountability, without retaining unnecessary sensitive content.

## Access governance

Access decisions should be purpose- and scope-bound, time-limited, reviewed by authorised people, and subject to appeal. Separate request approval from technical enforcement. The enforcement layer must verify the current approval and consent/policy state every time.

## Community governance

The project should co-design how affected communities participate in setting policy, selecting representatives, reviewing new uses, challenging decisions, and receiving benefits. Representation, conflicts of interest, quorum, decision publication, and appeal mechanisms need explicit treatment.

## Minimisation and retention

Collect the minimum information needed for an agreed purpose. Establish retention and deletion schedules before collecting real information. Do not collect detailed narratives or identifiers merely because the software can store them.

## Incident accountability

A future operating model should define incident reporting, response roles, notification decisions, support for affected people, evidence preservation, and post-incident community accountability.


## Research and secondary data use

A research proposal should identify a specific purpose, questions, methods, organisation, outputs, data categories, retention limit, review pathway and safeguards. A broad future-use statement is not an adequate substitute.

### Community review

Research protocols are visible to active members of the relevant community while pending. Members can record support, concerns, questions or suggestions. A separate authorised reviewer who is also an active member must record a decision and public rationale. The prototype records this process; it does not prove that the reviewer represents the whole community or that the community decision was legitimate.

### Protocol-specific participant choice

A protocol approval does not automatically enrol participants. Each active member must make a separate, affirmative choice for an approved protocol version and selected categories. A later withdrawal is recorded as a new event and is excluded from subsequent consent eligibility calculations.

The application does not establish a legally sufficient consent process, confirm comprehension, support translated notices, or determine capacity. These matters require co-design and appropriate external review.

### Access approval

An access request is limited to categories in the approved protocol and only the synthetic-demo scope. Approval is time-limited, has a recorded consent-count snapshot, and can be revoked. A current category-specific consent check is repeated before review and before each usage declaration.

The v0.9 API does not retrieve, export, or deliver participant data. An approved request is a governance authorisation record only. A future production release would need a separate, independently reviewed enforcement layer connected to the actual data environment.

### Ethics and benefit-sharing

Applicant-reported ethics positions and references are not independently verified. MINDCOMMON's community approval is not ethics approval. Benefit commitments and progress reports create accountability records, but a "reported delivered" status is not an independent verification of delivery.

### Retention, withdrawal and outputs

The protocol records an intended retention period, and access authorisations cannot exceed the protocol or community-policy maximum. The prototype does not automatically delete an external dataset, derived dataset, or previously exported result. Before a real-data pilot, a controller-led retention schedule, withdrawal propagation plan, output review process and incident response procedure must be agreed and tested.


The protocol applicant is not counted as a participant in the same protocol. Current consent eligibility is limited to other active community members; leaving the community removes that account from later eligibility counts. This is a prototype governance check and does not establish participant identity or verify that consent was freely given.
