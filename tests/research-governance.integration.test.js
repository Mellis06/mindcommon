const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const mongoTestUri = process.env.MONGODB_TEST_URI || "";

if (mongoTestUri) {
  let databaseName = "";
  try {
    const parsed = new URL(mongoTestUri);
    databaseName = decodeURIComponent(parsed.pathname.replace(/^\/+/, "").split("/")[0] || "");
  } catch {
    throw new Error("MONGODB_TEST_URI must be a valid MongoDB connection URI.");
  }

  if (!databaseName || !/(?:^|[_-])test(?:$|[_-])/i.test(databaseName)) {
    throw new Error("MONGODB_TEST_URI must target a disposable database with a separate test name, such as mindcommon_test.");
  }
  if (process.env.MONGODB_TEST_ALLOW_DROP !== "true") {
    throw new Error("Set MONGODB_TEST_ALLOW_DROP=true to explicitly permit clearing the disposable integration-test database.");
  }
}

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "mindcommon-integration-test-secret-not-for-real-use";
process.env.CORS_ORIGINS = process.env.CORS_ORIGINS || "http://localhost:5500";
process.env.COOKIE_SAME_SITE = "strict";
process.env.COOKIE_SECURE = "false";

const { createApp } = require("../server/app");
const User = require("../server/models/User");
const CommunityMembership = require("../server/models/CommunityMembership");
const ResearchAccessRequest = require("../server/models/ResearchAccessRequest");
const ResearchParticipantConsent = require("../server/models/ResearchParticipantConsent");
const AuditEvent = require("../server/models/AuditEvent");

const COMMUNITY_NAME = "MINDCOMMON Integration Test Community";
const COMMUNITY_KEY = COMMUNITY_NAME.toLocaleLowerCase();
const TEST_PASSWORD = "integration-test-password";

async function apiRequest(baseUrl, path, options = {}) {
  const headers = { accept: "application/json" };
  if (options.body !== undefined) headers["content-type"] = "application/json";
  headers.origin = "http://localhost:5500";
  if (options.cookie) {
    headers.cookie = options.cookie;
    const csrfMatch = options.cookie.match(/(?:^|;\s*)mindcommon_csrf=([A-Za-z0-9_-]{43})(?:;|$)/);
    if (csrfMatch) headers["x-csrf-token"] = csrfMatch[1];
  }

  const response = await fetch(new URL(path, baseUrl), {
    method: options.method || "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });
  const raw = await response.text();
  let data = {};
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error("Expected a JSON API response; received an unparseable response.");
    }
  }
  return { response, data };
}

async function seedAccount(baseUrl, { name, email, role }) {
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 4);
  const user = await User.create({ name, email, passwordHash, role });
  await CommunityMembership.create({
    userId: user._id,
    communityName: COMMUNITY_NAME,
    communityKey: COMMUNITY_KEY,
    participationType: "community-member",
    reason: "Active synthetic test membership for the MINDCOMMON governance API integration suite.",
    status: "active"
  });

  const csrfResponse = await apiRequest(baseUrl, "/api/auth/csrf");
  assert.equal(csrfResponse.response.status, 200);
  assert.match(csrfResponse.data.csrfToken || "", /^[A-Za-z0-9_-]{43}$/);
  const csrfCookie = (csrfResponse.response.headers.get("set-cookie") || "").split(";")[0];
  assert.match(csrfCookie, /^mindcommon_csrf=/);

  const login = await apiRequest(baseUrl, "/api/auth/login", {
    method: "POST",
    cookie: csrfCookie,
    body: { email, password: TEST_PASSWORD }
  });
  assert.equal(login.response.status, 200, "seeded test account should sign in through the real API");
  const setCookie = login.response.headers.get("set-cookie");
  assert.ok(setCookie, "successful sign-in should issue a session cookie");
  const sessionCookie = setCookie.split(";")[0];
  assert.match(sessionCookie, /^mindcommon_session=/);
  return { user, cookie: sessionCookie + "; " + csrfCookie };
}

