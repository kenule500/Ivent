# Security Audit: Custom Registration Questions (v1)

## 1. Executive Summary

- **Date:** 2026-12-09
- **Auditor:** AI Security Agent
- **Feature:** `custom-registration-questions` v1 (BP-007)
- **Feature Version:** v1
- **Branch:** `feature/custom-registration-questions`
- **Tested tree:** the security commit on this branch, applied on top of `eb2cfd7`
- **Overall Risk Level:** **Medium** (production dependencies clean; one medium rate-limit control remains)
- **Total Vulnerabilities Found:** 2 remediated production dependency entries; 1 open application finding
- **Production dependencies:** 0 advisories (`npm audit --omit=dev` exit 0).
- **High-severity production advisories:** 0, down from 2 (`ws` and its `convex` entry).
- **Moderate production advisories:** 0, down from 1 (`next`).
- **Tests:** 52/52 feature tests and 407/407 full-suite tests pass on the upgraded tree.

The T6.4 dependency blocker is cleared by upgrading `convex` to 1.51.2 (which resolves `ws` 8.23.1)
and `next` to 16.5.1. The CON-514 rate-limit gap (NFR-003) is a separate medium finding and is not
changed by this dependency-only patch. No secret was found.

## 2. Threat Model Summary

- **Key assets:** attendee identity and registration answers, organizer event data, admin audit trail.
- **Trust boundaries:** browser to Next.js; browser to Convex authenticated mutations; organizer to
  attendee data guarded by `requireAdmin` and event-ownership checks.
- **Changed surface:** dependency code only. No route, mutation, query, schema, permission, or
  environment variable was added or changed.
- **Relevant attack path:** a malicious WebSocket peer could exhaust memory through unbounded
  automatic pong buffering in `ws`; the upgrade removes that path from production.

## 3. Remediated Vulnerabilities

| ID | Package | Advisory | CVSS | Before | After | Status |
|---|---|---|---|---|---|---|
| SEC-001 | `ws` via `convex` | GHSA-37g9-w4hg-h9qr / CVE-2026-140009: memory exhaustion through unbounded automatic pong responses | 7.5 High (CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H) | `convex` 1.47.0 with `ws` 8.21.0 | `convex` 1.51.2 with `ws` 8.23.1 | Fixed |
| SEC-002 | `next` | Multiple moderate Next.js advisories fixed in 16.4.5/16.5.0, including GHSA-vvgp-ww4w-46vf, GHSA-rhh4-g77r-r9qj, and GHSA-pc58-hwjq-p385 | Moderate (CVSS v4 vectors: `AV:N/AC:L/AT:P/PR:N/UI:N/VC:N/VI:L/VA:L/SC:N/SI:N/SA:N`; related vectors use `AC:H` and `VC:L/VI:L`) | 16.4.3 | 16.5.1 | Fixed |
| SEC-003 | `convex` | The high entry was the dependent `ws` path, not a separate Convex advisory | Same as SEC-001 | 1.47.0 | 1.51.2 | Fixed by SEC-001 |

Both upgrades stay within the existing major versions and satisfy the project ranges in
`package.json`. `node_modules/ws` now resolves to 8.23.1; the lockfile no longer contains a
production `ws` version below 8.23.0.

## 4. Security Baseline (CON-51x)

| Control | Status | Evidence |
|---|---|---|
| CON-511 Authentication | PASS | `secureQuery`/`secureMutation` resolve the Clerk JWT identity; this patch changes no handler. |
| CON-512 Authorization | PASS | `edit_event`, `view_registrations`, and `export_csv` capability checks remain server-side; no projection widened. |
| CON-513 Security headers | NOT APPLICABLE | Helmet is Express-only; this patch changes no `next.config.ts` header. |
| CON-514 Rate limiting | FAIL | `registerForEvent` is still 10 submissions per 60 minutes, while NFR-003 requires 10 per minute. This is the existing medium finding and needs `/sdrive:apply`. |
| CON-515 Input validation | PASS | Convex validators and the shared domain rules are unchanged; TEST-051 still covers tab, DEL, NEL, and C1 controls. |
| CON-516 Injection | NOT APPLICABLE | No query construction or data-access pattern changed. |
| CON-517 XSS | PASS | No `dangerouslySetInnerHTML` or raw HTML sink introduced; question text is rendered as React text. |
| CON-518 CSRF | NOT APPLICABLE | State changes remain authenticated Convex mutations, not cookie-driven form posts. |
| CON-519 Secrets | PASS | No `.env*` file or credential was read or changed; the dependency diff contains no secret pattern. |
| CON-520 HTTPS / HSTS | PASS (inherited) | Deployment-layer transport configuration is unchanged; this patch adds no HTTP listener. |

## 5. Verification Performed

- [x] `npm audit --omit=dev` -> **0 vulnerabilities**, exit 0.
- [x] Feature suite -> **52/52 passed** (7 files).
- [x] Full suite -> **407/407 passed** (87 files), including the two tests that timed out under
      the previous parallel run.
- [x] `npx tsc --noEmit` -> exit 0.
- [x] `npm run lint` -> exit 0, 0 errors, 29 pre-existing warnings.
- [x] `next build` compiled and typechecked, then stopped at static prerender because
      `NEXT_PUBLIC_CONVEX_URL` is absent in this environment. The failure is a missing local
      environment value, not a dependency error; no build artifact was committed.
- [x] Secret-pattern scan over the dependency diff (`AKIA`, GitHub tokens, private keys, Stripe
      live keys, Slack tokens) -> 0 hits.
- [x] Reviewed the `package.json` diff: only the `convex` and `next` ranges changed.

**Limitations:** no `gitleaks`/`trufflehog` binary is installed, so the secret scan is a pattern
scan. No DAST was run because no deployment is reachable from this environment. CI was not run:
there is no `.github/workflows` configuration in the repository and `gh` is unavailable.

## 6. Residual Risk

### S-1 - Development-only advisories remain (Low)

`npm audit` over the full tree still reports 19 entries (3 critical, 6 high, 10 moderate), all in
devDependencies. The criticals are `vitest`/`@vitest/mocker`, `tinypool`, and `cross-spawn`; the
highs include `@lhci/cli`, `basic-ftp`, `get-uri`, `minimatch`, `pac-proxy-agent`, and
`proxy-agent`. They are not loaded by the production server or shipped to the browser. Fixing
them requires a coordinated Vitest 4/Lighthouse tooling upgrade and is outside T6.4.

### S-2 - Registration rate window (Medium, open)

`convex/rateLimiter.ts` still limits `registerForEvent` to 10 submissions per 60 minutes instead
of 10 per minute. This is a functional and anti-abuse discrepancy, not a dependency issue. It is
recorded for `/sdrive:apply custom-registration-questions` with an over-limit test.

## 7. Conclusion

The high and moderate production dependency advisories that blocked the review are remediated.
T6.4 is satisfied by a clean `npm audit --omit=dev`, and the full functional suite is green on the
upgraded tree. The patch is committed locally on this branch; the review should still fail until
the NFR-003 rate-limit defect is fixed. Pushing is blocked by missing GitHub credentials.
