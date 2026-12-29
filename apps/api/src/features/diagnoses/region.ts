// EU (with Åland and the French overseas regions), EEA, Switzerland and the UK: Google's free
// Gemini tier may not serve people there
const PAID_TIER_ONLY = new Set(
  (
    "AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK " +
    "AX GF GP MF MQ RE YT IS LI NO CH GB"
  ).split(" "),
);

// An unknown country counts as not allowed, so a misnamed header can't open the gate
export const isFreeTierCountry = (country: string | undefined) =>
  Boolean(country && /^[A-Z]{2}$/.test(country)) && !PAID_TIER_ONLY.has(country!);
