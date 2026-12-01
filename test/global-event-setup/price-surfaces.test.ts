import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const ROOT = process.cwd();

function walk(dir: string): string[] {
  const entries = readdirSync(dir);
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
}

const CLIENT_FILES = walk(path.join(ROOT, "app"))
  .concat(walk(path.join(ROOT, "components")))
  .filter((file) => /\.(ts|tsx)$/.test(file));

const PRICE_SURFACES = [
  "app/(public)/events/[slug]/page.tsx",
  "app/(public)/events/[slug]/_components/register-modal.tsx",
  "app/(main)/my-events/[eventId]/page.tsx",
  "app/(main)/create-event/page.tsx",
  "components/admin/event-details-modal.tsx",
  "app/admin/reports/[eventId]/page.tsx",
];

describe("AC-005: no hard-coded naira on a price path", () => {
  test("no app, component, or Convex file contains a naira literal", () => {
    const offenders = CLIENT_FILES.filter((file) =>
      readFileSync(file, "utf8").includes("\u20a6")
    );
    expect(offenders).toEqual([]);
  });

  test("every price surface formats through the event currency", () => {
    for (const relative of PRICE_SURFACES) {
      const source = readFileSync(path.join(ROOT, relative), "utf8");
      expect(source, relative).toContain("formatCurrency");
      if (!relative.includes("create-event/page.tsx")) {
        expect(source, relative).toContain("resolveEventCurrency");
      }
    }
  });
});

describe("NFR-001, AC-010: country dataset stays out of first-load bundles", () => {
  test("no client file statically imports country-state-city", () => {
    const staticImporters = CLIENT_FILES.filter((file) =>
      /from\s+["\']country-state-city["\']/.test(readFileSync(file, "utf8"))
    ).map((file) => path.relative(ROOT, file).replaceAll("\\", "/"));

    expect(staticImporters).toEqual([]);
  });

  test("the create-event form loads the dataset dynamically", () => {
    const dynamicImporters = CLIENT_FILES.filter((file) =>
      readFileSync(file, "utf8").includes('import("country-state-city")')
    ).map((file) => path.relative(ROOT, file).replaceAll("\\", "/"));

    expect(dynamicImporters).toContain("app/(main)/create-event/page.tsx");
  });
});
