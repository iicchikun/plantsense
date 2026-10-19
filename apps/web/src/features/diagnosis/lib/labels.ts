import type { HealthVerdict, Likelihood, Urgency } from "@repo/diagnosis-contract";

type Tone = "success" | "warning" | "destructive" | "neutral";

export const HEALTH: Record<HealthVerdict, { label: string; tone: Tone }> = {
  healthy: { label: "Looks healthy", tone: "success" },
  unhealthy: { label: "Needs attention", tone: "destructive" },
  uncertain: { label: "Not sure yet", tone: "warning" },
};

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
  agrees: "Specialists agree",
  disagrees: "Specialists disagree",
  not_reported: null,
} as const;

export const percent = (probability: number) => `${Math.round(probability * 100)}%`;
