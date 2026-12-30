---
name: validating-ui
description: Visually validate changed web, desktop, or terminal UI, fix defects, and capture before/after screenshots and a demo. Use when UI changes or another skill names it.
---

Validate the UI a change touches: run each changed **surface** at the fixed point and at its head, inspect it with the surface's available driver, run `impeccable`'s `audit` and `critique` in subagents where `impeccable` applies, fix **UI findings** worth fixing, and capture final **evidence** — base and fixed-head screenshots plus a working **demo**. Decide under `escalating-to-user`; each skill holds except where overridden here.

The caller passes the **fixed point**, spec, and friction log (log every environment snag encountered). Run alone, the fixed point is the default branch and the spec is the settled plan or PR `## Plan`.

## 1. Find the surfaces

A **surface** is one place a user sees (page, screen, window, terminal view, or component) in a state that renders it (data, auth, theme, focus, size, open panel). Map every rendering file in the diff from the fixed point (markup, styles, tokens, assets, copy, native views, terminal layouts) to the surfaces and added states (empty, loading, error) that show it.

Done when every changed rendering file maps to a surface or to why it shows nowhere. With no surface, report no UI changed and stop.

## 2. Run the base and the head

Pick the available **driver** for each surface from this environment's MCP tools, installed skills, or CLIs, and load its skill or guide before its first command:

| Surface                                                            | Driver                                                                  | Step 3 (`impeccable`)                                                 | Default shipped sizes                                     | Demo capture                                                                                      |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Web page or Electron app                                           | Available browser driver (MCP or CLI)                                   | Live URL or CDP                                                       | `1440×900` and `390×844` (web); default window (Electron) | Driver's recorder (`.mp4`), or `ffmpeg` window capture                                            |
| Desktop app (native toolkit, or webview without CDP such as Tauri) | Available desktop driver (MCP or CLI)                                   | Webview without CDP: source + head screenshots; non-web toolkit: skip | Default window (plus touched resized/compact states)      | Driver's recorder, `ffmpeg` OS window grabber, or 1 fps screenshot slideshow (note slideshow)     |
| Terminal app (TUI, REPL, CLI, or OpenTUI)                          | Terminal PTY driver (e.g., `terminal-control`); desktop driver fallback | Skip                                                                  | `120×40` and `80×24` cols×rows                            | Driver's recorder → `.mp4` (remove raw recording after export); desktop fallback uses desktop row |
| Native mobile app                                                  | None                                                                    | Source (native path)                                                  | —                                                         | —                                                                                                 |

**Terminal desktop fallback** (no PTY driver, or validating a specific GUI terminal): launch each instance in its own titled GUI terminal window so the desktop driver targets it without touching the user's terminal. Where `tmux` exists, drive input/reads headlessly via a dedicated session while the desktop driver sizes and screenshots the window.

**Evidence directory:** write outside the repo in a branch-named directory under system temp as `<surface>-<size>-<base|head>.png` and `<flow>-demo.mp4` so nothing enters commits.

**Missing prerequisites** skip only the dependent step (report what is missing and log it):

- no `impeccable` → skip step 3 (still inspect visually in step 4);
- no driver for a surface, or missing OS Accessibility / Screen Recording permission → mark that surface **unrendered**;
- no recorder and no `ffmpeg` → skip demos.

**Launch head and base:**

1. Start head in the current checkout and base in a temporary worktree at the merge base with the fixed point (skip base for new surfaces).
2. Use the repo's start command in the background (or an isolated driver session/window), tee logs to a file, pick a free port, seed identical state in both, and note how to stop each process.
3. Any unrunnable surface is **unrendered**: `impeccable` reviews from source where applicable, base uses committed screenshot fixtures if present, and you log the reason.

Done when every surface runs at head (and base unless new), or is marked unrendered with the reason.

## 3. Audit and critique

For every surface using `impeccable`, run `audit` then `critique`, each in a **fresh subagent** so neither sees the other's findings (without subagents, run sequentially yourself and note it). Note every skipped surface.

On fix re-runs touching only minor CSS or spacing tweaks, run a targeted `audit` and skip `critique` (note the skip).

For a webview desktop app without CDP, capture head screenshots at shipped sizes into the evidence directory first so both review rendered pixels alongside source.

Brief each subagent with:

- Working directory, `impeccable` skill path, and command (`audit` or `critique`).
- Each surface's source paths, live URL/CDP target (or head screenshot paths for non-CDP webviews), and shipped sizes.
- **Strict rules**:
  - Write no report files and ask nothing: `audit` skips Save the Report and Recommended Actions; `critique` skips Persist the Snapshot and Ask the User, ends with `Questions skipped: run by validating-ui`, and spawns its two assessments where possible (falling back to read-only/delegated if not).
  - Return the full report with every finding's severity, location, and evidence.
  - Leave any single-window desktop app as you found it.

