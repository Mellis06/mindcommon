const express = require("express");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { validateBody } = require("../middleware/validate");
const { registerSchema, loginSchema, changePasswordSchema } = require("../validation/schemas");
const { requireAuth, setSessionCookie, clearSessionCookie } = require("../middleware/auth");
const { recordAudit } = require("../services/audit");
const { CSRF_COOKIE_NAME } = require("../middleware/csrf");

const router = express.Router();

router.get("/csrf", (req, res) => {
  res.json({ csrfToken: req.csrfToken || req.cookies?.[CSRF_COOKIE_NAME] || null });
});

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    mustChangePassword: Boolean(user.mustChangePassword)
  };
}

router.post("/register", validateBody(registerSchema), async (req, res, next) => {
  try {
    const { name, email, password } = req.validatedBody;
    const normalisedEmail = email.toLowerCase();
    const existing = await User.findOne({ email: normalisedEmail }).select("_id");
    if (existing) return res.status(409).json({ error: "ACCOUNT_EXISTS", message: "An account with that email already exists." });

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ name, email: normalisedEmail, passwordHash });
    await recordAudit({
      actorId: user._id,
      subjectId: user._id,
      action: "account.registered",
      resourceType: "user",
      resourceId: user._id.toString(),
      details: { role: "member" }
    });

    setSessionCookie(res, user);
    return res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: "ACCOUNT_EXISTS", message: "An account with that email already exists." });
    next(error);
  }
});

router.post("/login", validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.validatedBody;
    const user = await User.findOne({ email: email.toLowerCase() }).select("+passwordHash");
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ error: "INVALID_CREDENTIALS", message: "Email or password is incorrect." });
    }

    await recordAudit({
      actorId: user._id,
      subjectId: user._id,
      action: "account.login",
      resourceType: "user",
      resourceId: user._id.toString()
    });

    setSessionCookie(res, user);
    return res.json({ user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

router.post("/change-password", requireAuth, validateBody(changePasswordSchema), async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.validatedBody;
    const user = await User.findById(req.user._id).select("+passwordHash");
    if (!user) return res.status(401).json({ error: "UNAUTHENTICATED", message: "The account is unavailable." });

    const currentMatches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!currentMatches) {
      return res.status(400).json({ error: "CURRENT_PASSWORD_INVALID", message: "Your current password is incorrect." });
    }
    if (await bcrypt.compare(newPassword, user.passwordHash)) {
      return res.status(400).json({ error: "PASSWORD_UNCHANGED", message: "Choose a new password different from the current one." });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.mustChangePassword = false;
    user.passwordChangedAt = new Date();
    user.sessionVersion = Number(user.sessionVersion || 0) + 1;
    await user.save();

    await recordAudit({
      actorId: user._id,
      subjectId: user._id,
      action: "account.password_changed",
      resourceType: "user",
      resourceId: user._id.toString()
    });

    setSessionCookie(res, user);
    return res.json({ user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

router.post("/logout", (req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

module.exports = router;