function consentBody(status) {
  return status === "granted"
    ? {
        status: "granted",
        dataCategories: ["synthetic-consent-metadata"],
        noticeVersion: "mindcommon-integration-test-v1",
        affirmativeChoice: true
      }
    : {
        status: "withdrawn",
        dataCategories: [],
        noticeVersion: "mindcommon-integration-test-v1",
        affirmativeChoice: false
      };
}

test("research governance API revalidates consent, membership, review concurrency, expiry and revocation", {
  skip: !mongoTestUri
}, async (t) => {
  let server;

  t.after(async () => {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    }
    await mongoose.disconnect();
  });

  await mongoose.connect(mongoTestUri, { serverSelectionTimeoutMS: 10000 });
  // This database is deliberately disposable and was checked above to have "test" in its name.
  await mongoose.connection.dropDatabase();

  server = createApp().listen(0);
  await once(server, "listening");
  const address = server.address();
  const baseUrl = "http://127.0.0.1:" + address.port;

  const owner = await seedAccount(baseUrl, {
    name: "Protocol Owner",
    email: "owner@example.test",
    role: "member"
  });
  const participant = await seedAccount(baseUrl, {
    name: "Synthetic Participant",
    email: "participant@example.test",
    role: "member"
  });
  const reviewerOne = await seedAccount(baseUrl, {
    name: "Reviewer One",
    email: "reviewer-one@example.test",
    role: "reviewer"
  });
  const reviewerTwo = await seedAccount(baseUrl, {
    name: "Reviewer Two",
    email: "reviewer-two@example.test",
    role: "reviewer"
  });

  const protocolSubmission = await apiRequest(baseUrl, "/api/research/protocols", {
    method: "POST",
    cookie: owner.cookie,
    body: {
      communityName: COMMUNITY_NAME,
      organisation: "MINDCOMMON Synthetic Research Group",
      title: "Synthetic governance access integration study",
      publicSummary: "A synthetic-only test of consent-aware access governance and audit recording.",
      researchQuestions: "Do the API safeguards continue to check participant consent before access approval and usage declarations?",
      methodsSummary: "Automated API requests use fictional accounts and a disposable MongoDB test database only.",
      purpose: "research",
      dataCategories: ["synthetic-consent-metadata"],
      retentionDays: 30,
      outputPlan: "Publish only test assertions and synthetic workflow results; do not process or disclose participant records.",
      ethicsPosition: "approval-reported",
      ethicsReference: "TEST-ETHICS-REF-001",
      benefitCommitments: [{
        category: "training",
        description: "Provide a synthetic-only community learning session on data-governance safeguards.",
        dueAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      }]
    }
  });

  assert.equal(protocolSubmission.response.status, 201, JSON.stringify(protocolSubmission.data));
  const protocolId = protocolSubmission.data.protocol.id;
  assert.ok(protocolId);

  // The applicant cannot count themselves as a participant in their own protocol.
  const applicantConsent = await apiRequest(
    baseUrl,
    "/api/research/protocols/" + protocolId + "/consent",
    { method: "POST", cookie: owner.cookie, body: consentBody("granted") }
  );
  assert.equal(applicantConsent.response.status, 403);
  assert.equal(applicantConsent.data.error, "PROTOCOL_APPLICANT_NOT_PARTICIPANT");

  const protocolReview = await apiRequest(baseUrl, "/api/research/protocols/" + protocolId + "/review", {
    method: "POST",
    cookie: reviewerOne.cookie,
    body: {
      status: "approved",
      reviewNote: "Reviewed within the isolated synthetic integration-test environment.",
      publicReviewSummary: "Approved only for the synthetic-demo integration test workflow.",
      decisionMethod: "deliberation"
    }
  });
  assert.equal(protocolReview.response.status, 200, JSON.stringify(protocolReview.data));
  assert.equal(protocolReview.data.protocol.status, "approved");

  const grant = await apiRequest(
    baseUrl,
    "/api/research/protocols/" + protocolId + "/consent",
    { method: "POST", cookie: participant.cookie, body: consentBody("granted") }
  );
  assert.equal(grant.response.status, 201, JSON.stringify(grant.data));
  assert.equal(grant.data.consent.status, "granted");

  const accessSubmission = await apiRequest(
    baseUrl,
    "/api/research/protocols/" + protocolId + "/access-requests",
    {
      method: "POST",
      cookie: owner.cookie,
      body: {
        requestedCategories: ["synthetic-consent-metadata"],
        requestedDurationDays: 14,
        rationale: "This synthetic-only request verifies that purpose and consent restrictions remain active before access governance approval.",
        publicSummary: "A synthetic demonstration of purpose-limited community research access controls."
      }
    }
  );
  assert.equal(accessSubmission.response.status, 201, JSON.stringify(accessSubmission.data));
  const accessRequestId = accessSubmission.data.request.id;
  assert.ok(accessRequestId);

  const reviewBody = {
    status: "approved",
    reviewNote: "Reviewed for the synthetic-only governance integration test.",
    publicReviewSummary: "Approved only for the requested synthetic demonstration scope.",
    decisionMethod: "deliberation"
  };

  // A consent record is not counted once its holder leaves the community.
  await CommunityMembership.updateOne(
    { userId: participant.user._id, communityKey: COMMUNITY_KEY },
    { $set: { status: "left" } }
  );
  const membershipBlockedReview = await apiRequest(
    baseUrl,
    "/api/research/access-requests/" + accessRequestId + "/review",
    { method: "POST", cookie: reviewerOne.cookie, body: reviewBody }
  );
  assert.equal(membershipBlockedReview.response.status, 409);
  assert.equal(membershipBlockedReview.data.error, "CONSENT_NO_LONGER_VALID");

  await CommunityMembership.updateOne(
    { userId: participant.user._id, communityKey: COMMUNITY_KEY },
    { $set: { status: "active" } }
  );

  // Withdrawal between submission and review must block approval.
  const withdrawalBeforeReview = await apiRequest(
    baseUrl,
    "/api/research/protocols/" + protocolId + "/consent",
    { method: "POST", cookie: participant.cookie, body: consentBody("withdrawn") }
  );
  assert.equal(withdrawalBeforeReview.response.status, 201, JSON.stringify(withdrawalBeforeReview.data));

  const blockedReview = await apiRequest(
    baseUrl,
    "/api/research/access-requests/" + accessRequestId + "/review",
    { method: "POST", cookie: reviewerOne.cookie, body: reviewBody }
  );
  assert.equal(blockedReview.response.status, 409);
  assert.equal(blockedReview.data.error, "CONSENT_NO_LONGER_VALID");

  const regrant = await apiRequest(
    baseUrl,
    "/api/research/protocols/" + protocolId + "/consent",
    { method: "POST", cookie: participant.cookie, body: consentBody("granted") }
  );
  assert.equal(regrant.response.status, 201, JSON.stringify(regrant.data));

  // Two independent active reviewers race to decide the same pending request.
  const concurrentReviews = await Promise.all([
    apiRequest(baseUrl, "/api/research/access-requests/" + accessRequestId + "/review", {
      method: "POST", cookie: reviewerOne.cookie, body: reviewBody
    }),
    apiRequest(baseUrl, "/api/research/access-requests/" + accessRequestId + "/review", {
      method: "POST", cookie: reviewerTwo.cookie, body: reviewBody
    })
  ]);
  const statuses = concurrentReviews.map((item) => item.response.status).sort();
  assert.deepEqual(statuses, [200, 409], JSON.stringify(concurrentReviews.map((item) => item.data)));
  const successfulReview = concurrentReviews.find((item) => item.response.status === 200);
  assert.equal(successfulReview.data.request.status, "approved");

  const usageBody = {
    operationType: "aggregate-analysis",
    activityDescription: "Verified that the API rechecks active synthetic participant consent before accepting a usage declaration.",
    publicSummary: "A synthetic-only test of consent-aware research-governance controls.",
    attestedSyntheticOnly: true
  };
  const firstUsage = await apiRequest(
    baseUrl,
    "/api/research/access-requests/" + accessRequestId + "/usage",
    { method: "POST", cookie: owner.cookie, body: usageBody }
  );
  assert.equal(firstUsage.response.status, 201, JSON.stringify(firstUsage.data));

  const withdrawalAfterApproval = await apiRequest(
    baseUrl,
    "/api/research/protocols/" + protocolId + "/consent",
    { method: "POST", cookie: participant.cookie, body: consentBody("withdrawn") }
  );
  assert.equal(withdrawalAfterApproval.response.status, 201, JSON.stringify(withdrawalAfterApproval.data));

  const blockedUsage = await apiRequest(
    baseUrl,
    "/api/research/access-requests/" + accessRequestId + "/usage",
    { method: "POST", cookie: owner.cookie, body: usageBody }
  );
  assert.equal(blockedUsage.response.status, 409);
  assert.equal(blockedUsage.data.error, "CONSENT_WITHDRAWN");

  const regrantForExpiry = await apiRequest(
    baseUrl,
    "/api/research/protocols/" + protocolId + "/consent",
    { method: "POST", cookie: participant.cookie, body: consentBody("granted") }
  );
  assert.equal(regrantForExpiry.response.status, 201, JSON.stringify(regrantForExpiry.data));

  await ResearchAccessRequest.updateOne(
    { _id: accessRequestId, status: "approved" },
    { $set: { expiresAt: new Date(Date.now() - 1000) } }
  );
  const expiredUsage = await apiRequest(
    baseUrl,
    "/api/research/access-requests/" + accessRequestId + "/usage",
    { method: "POST", cookie: owner.cookie, body: usageBody }
  );
  assert.equal(expiredUsage.response.status, 409);
  assert.equal(expiredUsage.data.error, "ACCESS_EXPIRED");

  const revoked = await apiRequest(
    baseUrl,
    "/api/research/access-requests/" + accessRequestId + "/revoke",
    {
      method: "POST",
      cookie: owner.cookie,
      body: { note: "The synthetic integration fixture no longer requires this access authorisation." }
    }
  );
  assert.equal(revoked.response.status, 200, JSON.stringify(revoked.data));
  assert.equal(revoked.data.request.status, "revoked");

  const usageAfterRevocation = await apiRequest(
    baseUrl,
    "/api/research/access-requests/" + accessRequestId + "/usage",
    { method: "POST", cookie: owner.cookie, body: usageBody }
  );
  assert.equal(usageAfterRevocation.response.status, 409);
  assert.equal(usageAfterRevocation.data.error, "ACCESS_NOT_APPROVED");

  const consentHistory = await apiRequest(
    baseUrl,
    "/api/research/protocols/" + protocolId + "/consent/me",
    { cookie: participant.cookie }
  );
  assert.equal(consentHistory.response.status, 200);
  assert.equal(consentHistory.data.records.length, 5);
  assert.deepEqual(
    consentHistory.data.records.map((record) => record.status),
    ["granted", "withdrawn", "granted", "withdrawn", "granted"]
  );

  const reviewAuditCount = await AuditEvent.countDocuments({
    action: "research.access_request_reviewed",
    resourceId: accessRequestId
  });
  assert.equal(reviewAuditCount, 1, "the concurrent access review must create exactly one review audit event");

  const participantWithdrawalAudits = await AuditEvent.countDocuments({
    action: "research.participant_consent_withdrawn",
    subjectId: participant.user._id
  });
  assert.equal(participantWithdrawalAudits, 2);

  const savedAccess = await ResearchAccessRequest.findById(accessRequestId).lean();
  assert.equal(savedAccess.status, "revoked");
});
