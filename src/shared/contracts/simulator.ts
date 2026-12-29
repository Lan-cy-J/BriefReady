import { z } from "zod";
import { id, paymentTiming } from "./requirement";
export const combinedSelection = z.strictObject({
  projectId: id,
  baseRevision: z.int().positive(),
  paymentTiming,
  selections: z
    .array(
      z.strictObject({
        simulationId: id,
        questionId: id,
        requirementId: id,
        alternativeId: id,
      }),
    )
    .length(2),
});
export type CombinedSelection = z.infer<typeof combinedSelection>;
export const simulationType = z.enum([
  "payment",
  "booking",
  "authentication",
  "enquiry",
  "content_management",
]);
export const screen = z.object({
  id,
  componentType: z.enum([
    "product_listing",
    "product_details",
    "shopping_cart",
    "checkout_form",
    "payment_screen",
    "confirmation",
    "calendar",
    "time_slot_picker",
    "booking_form",
    "approval_pending",
    "login_form",
    "signup_form",
    "contact_form",
    "message_preview",
    "admin_dashboard",
    "content_editor",
  ]),
  title: id,
  props: z.record(z.string(), z.string()),
  availableActions: id.array(),
});
export const scopeImpact = z.object({
  complexity: z.enum(["low", "medium", "high"]),
  additionalDeliverables: id.array(),
  introduced: id.array(),
  affected: id.array(),
  newQuestions: id.array(),
  dependencies: id.array(),
  potentialRisks: id.array(),
  assumptions: id.array(),
  removed: id.array(),
});
export const alternative = z.object({
  id,
  title: id,
  description: id,
  screens: screen.array().min(1),
  scopeImpact,
  proposedDecision: id,
  proposedStateChanges: z.object({ activateQuestionIds: id.array() }),
});
export const simulation = z.object({
  id,
  requirementId: id,
  questionId: id,
  simulationType,
  title: id,
  description: id,
  projectContext: id,
  alternatives: alternative.array().min(1),
});
export type Simulation = z.infer<typeof simulation>;
export type Alternative = z.infer<typeof alternative>;
export type Screen = z.infer<typeof screen>;
export type ScopeImpact = z.infer<typeof scopeImpact>;
