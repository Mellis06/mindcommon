const { z } = require("zod");

const purposes = ["programme", "research", "ai"];

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128)
}).strict();

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128)
}).strict();

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(12).max(128)
}).strict();

const consentSchema = z.object({
  purpose: z.enum(purposes),
  status: z.enum(["granted", "withdrawn"]),
  noticeVersion: z.string().trim().min(1).max(40)
}).strict();

const accessRequestSchema = z.object({
  recipientName: z.string().trim().min(2).max(100),
  recipientOrganisation: z.string().trim().min(2).max(120),
  purpose: z.enum(purposes),
  scope: z.literal("synthetic-demo"),
  rationale: z.string().trim().min(20).max(500)
}).strict();

const reviewSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  reviewNote: z.string().trim().min(10).max(500)
}).strict();

const governanceProposalSchema = z.object({
  title: z.string().trim().min(10).max(120),
  category: z.enum([
    "data-use",
    "consent",
    "community-representation",
    "benefit-sharing",
    "transparency",
    "safeguarding",
    "other"
  ]),
  description: z.string().trim().min(40).max(2000)
}).strict();

const governanceResponseSchema = z.object({
  stance: z.enum(["support", "concern", "question", "suggestion"]),
  comment: z.string().trim().min(10).max(800)
}).strict();

const governanceModerationSchema = z.object({
  status: z.enum(["open", "closed"]),
  note: z.string().trim().min(20).max(600)
}).strict();

module.exports = {
  purposes,
  registerSchema,
  loginSchema,
  changePasswordSchema,
  consentSchema,
  accessRequestSchema,
  reviewSchema,
  governanceProposalSchema,
  governanceResponseSchema,
  governanceModerationSchema
};
