---
id: BP-014
name: global-event-setup
version: v1
status: proposed
created: 2026-11-30
updated: 2026-11-30
owner: kenule500
source: .sdrive/product/backlog.md
productItems: [BP-014]
---

# Spec: Global Event Setup

## Overview

### Problem Statement

Ivent presents itself as a platform for any event, but every price and place is Nigerian by construction. `app/(main)/create-event/page.tsx` reads states and cities with the hard-coded country `"NG"` and writes `country: "Nigeria"` on submit; four screens render ticket prices with a literal `₦`; and the `events` table stores `ticketPrice` as a bare number with no currency. The platform settings added by the admin dashboard already carry a `defaultCurrency` and `defaultCountry`, but events ignore the currency and cannot carry a country other than Nigeria. An organizer in Accra or Berlin can create an event, but its page will show a naira sign and its location will claim Nigeria. The explore page compounds it with the heading "Popular Across Nigeria". This is the gap BP-014 names: the product's global scope and its Nigeria-first implementation disagree in visible places.

### Goals

- Let an event carry its own ISO 4217 currency, defaulted from platform settings at creation.
- Render every ticket price from the event's currency, never a hard-coded symbol.
- Let an organizer choose any country, then the states/regions and cities that belong to it.
- Keep physical/online location rules intact: a physical event has a country and city, an online event does not need one.
- Stop asserting Nigeria in copy that is meant to describe the platform.
- Never let an admin total silently add amounts in different currencies.
- Read every existing event exactly as it is today.

### Non-Goals

- Translated or locale-switched copy. Full i18n (message catalogues, a second locale, RTL) is a separate feature; the backlog item is narrowed to currency and place here.
- Currency conversion, exchange rates, or multi-currency checkout. No payment provider is integrated; amounts are display data.
- Localised date and number formats per viewer. The platform `locale` field is still unset and is not introduced here.
- Editing an existing event's currency or country; there is no edit flow yet (BP-009).
- Tax, invoicing, or per-country pricing rules.
- Changing the platform settings screen; it keeps `defaultCurrency` and `defaultCountry`.

### Existing Surface

- `convex/schema.ts` - `events` stores `ticketPrice: v.optional(v.number())` with no currency, and `city`/`state`/`country` as optional free text.
- `convex/events.ts` - `createEvent` is a `secureMutation` with an explicit argument validator; no currency or country code is accepted today.
- `app/(main)/create-event/page.tsx` - lazy-imports `country-state-city`, but only for `"NG"`; the submit payload writes `country: "Nigeria"` and a naira label on the price field.
- `app/(public)/events/[slug]/page.tsx` and `_components/register-modal.tsx` - render `₦${event.ticketPrice}`.
- `app/(main)/my-events/[eventId]/page.tsx` - renders `₦` for the organizer's own event.
- `app/admin/reports/[eventId]/page.tsx` - formats the event price with the platform `defaultCurrency`, which is wrong for an event priced in another currency.
- `lib/format.ts` - `formatCurrency` already takes an explicit `{ currency, locale }` and falls back safely on an invalid code; it is the shared path to reuse.
- `convex/platform.ts` and `app/admin/platform/page.tsx` - platform `defaultCurrency` and `defaultCountry` already exist and are validated against ISO lists (`Intl.supportedValuesOf("currency")`).
- `app/(public)/explore/page.tsx` - heading "Popular Across Nigeria"; `app/(public)/explore/[slug]/page.tsx` appends ", Nigeria" to a state.
- `country-state-city` 3.2.1 is already installed and exposes countries, states, and cities for the whole world.

### Impact

An organizer anywhere can price an event in the money they actually charge and place it in the country it happens in. Attendees see a price that is not wrong by a factor of a thousand and a location that is not the wrong country. Operators stop seeing one currency's totals for events priced in another. Existing Nigerian events keep rendering exactly as they do today, because the fallbacks are the current defaults.

## User Stories

### US-001: Price an event in my own currency

As an organizer outside Nigeria, I want to choose the currency for my ticket price, so that attendees see the amount I actually charge.

