# Changelog

## 4.5.1 — 2026-11-29

### Fixed
- 1.3.2: a same-line `float:right` (a logo on the right, the title on the left) is recorded as info, not a failure. A vertical reorder, a numbered sequence, or a cause other than `float:right` is still a failure. An inversion with no reorder CSS no longer promotes that float into a failure.
- 3.2.1: whether focus scrolled the page is judged from where the control was before the scroll. Scroll-into-view, and an in-view scroll smaller than half the viewport, is not a change of context.
- 2.5.3: clipped, 1px, and off-screen text is left out of the visible label, so it is not compared to the accessible name.
- 1.1.1: an image with `role="none"` or `role="presentation"` is not reported as a missing text alternative.
- 2.1.2: focus returning to the document body, or repeating the only tab stop, is not a keyboard trap. A short cycle that never reaches the other tabbable controls is.
- 2.4.1: a heading above a block of links does not bypass that block. The check fails when a link cluster before the primary content has no skip target after it and no heading after it.
- 2.4.2: pages that share a title once bracketed notes are removed fail when none of the title's topic words appear in that page's headings. A greeting title (`Welcome` / `Hello`) whose topic word is absent from the headings fails on a single page the same way.
- 2.4.6: a heading that is off-screen, and whose words do not appear in the visible text, is flagged. Structural names such as "navigation" are left alone.
- 2.4.7: a focus indicator is a computed outline, shadow, border, or background change, or a substantial pixel change. `outline: none` with no other cue fails. A few antialiased pixels do not count.
- The offline fixture server sends `.css` and `.js` with their own media types. Stylesheets served as HTML were ignored, so the ACT focus-visible failure never occurred in the browser.

### Measured
- Live W3C BAD, same method as 4.5.0 (default tools, widths 390 and 1440, no manual pass): home scripts-only and final report **18/18** (was 16/18; 2.4.1 and 2.4.2 now hit). Axe-only 8/18 (was 7/18). The fixed home page has 2 failure groups, both WCAG 2.2 (2.5.8, 1.4.10). The 4.5.0 false-positive candidates 1.3.2 and 3.2.1 are gone. Four pages: **68/73** (was 60/73). News 17/18 (miss 1.4.3), tickets 16/18 (miss 1.4.1, 2.4.6), survey 17/19 (miss 1.4.1, 1.4.3). No before-page hit from 4.5.0 was lost. Details: `bench/bad-4.5.1.json`.
- Offline corpus, 70 cases: dev 19/19 with 0/10 false-positive pages; held-out 24/24 with 0/18 false-positive pages (was 16/19 and 3/17 on the smaller 4.5.0 corpus). The previous held-out misses (2.4.7 `oj04fd`, 2.1.2 `80af7b`, 2.4.6 `b49b2e`) and the three passed-case false positives now score clean. `bench/baseline.json`.

## 4.5.0 — 2026-11-28

### Added
- Offline benchmark (`npm run bench`) scores recall and false positives per success criterion, with a dev / held-out split. CI fails if recall drops more than 2 points or the false-positive rate rises more than 1 point against `bench/baseline.json`. The held-out set includes 32 unmodified ACT Rules test cases (retrieved 2026-11-28; see `bench/act-provenance.json`). On that expanded corpus, dev recall is 13/13 with no false-positive pages, and held-out recall is 16/19 with false positives on 3 of 17 passing pages. `bench/before-v4.4.1.json` is the v4.4.1 score on the original planted pages only (11/16, no false-positive pages).
- Live W3C BAD re-measure (28 Nov 2026, no manual pass): home scripts-only and final report 16/18 (misses 2.4.1 and 2.4.2), versus the 11-15 baselines of 8/18 scripts and 13/18 final report. The after home page has 4 failure groups: 2.5.8 and 1.4.10 (WCAG 2.2, not in the 2012 key) plus 1.3.2 and 3.2.1 false-positive candidates. News, tickets, and survey together with home are 60/73. Details: `bench/bad-4.5.0.json`.
- Resumable runs: `run-state.json`, `--resume`, `--chunk`, a heartbeat, per-chunk result files, and a browser restart after `ECONNREFUSED`. Reports say how many units finished.
- Settle loading: `domcontentloaded`, a short network-quiet cap, a DOM-mutation quiet window, and one retry with `load`. Per-engine navigation budgets (Chromium 45s, Firefox 60s, WebKit 45s) unless `--timeout` is set. Direct `node <tool>.mjs` calls keep the previous networkidle path.
- `keyboard-journey`: Tab, Shift+Tab, Enter, Space, Esc and arrows; a per-stop focus and scroll log; pixel focus-visible (2.4.7) and focus-not-obscured (2.4.11); trap probe (2.1.2); resize while a control is focused. Submit controls are never activated.
- `ax-tree`: Chromium `Accessibility.getFullAXTree` (not a screen reader), including visible label vs accessible name (2.5.3). Form output uses this tree instead of `ariaSnapshot`.
- `contrast-pixels`: text contrast from rendered pixels (gradients and photos) and non-text contrast (1.4.11).
- Single-page title and "no headings" cues (2.4.2, 2.4.6), and an explicit F55 `onfocus` blur flag (3.2.1). Samples under 3 pages record 2.4.2 / 3.2.3 / 3.2.4 / 3.2.6 as not tested.
- Evidence record (`record/test-log.jsonl`, `scope.json`, `statement-draft.md`, `manifest.sha256`).
- Findings schema **1.2.0** (additive): confidence `verified`, optional `litigationPriority`. Reports add a "Most-cited barriers" section. `docs/coverage.md` lists scripted checks per SC.
- Dependabot (npm and GitHub Actions), a banned-phrase lint, and a report-only `npm audit` in CI.

