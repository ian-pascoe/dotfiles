---
name: validating-ui
description: Visually validate a change's web, desktop, or terminal UI, fix what's worth fixing, then capture before-and-after screenshots and a demo. Use when a change touches what users see, or when another skill names it.
---

Validate the UI a change touches: run each **surface** it changes at the fixed point and at its head, visually validate each rendered surface with its driver (`agent-browser`, `agent-desktop`, or `terminal-control`), have `impeccable`'s `audit` and `critique` review the head in subagents where `impeccable` applies, fix the **UI findings** worth fixing, then capture final **evidence** — screenshots of the base and the fixed head plus a **demo** of the change working — and hand it all back. Decide under `escalating-to-user`; each skill holds except where this one overrides it.

The caller passes the **fixed point**, the change's spec, and its friction log if it keeps one, adding each moment this run fights its environment to that log. Run alone, the fixed point is the default branch and the spec is the plan settled in the conversation, or the PR's `## Plan`.

## 1. Find the surfaces

A **surface** is one place a user sees: a page, screen, window, terminal view, or component, in the state that shows it, such as its data, auth, theme, focus, terminal size, or open panel. Trace every file in the diff from the fixed point that renders (markup, styles, tokens, assets, copy, native views, or terminal/TUI layouts) to the surfaces that show it, including the states the change adds, such as empty, loading, and error.

Done when every changed file that renders maps to a surface, or to a reason it shows nowhere. With no surface, report that no UI changed and stop.

## 2. Run the base and the head

Pick a **driver** for each surface and load its skill and CLI guide before its first command:

| Surface                                                                           | Driver & guide                                                                 | Step 3 (`impeccable`)                                                 | Default shipped sizes                                     | Demo capture                                                                                                                                                                                                   |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web page or Electron app                                                          | `agent-browser` (`skills get core`, plus `electron` for Electron)              | Live URL or CDP                                                       | `1440×900` and `390×844` (web); default window (Electron) | `record start` (`.mp4`, `--cursor`), then `record stop`                                                                                                                                                        |
| Desktop app (native toolkit, or webview without CDP such as Tauri on macOS/Linux) | `agent-desktop` (`skills get desktop` and `skills get platform`)               | Webview without CDP: source + head screenshots; non-web toolkit: skip | Default window (plus resized/compact states touched)      | `ffmpeg` OS grabber on window bounds (`avfoundation` cropped at `list-displays` scale, `gdigrab`, or `x11grab`), or 1 fps slideshow of step screenshots where screen recording is unavailable (note slideshow) |
| Terminal app (TUI, REPL, interactive/formatted CLI, or OpenTUI app)               | `terminal-control` (`termctrl`, primary); `agent-desktop` fallback (see below) | Skip                                                                  | `120×40` and `80×24` cols×rows                            | `termctrl` `--record` → `video` (add `--pointer-overlay` for mouse-driven TUIs; remove `.termctrl` after export); `agent-desktop` fallback uses the desktop row                                                |
| Native mobile app                                                                 | None                                                                           | Source (native path)                                                  | —                                                         | —                                                                                                                                                                                                              |

