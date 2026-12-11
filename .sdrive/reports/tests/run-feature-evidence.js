// Runs a feature's Vitest suite through the JSON reporter, then prints the
// Jest-style summary line that `sdrive test` can parse.
//
// The SpecDrive evidence parser looks for "Tests: N failed, N passed, N total".
// Vitest's human reporters print "Tests  N passed (N)" with no colon, so evidence
// recorded straight from `npx vitest` has zero recognisable results. This wrapper
// exists only to bridge that format gap; it does not add, skip, or reinterpret
// tests. The exit code is Vitest's own success flag.
//
// Usage: node .sdrive/reports/tests/run-feature-evidence.js <feature>

const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const feature = process.argv[2] || "admin-dashboard-update";
const projectRoot = path.join(__dirname, "..", "..", "..");
const testDir = path.join("test", feature);
const outputFile = path.join(__dirname, "raw", `${feature}-vitest.json`);

fs.mkdirSync(path.dirname(outputFile), { recursive: true });

// Vitest resolves a positional filter by matching the file path, which fails for
// long, multi-hyphen feature slugs. Enumerate the feature's own test files with
// fs instead and pass them explicitly, so the run can never pick up tests from
// another folder.
const files = fs
  .readdirSync(path.join(projectRoot, testDir), { withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.test\.(ts|tsx)$/.test(entry.name))
  .map((entry) => JSON.stringify(path.posix.join(testDir.split(path.sep).join("/"), entry.name)));

if (files.length === 0) {
  console.error(`No test files found in ${testDir}.`);
  process.exit(1);
}

const command = `npx vitest run ${files.join(" ")} --reporter=json --outputFile="${outputFile}"`;
const run = spawnSync(command, {
  cwd: projectRoot,
  shell: true,
  stdio: "inherit",
  env: { ...process.env, FORCE_COLOR: "0" },
});

let report;
try {
  report = JSON.parse(fs.readFileSync(outputFile, "utf8"));
} catch (error) {
  console.error(`Could not read Vitest JSON report at ${outputFile}: ${error.message}`);
  process.exit(typeof run.status === "number" ? run.status || 1 : 1);
}

if (report.numTotalTests === 0) {
  console.error(`Vitest matched no tests for ${testDir} (status ${run.status}).`);
  process.exit(typeof run.status === "number" ? run.status || 1 : 1);
}


// Vitest's JSON reporter emits `numPassedTests`/`numFailedTests`; the Jest-style
// keys (`numPassedTestSuites` and friends) only count files, so prefer the former
// and fall back to counting assertion results when they are absent.
const total = report.numTotalTests ?? 0;
const passed = report.numPassedTests ?? 0;
let failed = report.numFailedTests ?? 0;
if (report.numTotalTests === undefined) {
  for (const suite of report.testResults || []) {
    for (const test of suite.assertionResults || []) {
      if (test.status === "failed") failed += 1;
    }
  }
}

console.log(`Tests: ${failed} failed, ${passed} passed, ${total} total`);

// The evidence parser also harvests AC-### and TEST-### IDs from the captured
// output. Printing them lets review.json prove WHICH criteria the run exercised,
// not merely how many assertions passed. Derived from the reporter's own titles;
// nothing is inferred or invented.
const acIds = new Set();
const testIds = new Set();

for (const suite of report.testResults || []) {
  for (const test of suite.assertionResults || []) {
    const title = String(test.fullName || "");
    for (const match of title.matchAll(/\bAC-\d{3}\b/g)) {
      acIds.add(match[0]);
    }
    for (const match of title.matchAll(/\bTEST-\d{3}\b/g)) {
      testIds.add(match[0]);
    }
  }
}

console.log(`ACs exercised: ${[...acIds].sort().join(" ")}`);
console.log(`Test IDs exercised: ${[...testIds].sort().join(" ")}`);

process.exit(report.success ? 0 : 1);
