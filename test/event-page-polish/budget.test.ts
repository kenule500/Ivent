import { describe, expect, test } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * AC-012: the declared performance budget.
 *
 * This is a consistency guard, not a runtime measurement: it proves the budget
 * the specification names is still declared where the gate reads it, and that the
 * Lighthouse config asserts the same thresholds. A silent budget change, or a
 * config that drops a threshold, fails here instead of being forgotten.
 *
 * The runtime measurement (mobile Lighthouse, LCP, CLS) needs a production build
 * and a browser, so it belongs to `/sdrive:performance` and is recorded in a
 * performance report rather than asserted in jsdom.
 */

const root = process.cwd();
const budgetPath = path.join(root, ".lighthouserc.json");

function specJson(): {
  userStories: Array<{ acceptanceCriteria: Array<{ id: string; text: string }> }>;
  nonFunctionalRequirements: Array<{ id: string; text: string }>;
} {
  return JSON.parse(
    fs.readFileSync(
      path.join(
        root,
        ".sdrive",
        "governance",
        "event-page-polish",
        "v1",
        "spec.json"
      ),
      "utf8"
    )
  );
}

describe("AC-012: declared performance budget", () => {
  test("AC-012: the Lighthouse budget asserts the performance thresholds", () => {
    const config = JSON.parse(fs.readFileSync(budgetPath, "utf8"));
    const assertions = config.ci.assert.assertions;

    expect(assertions["categories:performance"][1].minScore).toBe(0.95);
    expect(assertions["largest-contentful-paint"][1].maxNumericValue).toBe(2500);
    expect(assertions["cumulative-layout-shift"][1].maxNumericValue).toBe(0.1);
  });

  test("AC-012: the specification records the JavaScript and Lighthouse budgets", () => {
    const spec = specJson();
    const ac = spec.userStories
      .flatMap((story) => story.acceptanceCriteria)
      .find((criterion) => criterion.id === "AC-012");

    expect(ac, "AC-012 must exist").toBeTruthy();
    expect(ac!.text).toContain("180");
    expect(ac!.text).toContain("95+");
    expect(ac!.text).toContain("2.5");
    expect(ac!.text).toContain("0.1");
  });

  test("AC-012: NFR-008 still forbids adding client JavaScript and records the image budget", () => {
    const nfr = specJson().nonFunctionalRequirements.find((item) => item.id === "NFR-008");

    expect(nfr, "NFR-008 must exist").toBeTruthy();
    expect(nfr!.text).toContain("no client JavaScript");
    expect(nfr!.text).toContain("500 ms");
    expect(nfr!.text).toContain("300 KB");
  });
});