**Terminal app `agent-desktop` fallback** (when `terminal-control` isn't installed or when validating rendering inside a specific GUI terminal emulator): launch each instance in its own dedicated GUI terminal window with a distinct title so `list-windows` pins its `--window-id` without touching the user's own terminal. Where `tmux` is available, attach a dedicated `tmux` session inside that window so `tmux send-keys` and `tmux capture-pane` run headlessly while `agent-desktop` sizes and screenshots the window; otherwise drive through `agent-desktop` directly and escalate if an interaction needs `--headed`.

**Evidence directory:** write screenshots and demos outside the repo in a branch-named directory under the system temp directory as `<surface>-<size>-<base|head>.png` and `<flow>-demo.mp4` so they never enter commits.

**Missing prerequisites** skip only the part that needs them (name each in the hand back with its install command from the `ian-pascoe/skills` README's UI validation section, and log it):

- without `impeccable` → skip step 3 (still validate visually in step 4 with the surface's driver);
- without a surface's driver (for terminal apps, neither `terminal-control` nor `agent-desktop`), or when `agent-desktop status` reports missing Accessibility or Screen Recording permission → treat that surface as **unrendered**;
- without `ffmpeg` → skip demos.

**Launch head and base:**

1. Start the head in the current checkout and the base in a temporary worktree at the merge base with the fixed point (skip base for a new surface).
2. Use the repo's own start command (scripts, README, or `AGENTS.md`): run in the background (or in its driver's isolated session/window), tee logs to a file, record how to stop it, pick a free port and your own isolated driver session (other runs may share the machine), and seed identical state in both.
3. Any surface you can't run is **unrendered**: `impeccable` reviews it from source where applicable, its base comes from committed visual-regression goldens or screenshot fixtures if the repo has them, and you log it.

Done when each surface runs at its head, and at its base unless it is new, or is unrendered with the reason.

## 3. Audit and critique

For every surface whose step-2 driver row uses `impeccable`, run `impeccable`'s `audit`, then its `critique`, each in a **fresh subagent** so neither sees the other's findings. Without a subagent tool, run each in turn yourself and note that in the hand back. Note every skipped surface in the hand back.

For a webview desktop app without CDP, capture head screenshots at its shipped sizes with `agent-desktop` into the evidence directory first so `audit` and `critique` inspect rendered pixels alongside the source.

Brief each subagent with:

- Working directory, the `impeccable` skill's path, and the command (`audit` or `critique`).
- Each surface's source paths, its live URL or CDP target at the head where reachable (or its head screenshot paths for a webview desktop app without CDP), and the sizes it ships at.
- **Strict rules**:
  - Save no report files and ask the user nothing: `audit` skips Save the Report and Recommended Actions; `critique` skips Persist the Snapshot and Ask the User, ends with `Questions skipped: run by validating-ui`, and spawns its two assessments where possible (falling back to read-only or delegated only where it can't).
  - Return the full report with every finding's severity, location, and evidence.
  - For a single-window desktop app, leave the window as you found it.

Both read `PRODUCT.md`. If it is missing, they review without product context and the hand back notes it, pointing at `setup-ian-pascoe-skills` (which writes it via `impeccable`'s `init`).

Done when both reports are back for every surface `impeccable` covers, and every skipped or failed run is noted with the reason.

## 4. Inspect and triage

1. **Interactive walk**: At the head, drive each rendered surface with its driver. Walk each interaction the change adds or alters, check each acceptance criterion the spec sets for the UI, and note each runtime error, console error, and failed request the head adds.
2. **Visual inspection**: For every rendered surface, capture base and head screenshots in the same state at every shipped size into the evidence directory using its driver (reusing any head screenshots already captured in step 3), then **read and visually inspect every screenshot image directly**, comparing head beside base where base exists:
   - Check the rendered pixels for: broken layout, overlap, overflow, clipped or truncated text, misaligned columns or controls, contrast, theme, or ANSI color defects, corrupted box-drawing/borders/glyphs or wrapping (especially in terminal apps), broken visual hierarchy, and unintended visual diffs against the base.
   - Record every visual defect you find as a UI finding with severity (`P0`–`P3`), surface/size, and the screenshot path as evidence.
3. **Classify every finding** — from `impeccable`'s reports, the interactive walk, and visual inspection — against the base:

- **Introduced**: present at the head and absent at the base, so the change caused it. Every finding on a new surface is introduced.
- **Baseline**: present at the base too.

These UI findings block:

- each acceptance criterion the spec sets for the UI that the head fails;
- each introduced P0 or P1;
- each introduced render failure: a console or runtime error, a failed request, broken layout, overlap, overflow, clipped or garbled text or borders, or unreadable contrast at a size the surface ships at.

The rest are advisory: introduced P2 and P3, and every baseline finding. A finding is **worth fixing** when its fix stays inside the change's spec and either it blocks, or it is advisory and you agree with it. A blocker whose fix would reach past the spec, such as a redesign or restyling a surface the change doesn't touch, isn't: it stays open with that reason, for the caller to fix or for the user to dismiss.

Done when every rendered surface has been walked and visually inspected from its screenshots, and every finding is classified as blocking or advisory and marked worth fixing or not with the reason.

## 5. Fix

1. Where `impeccable` applies, read `impeccable`'s craft floor before the first edit, plus the playbook for any command its report suggests.
2. Fix each finding marked worth fixing.
3. Typecheck and run the tests covering the changed code.
4. Commit only the paths your fixes touch.

Done when each finding worth fixing is fixed in a commit, or its fix failed and it is left with the reason: open if it blocks, unfixed if it is advisory.

## 6. Capture final screenshots and a demo

Capture from the fixed head (restarting the app if it doesn't hot-reload).

**Screenshots:**

- Recapture every head screenshot (`<surface>-<size>-head.png`) touched by step 5 fixes using its driver and **re-inspect the updated images** to verify each fixed visual finding is gone. Keep base screenshots and unaffected head screenshots already captured in step 4.
- If re-inspection shows a blocker still present, leave that blocker open.

**Demo:**

- Record one short video per independent flow at the fixed head (main flow per spec, start state to final result, main size), saved beside the screenshots as `<flow>-demo.mp4`, using the surface's driver demo capture from step 2 (needs `ffmpeg`).
- Walk the flow once unrecorded to verify the steps, then record in one go under 30 seconds, paced for a human viewer (wait for steps to settle and hold on the final result).
- A demo that shows a failure (error, stuck state, no-op step) is an open blocker, not a demo — record the demo after fixing it.

Done when every rendered surface has verified base and fixed-head screenshots at every shipped size, and each flow has a clean start-to-finish demo or an open blocker in its place.

## 7. Hand back

Stop every app and every driver session or dedicated window (including any `termctrl` or `tmux` session) you started, and remove the base worktree, keeping the evidence directory. Then return:

- the evidence directory, with each surface's base and head screenshots by size, and each demo;
- each surface's audit and critique scores, or why it has none;
- each UI finding with its class, its severity, whether it blocks, and its outcome: fixed with the commit, or left with the reason, open if it blocks and unfixed if it is advisory;
- each unrendered surface and why;
- a **UI report** for the caller to post: the items above as a `## UI` section, with each surface's base and head screenshots side by side as Markdown images, and each demo, by their local paths.

The caller treats an open blocker as a blocking finding, and can rerun this skill on just the surfaces its later fixes touch. Run alone, show the user each surface's head beside its base and each demo, as media where the harness can display them, otherwise by path, and offer to post the UI report on the branch's open PR.

Done when every started process, window, and session is stopped, the base worktree is removed, and every item above is with the caller, or with the user run alone.

## Post the UI report

Before posting the UI report on a PR or in a review report, host its screenshots and demos via `code-host` (**Attach media**):

- **Upload** (when the host reference supports upload): upload each file and replace its local path with the hosted URL. Post a demo as video if the reference says the host plays it; otherwise convert it to a GIF with `ffmpeg`, lowering frame rate and width until it fits the host's size cap.
- **Link committed files** (when the host has no upload, or upload fails):
  1. In a temporary worktree on the push remote's single `ui-evidence` branch, commit the evidence under `<branch>/<head>/` (converting demos to GIF). If `ui-evidence` doesn't exist yet, create it as an orphan commit with no shared code history.
  2. Push without force; if another run pushed first, rebase onto its tip and push again (each run writes only its own directory).
  3. Replace each local path with the reference's committed-file URL at the pushed commit, and leave `ui-evidence` in place.

Keep evidence off the change's own branch so it never enters the diff. Done when every screenshot and demo in the report resolves on the host.
