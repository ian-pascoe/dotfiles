---
name: validating-ui
description: Validate a change's UI by auditing and critiquing it with impeccable, fixing what's worth fixing, then capturing before-and-after screenshots and a demo. Use when a change touches what users see, or when another skill names it.
---

Validate the UI a change touches: run each **surface** it changes at the fixed point and at its head, have `impeccable`'s `audit` and `critique` review the head in subagents, fix the **UI findings** worth fixing, then capture **evidence**, screenshots of the base and the head and a **demo** of the change working, and hand it all back. Drive web pages with `agent-browser` and desktop apps with `agent-desktop`. Decide under `escalating-to-user`; each skill holds except where this one overrides it.

The caller passes the **fixed point**, the change's spec, and its friction log if it keeps one, adding each moment this run fights its environment to that log. Run alone, the fixed point is the default branch and the spec is the plan settled in the conversation, or the PR's `## Plan`.

## 1. Find the surfaces

A **surface** is one place a user sees: a page, screen, window, or component, in the state that shows it, such as its data, auth, theme, or open panel. Trace every file in the diff from the fixed point that renders (markup, styles, tokens, assets, copy) to the surfaces that show it, including the states the change adds, such as empty, loading, and error.

Done when every changed file that renders maps to a surface, or to a reason it shows nowhere. With no surface, report that no UI changed and stop.

## 2. Run the base and the head

Pick a **driver** for each surface, loading its guide from its CLI before its first command:

- a web page, or a desktop app on Electron: `agent-browser` (`agent-browser skills get core`, and `agent-browser skills get electron` for Electron).
- a native desktop app: `agent-desktop` (`agent-desktop skills get platform`). One that renders through a web view without CDP, such as Tauri on macOS or Linux, `impeccable` reviews from source only, as its `audit` and `critique` say. One built on a non-web toolkit, such as AppKit, WPF, GTK, or Qt, `impeccable` has no path for: it skips step 3, and the hand back names the skip.
- a native mobile app: no driver; `impeccable` reviews it from source, on its native path.