Both read `PRODUCT.md`; if missing, note it and point at `setup-ian-pascoe-skills`.

Done when both reports are back for every covered surface, and every skip or failure is noted with its reason.

## 4. Inspect and triage

1. **Interactive walk**: At head, exercise every interaction and UI acceptance criterion the change touches, noting new runtime errors, console errors, and failed requests.
2. **Visual inspection**: Capture base and head screenshots in identical state at every shipped size (reusing step-3 head screenshots), then **read and visually inspect every image directly**, comparing head beside base:
   - Check for broken layout, overlap, overflow, clipped/truncated text, misaligned controls, contrast/theme/ANSI defects, corrupted borders/glyphs or wrapping, broken visual hierarchy, and unintended diffs vs base.
   - Record every defect as a UI finding with severity (`P0`–`P3`), surface/size, and screenshot path.
   - Keep screenshot inspection bounded in a dedicated subagent (or concise per-surface batches) returning structured findings and screenshot paths, so the calling context does not accumulate dozens of full images.
3. **Classify every finding** (from `impeccable`, interactive walk, and visual inspection) against base:
   - **Introduced**: present at head, absent at base (all findings on new surfaces are introduced).
   - **Baseline**: present at base too.

**Blocking findings:** failed UI acceptance criteria; introduced P0/P1; introduced render failures (console/runtime errors, failed requests, broken layout, overlap, overflow, clipped/garbled text or borders, unreadable contrast at shipped sizes).

Everything else (introduced P2/P3, all baseline findings) is **advisory**. A finding is **worth fixing** when its fix stays within the change's spec and either it blocks or it is advisory and you agree. A blocker requiring out-of-spec work (such as redesigning an untouched surface) stays open with that reason for the caller or user.

Done when every rendered surface is walked and visually inspected, and every finding is classified and marked worth fixing or not with the reason.

## 5. Fix

1. Where `impeccable` applies, read its craft floor before the first edit plus any suggested command playbook.
2. Fix every finding marked worth fixing.
3. Typecheck and run tests covering the changed code, honoring the environment's targeted-check and machine-resources rules during fix iterations (running touched test files, targeted typecheck, and changed-file lint/format, and leaving full suites to CI where configured).
4. Commit only the paths your fixes touch.

Done when every worth-fixing finding is committed, or left with the failure reason (open if blocking, unfixed if advisory).

## 6. Capture final screenshots and a demo

Capture from the fixed head (restarting the app if it doesn't hot-reload).

- **Screenshots**: Recapture every head screenshot (`<surface>-<size>-head.png`) touched by step 5 and **re-inspect the updated images** to verify fixes landed. Keep base and unaffected head screenshots. Leave any still-present blocker open.
- **Demo**: Record one short video (`<flow>-demo.mp4`, under 30s) per independent flow at the fixed head (main flow, start to final result, main size) using the step-2 capture method. Rehearse unrecorded first, pace for a human viewer, and hold on the final state. Inspect every rendered media artifact (frames, duration, dimensions, audio sync and sample rate) before handing back; treat any defect as an open blocker to fix, re-render, and re-verify before confirming ready.

Done when every rendered surface has verified base and fixed-head screenshots at shipped sizes, and each flow has a clean demo or an open blocker.

## 7. Hand back

Stop every app, driver session, and dedicated window (including `termctrl` or `tmux`) you started, and remove the base worktree, keeping the evidence directory. Return:

- evidence directory with base/head screenshots by size and demos;
- each surface's audit/critique scores (or why skipped);
- every UI finding (class, severity, blocking, outcome: fixed commit SHA or reason left);
- unrendered surfaces and reasons;
- a **`## UI` report** with base and head screenshots side by side as Markdown images and demos by local path.

Callers treat open blockers as blocking findings and may rerun this skill on surfaces touched by later fixes. Run alone, display head beside base and each demo (as media where supported, else by path) and offer to post the UI report on the branch's open PR.

Done when all started processes/sessions are stopped, the base worktree is removed, and the full hand-back is delivered.

## Post the UI report

Before posting on a PR or review report, host screenshots and demos via `code-host` (**Attach media**):

- **Upload** (when supported): upload each file and swap in the hosted URL. Post demos as video if supported; otherwise convert to GIF with `ffmpeg` tuned to fit the host's size cap.
- **Link committed files** (when upload is unavailable or fails): in a temporary worktree on the push remote's single `ui-evidence` branch (orphan commit if new), commit evidence under `<branch>/<head>/` (demos as GIF), push without force (rebasing if another run pushed first), replace local paths with committed-file URLs, and leave `ui-evidence` in place.

Keep evidence off the change's branch. Done when every screenshot and demo resolves on the host.
