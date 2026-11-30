// Runs the whole Vitest suite through the JSON reporter, then prints the
// Jest-style summary line that `sdrive test` parses.
//
// The SpecDrive evidence parser looks for "Tests: N failed, N passed, N total".
// Vitest's human reporters print "Tests  N passed (N)" with no colon, so evidence
// recorded straight from `npx vitest` has zero recognisable results - and a fully
// green run then reads as "no recognisable results" instead of a pass. This
// wrapper bridges that format gap for a feature that does not own a test
// directory yet; it does not add, skip, or reinterpret tests. The exit code is
// Vitest's own success flag.
//
// Usage: node .sdrive/reports/tests/run-suite-evidence.js [test-path]
//
// An optional path narrows the run to one feature while keeping the same
// reporter and summary shape; with no argument the whole suite runs.

const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const projectRoot = path.join(__dirname, "..", "..", "..");
const outputFile = path.join(__dirname, "raw", "suite-vitest.json");

fs.mkdirSync(path.dirname(outputFile), { recursive: true });

const selector = process.argv[2] ? ` ${process.argv[2]}` : "";
const command = `npx vitest run${selector} --reporter=json --outputFile="${outputFile}"`;
const run = spawnSync(command, {
  cwd: projectRoot,
  shell: true,
  stdio: "inherit",
});

if (run.status !== 0) {
  process.exit(typeof run.status === "number" ? run.status : 1);
}

let report;
try {
  report = JSON.parse(fs.readFileSync(outputFile, "utf8"));
} catch (error) {
  console.error(`Could not read Vitest JSON report at ${outputFile}: ${error.message}`);
  process.exit(1);
}

console.log(
  `Tests: ${report.numFailedTests} failed, ${report.numPassedTests} passed, ${report.numTotalTests} total`
);

// The evidence parser also harvests AC-### IDs from the captured output.
const acIds = new Set();
const testIds = new Set();

for (const suite of report.testResults || []) {
  for (const test of suite.assertionResults || []) {
    const fullName = String(test.fullName || "");
    for (const match of fullName.matchAll(/\bAC-\d{3}\b/g)) {
      acIds.add(match[0]);
    }
    for (const match of fullName.matchAll(/\bTEST-\d{3}\b/g)) {
      testIds.add(match[0]);
    }
  }
}

console.log(`ACs exercised: ${[...acIds].sort().join(" ")}`);
console.log(`Test IDs: ${[...testIds].sort().join(" ")}`);

process.exit(report.success ? 0 : 1);
