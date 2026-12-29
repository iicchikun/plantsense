import type {
  Diagnosis,
  HealthVerdict,
  Likelihood,
  PlantIdentity,
  Toxicity,
  Urgency,
} from "@repo/diagnosis-contract";

type Tone = "success" | "warning" | "destructive" | "neutral";

export const HEALTH: Record<HealthVerdict, { label: string; tone: Tone }> = {
  healthy: { label: "Looks healthy", tone: "success" },
  unhealthy: { label: "Needs attention", tone: "destructive" },
  uncertain: { label: "Not sure yet", tone: "warning" },
};

export const TOXICITY: Record<Toxicity, { label: string; tone: Tone }> = {
  non_toxic: { label: "No known risk", tone: "success" },
  mildly_toxic: { label: "Mildly toxic", tone: "warning" },
  toxic: { label: "Toxic", tone: "destructive" },
  unknown: { label: "Not confirmed", tone: "warning" },
};

// Vendor-supplied links are only rendered when they are plain https
export const safeHttpsUrl = (url: string | null | undefined) =>
  url && URL.canParse(url) && new URL(url).protocol === "https:" ? url : null;

export const LIKELIHOOD: Record<Likelihood, string> = {
  low: "Possible",
  medium: "Likely",
  high: "Very likely",
};

export const URGENCY: Record<Urgency, string> = {
  now: "Now",
  this_week: "This week",
  ongoing: "Ongoing",
};

export const URGENCY_ORDER: readonly Urgency[] = ["now", "this_week", "ongoing"];

export const AGREEMENT = {
  agrees: "Other plant tools agree",
  disagrees: "Other plant tools disagree",
  not_reported: null,
} as const;

export const percent = (probability: number) => `${Math.round(probability * 100)}%`;

const PET_ADVICE: Record<Toxicity, string> = {
  toxic: "Toxic to pets. Keep it out of their reach.",
  mildly_toxic: "Can make pets ill. Keep it out of their reach.",
  unknown: "Pet safety isn't confirmed. Treat it as unsafe for now.",
  non_toxic: "No known risk to pets for this plant.",
};

// "No known risk" only holds if we are fairly sure which plant it is
export const petAdvice = ({ plant, care }: Diagnosis) => {
  const level = care?.toxicity.pets ?? "unknown";
  const shown = level === "non_toxic" && plant.confidence === "low" ? "unknown" : level;
  return { text: PET_ADVICE[shown], tone: TOXICITY[shown].tone };
};

/** Care advice is only as good as the name it is based on, so say when that is a guess. */
export function careNote({ common_name: name, confidence }: PlantIdentity): string | undefined {
  if (confidence !== "low") return undefined;
  return /^un(known|identified)/i.test(name)
    ? "General advice, because we're not sure which plant this is."
    : `Based on our best guess: ${name}.`;
}
