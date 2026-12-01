import { describe, expect, test } from "vitest";
import {
  currencyName,
  isSupportedCurrency,
  normalizeCurrencyCode,
  resolveEventCurrency,
  supportedCurrencyCodes,
} from "../../lib/currency";
import { formatCurrency } from "../../lib/format";

describe("currency helpers (NFR-002, AC-002)", () => {
  test("lists ISO 4217 codes including the majors", () => {
    const codes = supportedCurrencyCodes();
    expect(codes.length).toBeGreaterThan(100);
    for (const code of ["USD", "EUR", "NGN", "JPY", "KWD"]) {
      expect(codes).toContain(code);
    }
    expect(codes).toEqual([...codes].sort());
  });

  test("normalises valid lowercase codes and rejects malformed or unknown ones", () => {
    expect(normalizeCurrencyCode(" usd ")).toBe("USD");
    expect(normalizeCurrencyCode("jpy")).toBe("JPY");
    expect(normalizeCurrencyCode("ZZZ")).toBeNull();
    expect(normalizeCurrencyCode("US")).toBeNull();
    expect(normalizeCurrencyCode("USDD")).toBeNull();
    expect(normalizeCurrencyCode("")).toBeNull();
    expect(normalizeCurrencyCode(undefined)).toBeNull();
    expect(isSupportedCurrency("eur")).toBe(true);
    expect(isSupportedCurrency("ZZZ")).toBe(false);
  });

  test("resolves event currency, then the platform default, then USD", () => {
    expect(resolveEventCurrency({ currency: "eur" }, "NGN")).toBe("EUR");
    expect(resolveEventCurrency({ currency: "ZZZ" }, "NGN")).toBe("NGN");
    expect(resolveEventCurrency({}, "NGN")).toBe("NGN");
    expect(resolveEventCurrency({}, "ZZZ")).toBe("USD");
    expect(resolveEventCurrency(null, null)).toBe("USD");
  });

  test("gives a readable name and falls back to the code", () => {
    expect(currencyName("USD")).toMatch(/dollar/i);
    expect(currencyName("!!")).toBe("!!");
  });
});

describe("formatCurrency minor units (AC-002)", () => {
  test("JPY renders without decimals", () => {
    const formatted = formatCurrency(1200, { currency: "JPY", locale: "en-US" });
    expect(formatted).toContain("1,200");
    expect(formatted).not.toMatch(/\./);
  });

  test("KWD keeps three decimal places", () => {
    const formatted = formatCurrency(12.345, { currency: "KWD", locale: "en-US" });
    expect(formatted).toContain("12.345");
  });

  test("an invalid code degrades to code plus amount, never blank", () => {
    const formatted = formatCurrency(12.5, { currency: "ZZZ", locale: "en-US" });
    expect(formatted).toContain("ZZZ");
    expect(formatted).toContain("12.5");
  });
});
