const express = require("express");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const { rateLimit } = require("express-rate-limit");
const User = require("../models/User");
const { requireAuth, requirePasswordUpdated, requireRole } = require("../middleware/auth");
const { recordAudit } = require("../services/audit");

const router = express.Router();
router.use(requireAuth, requirePasswordUpdated, requireRole("admin"));

function escapeRegex(value) {
  const special = new Set([".", "*", "+", "?", "^", String.fromCharCode(36), "{", "}", "(", ")", "|", "[", "]", String.fromCharCode(92)]);
  return Array.from(value).map((character) => special.has(character) ? String.fromCharCode(92) + character : character).join("");
}

function publicAccount(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    mustChangePassword: Boolean(user.mustChangePassword),
    createdAt: user.createdAt
  };
}

router.get("/users", async (req, res, next) => {
  try {
    const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
    const limit = Math.max(1, Math.min(100, Number.parseInt(req.query.limit, 10) || 25));
    const search = String(req.query.q || "").trim().slice(0, 80);
    const role = String(req.query.role || "").trim();

    const filter = {};
    if (search) {
      const expression = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ name: expression }, { email: expression }];
    }
    if (["member", "reviewer", "admin"].includes(role)) filter.role = role;

    const [users, total] = await Promise.all([
      User.find(filter)
        .select("_id name email role mustChangePassword createdAt")
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      User.countDocuments(filter)
    ]);

    res.json({
      users: users.map(publicAccount),
      pagination: {
        page,
        limit,
        total,
        pages: Math.max(1, Math.ceil(total / limit))
      }
    });
  } catch (error) {
    next(error);
  }
});

const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "RESET_RATE_LIMITED", message: "Too many password resets. Try again later." }
});

router.post("/users/:id/reset-password", resetLimiter, async (req, res, next) => {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
      return res.status(400).json({ error: "INVALID_ID", message: "The account ID is invalid." });
    }

    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ error: "USER_NOT_FOUND", message: "The account was not found." });
    if (target._id.equals(req.user._id)) {
      return res.status(400).json({ error: "SELF_RESET_BLOCKED", message: "Use the change-password screen to change your own password." });
    }
    if (target.role === "admin") {
      return res.status(409).json({ error: "ADMIN_RESET_RESTRICTED", message: "Administrator accounts require a separate, verified recovery procedure." });
    }

    // This credential is returned once to the authorised admin and is never stored or audited in plaintext.
    const temporaryPassword = crypto.randomBytes(24).toString("base64url");
    target.passwordHash = await bcrypt.hash(temporaryPassword, 12);
    target.mustChangePassword = true;
    target.passwordChangedAt = null;
    target.sessionVersion = Number(target.sessionVersion || 0) + 1;
    await target.save();

    await recordAudit({
      actorId: req.user._id,
      subjectId: target._id,
      action: "account.password_reset_by_admin",
      resourceType: "user",
      resourceId: target._id.toString(),
      details: { targetRole: target.role, forcedChange: true }
    });

    res.json({
      user: publicAccount(target),
      temporaryPassword,
      notice: "This temporary password is shown only once. Deliver it to the user through a verified, private channel. The user must change it at their next sign-in."
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
