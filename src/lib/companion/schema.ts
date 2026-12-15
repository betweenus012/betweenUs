// Shapes the planning companion must return. Anything that does not validate is discarded,
// so a model can never put unexpected content into the app.
import { z } from "zod";
import { BUDGETS, COVERS, MOODS } from "@/lib/world/catalog";

const text = (max: number) => z.string().trim().min(1).max(max);
const list = (items: number, max: number) => z.array(text(max)).min(1).max(items);

const PlanText = z.object({
  title: text(120),
  description: text(600),
  steps: list(8, 300),
  prepare: z.array(text(200)).max(8).default([]),
  location: z.string().trim().max(200).optional().nullable(),
});

export const PlanSchema = z.object({
  en: PlanText,
  ar: PlanText,
  mood: z.enum(MOODS as [string, ...string[]]),
  budget: z.enum(BUDGETS as [string, ...string[]]),
  place: z.enum(["home", "out"]),
  mode: z.enum(["in_person", "virtual"]),
  setting: z.enum(["indoor", "outdoor"]),
  minutes: z.coerce.number().int().min(15).max(4320),
  cover: z.enum(COVERS as [string, ...string[]]).catch("stars"),
});
export type CompanionPlan = z.infer<typeof PlanSchema>;

export const PlansResponse = z.object({ plans: z.array(PlanSchema).min(1).max(4) });

const Bilingual = z.object({ en: text(300), ar: text(300) });
export const PromptsResponse = z.object({
  question: Bilingual,
  daily_challenge: Bilingual,
  weekly_challenge: Bilingual.optional(),
});
export type Bilingual = z.infer<typeof Bilingual>;

export const FiltersSchema = z.object({
  mood: z.enum(MOODS as [string, ...string[]]).optional(),
  budget: z.enum(BUDGETS as [string, ...string[]]).optional(),
  place: z.enum(["home", "out"]).optional(),
  mode: z.enum(["in_person", "virtual"]).optional(),
  setting: z.enum(["indoor", "outdoor"]).optional(),
  maxMinutes: z.coerce.number().int().min(15).max(4320).optional(),
}).strict();
export type CompanionFilters = z.infer<typeof FiltersSchema>;

export const PlanRequest = z.object({
  filters: FiltersSchema.default({}),
  idea: z.string().trim().max(1000).optional(),
});

export const VoicePlanRequest = z.object({
  clipId: z.uuid(),
  filters: FiltersSchema.default({}),
});

/** What the routes answer with. `available: false` tells the app to use the library instead. */
export type CompanionResult<T> =
  | ({ available: true } & T)
  | { available: false; reason: "not_configured" | "quota" | "unavailable" | "unclear" };
