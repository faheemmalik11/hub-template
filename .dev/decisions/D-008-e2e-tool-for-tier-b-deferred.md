# D-008, 2026-12-17, which e2e/browser-automation tool to adopt for Tier B is deferred

Decision: not decided yet. Adopting a browser-automation tool (Playwright is the obvious first
candidate to evaluate for this TanStack Start SPA/SSR app, but that is not a final choice) stays
open until Tier B of the local permission/practice-mode test harness is actually promoted from a
manual checklist to an automated one.
Why: a repo-wide survey confirmed there is no e2e/browser-automation tool anywhere in this
codebase today (no Playwright, no Cypress, nothing). Introducing one is its own decision — a new
dependency, a new CI surface, ongoing maintenance — and making it silently as a side effect of
`.dev/plans/features/local-permission-test-harness.md` would exceed that plan's scope. Tier B
ships instead as a documented manual checklist,
`.dev/plans/features/local-permission-test-harness-tier-b-checklist.md`.
Trigger: revisit this the moment that checklist is actually promoted to automation — pick the
tool then, informed by whatever the codebase and its test conventions look like at that point, not
pre-committed now.
Source: `.dev/plans/features/local-permission-test-harness.md`, section 5.