### Changed
- `SECURITY.md` supported-version line no longer pins 4.2.x.

## 4.4.1 — 2026-11-16

### Fixed
- The executive summary counted the same page several times when tools reported it with and without a trailing slash or with a `:`/`:<line>` suffix (for example "across 15 pages" for a 6-page sample). Pages are now counted once.
- PDF cover: "Generated by" is now "Tested with" (the version that ran the checks).

## 4.4.0 — 2026-11-16

### Added
- **PDF report** (`--format pdf`, now in the default `json,md,html,pdf`; `ada-audit report <dir> --format pdf` rebuilds it from an existing run). Headless Chromium renders the HTML report in print mode with `page.pdf`: a cover (site, date, standard, scope, result, methods, limits and disclaimer), the plain-language summary with screenshots of the top 3 barriers, the fix plan, the findings table (header row repeats), one card per finding with fix steps, effort and how to verify, then not-tested items, the manual checklist and the evaluation statement. Page numbers in the footer.
- `--paper a4|letter` (config `paper`, default `a4`).
- Accessible as far as Chromium allows: tagged PDF (structure tree from the HTML, `/Lang (en)`, title, headings, tables, figures with alt text) plus bookmarks from the headings. Rendering is local and read-only: JavaScript off, service workers blocked, every non-`file:` request aborted.
- API: `writeAllReports()` (async, all formats) and `writePdf()`; `writeReports()` stays synchronous and rejects `pdf`. Types updated.
- `docs/sample-report/report.pdf` (fictional checkout fixture); `test/e2e/pdf.test.mjs` (tagging, language, title, outline, A4/Letter, alt text, no temp files, axe-clean print HTML) and unit tests for the print HTML and `--paper`.

### Changed
- `ada-audit sr` keeps `json,md,html` by default; add `pdf` with `--format`.

## 4.3.0 — 2026-11-16

### Added
- `ada-audit sr --url <url> [--journey file]`: drives **real NVDA (Windows) or VoiceOver (macOS)** with Guidepup 0.40 through a journey (headings, landmarks, form fields, buttons, links, graphics, Tab), records every spoken phrase to `real-sr/<sr>-<browser>-<page>.json|txt`, and maps problems into findings with method `real-screen-reader`, separate from the simulated `sr-transcript`. Options: `--sr`, `--browser`, `--max`, `--pass-timeout`, `--page-timeout`, `--dry-run`, `--format`. Read-only: nothing is activated or submitted and non-GET requests are aborted, so error announcements are reported as not tested.
- `.github/workflows/screen-readers.yml` (*Real screen readers*): NVDA + Chromium on windows-2025 and VoiceOver + WebKit on macos-15, then merges both with the Linux suite, validates, and scores against the W3C BAD answer key in the job summary.
- New rule family `real-sr` (no heading, empty heading, no main, no bypass, unlabeled field, unnamed button/link, file-name alt or link text, vague link, duplicate link names to different targets, missing alt, focus removed, focus changes context, repeat).
- `bench/bad-home-answer-key.json`, `bench/bad-journey.json` and `scripts/bench-bad.mjs` (per-method recall and after-page false-positive candidates).
- `docs/real-screen-reader.md`; report section "5a. Real screen-reader runs"; API exports `parsePhrase`, `analyzeTranscript`, `realScreenReaderRuns`.

