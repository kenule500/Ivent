import { Country } from "country-state-city";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { normalizeCurrencyCode } from "../lib/currency";
import { readSettings, withDefaults } from "./platformData";

/**
 * Event field validation shared by create and edit (BP-009, FR-004).
 *
 * Extracted so an edit cannot accept a country, currency, or sponsor the create
 * path would refuse - the two mutations drift apart otherwise.
 */

const COUNTRY_NAMES = new Map(
  Country.getAllCountries().map((country) => [
    country.name.trim().toLowerCase(),
    country.name,
  ])
);

/** Canonical ISO 3166-1 display name; undefined when blank, throws when unknown. */
export function resolveCountryName(value?: string): string | undefined {
  const candidate = value?.trim();
  if (!candidate) return undefined;

  const canonical = COUNTRY_NAMES.get(candidate.toLowerCase());
  if (!canonical) {
    throw new Error("Choose a country from the list.");
  }

  return canonical;
}

export interface EventFieldInput {
  locationType: "physical" | "online";
  city?: string;
  state?: string;
  country?: string;
  currency?: string;
  sponsors?: { name: string; logo?: string }[];
}

export interface NormalizedEventFields {
  city?: string;
  state?: string;
  country?: string;
  currency: string;
  sponsors?: { name: string; logo?: string }[];
}

export async function normalizeEventFields(
  ctx: QueryCtx | MutationCtx,
  args: EventFieldInput
): Promise<NormalizedEventFields> {
  const sponsorList = (args.sponsors ?? []).map((sponsor) => ({
    name: sponsor.name.trim(),
    logo: sponsor.logo || undefined,
  }));

  if (sponsorList.length > 6) {
    throw new Error("An event can list at most 6 sponsors.");
  }

  if (
    sponsorList.some(
      (sponsor) => sponsor.name.length === 0 || sponsor.name.length > 60
    )
  ) {
    throw new Error("Each sponsor needs a name between 1 and 60 characters.");
  }

  const sponsors = sponsorList.length > 0 ? sponsorList : undefined;

  const isPhysical = args.locationType === "physical";
  if (isPhysical && (!args.city?.trim() || !args.country?.trim())) {
    throw new Error("A physical event needs a city and a country.");
  }

  const country = resolveCountryName(args.country);
  const city = isPhysical ? args.city?.trim() : undefined;
  const state = isPhysical ? args.state?.trim() : undefined;

  if (args.currency !== undefined && !normalizeCurrencyCode(args.currency)) {
    throw new Error("Choose a supported currency.");
  }

  const settings = withDefaults(await readSettings(ctx));
  const currency =
    normalizeCurrencyCode(args.currency) ??
    normalizeCurrencyCode(settings.defaultCurrency) ??
    "USD";

  return { city, state, country, currency, sponsors };
}
