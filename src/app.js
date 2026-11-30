(() => {
  "use strict";

  const API_BASE = window.MINDCOMMON_CONFIG?.apiBase || (window.location.origin + "/api");
  const PURPOSES = {
    programme: {
      label: "Programme participation",
      description: "Allow the programme team to use the minimum information needed to deliver the service described to you."
    },
    research: {
      label: "Research use",
      description: "Allow eligible research use under a separately reviewed protocol, with a defined purpose and scope."
    },
    ai: {
      label: "AI development or evaluation",
      description: "Allow a separately governed use for AI research or evaluation. This does not permit automated clinical decisions."
    }
  };

  const state = {
    user: null,
    view: "overview",
    authMode: "login",
    consents: [],
    requests: [],
    events: [],
    governanceProposals: [],
    memberships: [],
    nominations: [],
    conflictDeclarations: [],
    governanceDecisions: [],
    governanceAppeals: [],
    communityPolicies: [],
    operationsMeetings: [],
    operationsResolutions: [],
    operationsActions: [],
    operationsCommunityKey: "",
    operationsMembers: [],
    operationsAttendance: {},
    operationsReport: null,
    researchProposals: [],
    researchGrants: [],
    researchUsageReports: [],
    researchBenefitCommitments: [],
    researchCommunityKey: "",
    researchReport: null,
    adminUsers: [],
    adminPagination: { page: 1, pages: 1, total: 0, limit: 25 },
    adminSearch: "",
    resetCredential: null,
    pendingConsents: new Set()
  };

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  function escapeHtml(value) {
    return String(value === undefined || value === null ? "" : value).replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat(undefined, {
      year: "numeric", month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit"
    }).format(date);
  }

  function initials(name) {
    return String(name || "M").trim().split(/\s+/).slice(0, 2)
      .map(part => part.charAt(0).toUpperCase()).join("");
  }

  function toDateTimeLocal(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  }

  async function api(path, options) {
    const config = options || {};
    const headers = Object.assign({ Accept: "application/json" }, config.headers || {});
    const requestOptions = {
      method: config.method || "GET",
      credentials: "include",
      cache: "no-store",
      headers
    };

    if (config.body !== undefined) {
      headers["Content-Type"] = "application/json";
      requestOptions.body = JSON.stringify(config.body);
    }

    let response;
    try {
      response = await fetch(API_BASE + path, requestOptions);
    } catch (error) {
      throw new Error("Could not reach the MINDCOMMON API. Check that the server is running and the frontend origin is allowed.");
    }

    let payload = null;
    if (response.status !== 204) payload = await response.json().catch(() => null);
    if (!response.ok) {
      const message = payload && payload.message ? payload.message : "Request failed (" + response.status + ").";
      throw Object.assign(new Error(message), { status: response.status });
    }
    return payload;
  }

  function flash(message, type) {
    const authVisible = $("#auth-shell") && !$("#auth-shell").hidden;
    const target = authVisible ? $("#auth-flash") : $("#flash");
    if (!target) return;
    target.textContent = message || "";
    target.className = "flash" + (type === "error" ? " error" : "");
    target.hidden = !message;
  }

  function setBusy(form, busy) {
    $$("button", form).forEach(button => { button.disabled = busy; });
  }

  function showAuth() {
    $("#app-shell").hidden = true;
    $("#auth-shell").hidden = false;
    renderAuth();
  }

  function renderAuth() {
    const registering = state.authMode === "register";
    const html = [
      '<section class="auth-card">',
      '<a class="brand auth-brand" href="#" aria-label="MINDCOMMON home"><span class="brand-mark">M</span><span><strong>MINDCOMMON</strong><small>COMMUNITY DATA GOVERNANCE</small></span></a>',
      '<span class="eyebrow">PUBLIC INTEREST TECHNOLOGY</span>',
      '<h1>' + (registering ? "Create your account" : "Welcome back") + '</h1>',
      '<p class="auth-intro">' + (registering
        ? "Create a participant account to explore the synthetic governance demonstration."
        : "Sign in to review consent choices and governance requests in the prototype.") + '</p>',
      '<div class="auth-warning"><strong>Prototype notice</strong><p>Use a fictional name and synthetic information. Do not enter real mental-health, patient, or participant data.</p></div>',
      '<div id="auth-flash" class="flash" role="status" aria-live="polite" hidden></div>',
      '<form id="auth-form" data-mode="' + (registering ? "register" : "login") + '">',
      registering ? '<label for="auth-name">Name</label><input id="auth-name" name="name" autocomplete="name" maxlength="100" minlength="2" required>' : "",
      '<label for="auth-email">Email address</label><input id="auth-email" name="email" type="email" autocomplete="email" maxlength="254" required>',
      '<label for="auth-password">Password</label><input id="auth-password" name="password" type="password" autocomplete="' + (registering ? "new-password" : "current-password") + '" minlength="' + (registering ? "12" : "1") + '" maxlength="128" required>',
      '<p class="field-hint">' + (registering
        ? "Use at least 12 characters. This is a demo account, not a real patient identity."
        : "Reviewer and administrator accounts must be provisioned separately by a trusted maintainer.") + '</p>',
      '<button class="btn auth-submit" type="submit">' + (registering ? "Create account" : "Sign in") + '</button>',
      '</form>',
      '<p class="auth-switch">' + (registering
        ? 'Already registered? <button type="button" class="text-button" data-auth-mode="login">Sign in</button>'
        : 'New to the prototype? <button type="button" class="text-button" data-auth-mode="register">Create an account</button>') + '</p>',
      '<p class="auth-api">API endpoint: <code>' + escapeHtml(API_BASE) + '</code></p>',
      '</section>'
    ];
    $("#auth-shell").innerHTML = html.join("");
  }

  function showApp() {
    $("#auth-shell").hidden = true;
    $("#app-shell").hidden = false;
    showAppHeader();
    render();
  }

  function showAppHeader() {
    if (!state.user) return;
    $("#user-chip").innerHTML =
      '<span class="avatar">' + escapeHtml(initials(state.user.name)) + '</span>' +
      '<span><strong>' + escapeHtml(state.user.name) + '</strong><small>' +
      escapeHtml(state.user.role) + ' · ' + escapeHtml(state.user.email) + '</small></span>';
  }

  function latestConsentMap() {
    const latest = {};
    // The API returns newest first; retain the first event for each purpose.
    for (const record of state.consents) {
      if (!latest[record.purpose]) latest[record.purpose] = record;
    }
    return latest;
  }

  async function loadData() {
    const results = await Promise.all([
      api("/consents/me"),
      api("/access-requests"),
      api("/audit-events/me"),
      api("/governance/proposals?status=all&limit=100"),
      api("/representation/memberships"),
      api("/representation/nominations"),
      api("/representation/conflicts"),
      api("/representation/decisions"),
      api("/representation/appeals"),
      api("/community-policies"),
      api("/operations/meetings"),
      api("/operations/resolutions"),
      api("/operations/actions"),
      api("/research/proposals"),
      api("/research/grants"),
      api("/research/usage-reports"),
      api("/research/benefit-commitments")
    ]);
    state.consents = Array.isArray(results[0] && results[0].records) ? results[0].records : [];
    state.requests = Array.isArray(results[1] && results[1].requests) ? results[1].requests : [];
    state.events = Array.isArray(results[2] && results[2].events) ? results[2].events : [];
    state.governanceProposals = Array.isArray(results[3] && results[3].proposals) ? results[3].proposals : [];
    state.memberships = Array.isArray(results[4] && results[4].memberships) ? results[4].memberships : [];
    state.nominations = Array.isArray(results[5] && results[5].nominations) ? results[5].nominations : [];
    state.conflictDeclarations = Array.isArray(results[6] && results[6].disclosures) ? results[6].disclosures : [];
    state.governanceDecisions = Array.isArray(results[7] && results[7].decisions) ? results[7].decisions : [];
    state.governanceAppeals = Array.isArray(results[8] && results[8].appeals) ? results[8].appeals : [];
    state.communityPolicies = Array.isArray(results[9] && results[9].policies) ? results[9].policies : [];
    state.operationsMeetings = Array.isArray(results[10] && results[10].meetings) ? results[10].meetings : [];
    state.operationsResolutions = Array.isArray(results[11] && results[11].resolutions) ? results[11].resolutions : [];
    state.operationsActions = Array.isArray(results[12] && results[12].actions) ? results[12].actions : [];
    state.researchProposals = Array.isArray(results[13] && results[13].proposals) ? results[13].proposals : [];
    state.researchGrants = Array.isArray(results[14] && results[14].grants) ? results[14].grants : [];
    state.researchUsageReports = Array.isArray(results[15] && results[15].reports) ? results[15].reports : [];
    state.researchBenefitCommitments = Array.isArray(results[16] && results[16].commitments) ? results[16].commitments : [];
  }

  function statusPill(status) {
    const styles = {
      granted: "approved", active: "approved", appointed: "approved", cleared: "approved",
      "mitigation-agreed": "approved", upheld: "approved", "community-approved": "approved",
      "ethics-cleared": "approved", "access-approved": "approved", accepted: "approved",
      completed: "approved", "evidence-confirmed": "approved", "not-required-confirmed": "approved",
      withdrawn: "revoked", resigned: "revoked", "term-ended": "revoked", left: "revoked",
      rejected: "revoked", "not-appointed": "revoked", dismissed: "revoked", "recusal-required": "revoked",
      revoked: "revoked", expired: "revoked", blocked: "revoked", pending: "pending",
      submitted: "pending", open: "pending", closed: "revoked", varied: "pending",
      "under-review": "pending", "follow-up-required": "pending", suspended: "pending",
      "in-progress": "pending", "community-review": "pending", "ethics-review": "pending"
    };
    return '<span class="pill ' + (styles[status] || "") + '">' + escapeHtml(status) + '</span>';
  }

  function viewOverview() {
    const latest = latestConsentMap();
    const granted = Object.values(latest).filter(record => record.status === "granted").length;
    const pending = state.requests.filter(request => request.status === "pending").length;
    const roleLabel = ["reviewer", "admin"].includes(state.user.role) ? "Requests awaiting your review" : "Your pending requests";

    const consentRows = Object.keys(PURPOSES).map(key => {
      const record = latest[key];
      const status = record ? record.status : "Not set";
      return '<div class="status-line"><span>' + escapeHtml(PURPOSES[key].label) + '</span>' +
        (record ? statusPill(status) : '<span class="pill pending">Not set</span>') + '</div>';
    }).join("");

    return [
      '<div class="grid">',
      '<article class="stat"><div class="label">Purpose permissions granted</div><div class="value">' + granted + ' / 3</div><div class="hint">Based on the latest recorded choice for each purpose.</div></article>',
      '<article class="stat"><div class="label">' + escapeHtml(roleLabel) + '</div><div class="value">' + pending + '</div><div class="hint">All proposals are restricted to synthetic demo scope.</div></article>',
      '<article class="stat"><div class="label">Governance events</div><div class="value">' + state.events.length + '</div><div class="hint">Events recorded by the API for your account.</div></article>',
      '</div>',
      '<div class="section-head"><div><h2>Your data, your decisions</h2><p>Consent history and access decisions are loaded from the MINDCOMMON API.</p></div><button type="button" class="btn secondary" data-action="refresh">Refresh</button></div>',
      '<div class="two-col"><section class="panel"><h3>Consent at a glance</h3>' + consentRows +
      '<div class="panel-actions"><button class="btn" data-go="consent" type="button">Review permissions</button></div></section>',
      '<section class="panel"><h3>Community oversight</h3><p>Individual choices matter, but decisions about shared data use also require community participation, clear accountability, and fair consideration of who benefits.</p><div class="callout"><p>These account-level controls do not establish collective consent or replace independent ethics review.</p></div></section></div>'
    ].join("");
  }

  function viewConsent() {
    const latest = latestConsentMap();
    const cards = Object.keys(PURPOSES).map(key => {
      const purpose = PURPOSES[key];
      const record = latest[key];
      const granted = record && record.status === "granted";
      const status = record ? record.status : "not set";
      const action = granted ? "withdrawn" : "granted";
      const button = granted
        ? '<button type="button" class="btn danger" data-consent="' + key + '" data-status="withdrawn">Withdraw</button>'
        : '<button type="button" class="btn" data-consent="' + key + '" data-status="granted">Grant permission</button>';
      return '<div class="permission permission-card"><div class="permission-copy"><strong>' + escapeHtml(purpose.label) +
        '</strong><p>' + escapeHtml(purpose.description) + '</p><small>Latest choice: ' + escapeHtml(status) +
        (record ? ' · ' + escapeHtml(formatDate(record.createdAt)) : "") + '</small></div><div class="permission-actions">' +
        button + '</div></div>';
    }).join("");

    return '<div class="section-head"><div><h2>Purpose-specific permissions</h2><p>Each choice is saved as a new consent record. Earlier records remain in your history.</p></div></div>' +
      '<div class="panel">' + cards + '<div class="callout"><p>A real deployment must explain each purpose in accessible language, record the notice shown, and apply withdrawal to future processing wherever the permission is relied upon. This prototype records choices but is not a legally sufficient consent process.</p></div></div>';
  }

  function viewMemberRequests() {
    const rows = state.requests.map(request => {
      const reference = String(request._id || "").slice(-8);
      return '<tr><td><code>' + escapeHtml(reference) + '</code></td><td>' + escapeHtml(request.recipientName) +
        '</td><td>' + escapeHtml(request.recipientOrganisation) + '</td><td>' +
        escapeHtml(PURPOSES[request.purpose] ? PURPOSES[request.purpose].label : request.purpose) +
        '</td><td>' + statusPill(request.status) + '</td><td>' +
        escapeHtml(request.reviewNote || "Awaiting review") + '</td></tr>';
    }).join("");

    return [
      '<div class="section-head"><div><h2>Propose a data-use request</h2><p>In this demo, you are proposing a use of a synthetic record. No health information is transferred.</p></div></div>',
      '<section class="panel"><form id="request-form" class="form-grid">',
      '<div><label for="recipient-name">Recipient name</label><input id="recipient-name" name="recipientName" required minlength="2" maxlength="100" placeholder="e.g. Community Research Team"></div>',
      '<div><label for="recipient-org">Recipient organisation</label><input id="recipient-org" name="recipientOrganisation" required minlength="2" maxlength="120" placeholder="Organisation or institution"></div>',
      '<div><label for="request-purpose">Purpose</label><select id="request-purpose" name="purpose" required><option value="programme">Programme participation</option><option value="research">Research use</option><option value="ai">AI development or evaluation</option></select></div>',
      '<div><label for="request-scope">Data scope</label><input id="request-scope" value="Synthetic demonstration only" disabled><input type="hidden" name="scope" value="synthetic-demo"></div>',
      '<div class="span-2"><label for="request-rationale">Why is this use being proposed?</label><textarea id="request-rationale" name="rationale" required minlength="20" maxlength="500" rows="3" placeholder="Describe the specific purpose and expected public benefit."></textarea></div>',
      '<div class="span-2 form-footer"><p class="field-hint">A reviewer or community steward will review the proposal. Approval does not provide access to actual records.</p><button class="btn" type="submit">Submit proposal</button></div>',
      '</form></section>',
      '<div class="section-head"><div><h2>Your proposals</h2><p>Track the status and reviewer notes for each proposal.</p></div><button type="button" class="btn secondary" data-action="refresh">Refresh</button></div>',
      '<div class="table-wrap"><table><thead><tr><th>REFERENCE</th><th>RECIPIENT</th><th>ORGANISATION</th><th>PURPOSE</th><th>STATUS</th><th>REVIEW NOTE</th></tr></thead><tbody>',
      rows || '<tr><td colspan="6" class="empty">You have not submitted any proposals yet.</td></tr>',
      '</tbody></table></div>'
    ].join("");
  }

  function viewReviewerRequests() {
    const pending = state.requests.filter(request => request.status === "pending");
    const reviewed = state.requests.filter(request => request.status !== "pending");

    function reviewCard(request) {
      const member = request.submittedBy || {};
      const memberId = member._id || member;
      const own = String(memberId) === String(state.user.id);
      const identity = member && member.name
        ? escapeHtml(member.name) + (member.email ? " (" + escapeHtml(member.email) + ")" : "")
        : "Member";
      let actionMarkup = "";

      if (request.status === "pending" && !own) {
        actionMarkup = '<form class="review-form" data-review-id="' + escapeHtml(request._id) + '">' +
          '<label for="review-note-' + escapeHtml(request._id) + '">Decision note</label>' +
          '<textarea id="review-note-' + escapeHtml(request._id) + '" name="reviewNote" minlength="10" maxlength="500" required rows="2" placeholder="Explain the governance reason for your decision."></textarea>' +
          '<div class="actions"><button class="btn" type="submit" name="decision" value="approved">Approve proposal</button><button class="btn danger" type="submit" name="decision" value="rejected">Reject proposal</button></div></form>';
      } else {
        const note = request.reviewNote || (own ? "Self-review is not permitted." : "No note recorded.");
        actionMarkup = '<div class="review-note"><strong>' + (own && request.status === "pending" ? "Your own request" : "Review note") + '</strong><p>' + escapeHtml(note) + '</p></div>';
      }

      return '<article class="review-card"><div class="review-head"><div><span class="eyebrow">ACCESS PROPOSAL</span><h3>' +
        escapeHtml(request.recipientName) + ' · ' + escapeHtml(request.recipientOrganisation) +
        '</h3><p>Submitted by ' + identity + '</p></div>' + statusPill(request.status) + '</div>' +
        '<div class="review-meta"><span><strong>Purpose</strong>' + escapeHtml(PURPOSES[request.purpose] ? PURPOSES[request.purpose].label : request.purpose) +
        '</span><span><strong>Scope</strong>Synthetic demo only</span><span><strong>Submitted</strong>' + escapeHtml(formatDate(request.createdAt)) +
        '</span></div><p class="review-rationale">' + escapeHtml(request.rationale) + '</p>' + actionMarkup + '</article>';
    }

    return '<div class="section-head"><div><h2>Reviewer queue</h2><p>Review purpose, scope, consent status and rationale. Decisions apply only to synthetic demo requests.</p></div><button type="button" class="btn secondary" data-action="refresh">Refresh queue</button></div>' +
      (pending.length ? pending.map(reviewCard).join("") : '<div class="panel empty-panel">There are no requests awaiting review.</div>') +
      (reviewed.length ? '<div class="section-head"><div><h2>Previously reviewed</h2><p>Decision history available to this reviewer account.</p></div></div>' + reviewed.map(reviewCard).join("") : "");
  }

  function viewRequests() {
    return ["reviewer", "admin"].includes(state.user.role) ? viewReviewerRequests() : viewMemberRequests();
  }

  function viewAudit() {
    const rows = state.events.map(event => {
      const actor = event.actorId && typeof event.actorId === "object" ? event.actorId.name : "Account event";
      const detail = event.details && Object.keys(event.details).length ? JSON.stringify(event.details) : "—";
      return '<tr><td>' + escapeHtml(formatDate(event.createdAt)) + '</td><td>' + escapeHtml(actor || "Account event") +
        '</td><td>' + escapeHtml(event.action) + '</td><td>' + escapeHtml(event.resourceType) + ' ' + escapeHtml(detail) + '</td></tr>';
    }).join("");

    return '<div class="section-head"><div><h2>Audit trail</h2><p>Server-recorded governance events performed by or concerning your account.</p></div><button type="button" class="btn secondary" data-action="refresh">Refresh</button></div>' +
      '<div class="table-wrap"><table><thead><tr><th>TIME</th><th>ACTOR</th><th>EVENT</th><th>DETAILS</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4" class="empty">No audit events are available for this account.</td></tr>') +
      '</tbody></table></div><div class="callout"><p>Events are stored by the API and are append-only through application routes. This does not make database records cryptographically immutable or prevent privileged infrastructure administrators from changing them.</p></div>';
  }

  function viewCommunity() {
    const categoryLabels = {
      "data-use": "Data use and sharing",
      consent: "Consent and participant choice",
      "community-representation": "Community representation",
      "benefit-sharing": "Benefit-sharing",
      transparency: "Transparency and accountability",
      safeguarding: "Safeguarding and complaints",
      other: "Other governance issue"
    };
    const stanceLabels = {
      support: "Support",
      concern: "Concern",
      question: "Question",
      suggestion: "Suggestion"
    };

    const cards = state.governanceProposals.map(proposal => {
      const counts = proposal.responseSummary || {};
      const myResponse = proposal.myResponse;
      const moderationHistory = Array.isArray(proposal.moderationHistory) ? proposal.moderationHistory : [];
      const summary = ["support", "concern", "question", "suggestion"].map(key =>
        '<span class="feedback-count"><strong>' + Number(counts[key] || 0) + '</strong> ' + stanceLabels[key] + '</span>'
      ).join("");
      const responseForm = proposal.status === "open"
        ? '<form class="governance-response-form" data-governance-response="' + escapeHtml(proposal.id) + '">' +
          '<div class="response-form-heading"><strong>' + (myResponse ? "Update your feedback" : "Add your perspective") + '</strong><span class="field-hint">One current response per account</span></div>' +
          '<label for="stance-' + escapeHtml(proposal.id) + '">Your response</label><select id="stance-' + escapeHtml(proposal.id) + '" name="stance" required>' +
          Object.keys(stanceLabels).map(key => '<option value="' + key + '"' + (myResponse && myResponse.stance === key ? " selected" : "") + '>' + stanceLabels[key] + '</option>').join("") +
          '</select><label for="comment-' + escapeHtml(proposal.id) + '">Your comment</label><textarea id="comment-' + escapeHtml(proposal.id) + '" name="comment" rows="3" minlength="10" maxlength="800" required placeholder="Share a specific concern, question, or suggestion. Do not include personal or health information.">' +
          escapeHtml(myResponse ? myResponse.comment : "") + '</textarea><button class="btn" type="submit">' +
          (myResponse ? "Update feedback" : "Submit feedback") + '</button></form>'
        : '<div class="closed-discussion">This discussion is closed. New feedback is no longer accepted.</div>';

      const moderationForm = ["reviewer", "admin"].includes(state.user.role)
        ? '<form class="governance-moderation-form" data-governance-moderation="' + escapeHtml(proposal.id) + '" data-next-status="' + (proposal.status === "open" ? "closed" : "open") + '">' +
          '<label for="moderation-note-' + escapeHtml(proposal.id) + '">' + (proposal.status === "open" ? "Closure summary / next steps" : "Reason for reopening") + '</label>' +
          '<textarea id="moderation-note-' + escapeHtml(proposal.id) + '" name="note" rows="2" minlength="20" maxlength="600" required placeholder="Record why this governance status is changing."></textarea>' +
          '<button class="btn secondary" type="submit">' + (proposal.status === "open" ? "Close discussion" : "Reopen discussion") + '</button></form>'
        : "";

      const moderationNotes = moderationHistory.length
        ? '<div class="moderation-history"><strong>Moderation history</strong>' + moderationHistory.map(entry =>
            '<p><span class="pill ' + (entry.status === "closed" ? "revoked" : "approved") + '">' + escapeHtml(entry.status) +
            '</span> ' + escapeHtml(formatDate(entry.createdAt)) + ' — ' + escapeHtml(entry.note) + '</p>'
          ).join("") + '</div>'
        : "";

      const moderatorFeedback = Array.isArray(proposal.moderatedFeedback) && ["reviewer", "admin"].includes(state.user.role)
        ? '<details class="moderator-feedback"><summary>Private reviewer view: individual anonymous feedback (' + proposal.moderatedFeedback.length + ')</summary>' +
          (proposal.moderatedFeedback.length
            ? proposal.moderatedFeedback.map(item => '<article class="anonymous-feedback"><span class="pill">' + escapeHtml(stanceLabels[item.stance] || item.stance) +
              '</span><p>' + escapeHtml(item.comment) + '</p><small>' + escapeHtml(formatDate(item.createdAt)) + '</small></article>').join("")
            : '<p class="field-hint">No written feedback has been submitted yet.</p>') + '</details>'
        : "";

      return '<article class="governance-card"><div class="governance-card-head"><div><span class="eyebrow">' +
        escapeHtml(categoryLabels[proposal.category] || proposal.category) + '</span><h3>' + escapeHtml(proposal.title) +
        '</h3><small>Raised ' + escapeHtml(formatDate(proposal.createdAt)) + (proposal.createdByMe ? ' · You raised this' : '') +
        '</small></div>' + statusPill(proposal.status) + '</div><p class="governance-description">' + escapeHtml(proposal.description) +
        '</p><div class="feedback-summary"><strong>Community feedback summary</strong><div class="feedback-counts">' + summary +
        '<span class="feedback-total">' + Number(counts.total || 0) + ' responses</span></div></div>' +
        (myResponse ? '<p class="your-feedback-note">Your current response: <strong>' + escapeHtml(stanceLabels[myResponse.stance] || myResponse.stance) +
          '</strong> · Updated ' + escapeHtml(formatDate(myResponse.updatedAt)) + '</p>' : '') +
        responseForm + moderationNotes + moderationForm + moderatorFeedback + '</article>';
    }).join("");

    return '<div class="governance-disclaimer"><strong>Participation is not a vote or consent.</strong><p>These responses record perspectives for deliberation. Counts are descriptive only: they do not establish community-wide agreement, participant consent, research approval, or authorisation to use data. Do not post personal, identifying, or health information.</p></div>' +
      '<div class="section-head"><div><h2>Raise a governance proposal</h2><p>Suggest a policy question or community safeguard for structured discussion.</p></div><button type="button" class="btn secondary" data-action="refresh">Refresh discussions</button></div>' +
      '<section class="panel"><form id="governance-proposal-form" class="form-grid">' +
      '<div class="span-2"><label for="proposal-title">Proposal title</label><input id="proposal-title" name="title" minlength="10" maxlength="120" required placeholder="A clear, specific governance question"></div>' +
      '<div><label for="proposal-category">Topic</label><select id="proposal-category" name="category" required>' +
      Object.keys(categoryLabels).map(key => '<option value="' + key + '">' + categoryLabels[key] + '</option>').join("") +
      '</select></div><div><label>Discussion status</label><input value="Open for community feedback" disabled></div>' +
      '<div class="span-2"><label for="proposal-description">What should the community consider?</label><textarea id="proposal-description" name="description" rows="4" minlength="40" maxlength="2000" required placeholder="Describe the question, why it matters, and what decision or safeguard needs discussion. Do not include personal or health information."></textarea></div>' +
      '<div class="span-2 form-footer"><p class="field-hint">Your proposal will be visible to signed-in MINDCOMMON users. Avoid naming individuals or sharing private case details.</p><button class="btn" type="submit">Publish proposal</button></div>' +
      '</form></section>' +
      '<div class="section-head"><div><h2>Community discussions</h2><p>' + state.governanceProposals.length + ' proposal(s) currently recorded. Members see response totals and their own feedback; individual comments are visible only to reviewers and admins.</p></div></div>' +
      (cards || '<div class="panel empty-panel">No community proposals yet. Start the first discussion using the form above.</div>');
  }

  function viewRepresentation() {
    const moderator = ["reviewer", "admin"].includes(state.user.role);
    const participationLabels = {
      "community-member": "Community member",
      "community-worker": "Community worker",
      "community-organisation": "Community organisation",
      "civil-society": "Civil society",
      researcher: "Researcher",
      other: "Other"
    };
    const methodLabels = {
      "community-defined": "Community-defined process",
      "open-call": "Open call",
      consensus: "Consensus",
      election: "Election",
      appointment: "Appointment",
      other: "Other"
    };
    const conflictLabels = {
      financial: "Financial",
      professional: "Professional",
      organisational: "Organisational",
      "personal-relationship": "Personal relationship",
      other: "Other"
    };

    const nominationByMembership = new Map();
    state.nominations.filter(item => item.isMine).forEach(item => {
      if (!nominationByMembership.has(item.membershipId)) nominationByMembership.set(item.membershipId, item);
    });
    const membershipRows = state.memberships.map(membership => {
      const communityPolicy = state.communityPolicies.find(item => item.communityKey === membership.communityKey);
      const activeConfiguration = communityPolicy?.activeConfiguration || null;
      const mine = membership.user && membership.user.name ? " · " + escapeHtml(membership.user.name) : "";
      const review = membership.reviewNote
        ? '<p class="record-note">' + escapeHtml(membership.reviewNote) + '</p>'
        : "";
      const actions = state.user.role === "admin" && membership.status === "pending"
        ? '<form class="record-review-form" data-membership-review="' + escapeHtml(membership.id) + '">' +
          '<label>Decision</label><select name="status"><option value="active">Approve membership</option><option value="rejected">Reject membership</option></select>' +
          '<label>Internal review note</label><textarea name="note" rows="2" minlength="20" maxlength="600" required placeholder="Record the internal review rationale."></textarea>' +
          '<label>Public decision summary</label><textarea name="publicSummary" rows="2" minlength="20" maxlength="500" required placeholder="Write a short reason suitable for the decision register. Do not include personal details."></textarea>' +
          decisionMethodSelect(activeConfiguration) +
          '<button class="btn" type="submit">Record membership decision</button></form>'
        : (!moderator && ["pending", "active"].includes(membership.status)
          ? '<button class="btn secondary" type="button" data-leave-membership="' + escapeHtml(membership.id) + '">Leave community</button>'
          : "");
      const nomination = membership.status === "active" && membership.isMine
        ? nominationByMembership.get(membership.id)
        : null;
      const nominationForm = membership.status === "active" && activeConfiguration?.representation?.selfNominationAllowed !== false && (!nomination || ["not-appointed", "withdrawn", "resigned", "term-ended"].includes(nomination.status))
        ? '<form class="nomination-form" data-nomination-membership="' + escapeHtml(membership.id) + '">' +
          '<strong>Self-nominate for a representative role</strong>' +
          '<label>Role title</label><input name="roleTitle" minlength="3" maxlength="120" required placeholder="e.g. Community data representative">' +
          '<label>Proposed mandate</label><textarea name="mandate" minlength="30" maxlength="1000" rows="3" required placeholder="Describe the responsibilities, scope and limits of the proposed role."></textarea>' +
          '<label>How did the community select or propose this process?</label><select name="selectionMethod" required>' +
          (activeConfiguration?.representation?.allowedSelectionMethods || ["community-defined", "open-call", "consensus", "election", "appointment", "other"]).map(method => '<option value="' + escapeHtml(method) + '">' + escapeHtml(methodLabels[method] || method) + '</option>').join("") + '</select>' +
          '<label>Describe the process used or proposed</label><textarea name="selectionDescription" minlength="20" maxlength="600" rows="2" required placeholder="Explain who participated and how the process was agreed."></textarea>' +
          '<button class="btn" type="submit">Submit self-nomination</button></form>'
        : "";

      const nominationPolicyNote = membership.status === "active" && activeConfiguration?.representation?.selfNominationAllowed === false
        ? '<p class="field-hint">Self-nomination is not allowed under the active community policy.</p>'
        : "";
      return '<article class="membership-card"><div class="record-head"><div><h3>' + escapeHtml(membership.communityName) + '</h3><small>' +
        escapeHtml(participationLabels[membership.participationType] || membership.participationType) + mine +
        ' · Requested ' + escapeHtml(formatDate(membership.createdAt)) + '</small></div>' + statusPill(membership.status) +
        '</div><p class="record-description">' + escapeHtml(membership.reason) + '</p>' + review + actions + nominationPolicyNote + nominationForm + '</article>';
    }).join("");

    const nominationCards = state.nominations.map(nomination => {
      const communityPolicy = state.communityPolicies.find(item => item.communityName.toLocaleLowerCase() === nomination.communityName.toLocaleLowerCase());
      const activeConfiguration = communityPolicy?.activeConfiguration || null;
      const declaration = state.conflictDeclarations.find(item => item.nominationId === nomination.id);
      const conflictForm = nomination.isMine && nomination.status === "submitted" && (!declaration || declaration.reviewStatus === "pending")
        ? '<form class="conflict-declaration-form" data-conflict-nomination="' + escapeHtml(nomination.id) + '">' +
          '<strong>Conflict-of-interest declaration</strong><p class="field-hint">Declare whether you have any interest that could affect, or appear to affect, this proposed mandate. Do not disclose unrelated private information.</p>' +
          '<label><input type="checkbox" name="hasConflict" value="yes"> I have a potential conflict to declare</label>' +
          '<div class="conflict-detail-fields" hidden>' +
          '<label>Type of potential conflict</label><select name="category"><option value="">Choose a category</option><option value="financial">Financial</option><option value="professional">Professional</option><option value="organisational">Organisational</option><option value="personal-relationship">Personal relationship</option><option value="other">Other</option></select>' +
          '<label>Describe the relevant interest</label><textarea name="description" rows="2" maxlength="1000" placeholder="Explain only the interest relevant to this mandate."></textarea>' +
          '<label>Proposed management approach</label><textarea name="mitigationPlan" rows="2" maxlength="800" placeholder="Explain how the interest could be managed."></textarea></div>' +
          '<button class="btn" type="submit">' + (declaration ? "Update declaration" : "Submit declaration") + '</button></form>'
        : "";

      const disclosureStatus = declaration
        ? '<div class="record-note">Conflict declaration: ' + statusPill(declaration.reviewStatus) +
          (declaration.reviewNote ? '<p>' + escapeHtml(declaration.reviewNote) + '</p>' : '') + '</div>'
        : (nomination.isMine && nomination.status === "submitted" ? '<p class="field-hint">A conflict-of-interest declaration is required before an appointment can be considered.</p>' : "");

      const coiReviewForm = moderator && declaration && declaration.reviewStatus === "pending"
        ? '<form class="conflict-review-form" data-conflict-review="' + escapeHtml(declaration.id) + '">' +
          '<label>Conflict review outcome</label><select name="status">' +
          (declaration.hasConflict
            ? '<option value="cleared">Cleared</option><option value="mitigation-agreed">Mitigation agreed</option><option value="recusal-required">Recusal required</option>'
            : '<option value="cleared">Cleared</option>') + '</select>' +
          '<label>Review note</label><textarea name="note" rows="2" minlength="20" maxlength="600" required placeholder="Record how the declaration was assessed. This note is restricted to the candidate and authorised reviewers."></textarea>' +
          decisionMethodSelect(activeConfiguration) +
          '<button class="btn secondary" type="submit">Review declaration</button></form>'
        : "";

      const canDecide = moderator && nomination.status === "submitted" && declaration &&
        ["cleared", "mitigation-agreed", "recusal-required"].includes(declaration.reviewStatus) &&
        (!nomination.isMine) && declaration.reviewStatus !== "pending";
      const termDatesRequired = Boolean(activeConfiguration && (
        activeConfiguration.representation.termRequired ||
        activeConfiguration.representation.minimumTermMonths !== null ||
        activeConfiguration.representation.maximumTermMonths !== null
      ));
      const nominationDecisionForm = canDecide
        ? '<form class="nomination-decision-form" data-nomination-decision="' + escapeHtml(nomination.id) + '">' +
          '<label>Representative decision</label><select name="status"><option value="appointed">Record appointment</option><option value="not-appointed">Do not appoint</option></select>' +
          '<label>Internal review note</label><textarea name="note" rows="2" minlength="20" maxlength="600" required placeholder="Record the reviewer rationale."></textarea>' +
          '<label>Public decision summary</label><textarea name="publicSummary" rows="2" minlength="20" maxlength="500" required placeholder="Write the reason for the public decision register."></textarea>' +
          decisionMethodSelect(activeConfiguration) +
          '<div class="term-date-fields"><div><label>Term start ' + (termDatesRequired ? '(required)' : '(optional)') + '</label><input type="date" name="termStart"' + (termDatesRequired ? ' required' : '') + '></div><div><label>Term end ' + (termDatesRequired ? '(required)' : '(optional)') + '</label><input type="date" name="termEnd"' + (termDatesRequired ? ' required' : '') + '></div></div>' +
          '<button class="btn" type="submit">Record representative decision</button></form>'
        : "";

      const withdraw = nomination.isMine && nomination.status === "submitted"
        ? '<button class="btn secondary" type="button" data-withdraw-nomination="' + escapeHtml(nomination.id) + '">Withdraw nomination</button>'
        : "";
      const endAppointment = nomination.status === "appointed" && (nomination.isMine || moderator)
        ? '<form class="appointment-end-form" data-end-appointment="' + escapeHtml(nomination.id) + '">' +
          '<strong>' + (nomination.isMine ? "Resign from this appointment" : "Record end of appointment") + '</strong>' +
          '<label>Internal note</label><textarea name="note" rows="2" minlength="20" maxlength="600" required placeholder="Explain the reason for the resignation or end of appointment."></textarea>' +
          '<label>Public decision summary</label><textarea name="publicSummary" rows="2" minlength="20" maxlength="500" required placeholder="Write a short summary for the decision register."></textarea>' +
          decisionMethodSelect(activeConfiguration) +
          '<button class="btn secondary" type="submit">' + (nomination.isMine ? "Record resignation" : "End appointment") + '</button></form>'
        : "";

      return '<article class="nomination-card"><div class="record-head"><div><span class="eyebrow">' + escapeHtml(nomination.communityName) +
        '</span><h3>' + escapeHtml(nomination.roleTitle) + '</h3><small>Candidate: ' + escapeHtml(nomination.nomineeName) +
        ' · ' + escapeHtml(methodLabels[nomination.selectionMethod] || nomination.selectionMethod) + '</small></div>' +
        statusPill(nomination.status) + '</div><p class="record-description">' + escapeHtml(nomination.mandate) +
        '</p><p class="field-hint">Selection process: ' + escapeHtml(nomination.selectionDescription) + '</p>' +
        (nomination.decisionNote ? '<p class="record-note">' + escapeHtml(nomination.decisionNote) + '</p>' : '') +
        disclosureStatus + conflictForm + coiReviewForm + nominationDecisionForm + withdraw + endAppointment + '</article>';
    }).join("");

    const memberWarnings = '<div class="governance-disclaimer"><strong>Membership and representation are not automatically verified by this software.</strong><p>Community names and participation types are self-declared. An active membership is an application record, not proof of identity or lived experience. A recorded appointment does not establish community-wide legitimacy. Each community must define its own fair selection and accountability process.</p></div>';

    const publishedCommunityRules = state.communityPolicies
      .filter(policy => policy.activeVersion > 0 && policy.activeConfiguration)
      .map(policy => {
        const configuration = policy.activeConfiguration;
        return '<article class="published-policy-summary"><div class="record-head"><div><h3>' +
          escapeHtml(policy.communityName) + '</h3><small>Published community policy · Version ' +
          Number(policy.activeVersion) + '</small></div>' + statusPill("active") + '</div>' +
          '<p><strong>Membership:</strong> ' + (configuration.membership.approvalRequired
            ? "Administrator approval required"
            : "Open under the published criteria") + '</p>' +
          '<p><strong>Eligibility:</strong> ' + escapeHtml(configuration.membership.eligibilityStatement) + '</p>' +
          '<p><strong>Participation types:</strong> ' + escapeHtml(configuration.membership.allowedParticipationTypes.join(", ")) + '</p></article>';
      }).join("");

    const membershipForm = '<section class="panel"><form id="membership-form" class="form-grid">' +
      '<div><label for="community-name">Community or group name</label><input id="community-name" name="communityName" list="community-policy-list" minlength="3" maxlength="120" required placeholder="Name used by your community"><datalist id="community-policy-list">' +
      state.communityPolicies.map(policy => '<option value="' + escapeHtml(policy.communityName) + '"></option>').join("") + '</datalist></div>' +
      '<div><label for="participation-type">How are you participating?</label><select id="participation-type" name="participationType" required><option value="community-member">Community member</option><option value="community-worker">Community worker</option><option value="community-organisation">Community organisation</option><option value="civil-society">Civil society</option><option value="researcher">Researcher</option><option value="other">Other</option></select></div>' +
      '<div class="span-2"><label for="membership-reason">Why would you like to participate?</label><textarea id="membership-reason" name="reason" rows="3" minlength="20" maxlength="500" required placeholder="Describe your interest in participating. Do not disclose health status or private case details."></textarea></div>' +
      '<div class="span-2 form-footer"><p class="field-hint">Membership requests require administrator review. Do not include mental-health information or identity documents.</p><button class="btn" type="submit">Request membership</button></div>' +
      '</form></section>';

    return memberWarnings +
      '<div class="section-head"><div><h2>Published community membership rules</h2><p>Review active policy criteria before submitting a membership request.</p></div></div>' +
      (publishedCommunityRules || '<div class="panel empty-panel">No published community membership policies are available yet.</div>') +
      '<div class="section-head"><div><h2>Community membership</h2><p>Request membership in a community group and track its review status.</p></div><button type="button" class="btn secondary" data-action="refresh-representation">Refresh records</button></div>' +
      membershipForm +
      '<div class="section-head"><div><h2>Membership records</h2><p>' + state.memberships.length + ' membership record(s) visible to your account.</p></div></div>' +
      (membershipRows || '<div class="panel empty-panel">No membership requests yet.</div>') +
      '<div class="section-head"><div><h2>Representative nominations and appointments</h2><p>Self-nomination requires an active membership and a reviewed conflict-of-interest declaration.</p></div></div>' +
      (nominationCards || '<div class="panel empty-panel">No nominations are currently visible to your account.</div>') +
      '<div class="governance-disclaimer"><strong>Conflict disclosures are restricted.</strong><p>Only the person making a declaration and authorised reviewers/admins can see its details. A reviewer cannot review their own declaration. Appointment requires a reviewed declaration; a recusal-required outcome blocks appointment under the current mandate.</p></div>';
  }

  function viewPolicies() {
    const moderator = ["reviewer", "admin"].includes(state.user.role);
    const activeMemberships = state.memberships.filter(item => item.isMine && item.status === "active");
    const participationOptions = [
      ["community-member", "Community member"],
      ["community-worker", "Community worker"],
      ["community-organisation", "Community organisation"],
      ["civil-society", "Civil society"],
      ["researcher", "Researcher"],
      ["other", "Other"]
    ];
    const selectionOptions = [
      ["community-defined", "Community-defined process"],
      ["open-call", "Open call"],
      ["consensus", "Consensus"],
      ["election", "Election"],
      ["appointment", "Appointment"],
      ["other", "Other"]
    ];
    const decisionOptions = [
      ["deliberation", "Deliberation"],
      ["consensus", "Consensus"],
      ["election", "Election"],
      ["appointment", "Appointment"],
      ["other", "Other"]
    ];
    const defaultConfiguration = {
      membership: {
        approvalRequired: true,
        allowedParticipationTypes: participationOptions.map(item => item[0]),
        eligibilityStatement: "Community membership is open to people who meet the criteria agreed by the community. The community should publish any additional eligibility requirements before applying them."
      },
      representation: {
        allowedSelectionMethods: selectionOptions.map(item => item[0]),
        selfNominationAllowed: true,
        termRequired: false,
        minimumTermMonths: null,
        maximumTermMonths: null
      },
      decisionMaking: {
        allowedMethods: decisionOptions.map(item => item[0]),
        processDescription: "The community should explain how decisions are discussed, who participates, how reasons are recorded, and how disagreement is handled."
      },
      conflicts: {
        declarationRequired: true,
        independentReviewRequired: true
      },
      appeals: {
        enabled: true,
        windowDays: null
      }
    };

    function checkboxSet(name, options, selected) {
      return '<div class="policy-check-grid">' + options.map(([value, label]) =>
        '<label class="policy-check"><input type="checkbox" name="' + escapeHtml(name) + '" value="' + escapeHtml(value) +
        '"' + (selected.includes(value) ? " checked" : "") + '> <span>' + escapeHtml(label) + '</span></label>'
      ).join("") + '</div>';
    }

    function configurationSummary(configuration) {
      if (!configuration) return '<p class="field-hint">No active policy version yet. Existing prototype defaults remain in effect.</p>';
      const membershipMode = configuration.membership.approvalRequired ? "Administrator approval required" : "Open membership under the published criteria";
      const types = configuration.membership.allowedParticipationTypes.join(", ");
      const methods = configuration.representation.allowedSelectionMethods.join(", ");
      const decisions = configuration.decisionMaking.allowedMethods.join(", ");
      const term = configuration.representation.termRequired
        ? "Term dates required" + (configuration.representation.minimumTermMonths ? "; minimum " + configuration.representation.minimumTermMonths + " months" : "") +
          (configuration.representation.maximumTermMonths ? "; maximum " + configuration.representation.maximumTermMonths + " months" : "")
        : "Term dates optional";
      const appeal = configuration.appeals.enabled
        ? (configuration.appeals.windowDays ? configuration.appeals.windowDays + "-day appeal window" : "Appeals enabled; no fixed deadline")
        : "Appeals disabled for new decisions under this version";
      const operations = {
        agendaRequired: true,
        minutesRequired: true,
        attendanceRecordRequired: true,
        resolutionsRequireAgendaItem: true,
        minimumMeetingNoticeHours: 24,
        ...(configuration.operations || {})
      };
      const operationsText = [
        operations.agendaRequired ? "agenda required" : "agenda optional",
        operations.minutesRequired ? "minutes required" : "minutes optional",
        operations.attendanceRecordRequired ? "attendance register required" : "attendance register optional",
        operations.resolutionsRequireAgendaItem ? "resolutions linked to agenda" : "agenda link optional",
        operations.minimumMeetingNoticeHours === null ? "no minimum notice" : operations.minimumMeetingNoticeHours + "h minimum notice"
      ].join(" · ");
      const researchSettings = {
        maximumGrantDays: 90,
        usageReportIntervalDays: 30,
        ...(configuration.research || {})
      };
      const researchText = "Independent community and ethics review · Benefit plan required · Synthetic-only scope · " +
        researchSettings.maximumGrantDays + " day maximum grant · Usage report every " +
        researchSettings.usageReportIntervalDays + " days";
      return '<dl class="policy-facts">' +
        '<div><dt>Membership</dt><dd>' + escapeHtml(membershipMode) + '</dd></div>' +
        '<div><dt>Eligible participation types</dt><dd>' + escapeHtml(types) + '</dd></div>' +
        '<div><dt>Representative selection</dt><dd>' + escapeHtml(methods) + '</dd></div>' +
        '<div><dt>Nomination and term</dt><dd>' + (configuration.representation.selfNominationAllowed ? "Self-nomination enabled" : "Self-nomination disabled") + ' · ' + escapeHtml(term) + '</dd></div>' +
        '<div><dt>Decision methods</dt><dd>' + escapeHtml(decisions) + '</dd></div>' +
        '<div><dt>Appeals</dt><dd>' + escapeHtml(appeal) + '</dd></div>' +
        '<div><dt>Meeting operations</dt><dd>' + escapeHtml(operationsText) + '</dd></div>' +
        '<div><dt>Research and data access</dt><dd>' + escapeHtml(researchText) + '</dd></div>' +
        '</dl><p class="policy-eligibility">' + escapeHtml(configuration.membership.eligibilityStatement) + '</p>' +
        '<p class="field-hint">' + escapeHtml(configuration.decisionMaking.processDescription) + '</p>' +
        '<p class="policy-safeguard">Mandatory safeguards: conflict-of-interest declaration and independent review remain enabled.</p>';
    }

    const cards = state.communityPolicies.map(policy => {
      const pending = policy.pendingProposal;
      let pendingPanel = "";
      if (pending) {
        const activationMethodChoices = (pending.configuration?.decisionMaking?.allowedMethods || ["other"])
          .map(method => '<option value="' + escapeHtml(method) + '">' + escapeHtml(decisionOptions.find(item => item[0] === method)?.[1] || method) + '</option>').join("");
        const rejectionMethodChoices = (policy.activeConfiguration?.decisionMaking?.allowedMethods ||
          pending.configuration?.decisionMaking?.allowedMethods || ["other"])
          .map(method => '<option value="' + escapeHtml(method) + '">' + escapeHtml(decisionOptions.find(item => item[0] === method)?.[1] || method) + '</option>').join("");
        const adoptionPanel = moderator && !pending.proposedByMe
          ? '<form class="policy-activation-form" data-policy-activate="' + escapeHtml(policy.id) + '" data-proposal-id="' + escapeHtml(pending.id) + '">' +
            '<strong>Independent policy adoption review</strong>' +
            '<label>How was this policy adopted by the community?</label><select name="adoptionMethod" required><option value="community-deliberation">Community deliberation</option><option value="consensus">Consensus</option><option value="election">Election</option><option value="appointment">Appointment</option><option value="other">Other</option></select>' +
            '<label>Decision method used</label><select name="decisionMethod" required>' + activationMethodChoices + '</select>' +
            '<label>Public adoption summary</label><textarea name="adoptionSummary" rows="3" minlength="30" maxlength="800" required placeholder="Explain how the community considered and adopted this policy. Do not include private information."></textarea>' +
            '<button class="btn" type="submit">Activate policy version ' + (policy.activeVersion + 1) + '</button></form>' +
            '<form class="policy-rejection-form" data-policy-reject="' + escapeHtml(policy.id) + '">' +
            '<strong>Do not adopt this proposal</strong>' +
            '<label>Decision method</label><select name="decisionMethod" required>' + rejectionMethodChoices + '</select>' +
            '<label>Internal review note</label><textarea name="note" rows="2" minlength="20" maxlength="800" required placeholder="Record the reviewer rationale."></textarea>' +
            '<label>Public rejection summary</label><textarea name="publicSummary" rows="2" minlength="30" maxlength="800" required placeholder="Explain why the proposal was not adopted."></textarea>' +
            '<button class="btn danger" type="submit">Reject policy proposal</button></form>'
          : (pending.proposedByMe
            ? '<p class="field-hint">You proposed this version. A different authorised reviewer must activate or reject it. You may withdraw the pending proposal.</p><button class="btn secondary" type="button" data-policy-cancel="' + escapeHtml(policy.id) + '">Withdraw policy proposal</button>'
            : '<p class="field-hint">A policy proposal is awaiting independent review.</p>');
        pendingPanel = '<section class="policy-pending"><div class="record-head"><div><strong>Pending policy proposal · proposed version ' + (policy.activeVersion + 1) + '</strong><small>Submitted ' + escapeHtml(formatDate(pending.proposedAt)) + '</small></div>' + statusPill("pending") + '</div>' +
          '<p class="record-description">' + escapeHtml(pending.rationale) + '</p>' +
          configurationSummary(pending.configuration) + adoptionPanel + '</section>';
      }

      const history = (policy.history || []).slice().reverse().map(entry =>
        '<article class="policy-history-entry"><strong>Version ' + Number(entry.version) + '</strong><span>' +
        escapeHtml(entry.adoptionMethod) + ' · ' + escapeHtml(entry.decisionMethod) + ' · ' + escapeHtml(formatDate(entry.adoptedAt)) +
        '</span><p>' + escapeHtml(entry.adoptionSummary) + '</p></article>'
      ).join("");
      const proposalHistory = (policy.proposalHistory || []).slice().reverse().map(entry =>
        '<article class="policy-history-entry"><strong>Proposal ' + escapeHtml(entry.status) + '</strong><span>' +
        'Against version ' + Number(entry.baseVersion) + ' · ' + escapeHtml(formatDate(entry.decidedAt)) +
        '</span><p>' + escapeHtml(entry.publicSummary) + '</p></article>'
      ).join("");

      return '<article class="policy-card"><div class="record-head"><div><span class="eyebrow">' + escapeHtml(policy.communityName) +
        '</span><h3>' + (policy.activeVersion ? 'Active policy · Version ' + Number(policy.activeVersion) : "No active policy yet") +
        '</h3><small>One policy record per community; new versions do not overwrite the history.</small></div>' +
        (policy.activeVersion ? statusPill("active") : statusPill("pending")) + '</div>' +
        configurationSummary(policy.activeConfiguration) + pendingPanel +
        (history ? '<details class="policy-history"><summary>Policy version history (' + (policy.history || []).length + ')</summary>' + history + '</details>' : '') +
        (proposalHistory ? '<details class="policy-history"><summary>Previous proposals (' + (policy.proposalHistory || []).length + ')</summary>' + proposalHistory + '</details>' : '') +
        '</article>';
    }).join("");

    const selectedMembership = activeMemberships[0] || null;
    const existingForSelected = selectedMembership
      ? state.communityPolicies.find(policy => policy.communityKey === selectedMembership.communityKey)
      : null;
    const savedConfiguration = existingForSelected?.activeConfiguration || {};
    const initial = {
      ...defaultConfiguration,
      ...savedConfiguration,
      operations: { ...defaultConfiguration.operations, ...(savedConfiguration.operations || {}) }
    };
    const memberOptions = activeMemberships.map((membership, index) =>
      '<option value="' + escapeHtml(membership.communityKey) + '"' + (index === 0 ? " selected" : "") + '>' +
      escapeHtml(membership.communityName) + '</option>'
    ).join("");

    const proposalForm = activeMemberships.length
      ? '<section class="panel"><form id="community-policy-form" class="form-grid">' +
        '<div class="span-2"><label for="policy-community">Community</label><select id="policy-community" name="communityKey" data-policy-community required>' + memberOptions + '</select></div>' +
        '<div class="span-2"><h3>Membership rules</h3><p class="field-hint">Choose who may request membership and whether approval is required.</p></div>' +
        '<div class="span-2"><label class="policy-check"><input type="checkbox" name="approvalRequired"' + (initial.membership.approvalRequired ? " checked" : "") + '> Require administrator approval before membership becomes active</label></div>' +
        '<div class="span-2"><label>Allowed participation types</label>' + checkboxSet("allowedParticipationTypes", participationOptions, initial.membership.allowedParticipationTypes) + '</div>' +
        '<div class="span-2"><label for="policy-eligibility">Eligibility statement</label><textarea id="policy-eligibility" name="eligibilityStatement" rows="3" minlength="20" maxlength="700" required>' + escapeHtml(initial.membership.eligibilityStatement) + '</textarea></div>' +
        '<div class="span-2"><h3>Representation rules</h3></div>' +
        '<div class="span-2"><label>Allowed selection methods</label>' + checkboxSet("allowedSelectionMethods", selectionOptions, initial.representation.allowedSelectionMethods) + '</div>' +
        '<div class="span-2"><label class="policy-check"><input type="checkbox" name="selfNominationAllowed"' + (initial.representation.selfNominationAllowed ? " checked" : "") + '> Allow members to nominate themselves</label></div>' +
        '<div class="span-2"><label class="policy-check"><input type="checkbox" name="termRequired"' + (initial.representation.termRequired ? " checked" : "") + '> Require a term start and end date for appointments</label></div>' +
        '<div><label for="policy-min-term">Minimum term (months, optional)</label><input id="policy-min-term" type="number" name="minimumTermMonths" min="1" max="120" value="' + (initial.representation.minimumTermMonths ?? "") + '"></div>' +
        '<div><label for="policy-max-term">Maximum term (months, optional)</label><input id="policy-max-term" type="number" name="maximumTermMonths" min="1" max="120" value="' + (initial.representation.maximumTermMonths ?? "") + '"></div>' +
        '<div class="span-2"><h3>Decision procedures</h3></div>' +
        '<div class="span-2"><label>Allowed decision methods</label>' + checkboxSet("allowedDecisionMethods", decisionOptions, initial.decisionMaking.allowedMethods) + '</div>' +
        '<div class="span-2"><label for="policy-process">How should decisions be made and recorded?</label><textarea id="policy-process" name="processDescription" rows="3" minlength="20" maxlength="800" required>' + escapeHtml(initial.decisionMaking.processDescription) + '</textarea></div>' +
        '<div class="span-2"><h3>Appeals</h3></div>' +
        '<div class="span-2"><label class="policy-check"><input type="checkbox" name="appealsEnabled"' + (initial.appeals.enabled ? " checked" : "") + '> Allow appeals against eligible governance decisions</label></div>' +
        '<div><label for="policy-appeal-window">Appeal window (days)</label><input id="policy-appeal-window" type="number" name="appealWindowDays" min="1" max="365" value="' + (initial.appeals.windowDays ?? "") + '" placeholder="No fixed deadline"></div>' +
        '<div class="span-2"><h3>Meeting and accountability rules</h3><p class="field-hint">These rules are checked when meetings are scheduled, attendance is finalised, minutes are published and resolutions are recorded.</p></div>' +
        '<div class="span-2"><label class="policy-check"><input type="checkbox" name="agendaRequired"' + (initial.operations.agendaRequired ? " checked" : "") + '> Require a published agenda for meetings</label></div>' +
        '<div class="span-2"><label class="policy-check"><input type="checkbox" name="minutesRequired"' + (initial.operations.minutesRequired ? " checked" : "") + '> Require a public minutes summary before completing a meeting</label></div>' +
        '<div class="span-2"><label class="policy-check"><input type="checkbox" name="attendanceRecordRequired"' + (initial.operations.attendanceRecordRequired ? " checked" : "") + '> Require a finalised attendance register before completing a meeting</label></div>' +
        '<div class="span-2"><label class="policy-check"><input type="checkbox" name="resolutionsRequireAgendaItem"' + (initial.operations.resolutionsRequireAgendaItem ? " checked" : "") + '> Require each resolution to refer to a published agenda item</label></div>' +
        '<div><label for="policy-meeting-notice">Minimum meeting notice (hours)</label><input id="policy-meeting-notice" type="number" name="minimumMeetingNoticeHours" min="0" max="720" value="' + (initial.operations.minimumMeetingNoticeHours ?? "") + '" placeholder="24"></div>' +
        '<div class="span-2"><h3>Research and data access rules</h3><p class="field-hint">These limits apply to governance approvals for the synthetic demonstration environment only.</p></div>' +
        '<div><label for="policy-max-grant-days">Maximum grant duration (days)</label><input id="policy-max-grant-days" type="number" name="maximumGrantDays" min="1" max="90" value="' + (initial.research.maximumGrantDays ?? 90) + '" required></div>' +
        '<div><label for="policy-report-interval">Usage reporting interval (days)</label><input id="policy-report-interval" type="number" name="usageReportIntervalDays" min="7" max="90" value="' + (initial.research.usageReportIntervalDays ?? 30) + '" required></div>' +
        '<div class="span-2"><div class="policy-safeguard"><strong>Non-disableable research safeguards</strong><p>Community review, external ethics evidence or an evidence-backed determination that ethics review is not required, an explicit benefit plan, independent decision-makers, and individual consent before any future real-data use are mandatory. This prototype grants synthetic-demo scope only.</p></div></div>' +
        '<div class="span-2"><label for="policy-rationale">Why is this policy being proposed or changed?</label><textarea id="policy-rationale" name="rationale" rows="3" minlength="30" maxlength="1200" required placeholder="Describe the community need and how the proposed rules were developed."></textarea></div>' +
        '<div class="span-2 form-footer"><p class="field-hint">Submitting creates a pending version. A different authorised reviewer must record the community adoption method and public summary before it becomes active.</p><button class="btn" type="submit">Submit policy proposal</button></div>' +
        '</form></section>'
      : '<div class="panel empty-panel">You need an active community membership before proposing a governance policy. Request membership under Community representation first.</div>';

    return '<div class="governance-disclaimer"><strong>Community rules are community-defined.</strong><p>Each community has its own versioned policy. A proposal does not become active until a different authorised reviewer records how the community adopted it. New policy versions apply to future actions; they do not silently rewrite earlier decisions. These settings are governance records, not proof that a community has authorised a particular policy.</p></div>' +
      '<div class="section-head"><div><h2>Community policy proposals</h2><p>Propose or review rules for membership, representation, decision procedures and appeals.</p></div><button class="btn secondary" type="button" data-action="refresh-representation">Refresh policies</button></div>' +
      proposalForm +
      '<div class="section-head"><div><h2>Community policy register</h2><p>' + state.communityPolicies.length + ' community policy record(s) visible to your account.</p></div></div>' +
      (cards || '<div class="panel empty-panel">No community-specific policy records yet. An active member can propose the first version.</div>') +
      '<div class="callout"><p>Membership eligibility statements are published guidance, not automated identity verification. Decision methods and selection descriptions are recorded as declared processes; the software does not verify elections, consensus, or community representation.</p></div>';
  }

  function viewOperations() {
    const moderator = ["reviewer", "admin"].includes(state.user.role);
    const communityMap = new Map();
    if (state.user.role === "admin") {
      state.communityPolicies.forEach(policy => communityMap.set(policy.communityKey, {
        communityKey: policy.communityKey,
        communityName: policy.communityName
      }));
    }
    state.memberships.filter(item => item.status === "active").forEach(membership => {
      if (!communityMap.has(membership.communityKey)) {
        communityMap.set(membership.communityKey, {
          communityKey: membership.communityKey,
          communityName: membership.communityName
        });
      }
    });
    const communities = Array.from(communityMap.values()).sort((a, b) => a.communityName.localeCompare(b.communityName));
    const selectedKey = communities.some(item => item.communityKey === state.operationsCommunityKey)
      ? state.operationsCommunityKey
      : (communities[0] ? communities[0].communityKey : "");
    const selectedCommunity = communities.find(item => item.communityKey === selectedKey);
    const policy = state.communityPolicies.find(item => item.communityKey === selectedKey);
    const configuration = policy?.activeConfiguration || {};
    const operationsPolicy = {
      agendaRequired: true,
      minutesRequired: true,
      attendanceRecordRequired: true,
      resolutionsRequireAgendaItem: true,
      minimumMeetingNoticeHours: 24,
      ...(configuration.operations || {})
    };
    const allowedDecisionMethods = configuration.decisionMaking?.allowedMethods ||
      ["deliberation", "consensus", "election", "appointment", "other"];
    const policyConfigurationForVersion = (version) => {
      if (!policy || !version) return null;
      if (Number(policy.activeVersion) === Number(version)) return policy.activeConfiguration || null;
      const entry = (policy.history || []).find(item => Number(item.version) === Number(version));
      return entry ? entry.configuration : null;
    };
    const members = state.operationsMembers;
    const meetings = state.operationsMeetings.filter(item => item.communityKey === selectedKey);
    const resolutions = state.operationsResolutions.filter(item => item.communityKey === selectedKey);
    const actions = state.operationsActions.filter(item => item.communityKey === selectedKey);
    const report = state.operationsReport && state.operationsReport.communityKey === selectedKey
      ? state.operationsReport
      : null;

    const communitySelect = '<label for="operations-community">Community</label><select id="operations-community" data-operations-community>' +
      communities.map(item => '<option value="' + escapeHtml(item.communityKey) + '"' +
        (item.communityKey === selectedKey ? " selected" : "") + '>' + escapeHtml(item.communityName) + '</option>').join("") +
      '</select>';

    const agendaInputs = [1, 2, 3, 4].map(index =>
      '<div class="operations-agenda-input"><label>Agenda item ' + index + (index === 1 && operationsPolicy.agendaRequired ? ' (required)' : ' (optional)') + '</label>' +
      '<input name="agendaTitle' + index + '" minlength="5" maxlength="140"' + (index === 1 && operationsPolicy.agendaRequired ? ' required' : '') + ' placeholder="Agenda item title">' +
      '<input name="agendaDescription' + index + '" maxlength="600" placeholder="Short description (optional)"></div>'
    ).join("");

    const meetingForm = selectedCommunity
      ? '<section class="panel"><div class="section-head"><div><h2>Propose a governance meeting</h2><p>Keep meeting details and agenda public-safe. Do not include personal or health case information.</p></div></div>' +
        '<form id="operations-meeting-form" class="form-grid">' +
        '<div class="span-2"><label>Community</label><input value="' + escapeHtml(selectedCommunity.communityName) + '" disabled></div>' +
        '<div class="span-2"><label for="ops-meeting-title">Meeting title</label><input id="ops-meeting-title" name="title" minlength="8" maxlength="160" required placeholder="e.g. Community data governance meeting"></div>' +
        '<div class="span-2"><label for="ops-meeting-purpose">Purpose and expected discussion</label><textarea id="ops-meeting-purpose" name="purpose" rows="3" minlength="30" maxlength="1200" required placeholder="Explain the purpose of the meeting and what members should prepare."></textarea></div>' +
        '<div><label for="ops-meeting-start">Proposed start</label><input id="ops-meeting-start" name="startsAt" type="datetime-local" required></div>' +
        '<div><label for="ops-meeting-end">Proposed end</label><input id="ops-meeting-end" name="endsAt" type="datetime-local" required></div>' +
        '<div><label for="ops-meeting-format">Format</label><select id="ops-meeting-format" name="format"><option value="online">Online</option><option value="in-person">In person</option><option value="hybrid">Hybrid</option></select></div>' +
        '<div><label for="ops-meeting-venue">Venue or joining details</label><input id="ops-meeting-venue" name="venueDetails" maxlength="300" placeholder="Public venue details or joining instructions"></div>' +
        '<div class="span-2"><h3>Proposed agenda</h3><p class="field-hint">' + (operationsPolicy.agendaRequired ? "The active policy requires at least one agenda item." : "Agenda items are optional under the active policy.") + '</p>' +
        agendaInputs + '</div>' +
        '<div class="span-2 form-footer"><p class="field-hint">Members submit proposals for review. Authorised reviewers/admins can schedule a meeting directly. The active policy version is recorded with the meeting.</p><button class="btn" type="submit">Submit meeting proposal</button></div>' +
        '</form></section>'
      : '<div class="panel empty-panel">Join an active community to propose and manage governance meetings.</div>';

    const meetingCards = meetings.map(meeting => {
      const attendance = state.operationsAttendance[meeting.id];
      const attendanceRows = attendance && Array.isArray(attendance.records)
        ? attendance.records
        : [];
      const attendanceMap = new Map(attendanceRows.map(row => [row.userId, row.status]));
      const resolutionsForMeeting = resolutions.filter(item => item.meetingId === meeting.id);

      const scheduleForm = moderator && meeting.status === "proposed"
        ? '<form class="operations-inline-form" data-schedule-meeting="' + escapeHtml(meeting.id) + '">' +
          '<strong>Review and schedule</strong>' +
          '<label>Start time</label><input type="datetime-local" name="startsAt" value="' + escapeHtml(toDateTimeLocal(meeting.startsAt)) + '" required>' +
          '<label>End time</label><input type="datetime-local" name="endsAt" value="' + escapeHtml(toDateTimeLocal(meeting.endsAt)) + '" required>' +
          '<label>Format</label><select name="format"><option value="online"' + (meeting.format === "online" ? " selected" : "") + '>Online</option><option value="in-person"' + (meeting.format === "in-person" ? " selected" : "") + '>In person</option><option value="hybrid"' + (meeting.format === "hybrid" ? " selected" : "") + '>Hybrid</option></select>' +
          '<label>Venue or joining details</label><input name="venueDetails" maxlength="300" value="' + escapeHtml(meeting.venueDetails || "") + '">' +
          '<button class="btn" type="submit">Schedule meeting</button></form>'
        : "";

      const attendancePanel = moderator && meeting.status === "scheduled"
        ? '<div class="operations-attendance"><div class="record-head"><div><strong>Attendance register</strong><small>' +
          (meeting.attendanceFinalizedAt ? "Finalised " + escapeHtml(formatDate(meeting.attendanceFinalizedAt)) : "Record each active community member before finalising") +
          '</small></div><button type="button" class="btn secondary" data-load-attendance="' + escapeHtml(meeting.id) + '">' +
          (attendance ? "Refresh register" : "Manage attendance") + '</button></div>' +
          (attendance ? '<form class="operations-inline-form" data-meeting-attendance="' + escapeHtml(meeting.id) + '">' +
            (members.map(member => '<label class="attendance-row"><span>' + escapeHtml(member.name) + '</span><select data-attendance-user="' + escapeHtml(member.userId) + '" name="attendance_' + escapeHtml(member.userId) + '">' +
              ['present','apology','absent','observer'].map(value => '<option value="' + value + '"' +
                ((attendanceMap.get(member.userId) || "absent") === value ? " selected" : "") + '>' +
                value.charAt(0).toUpperCase() + value.slice(1) + '</option>').join("") + '</select></label>'
            ).join("")) +
            '<button class="btn" type="submit">Save and finalise attendance</button></form>'
            : '<p class="field-hint">Load the register to record the attendance status of each active member.</p>') +
          (attendance && attendance.counts ? '<p class="field-hint">Recorded: ' + Number(attendance.counts.total) +
            ' · Present: ' + Number(attendance.counts.present) + ' · Apologies: ' + Number(attendance.counts.apology) +
            ' · Absent: ' + Number(attendance.counts.absent) + ' · Observers: ' + Number(attendance.counts.observer) + '</p>' : '') +
          '</div>'
        : "";

      const minutesForm = moderator && meeting.status === "scheduled"
        ? '<form class="operations-inline-form" data-meeting-minutes="' + escapeHtml(meeting.id) + '">' +
          '<strong>Complete meeting and publish minutes</strong><label>Public minutes summary' +
          (operationsPolicy.minutesRequired ? ' (required)' : ' (optional)') + '</label>' +
          '<textarea name="minutesSummary" rows="4" maxlength="5000"' + (operationsPolicy.minutesRequired ? ' minlength="40" required' : '') +
          ' placeholder="Summarise the discussion, decisions, unresolved questions and next steps. Do not include names or personal/health case details."></textarea>' +
          '<button class="btn" type="submit">Publish minutes and complete meeting</button></form>'
        : "";

      const agenda = (meeting.agendaItems || []).map((item, index) =>
        '<li><strong>' + (index + 1) + '. ' + escapeHtml(item.title) + '</strong>' +
        (item.description ? '<span>' + escapeHtml(item.description) + '</span>' : '') + '</li>'
      ).join("");

      const meetingPolicyConfiguration = policyConfigurationForVersion(meeting.policyVersion);
      const meetingDecisionMethods = meetingPolicyConfiguration?.decisionMaking?.allowedMethods ||
        ["deliberation", "consensus", "election", "appointment", "other"];
      const resolutionForm = moderator && meeting.status === "completed"
        ? '<form class="operations-inline-form" data-meeting-resolution="' + escapeHtml(meeting.id) + '">' +
          '<strong>Record a resolution</strong><label>Related agenda item' +
          (operationsPolicy.resolutionsRequireAgendaItem ? ' (required)' : ' (optional)') + '</label>' +
          '<select name="agendaItemTitle"><option value="">Select agenda item</option>' +
          (meeting.agendaItems || []).map(item => '<option value="' + escapeHtml(item.title) + '">' + escapeHtml(item.title) + '</option>').join("") +
          '</select><label>Resolution title</label><input name="title" minlength="8" maxlength="160" required>' +
          '<label>Public resolution summary</label><textarea name="publicSummary" rows="3" minlength="30" maxlength="1800" required placeholder="Record what the community decided, deferred or referred."></textarea>' +
          '<label>Decision method</label><select name="decisionMethod">' +
          meetingDecisionMethods.map(method => '<option value="' + escapeHtml(method) + '">' + escapeHtml(method) + '</option>').join("") + '</select>' +
          '<label>Outcome</label><select name="outcome"><option value="adopted">Adopted</option><option value="deferred">Deferred</option><option value="not-adopted">Not adopted</option><option value="referred">Referred for further work</option></select>' +
          '<button class="btn" type="submit">Record resolution</button></form>'
        : "";

      const resolutionCards = resolutionsForMeeting.map(resolution => {
        const actionForm = moderator && resolution.outcome !== "not-adopted"
          ? '<form class="operations-inline-form" data-create-action="' + escapeHtml(resolution.id) + '">' +
            '<strong>Assign follow-up action</strong><label>Action owner</label><select name="ownerUserId" required>' +
            members.map(member => '<option value="' + escapeHtml(member.userId) + '">' + escapeHtml(member.name) + '</option>').join("") +
            '</select><label>Action title</label><input name="title" minlength="8" maxlength="160" required>' +
            '<label>What needs to be done?</label><textarea name="description" rows="2" minlength="20" maxlength="1200" required></textarea>' +
            '<label>Due date</label><input type="datetime-local" name="dueAt" required>' +
            '<button class="btn secondary" type="submit">Assign action</button></form>'
          : "";
        return '<article class="resolution-card"><div class="record-head"><div><h4>' + escapeHtml(resolution.title) + '</h4><small>' +
          (resolution.agendaItemTitle ? 'Agenda: ' + escapeHtml(resolution.agendaItemTitle) + ' · ' : '') +
          escapeHtml(resolution.decisionMethod) + ' · Policy v' + Number(resolution.policyVersion) + '</small></div>' +
          statusPill(resolution.outcome) + '</div><p>' + escapeHtml(resolution.publicSummary) + '</p>' +
          actionForm + '</article>';
      }).join("");

      return '<article class="operations-meeting-card"><div class="record-head"><div><span class="eyebrow">' +
        escapeHtml(meeting.communityName) + ' · Policy v' + Number(meeting.policyVersion) + '</span><h3>' +
        escapeHtml(meeting.title) + '</h3><small>' + escapeHtml(formatDate(meeting.startsAt)) + ' – ' +
        escapeHtml(formatDate(meeting.endsAt)) + ' · ' + escapeHtml(meeting.format) + '</small></div>' +
        statusPill(meeting.status) + '</div>' +
        '<p class="record-description">' + escapeHtml(meeting.purpose) + '</p>' +
        (meeting.venueDetails ? '<p class="field-hint">Venue / access: ' + escapeHtml(meeting.venueDetails) + '</p>' : '') +
        '<div class="operations-agenda"><strong>Agenda</strong><ol>' + (agenda || '<li>No agenda items recorded.</li>') + '</ol></div>' +
        (meeting.minutesSummary ? '<div class="operations-minutes"><strong>Published minutes</strong><p>' + escapeHtml(meeting.minutesSummary) + '</p></div>' : '') +
        '<p class="field-hint">Attendance recorded: ' + Number(meeting.attendanceCounts?.total || 0) +
        (meeting.attendanceFinalizedAt ? ' · Finalised' : ' · Not finalised') + '</p>' +
        scheduleForm + attendancePanel + minutesForm + resolutionForm +
        (resolutionCards ? '<div class="operations-resolutions"><strong>Resolutions</strong>' + resolutionCards + '</div>' : '') +
        ((moderator || meeting.createdByMe) && ["proposed", "scheduled"].includes(meeting.status)
          ? '<form class="operations-inline-form" data-cancel-meeting="' + escapeHtml(meeting.id) + '">' +
            '<label>Reason for cancellation</label><input name="note" minlength="20" maxlength="800" required placeholder="Explain why this meeting will not proceed">' +
            '<button class="btn danger" type="submit">Cancel meeting</button></form>' : '') +
        '</article>';
    }).join("");

    const actionCards = actions.map(action => {
      const canUpdate = Boolean(action.canUpdate);
      const updateForm = canUpdate
        ? '<form class="operations-action-update" data-update-action="' + escapeHtml(action.id) + '">' +
          '<label>Update status</label><select name="status">' +
          (action.canModerate ? ['open','in-progress','blocked','completed','cancelled'] : ['open','in-progress','blocked','completed']).map(status => '<option value="' + status + '"' +
            (status === action.status ? " selected" : "") + '>' + status.replace("-", " ") + '</option>').join("") +
          '</select><label>Progress update</label><textarea name="note" minlength="20" maxlength="800" rows="2" required placeholder="Record what changed, what is blocked or how it was completed."></textarea>' +
          '<button class="btn secondary" type="submit">Save progress update</button></form>'
        : "";
      return '<article class="operations-action-card"><div class="record-head"><div><h3>' + escapeHtml(action.title) + '</h3><small>Owner: ' +
        escapeHtml(action.ownerName) + ' · Due ' + escapeHtml(formatDate(action.dueAt)) + '</small></div>' + statusPill(action.status) + '</div>' +
        '<p>' + escapeHtml(action.description) + '</p>' +
        (action.latestUpdate ? '<div class="operations-minutes"><strong>Latest update · ' + escapeHtml(formatDate(action.latestUpdate.updatedAt)) +
          '</strong><p>' + escapeHtml(action.latestUpdate.note) + '</p></div>' : '') +
        updateForm + '</article>';
    }).join("");

    const reportPanel = report
      ? '<section class="operations-report"><div class="section-head"><div><h2>Operations and policy compliance report</h2><p>Generated ' + escapeHtml(formatDate(report.generatedAt)) +
        ' · Active policy v' + Number(report.activePolicyVersion) + '</p></div>' + statusPill(report.compliance.status) + '</div>' +
        '<div class="grid operations-metrics">' +
        '<article class="stat"><div class="label">Meetings</div><div class="value">' + Number(report.meetingCounts.total) + '</div><div class="hint">' + Number(report.meetingCounts.completed) + ' completed · ' + Number(report.meetingCounts.scheduled) + ' scheduled</div></article>' +
        '<article class="stat"><div class="label">Resolutions</div><div class="value">' + Object.values(report.resolutionCounts).reduce((sum, value) => sum + Number(value), 0) + '</div><div class="hint">' + Number(report.resolutionCounts.adopted) + ' adopted · ' + Number(report.resolutionCounts.deferred) + ' deferred</div></article>' +
        '<article class="stat"><div class="label">Action items</div><div class="value">' + Object.values(report.actionCounts).reduce((sum, value) => sum + Number(value), 0) + '</div><div class="hint">' + Number(report.overdueActions) + ' overdue</div></article>' +
        '</div><div class="operations-findings"><strong>Policy checks (' + report.compliance.findings.length + ' finding(s))</strong>' +
        (report.compliance.findings.length
          ? '<ul>' + report.compliance.findings.map(finding => '<li><strong>' + escapeHtml(finding.code.replaceAll("_", " ")) + '</strong><span>' +
            escapeHtml(finding.message) + '</span></li>').join("") + '</ul>'
          : '<p class="field-hint">No issues were detected by the current operational checks.</p>') +
        '</div><p class="field-hint">These are workflow checks against the recorded policy versions. They are not a legal compliance certification or proof that a community process was legitimate.</p></section>'
      : '<section class="panel empty-panel">Choose a community and load its operations report to see meeting, resolution, action and policy-check summaries.</section>';

    return '<div class="governance-disclaimer"><strong>Community governance operations</strong><p>This workspace records meetings, public minutes, attendance, resolutions and accountable follow-up actions. Individual attendance details are restricted to authorised reviewers/admins. Members see aggregate attendance counts. Do not include personal or mental-health case details in agendas, minutes, resolutions or action notes.</p></div>' +
      '<div class="section-head"><div><h2>Operations workspace</h2><p>Choose a community to manage its meetings and follow-up work.</p></div><button class="btn secondary" type="button" data-action="refresh-operations">Refresh workspace</button></div>' +
      (communities.length ? '<div class="operations-community-filter">' + communitySelect + '<span class="field-hint">Published policy: v' + Number(policy?.activeVersion || 0) + '</span></div>' : '<div class="panel empty-panel">No community memberships or published community policies are available to this account.</div>') +
      meetingForm +
      '<div class="section-head"><div><h2>Meetings</h2><p>' + meetings.length + ' meeting record(s) for this community.</p></div></div>' +
      (meetingCards || '<div class="panel empty-panel">No meetings have been proposed or scheduled yet.</div>') +
      '<div class="section-head"><div><h2>Action register</h2><p>' + actions.length + ' tracked action item(s), including current progress.</p></div></div>' +
      (actionCards || '<div class="panel empty-panel">No actions have been assigned from community resolutions yet.</div>') +
      reportPanel;
  }

  function viewDecisions() {
    const appealByDecision = new Map(state.governanceAppeals.map(appeal => [appeal.decisionId, appeal]));
    const decisions = state.governanceDecisions.map(decision => {
      const appeal = appealByDecision.get(decision.id);
      const appealForm = decision.canAppeal && !appeal
        ? '<form class="appeal-form" data-appeal-decision="' + escapeHtml(decision.id) + '">' +
          '<strong>Appeal this decision</strong><label>Grounds</label><select name="grounds" required><option value="procedural">Procedural concern</option><option value="new-information">New information</option><option value="conflict-of-interest">Conflict of interest</option><option value="representation">Representation concern</option><option value="other">Other</option></select>' +
          '<label>Explain your appeal</label><textarea name="statement" rows="3" minlength="30" maxlength="1500" required placeholder="Explain what you believe should be reconsidered and why."></textarea>' +
          '<label>What outcome are you requesting?</label><textarea name="requestedOutcome" rows="2" minlength="20" maxlength="500" required placeholder="Describe the review or remedy you are requesting."></textarea>' +
          '<button class="btn" type="submit">Submit appeal</button></form>'
        : (appeal
          ? '<p class="record-note">Your appeal status: ' + statusPill(appeal.status) + '</p>'
          : "");

      return '<article class="decision-card"><div class="record-head"><div><span class="eyebrow">' + escapeHtml(decision.reference) +
        ' · ' + escapeHtml(decision.communityName) + '</span><h3>' + escapeHtml(decision.title) + '</h3><small>' +
        escapeHtml(formatDate(decision.decidedAt)) + ' · Recorded by ' + escapeHtml(decision.decidingRole || "moderator") +
        (decision.decisionMethod ? ' · Method: ' + escapeHtml(decision.decisionMethod) : '') +
        (Number(decision.policyVersion || 0) > 0 ? ' · Policy v' + Number(decision.policyVersion) : ' · Prototype defaults') + '</small></div>' + statusPill(decision.outcome) + '</div><p class="record-description">' +
        escapeHtml(decision.publicSummary) + '</p>' +
        (decision.appealDeadline ? '<p class="field-hint">Appeal deadline: ' + escapeHtml(formatDate(decision.appealDeadline)) + '</p>' : '') +
        (decision.canAppeal ? '<p class="field-hint">You are recorded as the affected party for this decision.</p>' : '') +
        appealForm + '</article>';
    }).join("");

    const appealCards = state.governanceAppeals.map(appeal => {
      const communityPolicy = state.communityPolicies.find(item => item.communityName.toLocaleLowerCase() === (appeal.communityName || "").toLocaleLowerCase());
      const activeConfiguration = communityPolicy?.activeConfiguration || null;
      const reviewForm = ["reviewer", "admin"].includes(state.user.role) && appeal.status === "submitted"
        ? '<form class="appeal-review-form" data-appeal-review="' + escapeHtml(appeal.id) + '">' +
          '<label>Appeal outcome</label><select name="status"><option value="upheld">Original decision upheld</option><option value="varied">Decision varied</option><option value="dismissed">Appeal dismissed</option></select>' +
          '<label>Review reason</label><textarea name="note" rows="2" minlength="20" maxlength="800" required placeholder="Explain the appeal outcome."></textarea>' +
          '<label>Implementation action (required if varied)</label><textarea name="implementationNote" rows="2" maxlength="800" placeholder="Describe the follow-up action if the original decision is varied."></textarea>' +
          decisionMethodSelect(activeConfiguration) +
          '<button class="btn" type="submit">Record appeal outcome</button></form>'
        : "";
      return '<article class="appeal-card"><div class="record-head"><div><span class="eyebrow">' +
        escapeHtml(appeal.communityName || "Community appeal") + '</span><h3>' + escapeHtml(appeal.decisionTitle) +
        '</h3><small>Submitted by ' + escapeHtml(appeal.submittedByName) + ' · ' + escapeHtml(formatDate(appeal.createdAt)) +
        '</small></div>' + statusPill(appeal.status) + '</div><p><strong>Grounds:</strong> ' + escapeHtml(appeal.grounds) +
        '</p><p class="record-description">' + escapeHtml(appeal.statement) + '</p><p><strong>Requested outcome:</strong> ' +
        escapeHtml(appeal.requestedOutcome) + '</p>' +
        (appeal.reviewNote ? '<p class="record-note"><strong>Review outcome:</strong> ' + escapeHtml(appeal.reviewNote) + '</p>' : '') +
        (appeal.implementationNote ? '<p class="record-note"><strong>Follow-up:</strong> ' + escapeHtml(appeal.implementationNote) + '</p>' : '') +
        reviewForm + '</article>';
    }).join("");

    return '<div class="governance-disclaimer"><strong>Decision register</strong><p>This register shows recorded governance outcomes and public summaries. The software does not decide whether a process was legitimate. Appeal eligibility is limited to the account recorded as directly affected by a decision. Reviewers cannot adjudicate decisions they made themselves.</p></div>' +
      '<div class="section-head"><div><h2>Formal decision register</h2><p>' + state.governanceDecisions.length + ' decision record(s), newest first.</p></div><button type="button" class="btn secondary" data-action="refresh-representation">Refresh register</button></div>' +
      (decisions || '<div class="panel empty-panel">No formal decisions have been recorded yet.</div>') +
      '<div class="section-head"><div><h2>Appeals</h2><p>Submit an appeal where you are recorded as directly affected, or review appeals if you are an authorised reviewer.</p></div></div>' +
      (appealCards || '<div class="panel empty-panel">No appeals are currently visible to your account.</div>') +
      '<div class="callout"><p>A varied appeal outcome is added as a new decision record with a documented implementation action. This prototype does not automatically change the underlying membership or appointment record; an authorised administrator must carry out and verify the recorded follow-up.</p></div>';
  }

  function viewUsers() {
    const rows = state.adminUsers.map(user => {
      const isSelf = String(user.id) === String(state.user.id);
      const resetAllowed = user.role !== "admin" && !isSelf;
      return '<tr><td>' + escapeHtml(user.name) + '</td><td>' + escapeHtml(user.email) +
        '</td><td>' + escapeHtml(user.role) + '</td><td>' + escapeHtml(formatDate(user.createdAt)) +
        '</td><td>' + (user.mustChangePassword ? '<span class="pill pending">Change required</span>' : '<span class="pill approved">Active</span>') +
        '</td><td>' + (resetAllowed
          ? '<button class="btn danger" type="button" data-reset-user="' + escapeHtml(user.id) + '">Reset password</button>'
          : '<span class="field-hint">' + (isSelf ? "Your account" : "Admin recovery restricted") + '</span>') +
        '</td></tr>';
    }).join("");

    const credential = state.resetCredential
      ? '<section class="panel reset-credential"><h3>Temporary password — shown once</h3><p>' + escapeHtml(state.resetCredential.notice) + '</p>' +
        '<div class="temporary-password"><label for="temporary-password">Temporary password for ' + escapeHtml(state.resetCredential.email) + '</label>' +
        '<input id="temporary-password" value="' + escapeHtml(state.resetCredential.password) + '" readonly>' +
        '<button type="button" class="btn secondary" data-copy-reset>Copy password</button></div>' +
        '<p class="field-hint">Send this temporary password to the account holder through a verified private channel. It is not emailed automatically and will not be displayed again after you leave or refresh this page.</p>' +
        '<button type="button" class="btn secondary" data-clear-reset>Dismiss temporary password</button></section>'
      : "";

    return credential +
      '<div class="section-head"><div><h2>Registered accounts</h2><p>Admin-only directory. Passwords and password hashes are never shown.</p></div><button type="button" class="btn secondary" data-action="refresh-users">Refresh</button></div>' +
      '<section class="panel"><form id="users-search-form" class="search-form"><div><label for="users-search">Search by name or email</label><input id="users-search" name="q" maxlength="80" value="' + escapeHtml(state.adminSearch) + '" placeholder="Enter a name or email"></div><button class="btn" type="submit">Search users</button></form></section>' +
      '<div class="table-wrap"><table><thead><tr><th>NAME</th><th>EMAIL</th><th>ROLE</th><th>REGISTERED</th><th>ACCOUNT STATUS</th><th>ACTION</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" class="empty">No registered accounts match this search.</td></tr>') +
      '</tbody></table></div>' +
      '<div class="pagination"><span>Showing ' + state.adminUsers.length + ' of ' + state.adminPagination.total + ' accounts · Page ' + state.adminPagination.page + ' of ' + state.adminPagination.pages + '</span>' +
      '<div class="actions"><button class="btn secondary" type="button" data-users-page="' + Math.max(1, state.adminPagination.page - 1) + '"' + (state.adminPagination.page <= 1 ? ' disabled' : '') + '>Previous</button>' +
      '<button class="btn secondary" type="button" data-users-page="' + Math.min(state.adminPagination.pages, state.adminPagination.page + 1) + '"' + (state.adminPagination.page >= state.adminPagination.pages ? ' disabled' : '') + '>Next</button></div></div>' +
      '<div class="callout"><p>Administrative resets invalidate the account’s existing sessions, issue a temporary password once to the administrator, and require the user to choose a new password at their next sign-in. Self-service email reset is not configured because no email delivery provider is connected yet.</p></div>';
  }

  function viewResearch() {
    const moderator = ["reviewer", "admin"].includes(state.user.role);
    const communityMap = new Map();
    if (state.user.role === "admin") {
      state.communityPolicies.forEach(policy => communityMap.set(policy.communityKey, {
        communityKey: policy.communityKey,
        communityName: policy.communityName
      }));
    }
    state.memberships.filter(item => item.status === "active").forEach(membership => {
      communityMap.set(membership.communityKey, {
        communityKey: membership.communityKey,
        communityName: membership.communityName
      });
    });
    state.researchProposals.filter(item => item.submittedByMe).forEach(proposal => {
      if (!communityMap.has(proposal.communityKey)) {
        communityMap.set(proposal.communityKey, {
          communityKey: proposal.communityKey,
          communityName: proposal.communityName
        });
      }
    });
    const communities = Array.from(communityMap.values()).sort((a,b) => a.communityName.localeCompare(b.communityName));
    const selectedKey = communities.some(item => item.communityKey === state.researchCommunityKey)
      ? state.researchCommunityKey
      : (communities[0] ? communities[0].communityKey : "");
    const selectedCommunity = communities.find(item => item.communityKey === selectedKey);
    const membership = state.memberships.find(item => item.communityKey === selectedKey && item.isMine && item.status === "active");
    const policy = state.communityPolicies.find(item => item.communityKey === selectedKey);
    const researchPolicy = {
      maximumGrantDays: 90,
      usageReportIntervalDays: 30,
      ...(policy?.activeConfiguration?.research || {})
    };
    const proposals = state.researchProposals.filter(item => item.communityKey === selectedKey);
    const grants = state.researchGrants.filter(item => item.communityKey === selectedKey);
    const commitments = state.researchBenefitCommitments.filter(item => item.communityKey === selectedKey);
    const reports = state.researchUsageReports.filter(item => item.communityName === (selectedCommunity?.communityName || ""));
    const report = state.researchReport && state.researchReport.communityKey === selectedKey
      ? state.researchReport
      : null;

    const communitySelect = '<label for="research-community">Community</label><select id="research-community" data-research-community>' +
      communities.map(item => '<option value="' + escapeHtml(item.communityKey) + '"' +
        (item.communityKey === selectedKey ? " selected" : "") + '>' + escapeHtml(item.communityName) + '</option>').join("") +
      '</select>';

    const benefitInput = (index, required) =>
      '<div class="research-commitment-input"><strong>Benefit commitment ' + index + (required ? ' (required)' : ' (optional)') + '</strong>' +
      '<label>Commitment title</label><input name="benefitTitle' + index + '" minlength="8" maxlength="140"' + (required ? ' required' : '') + ' placeholder="e.g. Return a community research briefing">' +
      '<label>What will be delivered?</label><textarea name="benefitDescription' + index + '" rows="2" minlength="' + (required ? '30' : '0') + '" maxlength="700"' + (required ? ' required' : '') + ' placeholder="Describe a tangible benefit and how it will be delivered."></textarea>' +
      '<label>Who benefits?</label><input name="benefitBeneficiary' + index + '" minlength="3" maxlength="120"' + (required ? ' required' : '') + ' placeholder="e.g. participating community members">' +
      '<label>Target delivery date</label><input name="benefitDueAt' + index + '" type="datetime-local"' + (required ? ' required' : '') + '></div>';

    const proposalForm = selectedCommunity && membership
      ? '<section class="panel"><div class="section-head"><div><h2>Submit a community research proposal</h2><p>Only active members can sponsor proposals for their community.</p></div></div>' +
        '<form id="research-proposal-form" class="form-grid">' +
        '<div class="span-2"><label>Community</label><input value="' + escapeHtml(selectedCommunity.communityName) + '" disabled></div>' +
        '<div class="span-2"><label for="research-title">Proposal title</label><input id="research-title" name="title" minlength="10" maxlength="180" required></div>' +
        '<div class="span-2"><label for="research-summary">Public proposal summary</label><textarea id="research-summary" name="publicSummary" rows="3" minlength="40" maxlength="2000" required placeholder="Explain the proposed work in language community members can understand. Do not include personal or health case details."></textarea></div>' +
        '<div class="span-2"><label for="research-question">Research question or objective</label><textarea id="research-question" name="researchQuestion" rows="3" minlength="30" maxlength="1200" required></textarea></div>' +
        '<div class="span-2"><label for="research-method">Methodology summary</label><textarea id="research-method" name="methodologySummary" rows="3" minlength="40" maxlength="2000" required placeholder="Describe the planned method, outputs and how synthetic information will be used."></textarea></div>' +
        '<div><label for="research-purpose">Proposed purpose</label><select id="research-purpose" name="purpose"><option value="research">Research</option><option value="ai">AI research or evaluation</option></select></div>' +
        '<div><label for="research-lead">Lead researcher</label><input id="research-lead" name="leadResearcher" minlength="2" maxlength="120" required></div>' +
        '<div class="span-2"><label for="research-org">Lead organisation</label><input id="research-org" name="leadOrganisation" minlength="2" maxlength="180" required></div>' +
        '<div class="span-2 research-scope-lock"><strong>Locked data scope: Synthetic demonstration only</strong><p>No real participant, patient, mental-health or identifiable records can be requested through this prototype. This proposal will not create an endpoint that releases data.</p></div>' +
        '<div class="span-2"><label>Permitted synthetic metadata categories</label>' +
        '<div class="research-category-grid">' +
        '<label class="policy-check"><input type="checkbox" name="dataCategories" value="synthetic-governance-metadata"> Synthetic governance metadata</label>' +
        '<label class="policy-check"><input type="checkbox" name="dataCategories" value="synthetic-consent-metadata"> Synthetic consent metadata</label>' +
        '<label class="policy-check"><input type="checkbox" name="dataCategories" value="synthetic-operations-metadata"> Synthetic operations metadata</label>' +
        '</div></div>' +
        '<div><label for="research-access-mode">Access mode</label><select id="research-access-mode" name="accessMode"><option value="aggregate-only">Aggregate summaries only</option><option value="synthetic-records">Synthetic demonstration records</option></select></div>' +
        '<div><label for="research-duration">Requested duration (days)</label><input id="research-duration" name="requestedDurationDays" type="number" min="1" max="' + Number(researchPolicy.maximumGrantDays) + '" value="30" required></div>' +
        '<div class="span-2"><label for="research-retention">Retention and deletion plan</label><textarea id="research-retention" name="retentionAndDeletionPlan" rows="3" minlength="40" maxlength="1200" required placeholder="Explain how any permitted synthetic outputs will be retained and deleted at expiry."></textarea></div>' +
        '<div class="span-2"><label for="research-security">Security and data minimisation plan</label><textarea id="research-security" name="securityAndMinimisationPlan" rows="3" minlength="40" maxlength="1600" required placeholder="Describe access restrictions, security controls and how the requested scope is minimised."></textarea></div>' +
        '<div class="span-2"><label for="research-participant-safeguards">Participant safeguards and future real-data boundary</label><textarea id="research-participant-safeguards" name="participantSafeguardsPlan" rows="3" minlength="40" maxlength="1600" required placeholder="State that no real data is included. Explain that future real-data use would require separate legal/ethics review, community approval and individual consent as applicable."></textarea></div>' +
        '<div class="span-2"><label class="policy-check"><input type="checkbox" name="futureRealDataBoundaryAcknowledged" required> I understand this request is synthetic-only and does not authorise future access to real participant data.</label></div>' +
        '<div class="span-2"><h3>Community benefit-sharing plan</h3><p class="field-hint">At least one specific, time-bound benefit commitment is required.</p></div>' +
        '<div class="span-2"><label for="benefit-summary">How will the community benefit?</label><textarea id="benefit-summary" name="communityBenefitSummary" rows="3" minlength="40" maxlength="1600" required></textarea></div>' +
        '<div class="span-2"><label for="benefit-outputs">What results or outputs will be returned?</label><textarea id="benefit-outputs" name="returnOutputs" rows="2" minlength="30" maxlength="1200" required></textarea></div>' +
        '<div class="span-2"><label for="benefit-capacity">Capacity-building commitments</label><textarea id="benefit-capacity" name="capacityBuilding" rows="2" minlength="30" maxlength="1200" required></textarea></div>' +
        '<div class="span-2"><label for="benefit-oversight">How will the community oversee delivery?</label><textarea id="benefit-oversight" name="communityOversight" rows="2" minlength="30" maxlength="1200" required></textarea></div>' +
        '<div class="span-2">' + benefitInput(1,true) + benefitInput(2,false) + '</div>' +
        '<div class="span-2 form-footer"><p class="field-hint">A proposal must pass independent community review, record external ethics evidence or an evidence-backed determination that ethics review is not required, complete the prototype data-use acknowledgement, and pass a separate access review. Approval does not release any data.</p><button class="btn" type="submit">Submit research proposal</button></div>' +
        '</form></section>'
      : '<section class="panel empty-panel">You need active membership in a community before sponsoring a research proposal. Membership is a participation record, not proof of identity, lived experience or authority to represent a group.</section>';

    const proposalCards = proposals.map(proposal => {
      const stages = [
        ["Community review", proposal.communityReview?.status || "pending"],
        ["Ethics evidence", proposal.ethicsReview?.status || "pending"],
        ["Data-use agreement", proposal.agreement?.countersigned ? "accepted" : (proposal.agreement?.requesterAccepted ? "in-progress" : "pending")],
        ["Access decision", proposal.accessReview?.status || "pending"]
      ];
      const stageHtml = '<div class="research-stage-grid">' + stages.map(([label,status]) =>
        '<div><span>' + escapeHtml(label) + '</span>' + statusPill(status) + '</div>'
      ).join("") + '</div>';

      const communityForm = proposal.canReviewCommunity
        ? '<form class="research-review-form" data-community-research-review="' + escapeHtml(proposal.id) + '">' +
          '<strong>Independent community review</strong><label>Outcome</label><select name="outcome"><option value="approved">Approve for next review stage</option><option value="rejected">Reject</option></select>' +
          '<label>Community decision method</label><select name="decisionMethod">' +
          (policy?.activeConfiguration?.decisionMaking?.allowedMethods || ["deliberation","consensus","election","appointment","other"]).map(method => '<option value="' + escapeHtml(method) + '">' + escapeHtml(method) + '</option>').join("") +
          '</select><label>Public decision summary</label><textarea name="publicSummary" rows="2" minlength="30" maxlength="1000" required></textarea>' +
          '<label>Internal reviewer note</label><textarea name="internalNote" rows="2" minlength="20" maxlength="1000" required></textarea>' +
          '<button class="btn" type="submit">Record community decision</button></form>'
        : "";

      const ethicsForm = proposal.canRecordEthics
        ? '<form class="research-review-form" data-research-ethics="' + escapeHtml(proposal.id) + '">' +
          '<strong>Record external ethics determination</strong><p class="field-hint">This records evidence from an external ethics body. The MINDCOMMON reviewer is not acting as an ethics committee.</p>' +
          '<label>Recorded external outcome</label><select name="status"><option value="evidence-confirmed">Ethics approval evidenced</option><option value="not-required-confirmed">External determination: ethics review not required</option><option value="rejected">Ethics review did not approve</option></select>' +
          '<label>Ethics body / committee</label><input name="bodyName" minlength="3" maxlength="180" required>' +
          '<label>Evidence reference (not the document itself)</label><input name="evidenceReference" minlength="3" maxlength="240" required placeholder="Reference code or secure records location">' +
          '<label>Determination summary</label><textarea name="determinationSummary" rows="2" minlength="30" maxlength="1200" required></textarea>' +
          '<button class="btn" type="submit">Record ethics evidence</button></form>'
        : "";

      const agreementAccept = proposal.canAcceptAgreement
        ? '<div class="research-agreement"><strong>Prototype data-use conditions</strong><p>By accepting, the sponsor acknowledges synthetic-only scope, purpose limitation, no re-identification, no redistribution, incident reporting and benefit/usage reporting obligations.</p><button class="btn" type="button" data-accept-research-agreement="' + escapeHtml(proposal.id) + '">Accept prototype conditions</button></div>'
        : "";

      const countersignForm = proposal.canCountersignAgreement
        ? '<form class="research-review-form" data-research-countersign="' + escapeHtml(proposal.id) + '">' +
          '<strong>Independent countersignature acknowledgement</strong><label>Confirm the controls and independence checks</label>' +
          '<textarea name="acknowledgement" rows="2" minlength="30" maxlength="800" required placeholder="Confirm that the synthetic-only terms, review separation and expiry controls were checked."></textarea>' +
          '<button class="btn" type="submit">Countersign prototype conditions</button></form>'
        : "";

      const accessReviewForm = proposal.canReviewAccess
        ? '<form class="research-review-form" data-research-access-review="' + escapeHtml(proposal.id) + '">' +
          '<strong>Final independent access review</strong><label>Decision</label><select name="outcome"><option value="approved">Approve synthetic-demo grant</option><option value="rejected">Reject access</option></select>' +
          '<label>Internal decision note</label><textarea name="decisionNote" rows="2" minlength="30" maxlength="1200" required></textarea>' +
          '<label>Public decision summary</label><textarea name="publicSummary" rows="2" minlength="30" maxlength="1000" required></textarea>' +
          '<button class="btn" type="submit">Record access decision</button></form>'
        : "";

      const activateButton = proposal.canActivate
        ? '<div class="research-agreement"><strong>Grant activation</strong><p>Activation creates a time-limited authorisation record for the synthetic demonstration scope only. No data is delivered by this action.</p>' +
          '<button class="btn" type="button" data-activate-research="' + escapeHtml(proposal.id) + '">Activate synthetic grant</button></div>'
        : "";

      const withdrawButton = proposal.submittedByMe && !["rejected","withdrawn","expired"].includes(proposal.status)
        ? '<button class="btn secondary" type="button" data-withdraw-research="' + escapeHtml(proposal.id) + '">Withdraw proposal</button>'
        : "";

      const benefitCommitments = (proposal.benefitPlan?.commitments || []).map(item =>
        '<li><strong>' + escapeHtml(item.title) + '</strong><span>' + escapeHtml(item.beneficiary) + ' · Due ' + escapeHtml(formatDate(item.dueAt)) + '</span><p>' + escapeHtml(item.description) + '</p></li>'
      ).join("");

      return '<article class="research-proposal-card"><div class="record-head"><div><span class="eyebrow">' +
        escapeHtml(proposal.communityName) + ' · Policy v' + Number(proposal.policyVersion) + '</span><h3>' + escapeHtml(proposal.title) +
        '</h3><small>Submitted by ' + escapeHtml(proposal.submittedByName) + ' · ' + escapeHtml(formatDate(proposal.submittedAt)) + '</small></div>' +
        statusPill(proposal.status) + '</div>' +
        '<p>' + escapeHtml(proposal.publicSummary) + '</p>' +
        '<div class="research-facts"><div><span>Purpose</span><strong>' + escapeHtml(proposal.purpose) + '</strong></div>' +
        '<div><span>Scope</span><strong>Synthetic demo only</strong></div>' +
        '<div><span>Access mode</span><strong>' + escapeHtml(proposal.accessMode) + '</strong></div>' +
        '<div><span>Requested term</span><strong>' + Number(proposal.requestedDurationDays) + ' days</strong></div>' +
        '<div><span>Lead</span><strong>' + escapeHtml(proposal.leadResearcher) + '</strong></div>' +
        '<div><span>Organisation</span><strong>' + escapeHtml(proposal.leadOrganisation) + '</strong></div></div>' +
        '<div class="research-public-detail"><strong>Research question</strong><p>' + escapeHtml(proposal.researchQuestion) + '</p>' +
        '<strong>Methodology</strong><p>' + escapeHtml(proposal.methodologySummary) + '</p>' +
        '<strong>Community benefit</strong><p>' + escapeHtml(proposal.benefitPlan?.communityBenefitSummary || "") + '</p>' +
        '<strong>Return outputs</strong><p>' + escapeHtml(proposal.benefitPlan?.returnOutputs || "") + '</p>' +
        '<strong>Capacity building</strong><p>' + escapeHtml(proposal.benefitPlan?.capacityBuilding || "") + '</p>' +
        '<strong>Community oversight</strong><p>' + escapeHtml(proposal.benefitPlan?.communityOversight || "") + '</p>' +
        (benefitCommitments ? '<strong>Specific commitments</strong><ul>' + benefitCommitments + '</ul>' : '') + '</div>' +
        '<div class="research-stages"><strong>Review and agreement pathway</strong>' + stageHtml + '</div>' +
        (proposal.communityReview?.publicSummary ? '<div class="research-decision-note"><strong>Community decision</strong><p>' + escapeHtml(proposal.communityReview.publicSummary) + '</p></div>' : '') +
        (proposal.ethicsReview?.determinationSummary ? '<div class="research-decision-note"><strong>External ethics evidence record</strong><p>' + escapeHtml(proposal.ethicsReview.bodyName) + ' · ' + escapeHtml(proposal.ethicsReview.evidenceReference) + '</p><p>' + escapeHtml(proposal.ethicsReview.determinationSummary) + '</p></div>' : '') +
        (proposal.accessReview?.publicSummary ? '<div class="research-decision-note"><strong>Access decision</strong><p>' + escapeHtml(proposal.accessReview.publicSummary) + '</p></div>' : '') +
        communityForm + ethicsForm + agreementAccept + countersignForm + accessReviewForm + activateButton +
        (proposal.status === "active" ? '<p class="research-scope-lock"><strong>Grant active.</strong> This approval is a governance record for synthetic demonstration scope only. It does not expose a dataset or authorise real-data use.</p>' : '') +
        '<div class="research-card-actions">' + withdrawButton + '</div>' +
        '</article>';
    }).join("");

    const grantCards = grants.map(grant => {
      const usageForm = grant.isMine && ["active","suspended"].includes(grant.status)
        ? '<form class="research-review-form" data-research-usage-report="' + escapeHtml(grant.id) + '">' +
          '<strong>Submit periodic usage report</strong><label>Reporting period start</label><input name="periodStart" type="datetime-local" required>' +
          '<label>Reporting period end</label><input name="periodEnd" type="datetime-local" required>' +
          '<label>Synthetic records used</label><input name="syntheticRecordsUsed" type="number" min="0" max="1000000" value="0" required>' +
          '<label>Public output summary</label><textarea name="publicOutputSummary" rows="2" minlength="30" maxlength="1600" required></textarea>' +
          '<label>Benefit progress summary</label><textarea name="benefitProgressSummary" rows="2" minlength="30" maxlength="1200" required></textarea>' +
          '<label class="policy-check"><input type="checkbox" name="incidentReported"> Report a potential incident</label>' +
          '<label>Incident summary (required only when an incident is reported)</label><textarea name="incidentSummary" rows="2" maxlength="1200" placeholder="Do not include personal or health information."></textarea>' +
          '<button class="btn" type="submit">Submit usage report</button></form>'
        : "";
      const grantActions = '<div class="research-card-actions">' +
        (grant.canRevoke && ["active","suspended"].includes(grant.status) ? '<button class="btn danger" type="button" data-revoke-research-grant="' + escapeHtml(grant.id) + '">Revoke grant</button>' : '') +
        (grant.canSuspend && grant.status === "active" ? '<button class="btn secondary" type="button" data-suspend-research-grant="' + escapeHtml(grant.id) + '">Suspend grant</button>' : '') +
        '</div>';
      return '<article class="research-grant-card"><div class="record-head"><div><h3>' + escapeHtml(grant.proposalTitle) + '</h3><small>' +
        escapeHtml(grant.communityName) + ' · Grantee: ' + escapeHtml(grant.granteeName) + '</small></div>' + statusPill(grant.status) + '</div>' +
        '<div class="research-facts"><div><span>Scope</span><strong>' + escapeHtml(grant.dataScope) + '</strong></div>' +
        '<div><span>Purpose</span><strong>' + escapeHtml(grant.purpose) + '</strong></div>' +
        '<div><span>Activated</span><strong>' + escapeHtml(formatDate(grant.startsAt)) + '</strong></div>' +
        '<div><span>Expires</span><strong>' + escapeHtml(formatDate(grant.expiresAt)) + '</strong></div>' +
        '<div><span>Next report due</span><strong>' + escapeHtml(formatDate(grant.nextReportDueAt)) + '</strong></div></div>' +
        (grant.reportOverdue ? '<p class="research-warning">Usage reporting is overdue. Review the grant conditions.</p>' : '') +
        (grant.suspensionReason ? '<p class="research-warning">' + escapeHtml(grant.suspensionReason) + '</p>' : '') +
        '<p class="field-hint">This grant is an approval record only. No dataset download, query or personal record access is provided by MINDCOMMON v0.9.</p>' +
        usageForm + grantActions + '</article>';
    }).join("");

    const reportCards = reports.map(reportItem => {
      const reviewForm = reportItem.canReview && reportItem.status === "submitted"
        ? '<form class="research-review-form" data-review-research-report="' + escapeHtml(reportItem.id) + '">' +
          '<strong>Review usage report</strong><label>Decision</label><select name="status"><option value="accepted">Accept report</option><option value="follow-up-required">Request follow-up</option></select>' +
          '<label>Review note</label><textarea name="reviewNote" rows="2" minlength="20" maxlength="800" required></textarea>' +
          '<button class="btn" type="submit">Record report review</button></form>'
        : "";
      return '<article class="research-report-card"><div class="record-head"><div><strong>' + escapeHtml(reportItem.communityName) + '</strong><small>Submitted by ' +
        escapeHtml(reportItem.submittedByName) + ' · ' + escapeHtml(formatDate(reportItem.createdAt)) + '</small></div>' + statusPill(reportItem.status) + '</div>' +
        '<p><strong>Period:</strong> ' + escapeHtml(formatDate(reportItem.periodStart)) + ' – ' + escapeHtml(formatDate(reportItem.periodEnd)) +
        ' · <strong>Synthetic records:</strong> ' + Number(reportItem.syntheticRecordsUsed) + '</p>' +
        '<p><strong>Outputs:</strong> ' + escapeHtml(reportItem.publicOutputSummary) + '</p>' +
        '<p><strong>Benefit progress:</strong> ' + escapeHtml(reportItem.benefitProgressSummary) + '</p>' +
        (reportItem.incidentReported ? '<p class="research-warning"><strong>Incident reported:</strong> ' + escapeHtml(reportItem.incidentSummary) + '</p>' : '') +
        (reportItem.reviewNote ? '<p class="field-hint">Review note: ' + escapeHtml(reportItem.reviewNote) + '</p>' : '') +
        reviewForm + '</article>';
    }).join("");

    const benefitCards = commitments.map(item => {
      const updateForm = item.canUpdate
        ? '<form class="research-review-form" data-benefit-progress="' + escapeHtml(item.id) + '">' +
          '<strong>Update commitment progress</strong><label>Status</label><select name="status">' +
          ["planned","in-progress","blocked","completed"].map(value => '<option value="' + value + '"' + (value === item.status ? " selected" : "") + '>' + value.replace("-", " ") + '</option>').join("") +
          '</select><label>Progress note</label><textarea name="note" rows="2" minlength="20" maxlength="800" required></textarea>' +
          '<button class="btn secondary" type="submit">Update commitment</button></form>'
        : "";
      const latest = Array.isArray(item.progress) && item.progress.length ? item.progress[item.progress.length - 1] : null;
      return '<article class="research-benefit-card"><div class="record-head"><div><h3>' + escapeHtml(item.title) + '</h3><small>' + escapeHtml(item.beneficiary) +
        ' · Due ' + escapeHtml(formatDate(item.dueAt)) + '</small></div>' + statusPill(item.status) + '</div>' +
        '<p>' + escapeHtml(item.description) + '</p>' +
        (latest ? '<p class="field-hint">Latest update: ' + escapeHtml(latest.note) + ' · ' + escapeHtml(formatDate(latest.updatedAt)) + '</p>' : '') +
        updateForm + '</article>';
    }).join("");

    const reportPanel = report
      ? '<section class="research-report-summary"><div class="section-head"><div><h2>Community research governance report</h2><p>Generated ' + escapeHtml(formatDate(report.generatedAt)) + '</p></div>' +
        statusPill(report.complianceStatus) + '</div><div class="grid research-metrics">' +
        '<article class="stat"><div class="label">Research proposals</div><div class="value">' + Object.values(report.proposalCounts).reduce((a,b)=>a+Number(b),0) + '</div><div class="hint">' + Number(report.proposalCounts.active) + ' active</div></article>' +
        '<article class="stat"><div class="label">Access grants</div><div class="value">' + Object.values(report.grantCounts).reduce((a,b)=>a+Number(b),0) + '</div><div class="hint">' + Number(report.grantCounts.active) + ' active · ' + Number(report.grantCounts.suspended) + ' suspended</div></article>' +
        '<article class="stat"><div class="label">Benefit commitments</div><div class="value">' + Object.values(report.commitmentCounts).reduce((a,b)=>a+Number(b),0) + '</div><div class="hint">' + Number(report.commitmentCounts.completed) + ' completed · ' + Number(report.overdueCommitments) + ' overdue</div></article>' +
        '</div><p class="field-hint">Usage reports overdue: ' + Number(report.overdueReports) + ' · Potential incidents reported: ' + Number(report.reportCounts.incidentReports) +
        ' · Real-data access enabled: No</p><p class="field-hint">This is an operational summary, not a legal, ethics or community legitimacy certification.</p></section>'
      : '<section class="panel empty-panel">Select a community with active membership to view its research governance report.</section>';

    return '<div class="governance-disclaimer"><strong>Community research and data access governance</strong><p>Every proposal and grant in this prototype is restricted to synthetic demonstration metadata. Community approval, external ethics evidence and a completed agreement are governance records, not permission to access real mental-health or participant data. Any future real-data use would require separate legal and privacy review, appropriate ethics approval, community authorisation and individual consent where applicable.</p></div>' +
      '<div class="section-head"><div><h2>Research governance workspace</h2><p>Review proposals, record external evidence, oversee time-limited grants and track commitments.</p></div><button type="button" class="btn secondary" data-action="refresh-research">Refresh workspace</button></div>' +
      (communities.length ? '<div class="operations-community-filter">' + communitySelect + '<span class="field-hint">Maximum grant: ' + Number(researchPolicy.maximumGrantDays) + ' days · Usage reporting every ' + Number(researchPolicy.usageReportIntervalDays) + ' days · Synthetic-only</span></div>' : '<div class="panel empty-panel">No community membership or policy is available to this account.</div>') +
      proposalForm +
      '<div class="section-head"><div><h2>Research proposals</h2><p>' + proposals.length + ' proposal(s) in this community.</p></div></div>' +
      (proposalCards || '<div class="panel empty-panel">No research proposals have been submitted for this community.</div>') +
      '<div class="section-head"><div><h2>Active and historic grants</h2><p>' + grants.length + ' grant record(s). All grants are synthetic-demo only.</p></div></div>' +
      (grantCards || '<div class="panel empty-panel">No research grants have been activated.</div>') +
      '<div class="section-head"><div><h2>Benefit-sharing commitments</h2><p>' + commitments.length + ' tracked community benefit commitment(s).</p></div></div>' +
      (benefitCards || '<div class="panel empty-panel">Benefit commitments will appear here after a proposal receives a grant.</div>') +
      '<div class="section-head"><div><h2>Usage reports</h2><p>' + reports.length + ' report(s) visible to this account.</p></div></div>' +
      (reportCards || '<div class="panel empty-panel">No usage reports are recorded for this community.</div>') +
      reportPanel;
  }

  function viewChangePassword() {
    return '<section class="auth-card password-change-card"><span class="eyebrow">ACCOUNT SECURITY</span><h2>Choose a new password</h2>' +
      '<p class="auth-intro">An administrator reset your password. Set a new private password before using MINDCOMMON.</p>' +
      '<div class="auth-warning"><strong>Required action</strong><p>Your temporary password should not be reused. Choose a new password of at least 12 characters.</p></div>' +
      '<form id="password-change-form"><label for="current-password">Temporary or current password</label><input id="current-password" name="currentPassword" type="password" autocomplete="current-password" required>' +
      '<label for="new-password">New password</label><input id="new-password" name="newPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" required>' +
      '<label for="confirm-password">Confirm new password</label><input id="confirm-password" name="confirmPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" required>' +
      '<p class="field-hint">Use a unique password that you do not use for another account.</p><button class="btn auth-submit" type="submit">Save new password</button></form></section>';
  }

  const views = {
    overview: { title: "Overview", render: viewOverview },
    consent: { title: "My consent", render: viewConsent },
    requests: { title: "Access requests", render: viewRequests },
    audit: { title: "Audit trail", render: viewAudit },
    community: { title: "Community governance", render: viewCommunity },
    representation: { title: "Community representation", render: viewRepresentation },
    policies: { title: "Governance policies", render: viewPolicies },
    decisions: { title: "Decision register & appeals", render: viewDecisions },
    operations: { title: "Meetings & operations", render: viewOperations },
    research: { title: "Research & data access", render: viewResearch },
    users: { title: "User management", render: viewUsers },
    "change-password": { title: "Change password", render: viewChangePassword }
  };

  function render() {
    if (!state.user) return showAuth();
    if (state.user.mustChangePassword) state.view = "change-password";
    else if (state.view === "change-password") state.view = "overview";
    if (state.view === "users" && state.user.role !== "admin") state.view = "overview";
    if (!views[state.view]) state.view = "overview";

    $("#app-shell").hidden = false;
    $("#auth-shell").hidden = true;
    $("#page-title").textContent = views[state.view].title;
    $$(".nav-item").forEach(button => {
      const adminOnly = button.dataset.role === "admin";
      button.hidden = state.user.mustChangePassword || (adminOnly && state.user.role !== "admin");
      button.classList.toggle("active", button.dataset.view === state.view);
    });
    $("#view").innerHTML = views[state.view].render();
    showAppHeader();
  }

  function handleApiError(error) {
    if (error.status === 401) {
      state.user = null;
      state.consents = [];
      state.requests = [];
      state.events = [];
      state.governanceProposals = [];
      state.memberships = [];
      state.nominations = [];
      state.conflictDeclarations = [];
      state.governanceDecisions = [];
      state.governanceAppeals = [];
      state.communityPolicies = [];
      state.operationsMeetings = [];
      state.operationsResolutions = [];
      state.operationsActions = [];
      state.operationsMembers = [];
      state.operationsAttendance = {};
      state.operationsReport = null;
      state.researchProposals = [];
      state.researchGrants = [];
      state.researchUsageReports = [];
      state.researchBenefitCommitments = [];
      state.researchReport = null;
      state.researchCommunityKey = "";
      state.adminUsers = [];
      state.resetCredential = null;
      state.authMode = "login";
      showAuth();
      flash(error.message, "error");
      return;
    }
    flash(error.message || "Something went wrong. Please try again.", "error");
  }

  async function submitAuth(form) {
    const mode = form.dataset.mode;
    const values = new FormData(form);
    const body = mode === "register"
      ? { name: values.get("name"), email: values.get("email"), password: values.get("password") }
      : { email: values.get("email"), password: values.get("password") };

    setBusy(form, true);
    try {
      const response = await api("/auth/" + mode, { method: "POST", body });
      state.user = response.user;
      state.view = state.user.mustChangePassword ? "change-password" : "overview";
      if (!state.user.mustChangePassword) await loadData();
      showApp();
      flash(state.user.mustChangePassword
        ? "Please choose a new password to continue."
        : (mode === "register" ? "Your demo account has been created." : "You are signed in."));
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function submitRequest(form) {
    const values = new FormData(form);
    const body = {
      recipientName: values.get("recipientName"),
      recipientOrganisation: values.get("recipientOrganisation"),
      purpose: values.get("purpose"),
      scope: "synthetic-demo",
      rationale: values.get("rationale")
    };
    setBusy(form, true);
    try {
      await api("/access-requests", { method: "POST", body });
      await loadData();
      render();
      flash("Your synthetic-data use proposal has been submitted.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function submitGovernanceProposal(form) {
    const values = new FormData(form);
    const body = {
      title: values.get("title"),
      category: values.get("category"),
      description: values.get("description")
    };
    setBusy(form, true);
    try {
      await api("/governance/proposals", { method: "POST", body });
      await loadData();
      state.view = "community";
      render();
      flash("Your governance proposal is open for community feedback.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function submitGovernanceResponse(form) {
    const values = new FormData(form);
    const proposalId = form.dataset.governanceResponse;
    const body = {
      stance: values.get("stance"),
      comment: values.get("comment")
    };
    setBusy(form, true);
    try {
      await api("/governance/proposals/" + encodeURIComponent(proposalId) + "/responses", {
        method: "POST",
        body
      });
      await loadData();
      render();
      flash("Your feedback has been saved. You may revise it while the discussion remains open.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function submitGovernanceModeration(form) {
    const proposalId = form.dataset.governanceModeration;
    const body = {
      status: form.dataset.nextStatus,
      note: new FormData(form).get("note")
    };
    setBusy(form, true);
    try {
      await api("/governance/proposals/" + encodeURIComponent(proposalId) + "/moderate", {
        method: "POST",
        body
      });
      await loadData();
      render();
      flash(body.status === "closed" ? "The discussion has been closed." : "The discussion has been reopened.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function submitReview(form, submitter) {
    const status = submitter && submitter.value;
    const reviewNote = new FormData(form).get("reviewNote");
    if (!["approved", "rejected"].includes(status)) {
      flash("Choose approve or reject to record a decision.", "error");
      return;
    }
    setBusy(form, true);
    try {
      await api("/access-requests/" + encodeURIComponent(form.dataset.reviewId) + "/review", {
        method: "POST",
        body: { status, reviewNote }
      });
      await loadData();
      render();
      flash("The proposal was " + status + ".");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function changeConsent(purpose, status, button) {
    // Prevent double-clicks or overlapping grant/withdraw requests for the same purpose.
    if (state.pendingConsents.has(purpose)) return;
    state.pendingConsents.add(purpose);
    if (button) button.disabled = true;

    try {
      await api("/consents", {
        method: "POST",
        body: { purpose, status, noticeVersion: "mindcommon-demo-v0.3" }
      });
      await loadData();
      render();
      flash(PURPOSES[purpose].label + ": " + (status === "granted" ? "permission recorded." : "withdrawal recorded."));
    } catch (error) {
      handleApiError(error);
    } finally {
      state.pendingConsents.delete(purpose);
      if (button && button.isConnected) button.disabled = false;
    }
  }

  async function refreshData() {
    try {
      await loadData();
      render();
      flash("Information refreshed from the API.");
    } catch (error) {
      handleApiError(error);
    }
  }

  async function loadAdminUsers(page) {
    const currentPage = page || 1;
    const query = new URLSearchParams({
      page: String(currentPage),
      limit: String(state.adminPagination.limit || 25),
      q: state.adminSearch
    });
    const response = await api("/admin/users?" + query.toString());
    state.adminUsers = Array.isArray(response.users) ? response.users : [];
    state.adminPagination = response.pagination || state.adminPagination;
  }

  async function resetAccountPassword(userId) {
    if (!window.confirm("Reset this account's password? Existing sessions will be signed out and the user must set a new password.")) return;
    try {
      const response = await api("/admin/users/" + encodeURIComponent(userId) + "/reset-password", { method: "POST" });
      state.resetCredential = {
        email: response.user.email,
        password: response.temporaryPassword,
        notice: response.notice
      };
      await loadAdminUsers(state.adminPagination.page);
      render();
      flash("Temporary password generated. Copy it now and deliver it privately to the user.");
    } catch (error) {
      handleApiError(error);
    }
  }

  function decisionMethodSelect(configuration, selected) {
    const options = configuration?.decisionMaking?.allowedMethods || ["deliberation", "consensus", "election", "appointment", "other"];
    return '<label>Decision method</label><select name="decisionMethod" required>' +
      options.map(method => '<option value="' + escapeHtml(method) + '"' + (selected === method ? " selected" : "") + '>' +
        escapeHtml(method.charAt(0).toUpperCase() + method.slice(1).replaceAll("-", " ")) + '</option>').join("") +
      '</select>';
  }

  function defaultCommunityPolicyConfiguration() {
    return {
      membership: {
        approvalRequired: true,
        allowedParticipationTypes: ["community-member", "community-worker", "community-organisation", "civil-society", "researcher", "other"],
        eligibilityStatement: "Community membership is open to people who meet the criteria agreed by the community. The community should publish any additional eligibility requirements before applying them."
      },
      representation: {
        allowedSelectionMethods: ["community-defined", "open-call", "consensus", "election", "appointment", "other"],
        selfNominationAllowed: true,
        termRequired: false,
        minimumTermMonths: null,
        maximumTermMonths: null
      },
      decisionMaking: {
        allowedMethods: ["deliberation", "consensus", "election", "appointment", "other"],
        processDescription: "The community should explain how decisions are discussed, who participates, how reasons are recorded, and how disagreement is handled."
      },
      conflicts: { declarationRequired: true, independentReviewRequired: true },
      appeals: { enabled: true, windowDays: null },
      operations: {
        agendaRequired: true,
        minutesRequired: true,
        attendanceRecordRequired: true,
        resolutionsRequireAgendaItem: true,
        minimumMeetingNoticeHours: 24
      },
      research: {
        communityReviewRequired: true,
        ethicsEvidenceRequired: true,
        benefitPlanRequired: true,
        independentReviewRequired: true,
        participantConsentRequiredForFutureRealData: true,
        maximumGrantDays: 90,
        usageReportIntervalDays: 30
      }
    };
  }

  function populateCommunityPolicyForm(form, configuration) {
    const defaults = defaultCommunityPolicyConfiguration();
    const config = {
      ...defaults,
      ...(configuration || {}),
      operations: { ...defaults.operations, ...((configuration && configuration.operations) || {}) },
      research: { ...defaults.research, ...((configuration && configuration.research) || {}) }
    };
    const setValue = (name, value) => {
      const field = form.elements.namedItem(name);
      if (field) field.value = value === null || value === undefined ? "" : String(value);
    };
    const setChecked = (name, value) => {
      const field = form.elements.namedItem(name);
      if (field) field.checked = Boolean(value);
    };
    const setChecks = (name, values) => {
      const selected = new Set(Array.isArray(values) ? values : []);
      form.querySelectorAll('input[name="' + name + '"]').forEach(input => {
        input.checked = selected.has(input.value);
      });
    };

    setChecked("approvalRequired", config.membership.approvalRequired);
    setChecks("allowedParticipationTypes", config.membership.allowedParticipationTypes);
    setValue("eligibilityStatement", config.membership.eligibilityStatement);
    setChecks("allowedSelectionMethods", config.representation.allowedSelectionMethods);
    setChecked("selfNominationAllowed", config.representation.selfNominationAllowed);
    setChecked("termRequired", config.representation.termRequired);
    setValue("minimumTermMonths", config.representation.minimumTermMonths);
    setValue("maximumTermMonths", config.representation.maximumTermMonths);
    setChecks("allowedDecisionMethods", config.decisionMaking.allowedMethods);
    setValue("processDescription", config.decisionMaking.processDescription);
    setChecked("appealsEnabled", config.appeals.enabled);
    setValue("appealWindowDays", config.appeals.windowDays);
    setChecked("agendaRequired", config.operations.agendaRequired);
    setChecked("minutesRequired", config.operations.minutesRequired);
    setChecked("attendanceRecordRequired", config.operations.attendanceRecordRequired);
    setChecked("resolutionsRequireAgendaItem", config.operations.resolutionsRequireAgendaItem);
    setValue("minimumMeetingNoticeHours", config.operations.minimumMeetingNoticeHours);
    setValue("maximumGrantDays", config.research.maximumGrantDays);
    setValue("usageReportIntervalDays", config.research.usageReportIntervalDays);
  }

  function defaultOperationsCommunityKey() {
    if (state.operationsCommunityKey) return state.operationsCommunityKey;
    const moderator = ["reviewer", "admin"].includes(state.user?.role);
    if (state.user?.role === "admin" && state.communityPolicies.length) return state.communityPolicies[0].communityKey;
    const membership = state.memberships.find(item => item.status === "active");
    return membership ? membership.communityKey : "";
  }

  async function loadOperationsContext(communityKey) {
    const key = String(communityKey || "").trim().toLocaleLowerCase();
    state.operationsCommunityKey = key;
    if (!key) {
      state.operationsMembers = [];
      state.operationsReport = null;
      return;
    }
    const canViewReport = state.user?.role === "admin" ||
      state.memberships.some(item => item.communityKey === key && item.status === "active");
    const requests = [
      api("/operations/members?communityKey=" + encodeURIComponent(key)),
      canViewReport ? api("/operations/reports/" + encodeURIComponent(key)) : Promise.resolve({ report: null })
    ];
    const [members, report] = await Promise.all(requests);
    state.operationsMembers = Array.isArray(members.members) ? members.members : [];
    state.operationsReport = report.report || null;
  }

  async function refreshOperations(message) {
    try {
      await loadData();
      if (state.operationsCommunityKey) await loadOperationsContext(state.operationsCommunityKey);
      render();
      if (message) flash(message);
    } catch (error) {
      handleApiError(error);
    }
  }

  async function loadMeetingAttendance(meetingId) {
    const result = await api("/operations/meetings/" + encodeURIComponent(meetingId) + "/attendance");
    state.operationsAttendance = {
      ...state.operationsAttendance,
      [meetingId]: result
    };
  }

  function formDateToIso(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error("Enter a valid date and time.");
    return date.toISOString();
  }

  function collectAgendaItems(values) {
    const items = [];
    for (let index = 1; index <= 4; index += 1) {
      const title = String(values.get("agendaTitle" + index) || "").trim();
      const description = String(values.get("agendaDescription" + index) || "").trim();
      if (title) items.push({ title, description });
    }
    return items;
  }

  async function submitOperationsMeeting(form) {
    const values = new FormData(form);
    const body = {
      communityName: (state.communityPolicies.find(item => item.communityKey === state.operationsCommunityKey) ||
        state.memberships.find(item => item.communityKey === state.operationsCommunityKey) || {}).communityName || state.operationsCommunityKey,
      title: values.get("title"),
      purpose: values.get("purpose"),
      startsAt: formDateToIso(values.get("startsAt")),
      endsAt: formDateToIso(values.get("endsAt")),
      format: values.get("format"),
      venueDetails: values.get("venueDetails"),
      agendaItems: collectAgendaItems(values)
    };
    setBusy(form, true);
    try {
      await api("/operations/meetings", { method: "POST", body });
      await refreshOperations("Meeting proposal submitted.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function scheduleOperationsMeeting(form) {
    const values = new FormData(form);
    const body = {
      startsAt: formDateToIso(values.get("startsAt")),
      endsAt: formDateToIso(values.get("endsAt")),
      format: values.get("format"),
      venueDetails: values.get("venueDetails")
    };
    setBusy(form, true);
    try {
      await api("/operations/meetings/" + encodeURIComponent(form.dataset.scheduleMeeting) + "/schedule", { method: "POST", body });
      await refreshOperations("Meeting scheduled under the active community policy.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function cancelOperationsMeeting(form) {
    const values = new FormData(form);
    if (!window.confirm("Cancel this community meeting? The cancellation reason will remain in the record.")) return;
    setBusy(form, true);
    try {
      await api("/operations/meetings/" + encodeURIComponent(form.dataset.cancelMeeting) + "/cancel", {
        method: "POST",
        body: { note: values.get("note") }
      });
      await refreshOperations("Meeting cancelled.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function saveOperationsAttendance(form) {
    const records = $("[data-attendance-user]", form).map(field => ({
      userId: field.dataset.attendanceUser,
      status: field.value
    }));
    setBusy(form, true);
    try {
      await api("/operations/meetings/" + encodeURIComponent(form.dataset.meetingAttendance) + "/attendance", {
        method: "POST",
        body: { records }
      });
      await refreshOperations("Attendance register saved and finalised.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function completeOperationsMeeting(form) {
    const values = new FormData(form);
    setBusy(form, true);
    try {
      await api("/operations/meetings/" + encodeURIComponent(form.dataset.meetingMinutes) + "/minutes", {
        method: "POST",
        body: { minutesSummary: values.get("minutesSummary") }
      });
      await refreshOperations("Meeting completed and minutes recorded.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function submitOperationsResolution(form) {
    const values = new FormData(form);
    const body = {
      agendaItemTitle: values.get("agendaItemTitle"),
      title: values.get("title"),
      publicSummary: values.get("publicSummary"),
      decisionMethod: values.get("decisionMethod"),
      outcome: values.get("outcome")
    };
    setBusy(form, true);
    try {
      await api("/operations/meetings/" + encodeURIComponent(form.dataset.meetingResolution) + "/resolutions", { method: "POST", body });
      await refreshOperations("Community resolution recorded.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function createOperationsAction(form) {
    const values = new FormData(form);
    const body = {
      ownerUserId: values.get("ownerUserId"),
      title: values.get("title"),
      description: values.get("description"),
      dueAt: formDateToIso(values.get("dueAt"))
    };
    setBusy(form, true);
    try {
      await api("/operations/resolutions/" + encodeURIComponent(form.dataset.createAction) + "/actions", { method: "POST", body });
      await refreshOperations("Follow-up action assigned.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function updateOperationsAction(form) {
    const values = new FormData(form);
    const body = { status: values.get("status"), note: values.get("note") };
    setBusy(form, true);
    try {
      await api("/operations/actions/" + encodeURIComponent(form.dataset.updateAction) + "/update", { method: "POST", body });
      await refreshOperations("Action progress updated.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  function defaultResearchCommunityKey() {
    if (state.researchCommunityKey) return state.researchCommunityKey;
    const membership = state.memberships.find(item => item.status === "active");
    if (membership) return membership.communityKey;
    const ownProposal = state.researchProposals.find(item => item.submittedByMe);
    if (ownProposal) return ownProposal.communityKey;
    return state.user?.role === "admin" && state.communityPolicies.length
      ? state.communityPolicies[0].communityKey
      : "";
  }

  async function loadResearchContext(communityKey) {
    const key = String(communityKey || "").trim().toLocaleLowerCase();
    state.researchCommunityKey = key;
    if (!key) {
      state.researchReport = null;
      return;
    }
    const canViewReport = state.user?.role === "admin" ||
      state.memberships.some(item => item.communityKey === key && item.status === "active");
    const result = canViewReport
      ? await api("/research/report/" + encodeURIComponent(key))
      : { report: null };
    state.researchReport = result.report || null;
  }

  async function refreshResearch(message) {
    try {
      await loadData();
      if (state.researchCommunityKey) await loadResearchContext(state.researchCommunityKey);
      render();
      if (message) flash(message);
    } catch (error) {
      handleApiError(error);
    }
  }

  function collectResearchCommitments(values) {
    const commitments = [];
    for (let index = 1; index <= 2; index += 1) {
      const title = String(values.get("benefitTitle" + index) || "").trim();
      const description = String(values.get("benefitDescription" + index) || "").trim();
      const beneficiary = String(values.get("benefitBeneficiary" + index) || "").trim();
      const dueAt = String(values.get("benefitDueAt" + index) || "").trim();
      if (!title && !description && !beneficiary && !dueAt) continue;
      if (!title || !description || !beneficiary || !dueAt) {
        throw new Error("Complete every field for each benefit commitment, or leave the optional commitment blank.");
      }
      commitments.push({ title, description, beneficiary, dueAt: formDateToIso(dueAt) });
    }
    return commitments;
  }

  async function submitResearchProposal(form) {
    const values = new FormData(form);
    const commitments = collectResearchCommitments(values);
    const membership = state.memberships.find(item =>
      item.communityKey === state.researchCommunityKey && item.isMine && item.status === "active"
    );
    if (!membership) {
      flash("An active membership in this community is required to sponsor a research proposal.", "error");
      return;
    }
    const body = {
      communityName: membership.communityName,
      title: values.get("title"),
      publicSummary: values.get("publicSummary"),
      researchQuestion: values.get("researchQuestion"),
      methodologySummary: values.get("methodologySummary"),
      purpose: values.get("purpose"),
      leadResearcher: values.get("leadResearcher"),
      leadOrganisation: values.get("leadOrganisation"),
      dataScope: "synthetic-demo",
      dataCategories: values.getAll("dataCategories"),
      accessMode: values.get("accessMode"),
      requestedDurationDays: Number(values.get("requestedDurationDays")),
      retentionAndDeletionPlan: values.get("retentionAndDeletionPlan"),
      securityAndMinimisationPlan: values.get("securityAndMinimisationPlan"),
      participantSafeguardsPlan: values.get("participantSafeguardsPlan"),
      futureRealDataBoundaryAcknowledged: values.get("futureRealDataBoundaryAcknowledged") === "on",
      benefitPlan: {
        communityBenefitSummary: values.get("communityBenefitSummary"),
        returnOutputs: values.get("returnOutputs"),
        capacityBuilding: values.get("capacityBuilding"),
        communityOversight: values.get("communityOversight"),
        commitments
      }
    };
    setBusy(form, true);
    try {
      await api("/research/proposals", { method: "POST", body });
      await refreshResearch("Research proposal submitted for independent community review.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function submitCommunityResearchReview(form) {
    const values = new FormData(form);
    const body = {
      outcome: values.get("outcome"),
      decisionMethod: values.get("decisionMethod"),
      publicSummary: values.get("publicSummary"),
      internalNote: values.get("internalNote")
    };
    setBusy(form, true);
    try {
      await api("/research/proposals/" + encodeURIComponent(form.dataset.communityResearchReview) + "/community-review", {
        method: "POST", body
      });
      await refreshResearch("Community research decision recorded.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function submitResearchEthicsEvidence(form) {
    const values = new FormData(form);
    const body = {
      status: values.get("status"),
      bodyName: values.get("bodyName"),
      evidenceReference: values.get("evidenceReference"),
      determinationSummary: values.get("determinationSummary")
    };
    setBusy(form, true);
    try {
      await api("/research/proposals/" + encodeURIComponent(form.dataset.researchEthics) + "/ethics-evidence", {
        method: "POST", body
      });
      await refreshResearch("External ethics determination evidence recorded.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function countersignResearchAgreement(form) {
    const values = new FormData(form);
    setBusy(form, true);
    try {
      await api("/research/proposals/" + encodeURIComponent(form.dataset.researchCountersign) + "/agreement/countersign", {
        method: "POST",
        body: { acknowledgement: values.get("acknowledgement") }
      });
      await refreshResearch("Independent prototype agreement acknowledgement recorded.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function reviewResearchAccess(form) {
    const values = new FormData(form);
    const body = {
      outcome: values.get("outcome"),
      decisionNote: values.get("decisionNote"),
      publicSummary: values.get("publicSummary")
    };
    setBusy(form, true);
    try {
      await api("/research/proposals/" + encodeURIComponent(form.dataset.researchAccessReview) + "/access-review", {
        method: "POST", body
      });
      await refreshResearch("Final research access review recorded.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function submitResearchUsageReport(form) {
    const values = new FormData(form);
    const body = {
      periodStart: formDateToIso(values.get("periodStart")),
      periodEnd: formDateToIso(values.get("periodEnd")),
      syntheticRecordsUsed: Number(values.get("syntheticRecordsUsed")),
      purposeComplianceConfirmed: true,
      publicOutputSummary: values.get("publicOutputSummary"),
      benefitProgressSummary: values.get("benefitProgressSummary"),
      incidentReported: values.get("incidentReported") === "on",
      incidentSummary: values.get("incidentReported") === "on" ? values.get("incidentSummary") : "",
      containsPersonalData: false
    };
    setBusy(form, true);
    try {
      const result = await api("/research/grants/" + encodeURIComponent(form.dataset.researchUsageReport) + "/usage-reports", {
        method: "POST", body
      });
      await refreshResearch(result.message || "Usage report submitted.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function reviewResearchUsageReport(form) {
    const values = new FormData(form);
    const body = { status: values.get("status"), reviewNote: values.get("reviewNote") };
    setBusy(form, true);
    try {
      await api("/research/usage-reports/" + encodeURIComponent(form.dataset.reviewResearchReport) + "/review", {
        method: "POST", body
      });
      await refreshResearch("Usage report review recorded.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function updateResearchBenefit(form) {
    const values = new FormData(form);
    const body = { status: values.get("status"), note: values.get("note") };
    setBusy(form, true);
    try {
      await api("/research/benefit-commitments/" + encodeURIComponent(form.dataset.benefitProgress) + "/update", {
        method: "POST", body
      });
      await refreshResearch("Community benefit commitment updated.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function performResearchAction(button) {
    const id = button.dataset.acceptResearchAgreement || button.dataset.activateResearch ||
      button.dataset.withdrawResearch || button.dataset.revokeResearchGrant || button.dataset.suspendResearchGrant;
    if (!id) return;

    if (button.dataset.acceptResearchAgreement) {
      if (!window.confirm("Acknowledge the MINDCOMMON v0.9 prototype data-use conditions? This is not an electronic legal signature.")) return;
      try {
        await api("/research/proposals/" + encodeURIComponent(id) + "/agreement/accept", { method: "POST" });
        await refreshResearch("Prototype data-use conditions acknowledged.");
      } catch (error) {
        handleApiError(error);
      }
      return;
    }

    if (button.dataset.activateResearch) {
      if (!window.confirm("Activate a time-limited synthetic-demo governance grant? This does not release or expose any dataset.")) return;
      try {
        const result = await api("/research/proposals/" + encodeURIComponent(id) + "/activate", { method: "POST" });
        await refreshResearch(result.message || "Synthetic-demo grant activated.");
      } catch (error) {
        handleApiError(error);
      }
      return;
    }

    if (button.dataset.withdrawResearch) {
      if (!window.confirm("Withdraw this research proposal? Any active grant attached to it will be revoked.")) return;
      try {
        await api("/research/proposals/" + encodeURIComponent(id) + "/withdraw", { method: "POST" });
        await refreshResearch("Research proposal withdrawn.");
      } catch (error) {
        handleApiError(error);
      }
      return;
    }

    const reason = window.prompt(button.dataset.suspendResearchGrant
      ? "Explain why this grant should be suspended."
      : "Explain why this grant should be revoked.");
    if (!reason || reason.trim().length < 30) {
      flash("Enter a reason of at least 30 characters.", "error");
      return;
    }
    try {
      if (button.dataset.suspendResearchGrant) {
        await api("/research/grants/" + encodeURIComponent(id) + "/suspend", { method: "POST", body: { reason: reason.trim() } });
        await refreshResearch("Research grant suspended.");
      } else {
        await api("/research/grants/" + encodeURIComponent(id) + "/revoke", { method: "POST", body: { reason: reason.trim() } });
        await refreshResearch("Research grant revoked.");
      }
    } catch (error) {
      handleApiError(error);
    }
  }

  async function refreshRepresentation(message) {
    try {
      await loadData();
      render();
      if (message) flash(message);
    } catch (error) {
      handleApiError(error);
    }
  }

  async function submitMembership(form) {
    const values = new FormData(form);
    const body = {
      communityName: values.get("communityName"),
      participationType: values.get("participationType"),
      reason: values.get("reason")
    };
    setBusy(form, true);
    try {
      const response = await api("/representation/memberships", { method: "POST", body });
      await refreshRepresentation(response.message || "Membership request submitted for review.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function reviewMembership(form) {
    const values = new FormData(form);
    const body = {
      status: values.get("status"),
      note: values.get("note"),
      publicSummary: values.get("publicSummary"),
      decisionMethod: values.get("decisionMethod")
    };
    setBusy(form, true);
    try {
      await api("/representation/memberships/" + encodeURIComponent(form.dataset.membershipReview) + "/review", { method: "POST", body });
      await refreshRepresentation("Membership decision recorded in the decision register.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function leaveMembership(id) {
    if (!window.confirm("Leave this community membership? Your membership record will remain in the history.")) return;
    try {
      await api("/representation/memberships/" + encodeURIComponent(id) + "/leave", { method: "POST" });
      await refreshRepresentation("Your membership has been marked as left.");
    } catch (error) {
      handleApiError(error);
    }
  }

  async function submitNomination(form) {
    const values = new FormData(form);
    const body = {
      membershipId: form.dataset.nominationMembership,
      roleTitle: values.get("roleTitle"),
      mandate: values.get("mandate"),
      selectionMethod: values.get("selectionMethod"),
      selectionDescription: values.get("selectionDescription")
    };
    setBusy(form, true);
    try {
      await api("/representation/nominations", { method: "POST", body });
      await refreshRepresentation("Self-nomination submitted. Complete your conflict-of-interest declaration next.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function withdrawNomination(id) {
    if (!window.confirm("Withdraw this pending nomination?")) return;
    try {
      await api("/representation/nominations/" + encodeURIComponent(id) + "/withdraw", { method: "POST" });
      await refreshRepresentation("Your nomination has been withdrawn.");
    } catch (error) {
      handleApiError(error);
    }
  }

  async function submitConflictDeclaration(form) {
    const values = new FormData(form);
    const hasConflict = values.get("hasConflict") === "yes";
    const body = {
      hasConflict,
      category: hasConflict ? values.get("category") : null,
      description: hasConflict ? values.get("description") : "",
      mitigationPlan: hasConflict ? values.get("mitigationPlan") : ""
    };
    setBusy(form, true);
    try {
      await api("/representation/nominations/" + encodeURIComponent(form.dataset.conflictNomination) + "/conflict-declaration", { method: "POST", body });
      await refreshRepresentation("Conflict-of-interest declaration saved for authorised review.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function reviewConflict(form) {
    const values = new FormData(form);
    const body = {
      status: values.get("status"),
      note: values.get("note"),
      decisionMethod: values.get("decisionMethod")
    };
    setBusy(form, true);
    try {
      await api("/representation/conflicts/" + encodeURIComponent(form.dataset.conflictReview) + "/review", { method: "POST", body });
      await refreshRepresentation("Conflict-of-interest review recorded.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function decideNomination(form) {
    const values = new FormData(form);
    const body = {
      status: values.get("status"),
      note: values.get("note"),
      publicSummary: values.get("publicSummary"),
      decisionMethod: values.get("decisionMethod")
    };
    setBusy(form, true);
    try {
      await api("/representation/nominations/" + encodeURIComponent(form.dataset.nominationDecision) + "/decision", { method: "POST", body });
      await refreshRepresentation("Representative decision recorded in the decision register.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function endAppointment(form) {
    const values = new FormData(form);
    const body = {
      note: values.get("note"),
      publicSummary: values.get("publicSummary"),
      decisionMethod: values.get("decisionMethod")
    };
    const action = form.closest(".nomination-card")?.querySelector(".record-head h3")?.textContent || "this appointment";
    if (!window.confirm("Record the end of " + action + "?")) return;
    setBusy(form, true);
    try {
      await api("/representation/nominations/" + encodeURIComponent(form.dataset.endAppointment) + "/end-term", {
        method: "POST",
        body
      });
      await refreshRepresentation("Appointment end recorded in the decision register.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function submitAppeal(form) {
    const values = new FormData(form);
    const body = {
      grounds: values.get("grounds"),
      statement: values.get("statement"),
      requestedOutcome: values.get("requestedOutcome")
    };
    setBusy(form, true);
    try {
      await api("/representation/decisions/" + encodeURIComponent(form.dataset.appealDecision) + "/appeals", { method: "POST", body });
      await refreshRepresentation("Your appeal has been submitted.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function reviewAppeal(form) {
    const values = new FormData(form);
    const status = values.get("status");
    const body = {
      status,
      note: values.get("note"),
      decisionMethod: values.get("decisionMethod")
    };
    const implementationNote = String(values.get("implementationNote") || "").trim();
    if (status === "varied") body.implementationNote = implementationNote;
    setBusy(form, true);
    try {
      await api("/representation/appeals/" + encodeURIComponent(form.dataset.appealReview) + "/review", { method: "POST", body });
      await refreshRepresentation("Appeal outcome recorded as a new decision.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function submitCommunityPolicy(form) {
    const values = new FormData(form);
    const communityKey = String(values.get("communityKey") || "");
    const membership = state.memberships.find(item => item.communityKey === communityKey && item.isMine && item.status === "active");
    if (!membership) {
      flash("Choose one of your active community memberships.", "error");
      return;
    }

    const readNumber = (name) => {
      const value = String(values.get(name) || "").trim();
      return value ? Number(value) : null;
    };
    const appealsEnabled = values.get("appealsEnabled") === "on";
    const configuration = {
      membership: {
        approvalRequired: values.get("approvalRequired") === "on",
        allowedParticipationTypes: values.getAll("allowedParticipationTypes"),
        eligibilityStatement: values.get("eligibilityStatement")
      },
      representation: {
        allowedSelectionMethods: values.getAll("allowedSelectionMethods"),
        selfNominationAllowed: values.get("selfNominationAllowed") === "on",
        termRequired: values.get("termRequired") === "on",
        minimumTermMonths: readNumber("minimumTermMonths"),
        maximumTermMonths: readNumber("maximumTermMonths")
      },
      decisionMaking: {
        allowedMethods: values.getAll("allowedDecisionMethods"),
        processDescription: values.get("processDescription")
      },
      conflicts: {
        declarationRequired: true,
        independentReviewRequired: true
      },
      appeals: {
        enabled: appealsEnabled,
        windowDays: appealsEnabled ? readNumber("appealWindowDays") : null
      },
      operations: {
        agendaRequired: values.get("agendaRequired") === "on",
        minutesRequired: values.get("minutesRequired") === "on",
        attendanceRecordRequired: values.get("attendanceRecordRequired") === "on",
        resolutionsRequireAgendaItem: values.get("resolutionsRequireAgendaItem") === "on",
        minimumMeetingNoticeHours: readNumber("minimumMeetingNoticeHours")
      },
      research: {
        communityReviewRequired: true,
        ethicsEvidenceRequired: true,
        benefitPlanRequired: true,
        independentReviewRequired: true,
        participantConsentRequiredForFutureRealData: true,
        maximumGrantDays: readNumber("maximumGrantDays"),
        usageReportIntervalDays: readNumber("usageReportIntervalDays")
      }
    };
    const body = {
      communityName: membership.communityName,
      configuration,
      rationale: values.get("rationale")
    };

    setBusy(form, true);
    try {
      await api("/community-policies", { method: "POST", body });
      await refreshRepresentation("Community policy proposal submitted for independent review.");
      state.view = "policies";
      render();
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function activateCommunityPolicy(form) {
    const values = new FormData(form);
    const body = {
      adoptionMethod: values.get("adoptionMethod"),
      decisionMethod: values.get("decisionMethod"),
      adoptionSummary: values.get("adoptionSummary")
    };
    setBusy(form, true);
    try {
      await api("/community-policies/" + encodeURIComponent(form.dataset.policyActivate) + "/activate", { method: "POST", body });
      await refreshRepresentation("A new community policy version is active.");
      state.view = "policies";
      render();
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function rejectCommunityPolicy(form) {
    const values = new FormData(form);
    const body = {
      decisionMethod: values.get("decisionMethod"),
      note: values.get("note"),
      publicSummary: values.get("publicSummary")
    };
    setBusy(form, true);
    try {
      await api("/community-policies/" + encodeURIComponent(form.dataset.policyReject) + "/reject", { method: "POST", body });
      await refreshRepresentation("Policy proposal rejected. The current active version remains unchanged.");
      state.view = "policies";
      render();
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function cancelCommunityPolicy(id) {
    if (!window.confirm("Withdraw this pending community policy proposal? The active policy version will remain unchanged.")) return;
    try {
      await api("/community-policies/" + encodeURIComponent(id) + "/cancel", { method: "POST" });
      await refreshRepresentation("Pending policy proposal withdrawn.");
      state.view = "policies";
      render();
    } catch (error) {
      handleApiError(error);
    }
  }

  function updatePolicyFormForCommunity(select) {
    const form = select.closest("#community-policy-form");
    if (!form) return;
    const policy = state.communityPolicies.find(item => item.communityKey === select.value);
    populateCommunityPolicyForm(form, policy?.activeConfiguration || defaultCommunityPolicyConfiguration());
  }

  async function submitPasswordChange(form) {
    const values = new FormData(form);
    const currentPassword = values.get("currentPassword");
    const newPassword = values.get("newPassword");
    const confirmPassword = values.get("confirmPassword");
    if (newPassword !== confirmPassword) {
      flash("The new password and confirmation do not match.", "error");
      return;
    }
    if (newPassword.length < 12) {
      flash("The new password must contain at least 12 characters.", "error");
      return;
    }

    setBusy(form, true);
    try {
      const response = await api("/auth/change-password", {
        method: "POST",
        body: { currentPassword, newPassword }
      });
      state.user = response.user;
      state.view = "overview";
      await loadData();
      showApp();
      flash("Your password has been changed successfully.");
    } catch (error) {
      handleApiError(error);
    } finally {
      setBusy(form, false);
    }
  }

  async function signOut() {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch (error) {
      // Clear the current browser view even if the API cannot be reached.
    }
    state.user = null;
    state.consents = [];
    state.requests = [];
    state.events = [];
    state.governanceProposals = [];
    state.memberships = [];
    state.nominations = [];
    state.conflictDeclarations = [];
    state.governanceDecisions = [];
    state.governanceAppeals = [];
    state.communityPolicies = [];
    state.operationsMeetings = [];
    state.operationsResolutions = [];
    state.operationsActions = [];
    state.operationsMembers = [];
    state.operationsAttendance = {};
    state.operationsReport = null;
    state.researchProposals = [];
    state.researchGrants = [];
    state.researchUsageReports = [];
    state.researchBenefitCommitments = [];
    state.researchReport = null;
    state.researchCommunityKey = "";
    state.adminUsers = [];
    state.resetCredential = null;
    state.view = "overview";
    state.authMode = "login";
    showAuth();
    flash("You have been signed out.");
  }


  document.addEventListener("change", async event => {
    const researchCommunity = event.target.closest('select[data-research-community]');
    if (researchCommunity) {
      try {
        await loadResearchContext(researchCommunity.value);
        render();
      } catch (error) {
        handleApiError(error);
      }
      return;
    }
    const operationsCommunity = event.target.closest('select[data-operations-community]');
    if (operationsCommunity) {
      try {
        await loadOperationsContext(operationsCommunity.value);
        render();
      } catch (error) {
        handleApiError(error);
      }
      return;
    }
    const policyCommunity = event.target.closest('select[data-policy-community]');
    if (policyCommunity) {
      updatePolicyFormForCommunity(policyCommunity);
      return;
    }
    const toggle = event.target.closest('input[name="hasConflict"]');
    if (!toggle) return;
    const form = toggle.closest(".conflict-declaration-form");
    if (!form) return;
    const fields = $(".conflict-detail-fields", form);
    if (fields) fields.hidden = !toggle.checked;
    if (fields) {
      $("select, textarea", fields).forEach(field => {
        field.required = toggle.checked && field.name !== "category" ? true : toggle.checked;
      });
    }
  });

  document.addEventListener("click", async event => {
    const modeButton = event.target.closest("[data-auth-mode]");
    if (modeButton) {
      state.authMode = modeButton.dataset.authMode;
      renderAuth();
      return;
    }

    const nav = event.target.closest("[data-view]");
    if (nav && state.user) {
      if (nav.dataset.view !== "users") state.resetCredential = null;
      if (nav.dataset.view === "users" && state.user.role === "admin") {
        try {
          state.view = "users";
          await loadAdminUsers(1);
          render();
        } catch (error) {
          handleApiError(error);
        }
      } else {
        state.view = nav.dataset.view;
        if (nav.dataset.view === "operations") {
          try {
            const key = defaultOperationsCommunityKey();
            if (key) await loadOperationsContext(key);
          } catch (error) {
            handleApiError(error);
          }
        }
        if (nav.dataset.view === "research") {
          try {
            const key = defaultResearchCommunityKey();
            if (key) await loadResearchContext(key);
          } catch (error) {
            handleApiError(error);
          }
        }
        render();
      }
      return;
    }

    const go = event.target.closest("[data-go]");
    if (go && state.user) {
      state.view = go.dataset.go;
      render();
      return;
    }

    const consent = event.target.closest("[data-consent]");
    if (consent && state.user) {
      await changeConsent(consent.dataset.consent, consent.dataset.status, consent);
      return;
    }

    const resetButton = event.target.closest("[data-reset-user]");
    if (resetButton && state.user?.role === "admin") {
      await resetAccountPassword(resetButton.dataset.resetUser);
      return;
    }

    const pageButton = event.target.closest("[data-users-page]");
    if (pageButton && state.user?.role === "admin") {
      try {
        await loadAdminUsers(Number(pageButton.dataset.usersPage));
        render();
      } catch (error) {
        handleApiError(error);
      }
      return;
    }

    const clearReset = event.target.closest("[data-clear-reset]");
    if (clearReset) {
      state.resetCredential = null;
      render();
      return;
    }

    const copyReset = event.target.closest("[data-copy-reset]");
    if (copyReset && state.resetCredential) {
      try {
        await navigator.clipboard.writeText(state.resetCredential.password);
        flash("Temporary password copied. Deliver it to the user privately.");
      } catch (error) {
        const field = $("#temporary-password");
        if (field) {
          field.focus();
          field.select();
        }
        flash("Select the temporary password field and copy it manually.", "error");
      }
      return;
    }

    const leaveButton = event.target.closest("[data-leave-membership]");
    if (leaveButton) {
      await leaveMembership(leaveButton.dataset.leaveMembership);
      return;
    }

    const withdrawButton = event.target.closest("[data-withdraw-nomination]");
    if (withdrawButton) {
      await withdrawNomination(withdrawButton.dataset.withdrawNomination);
      return;
    }

    const cancelPolicyButton = event.target.closest("[data-policy-cancel]");
    if (cancelPolicyButton) {
      await cancelCommunityPolicy(cancelPolicyButton.dataset.policyCancel);
      return;
    }

    const loadAttendance = event.target.closest("[data-load-attendance]");
    if (loadAttendance) {
      try {
        await loadMeetingAttendance(loadAttendance.dataset.loadAttendance);
        render();
      } catch (error) {
        handleApiError(error);
      }
      return;
    }

    const researchAction = event.target.closest(
      "[data-accept-research-agreement], [data-activate-research], [data-withdraw-research], [data-revoke-research-grant], [data-suspend-research-grant]"
    );
    if (researchAction) {
      await performResearchAction(researchAction);
      return;
    }

    const action = event.target.closest("[data-action]");
    if (action && action.dataset.action === "refresh-research") {
      await refreshResearch("Research governance workspace refreshed.");
      return;
    }
    if (action && action.dataset.action === "refresh-operations") {
      await refreshOperations("Meetings and operations refreshed.");
      return;
    }
    if (action && action.dataset.action === "refresh-representation") {
      await refreshRepresentation("Community representation records refreshed.");
      return;
    }
    if (action && action.dataset.action === "refresh-users" && state.user?.role === "admin") {
      try {
        await loadAdminUsers(state.adminPagination.page);
        render();
        flash("Registered accounts refreshed.");
      } catch (error) {
        handleApiError(error);
      }
      return;
    }
    if (action && action.dataset.action === "refresh") await refreshData();
  });

  document.addEventListener("submit", async event => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    event.preventDefault();

    if (form.id === "auth-form") await submitAuth(form);
    else if (form.id === "request-form") await submitRequest(form);
    else if (form.id === "community-policy-form") await submitCommunityPolicy(form);
    else if (form.matches("[data-policy-activate]")) await activateCommunityPolicy(form);
    else if (form.matches("[data-policy-reject]")) await rejectCommunityPolicy(form);
    else if (form.id === "operations-meeting-form") await submitOperationsMeeting(form);
    else if (form.matches("[data-schedule-meeting]")) await scheduleOperationsMeeting(form);
    else if (form.matches("[data-cancel-meeting]")) await cancelOperationsMeeting(form);
    else if (form.matches("[data-meeting-attendance]")) await saveOperationsAttendance(form);
    else if (form.matches("[data-meeting-minutes]")) await completeOperationsMeeting(form);
    else if (form.matches("[data-meeting-resolution]")) await submitOperationsResolution(form);
    else if (form.matches("[data-create-action]")) await createOperationsAction(form);
    else if (form.matches("[data-update-action]")) await updateOperationsAction(form);
    else if (form.id === "research-proposal-form") await submitResearchProposal(form);
    else if (form.matches("[data-community-research-review]")) await submitCommunityResearchReview(form);
    else if (form.matches("[data-research-ethics]")) await submitResearchEthicsEvidence(form);
    else if (form.matches("[data-research-countersign]")) await countersignResearchAgreement(form);
    else if (form.matches("[data-research-access-review]")) await reviewResearchAccess(form);
    else if (form.matches("[data-research-usage-report]")) await submitResearchUsageReport(form);
    else if (form.matches("[data-review-research-report]")) await reviewResearchUsageReport(form);
    else if (form.matches("[data-benefit-progress]")) await updateResearchBenefit(form);
    else if (form.id === "membership-form") await submitMembership(form);
    else if (form.matches("[data-membership-review]")) await reviewMembership(form);
    else if (form.matches("[data-nomination-membership]")) await submitNomination(form);
    else if (form.matches("[data-conflict-nomination]")) await submitConflictDeclaration(form);
    else if (form.matches("[data-conflict-review]")) await reviewConflict(form);
    else if (form.matches("[data-nomination-decision]")) await decideNomination(form);
    else if (form.matches("[data-end-appointment]")) await endAppointment(form);
    else if (form.matches("[data-appeal-decision]")) await submitAppeal(form);
    else if (form.matches("[data-appeal-review]")) await reviewAppeal(form);
    else if (form.id === "governance-proposal-form") await submitGovernanceProposal(form);
    else if (form.matches("[data-governance-response]")) await submitGovernanceResponse(form);
    else if (form.matches("[data-governance-moderation]")) await submitGovernanceModeration(form);
    else if (form.id === "password-change-form") await submitPasswordChange(form);
    else if (form.id === "users-search-form" && state.user?.role === "admin") {
      state.adminSearch = String(new FormData(form).get("q") || "").trim();
      try {
        await loadAdminUsers(1);
        render();
      } catch (error) {
        handleApiError(error);
      }
    } else if (form.matches("[data-review-id]")) await submitReview(form, event.submitter);
  });

  $("#signout-button").addEventListener("click", signOut);

  async function initialise() {
    try {
      await api("/health");
    } catch (error) {
      showAuth();
      flash(error.message, "error");
      return;
    }

    try {
      const response = await api("/auth/me");
      state.user = response.user;
      if (!state.user.mustChangePassword) await loadData();
      state.view = state.user.mustChangePassword ? "change-password" : "overview";
      showApp();
    } catch (error) {
      showAuth();
      if (error.status !== 401) flash(error.message, "error");
    }
  }

  initialise();
})();
