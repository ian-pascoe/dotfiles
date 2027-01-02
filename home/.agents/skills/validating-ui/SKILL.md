---
name: validating-ui
description: Visually validate changed UI, fix defects, capture before/after screenshots and a demo. Use for UI changes.
---

Validate the UI a change touches: run each changed **surface** at the fixed point and head, inspect it with its available driver, run `impeccable`'s `audit` and `critique` in subagents where it applies, fix **UI findings** worth fixing, and capture final **evidence** — base and fixed-head screenshots plus a working **demo**. Decide under `escalating-to-user`; each skill holds except where overridden here.

Caller passes the **fixed point**, spec, and friction log (log every environment snag). Run alone, the fixed point is the default branch and the spec is the settled plan or PR `## Plan`.

## 1. Find the surfaces

A **surface** is one place a user sees (page, screen, window, terminal view, component) in a state rendering it (data, auth, theme, focus, size, open panel). Map every rendering file in the diff from the fixed point (markup, styles, tokens, assets, copy, native views, terminal layouts) to the surfaces and added states (empty, loading, error) showing it.

Done when every changed rendering file maps to a surface or to why it shows nowhere. With no surface, report no UI changed and stop.

## 2. Run the base and the head

Pick each surface's available **driver** from MCP tools, installed skills, or CLIs; load its skill or guide before its first command. Driver table, shipped sizes, demo capture, terminal fallback, missing prerequisites, evidence directory, and launch steps: [references/drivers.md](references/drivers.md).

Done when every surface runs at head (and base unless new), or is marked **unrendered** with the reason.

## 3. Audit and critique

For every surface using `impeccable`, run `audit` then `critique`, each in a **fresh subagent** so neither sees the other's findings (no subagents: run sequentially yourself and note it); note skipped surfaces. On fix re-runs touching only minor CSS/spacing tweaks, run targeted `audit` and skip `critique` (note the skip). For a non-CDP webview desktop app, first capture head screenshots at shipped sizes into the evidence directory so both review rendered pixels with source.

Brief each subagent with working directory, `impeccable` skill path, and command (`audit` or `critique`); each surface's source paths, live URL/CDP target (or head screenshots for non-CDP webviews), and shipped sizes; and **strict rules**: write no report files and ask nothing (`audit` skips Save the Report and Recommended Actions; `critique` skips Persist the Snapshot and Ask the User, ends with `Questions skipped: run by validating-ui`, and spawns its two assessments where possible, else read-only/delegated); return the full report with every finding's severity, location, and evidence; leave any single-window desktop app as found. Both read `PRODUCT.md`; if missing, note it and point at `setup-ian-pascoe-skills`.

Done when both reports are back for every covered surface, and every skip or failure is noted with its reason.

## 4. Inspect and triage

1. **Interactive walk**: at head, exercise every interaction and UI acceptance criterion the change touches; note new runtime errors, console errors, failed requests.
2. **Visual inspection**: capture base and head screenshots in identical state at every shipped size (reusing step-3 head shots), then **read and visually inspect every image directly**, head beside base: broken layout, overlap, overflow, clipped/truncated text, misaligned controls, contrast/theme/ANSI defects, corrupted borders/glyphs or wrapping, broken hierarchy, unintended diffs vs base. Record each defect as a UI finding with severity (`P0`–`P3`), surface/size, and screenshot path. Keep inspection bounded in a dedicated subagent (or concise per-surface batches) returning structured findings and paths, so the calling context doesn't accumulate dozens of images.
3. **Classify** every finding (impeccable, interactive walk, visual inspection) against base: **Introduced** — present at head, absent at base (all findings on new surfaces); **Baseline** — present at base too.

**Blocking findings**: failed UI acceptance criteria; introduced P0/P1; introduced render failures (console/runtime errors, failed requests, broken layout, overlap, overflow, clipped/garbled text or borders, unreadable contrast at shipped sizes). Everything else (introduced P2/P3, all baseline findings) is **advisory**. A finding is **worth fixing** when its fix stays within the change's spec and either blocks or is advisory and you agree. A blocker needing out-of-spec work (e.g. redesigning an untouched surface) stays open with that reason for the caller or user.

Done when every rendered surface is walked and visually inspected, and every finding is classified and marked worth fixing or not with the reason.

## 5. Fix

1. Where `impeccable` applies, read its craft floor before the first edit plus any suggested command playbook.
2. Fix every finding marked worth fixing.
3. Typecheck and run tests covering changed code, honoring targeted-check and machine-resources rules during fix iterations (touched test files, targeted typecheck, changed-file lint/format; full suites to CI where configured).
4. Commit only the paths your fixes touch.

Done when every worth-fixing finding is committed, or left with the failure reason (open if blocking, unfixed if advisory).

## 6. Capture final screenshots and a demo

Capture from the fixed head (restart the app if it doesn't hot-reload).

- **Screenshots**: recapture every head screenshot (`<surface>-<size>-head.png`) touched by step 5 and **re-inspect the updated images** to verify fixes; keep base and unaffected head screenshots; leave any still-present blocker open.
- **Demo**: record one short video (`<flow>-demo.mp4`, under 30s) per independent flow at fixed head (main flow, start to final result, main size) with the step-2 capture method; rehearse unrecorded first, pace for a human, hold final state. Inspect every rendered media artifact (frames, duration, dimensions, audio sync, sample rate) before handing back; any defect is an open blocker to fix, re-render, and re-verify.

Done when every rendered surface has verified base and fixed-head screenshots at shipped sizes, and each flow has a clean demo or an open blocker.

## 7. Hand back

Stop every app, driver session, and dedicated window (including `termctrl` or `tmux`) you started; remove the base worktree, keeping the evidence directory. Return the evidence directory, each surface's audit/critique scores (or skip reason), every UI finding (class, severity, blocking, outcome), unrendered surfaces and reasons, and a **`## UI` report** with base and head screenshots side by side as Markdown images and demos by local path. Full hand-back rules: [references/reporting.md](references/reporting.md).

Before posting on a PR or review report, host screenshots and demos via `code-host` (**Attach media**), per [references/reporting.md](references/reporting.md) for upload versus committed-file linking. Keep evidence off the change's branch.

Done when all started processes/sessions are stopped, the base worktree is removed, the full hand-back is delivered, and any posted screenshot and demo resolves on the host.
