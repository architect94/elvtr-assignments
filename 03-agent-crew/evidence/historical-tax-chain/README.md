# Historical evidence: XAL-107 year-end tax chain (Oct 29–30, 2026)

Context only. This is an earlier run of the same EOG studio team in Paperclip, **not** the Assignment 3 demonstration and **not** produced by `crew/eog_crew.mjs`. It was routed by Paperclip's native handoff-and-assign behavior.

| Stage | Issue | Output |
|---|---|---|
| Studio Systems Architect implements | XAL-107 | Approved-file delta, commits, test logs, handoff |
| Build & Release Technician pre-checks | XAL-143 | Bounded PRE-CHECK PASS at `6d98902..284d504` |
| Independent Editor reviews | XAL-149 | ACCEPT, highest finding LOW |
| Chief of Staff integrates | XAL-107 / XAL-149 | Clean merge `ecd0e8c47eb77f27c80722b5d012105ae26da00f` |
| Studio Loop QA verifies | XAL-154 | Pinned suite receipts and report |

**Results, with their limits:** all 17 required suites passed. Across all 20 executed suites: 18 PASS, 1 FAIL (extra guidance test), 1 TIMEOUT (garage chapter, 300.437 s); the two nonpassing suites' counts are unknown, not zero. Five scoped suites at the merge: 1,536 checks, zero failures. Some worker runs ended `cancelled` on reassignment after their handoff. Broad regression PASS, device acceptance and release readiness were not claimed.

Files: `linked-tax-chain.json` (selected issue comments and run metadata), `tax-output/` (sanitized suite results and logs), `provenance.md`, `original-source-hashes.json`, `live-check.json`, and `historical_tax_chain.mmd` with renderings.