**Missing prerequisites** skip only the part that needs them (name each in the hand back with its install command from the `ian-pascoe/skills` README's UI validation section, and log it):

- without `impeccable` → skip step 3;
- without a surface's driver → treat that surface as **unrendered**;
- without `ffmpeg` → skip demos.

**Launch head and base:**

1. Start the head in the current checkout and the base in a temporary worktree at the merge base with the fixed point (skip base for a new surface).
2. Use the repo's own start command (scripts, README, or `AGENTS.md`): run in the background, tee logs to a file, record how to stop it, pick a free port and your own driver session (other runs may share the machine), and seed identical state in both.
3. Any surface you can't run is **unrendered**: `impeccable` reviews it from source, its base comes from committed visual-regression goldens or screenshot fixtures if the repo has them, and you log it.

Done when each surface runs at its head, and at its base unless it is new, or is unrendered with the reason.

## 3. Audit and critique

Run `impeccable`'s `audit`, then its `critique`, each in a **fresh subagent** so neither sees the other's findings. Without a subagent tool, run each in turn yourself and note that in the hand back.

Brief each subagent with:

- Working directory, the `impeccable` skill's path, and the command (`audit` or `critique`).
- Each surface's source paths, its live URL or CDP target at the head where reachable, and the sizes it ships at.
- **Strict rules**:
  - Save no report files and ask the user nothing: `audit` skips Save the Report and Recommended Actions; `critique` skips Persist the Snapshot and Ask the User, ends with `Questions skipped: run by validating-ui`, and spawns its two assessments where possible (falling back to read-only or delegated only where it can't).
  - Return the full report with every finding's severity, location, and evidence.
  - For a single-window desktop app, leave the window as you found it.

Both read `PRODUCT.md`. If it is missing, they review without product context and the hand back notes it, pointing at `setup-ian-pascoe-skills` (which writes it via `impeccable`'s `init`).

Done when both reports are back for every surface that takes this step, or a failed or skipped run is noted with the reason.

## 4. Triage

At the head, walk each interaction the change adds or alters and check each acceptance criterion the spec sets for the UI. Note each console error and failed request the head adds.

Classify every finding, the reports' and your own, against the base:

- **Introduced**: present at the head and absent at the base, so the change caused it. Every finding on a new surface is introduced.
- **Baseline**: present at the base too.

These UI findings block:

- each acceptance criterion the spec sets for the UI that the head fails;
- each introduced P0 or P1;
- each introduced render failure: a console error, a failed request, broken layout, overflow, or clipped text at a size the surface ships at.

The rest are advisory: introduced P2 and P3, and every baseline finding. A finding is **worth fixing** when its fix stays inside the change's spec and either it blocks, or it is advisory and you agree with it. A blocker whose fix would reach past the spec, such as a redesign or restyling a surface the change doesn't touch, isn't: it stays open with that reason, for the caller to fix or for the user to dismiss.

Done when every finding is classified as blocking or advisory, and marked worth fixing or not with the reason.

## 5. Fix

1. Read `impeccable`'s craft floor before the first edit, plus the playbook for any command its report suggests.
2. Fix each finding marked worth fixing.
3. Typecheck and run the tests covering the changed code.
4. Commit only the paths your fixes touch.

Done when each finding worth fixing is fixed in a commit, or its fix failed and it is left with the reason: open if it blocks, unfixed if it is advisory.

## 6. Capture screenshots and a demo

Capture from the fixed head (restarting the app if it doesn't hot-reload). If evidence shows a blocker still present, leave that blocker open.

**Screenshots:**

- For each rendered surface, screenshot the base and the head in the same state at every size it ships at (default: `1440×900` and `390×844` for responsive web; default window size for desktop).
- Write files outside the repo in a branch-named directory under the system temp directory as `<surface>-<size>-<base|head>.png` so they never enter commits.

**Demo:**

- Record one short video per independent flow at the head (main flow per spec, start state to final result, main size), saved beside the screenshots as `<flow>-demo.mp4`.
- Walk the flow once unrecorded to verify the steps, then record in one go under 30 seconds, paced for a human viewer (wait for steps to settle and hold on the final result).
- `agent-browser`: `record start` with an `.mp4` path and `--cursor`, then `record stop` (needs `ffmpeg`).
- `agent-desktop` (no built-in recorder): record window bounds (`get --property bounds`) with `ffmpeg`'s OS grabber — `avfoundation` on macOS (crop display capture to bounds at display scale from `list-displays`), `gdigrab` on Windows, `x11grab` on Linux/X11. Where screen recording is unavailable (such as Wayland), screenshot each step and stitch into a 1 fps `.mp4`, noting it is a slideshow.
- A demo that shows a failure (error, stuck state, no-op step) is an open blocker, not a demo — record the demo after fixing it.

Done when every rendered surface has base and head screenshots at every size, and each flow has a clean start-to-finish demo or an open blocker in its place.

## 7. Hand back

Stop every app you started, remove the base worktree, and close your driver sessions, keeping the evidence directory. Then return:

- the evidence directory, with each surface's base and head screenshots by size, and each demo;
- each surface's audit and critique scores, or why it has none;
- each UI finding with its class, its severity, whether it blocks, and its outcome: fixed with the commit, or left with the reason, open if it blocks and unfixed if it is advisory;
- each unrendered surface and why;
- a **UI report** for the caller to post: the items above as a `## UI` section, with each surface's base and head screenshots side by side as Markdown images, and each demo, by their local paths.

The caller treats an open blocker as a blocking finding, and can rerun this skill on just the surfaces its later fixes touch. Run alone, show the user each surface's head beside its base and each demo, as media where the harness can display them, otherwise by path, and offer to post the UI report on the branch's open PR.

Done when every app you started is stopped and every item above is with the caller, or with the user run alone.

## Post the UI report

Before posting the UI report on a PR or in a review report, host its screenshots and demos via `code-host` (**Attach media**):

- **Upload** (when the host reference supports upload): upload each file and replace its local path with the hosted URL. Post a demo as video if the reference says the host plays it; otherwise convert it to a GIF with `ffmpeg`, lowering frame rate and width until it fits the host's size cap.
- **Link committed files** (when the host has no upload, or upload fails):
  1. In a temporary worktree on the push remote's single `ui-evidence` branch, commit the evidence under `<branch>/<head>/` (converting demos to GIF). If `ui-evidence` doesn't exist yet, create it as an orphan commit with no shared code history.
  2. Push without force; if another run pushed first, rebase onto its tip and push again (each run writes only its own directory).
  3. Replace each local path with the reference's committed-file URL at the pushed commit, and leave `ui-evidence` in place.

Keep evidence off the change's own branch so it never enters the diff. Done when every screenshot and demo in the report resolves on the host.
