import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const PUBLIC_BUILD_KEYS = [
  "NEXT_PUBLIC_CONVEX_URL",
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_UNSPLASH_ACCESS_KEY",
];

const env = {};
for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  if (line.trim().startsWith("#")) continue;
  const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
  if (!match) continue;
  let value = match[2].trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  env[match[1]] = value;
}

const args = ["build", "-t", "ivent-app:latest"];
for (const key of PUBLIC_BUILD_KEYS) {
  if (env[key]) args.push("--build-arg", `${key}=${env[key]}`);
}
args.push(...process.argv.slice(2), ".");

const result = spawnSync("docker", args, { stdio: "inherit" });
process.exit(result.status ?? 1);