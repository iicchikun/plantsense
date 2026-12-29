// Platform-neutral source of truth; theme.css mirrors it
// The Color Story palette
export const story = {
  quietGuilt: "#792e3f",
  tenderBoundaries: "#e0beaa",
  saltwaterResolve: "#206d7c",
  secondSunrise: "#e99f88",
  deepWaterPrayer: "#0a1834",
  codeCanvas: "#694d60",
  manyTongues: "#787557",
  northboundGold: "#c98120",
} as const;

// Quiet surfaces the palette sits on; dark mode is neutral matte black
const neutral = {
  white: "#ffffff",
  paper: "#fbf6ef",
  paperShade: "#f3e7dc",
  paperLine: "#dccbbd",
  inputLine: "#a08a7c",
  saltwaterDark: "#185763",
  matteBlack: "#121212",
  matteCard: "#1c1c1c",
  matteRaised: "#282828",
  matteLine: "#3d3d3d",
  matteInput: "#767676",
  cream: "#f5ede3",
  creamMuted: "#c8bbb0",
} as const;

export const color = {
  light: {
    background: neutral.white,
    foreground: story.deepWaterPrayer,
    muted: neutral.paperShade,
    mutedForeground: story.codeCanvas,
    border: neutral.paperLine,
    input: neutral.inputLine,
    primary: story.saltwaterResolve,
    primaryHover: neutral.saltwaterDark,
    primaryForeground: neutral.paper,
    accent: story.saltwaterResolve,
    feature: story.deepWaterPrayer,
    featureForeground: story.tenderBoundaries,
    success: story.manyTongues,
    successForeground: neutral.white,
    warning: story.northboundGold,
    warningForeground: story.deepWaterPrayer,
    destructive: story.quietGuilt,
    destructiveForeground: neutral.paper,
    ring: story.deepWaterPrayer,
    page: neutral.paper,
  },
  dark: {
    background: neutral.matteCard,
    foreground: neutral.cream,
    muted: neutral.matteRaised,
    mutedForeground: neutral.creamMuted,
    border: neutral.matteLine,
    input: neutral.matteInput,
    primary: story.saltwaterResolve,
    primaryHover: neutral.saltwaterDark,
    primaryForeground: neutral.paper,
    accent: story.secondSunrise,
    feature: story.tenderBoundaries,
    featureForeground: story.deepWaterPrayer,
    success: story.manyTongues,
    successForeground: neutral.white,
    warning: story.northboundGold,
    warningForeground: story.deepWaterPrayer,
    destructive: story.secondSunrise,
    destructiveForeground: story.deepWaterPrayer,
    ring: neutral.cream,
    page: neutral.matteBlack,
  },
} as const;

export const radius = { base: "14px" } as const;