### Changed
- Findings schema **1.1.0** (additive): `methods[]` per finding, `method` per evidence item, top-level `realScreenReader[]`, `run.versions.guidepup` / `realScreenReaders`.
- Reports no longer say "no real screen reader was used" when real-SR transcripts are merged; the manual checklist then asks for a human listening check instead of a first screen-reader pass.

### Benchmark
W3C BAD before/home (18 A/AA failures): real NVDA 8/18, real VoiceOver 5/18, simulated SR 3/18, axe 7/18, suite 16/18 with or without real SR; real SR raised nothing on the after page. Run: https://github.com/eedgarivann/ada-audit-scripts/actions/runs/43809005716

## 4.2.1 — 2026-11-15

### Added
- The sample report (`npm run sample-report`) now comes from a live, read-only run against the local fictional checkout fixture. It includes screenshots: element crops of focused controls, viewport and journey captures, copied into `docs/sample-report/screenshots/`.
- Each finding card in Markdown and HTML now shows its most specific screenshot (element crop first, narrowest width first), with alt text and a caption.
- Tab-walk findings now link the crop of the stop that was flagged.
- `docs/platform-hints.md` lists the official vendor sources for the WordPress, Shopify, Webflow, Framer, Squarespace, Wix and React hints, checked 2026-11-15. Report cards link to it.
- npm-ready package: explicit `files`, `bin`, `prepublishOnly` (check + tests) and `publishConfig`. It is not published to the registry; install with `npx github:eedgarivann/ada-audit-scripts#v4.2.1`.

### Changed
- Platform hints were corrected against vendor docs:
  - Shopify, Webflow, Framer and Squarespace alt-text paths.
  - Framer site language.
  - Squarespace focus outline (built in).
  - Wix focus and skip link (Accessibility Wizard).
  - WordPress core skip link in block themes.
  - React page title.
- Lint is now clean (0 warnings, 0 errors) and CI fails on any warning (`--max-warnings 0`). Unused variables were removed from journeys; no behaviour change.

## 4.2.0 — 2026-11-15

### Added
- Unified `ada-audit` CLI: run, report, validate, tools, rules; JSON config, named critical user journeys, platform hints, severity CI gate and documented exit codes.
- Versioned findings schema v1 (JSON Schema 2020-12) and ESM API with TypeScript declarations. Adapters preserve the v4 raw output, normalize rule codes and axe JSON, deduplicate across tools/pages and assign deterministic fingerprints.
- Explicit severity, confidence, A/AA vs AAA/best-practice/advisory kinds, impact, evidence, WCAG references, fix priority, effort, numbered resolution, before/after code, platform hints and verification for every finding.
- Executive/fix-plan Markdown and accessible, script-free HTML reports, SARIF 2.1.0 and CSV.
- Shared Chromium browser server, bounded job pool, per-URL sharding, navigation retry/backoff, job timeouts/retry and per-job timing/logs.
- Unit and end-to-end suites (original 32 fixture checks preserved), fictional bad/fixed checkout fixtures, reproducible sample report, CI on Node 20/22/24, lint/format configuration, architecture/config/schema/report guides, contributor and security policies.

### Changed
- Sources moved to `src/core`, `src/tools`, `src/findings`, `src/report`, `src/cli`; all root script names remain compatibility wrappers with the same flags and raw output formats.
- Tab walk stops when it completes a circuit even after the page scrolls (viewport rect no longer makes it walk 60 repeated stops).
- Reports cross-check possible traps against completed Tab walks, avoid counting forms summaries twice and normalize `input#id` / `#id` to one location.
- WCAG A/AA failures, AAA and non-failures stay separate. Simulated SR/persona methods and not-tested/manual checks are explicitly labeled; no compliance claim.

### Performance
Offline fixture suite (same 32 assertions, same 8-vCPU machine): v4.1.0 serial 451 s → v4.2.0 concurrency 4, one browser 116 s (3.9× faster). The full E2E suite, including CLI/report checks, took 156 s. These are local measurements, not a guarantee on live sites.

## 4.1.0 — 2026-11-15

Previous release: reading-order/bypass and context-change candidate precision fixes, scripted persona journeys and read-only fixture coverage. See the [tag](https://github.com/eedgarivann/ada-audit-scripts/tree/v4.1.0) for the prior source and README.