**Acceptance Criteria:**
- AC-001: Given the create-event form, a currency selector lists ISO 4217 codes, preselects the platform `defaultCurrency`, and the chosen code is saved on the event; reading the event back returns that code.
- AC-002: Given an event priced in any supported currency, every price surface renders the amount through `Intl.NumberFormat` with the event's currency - including zero-decimal currencies such as JPY (no decimals) and amounts with minor units - and no price surface renders a hard-coded `₦`.

### US-002: Place an event in my own country

As an organizer anywhere, I want to pick my country and then its regions and cities, so that the event page shows the right place.

**Acceptance Criteria:**
- AC-003: Given the create-event form, a country selector lists every ISO country; choosing a country replaces the state/region list with that country's regions (empty when the dataset has none) and the city list follows the chosen region; every control has a label and is operable by keyboard.
- AC-004: Given location type `physical`, country and city are required and the form refuses to submit without them; given `online`, country and city are not required; venue and address stay optional in both cases.

### US-003: See money and place that are true

As an attendee, I want the price and the location on the event page to reflect the event, so that I can trust what I am buying.

**Acceptance Criteria:**
- AC-005: Given any public or organizer screen that shows a ticket price, the amount comes from that event's currency; a repository search finds no naira literal on a price path.
- AC-007: Given the explore page and a public event page, location lines and headings reflect the event's own country or neutral platform copy, with no assertion that every event is in Nigeria.

### US-004: Keep totals and old data honest

As an operator, I want mixed-currency totals never to be summed, and existing events to keep working, so that the dashboard cannot show a number that is arithmetically meaningless.

**Acceptance Criteria:**
- AC-006: Given admin dashboard or report totals, events in different currencies are never added into one figure; the screen shows a per-currency breakdown or an explicit mixed-currency state, and a single-event report shows that event's currency.
- AC-008: Given an event created before this version (country "Nigeria", no currency field), its page, ticket, confirmation, and admin report still render the stored country and the platform-default currency without error.
- AC-009: Given `createEvent` receives an unknown currency code or country code, the mutation rejects it with a validation error and writes nothing; valid ISO 4217 and ISO 3166-1 codes are accepted.

### US-005: Do not pay for the world map

As a visitor, I want the country dataset not to slow down pages that do not need it, so that going global does not cost every route.

**Acceptance Criteria:**
- AC-010: Given any public route other than create-event, the `country-state-city` dataset is not part of that route's first-load JavaScript, and the existing performance budget still passes.

## Non-Functional Requirements

- NFR-001: The country/state/city dataset MUST stay dynamically imported on the create-event route only; no other route may import it directly. (AC-010)
- NFR-002: Price formatting MUST use the existing `formatCurrency` path and MUST NOT introduce a second formatter; invalid currency codes MUST degrade to a readable code-plus-amount, never a blank or throw. (AC-002)
- NFR-003: The feature MUST NOT add a dependency; ISO currency lists come from `Intl.supportedValuesOf("currency")` and country data from the installed `country-state-city`. (AC-001, AC-003)
- NFR-004: Every new select MUST reuse `components/ui/select`, carry a visible label or `aria-label`, and remain usable at 360px wide. (AC-003)

## Edge Cases

- A zero-decimal currency (JPY, KRW) must show no decimal part; a three-decimal currency (KWD, BHD) must not be rounded to two.
- A country with no region list in the dataset (city-states such as Singapore) must still allow a city; the form must not dead-end on an empty select.
- A city absent from the dataset must be enterable as free text rather than blocking the event.
- An event created before v1 has no currency: it must resolve to the platform default, and changing the platform default later must not rewrite it.
- An online event may carry stale city/state values from a previous choice; they must not be shown as a physical location.
- A malformed or lowercase currency code must be normalised to uppercase where valid, and rejected where not.

## Dependencies

- None new. Reuses `country-state-city` 3.2.1, `Intl`, `lib/format.ts`, and the existing platform settings.

## Risks

- **Mixed-currency aggregation** is the sharp edge: the dashboard currently sums revenue in one figure. The honest fix is a breakdown, which changes the shape of a shipped screen. Mitigation: AC-006 makes the breakdown the requirement rather than an afterthought.
- **Legacy country strings** ("Nigeria") are display names, not codes. Persisting display names keeps old rows readable but makes the data less strict than a code column; mitigation is validation at the mutation boundary (AC-009).
- **Currency drift** if platform default changes: events snapshot their currency at creation, so the default is a starting point, not a live binding.
