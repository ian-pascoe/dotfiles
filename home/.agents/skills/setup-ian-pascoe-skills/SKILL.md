---
name: setup-ian-pascoe-skills
description: Configure this repo for Ian Pascoe's skills, checking their prerequisites, recording its code host, optionally setting up tiered testing, and, where impeccable applies, capturing its product context. Run once per repo, after setup-matt-pocock-skills.
disable-model-invocation: true
---

Configure this repo for the skills from `ian-pascoe/skills`: check their prerequisites, write the repo's **code host config**, `docs/agents/code-host.md`, which `code-host` reads before detecting the host itself, capture product context with `impeccable`'s `init` where it applies (web, Electron, webview desktop, or mobile UI), and optionally set up tiered testing with `tiered-testing`.

## 1. Check prerequisites

1. **Core prerequisites**: these skills run mattpocock's `grilling`, `research`, `domain-modeling`, `tdd`, `codebase-design`, `code-review`, `pr`, and `writing-for-agents` by name. List any missing from your available skills and point to the `ian-pascoe/skills` README's install commands for this skill's scope (user-level or repo-level). Run them once the user agrees; otherwise leave the commands with them and carry on.

2. **UI prerequisites (only if the repo has a UI)**: the repo **has a UI** when it builds something a user sees (web pages, or a desktop, terminal, or mobile app; ask the user if unclear). Only then do these skills need an available driver for each surface the repo ships (a browser driver for web/Electron, a desktop driver for desktop apps, a terminal PTY driver or desktop driver for terminal apps), `ffmpeg` for demos (if a driver lacks built-in recording or for GIF conversion), and — for web, Electron, webview, or mobile UIs — pbakaus's `impeccable` (for `validating-ui` and step 4). Handle missing ones the same way, pointing to the `ian-pascoe/skills` README's UI validation section for example drivers and install commands.

3. **Tracker doc gate**: read `docs/agents/issue-tracker.md`. **If it is missing, stop** and tell the user to run `setup-matt-pocock-skills` first (installing it the same way if missing), then rerun this skill — its tracker doc and `## Agent skills` block are required.

Done when every prerequisite is installed or its command is with the user, and `docs/agents/issue-tracker.md` exists.

## 2. Find the code host

1. Run `code-host`, setting aside any existing code host config so it detects the host afresh:
   - **No remote or uncovered host**: **stop** and report it.
   - **Ambiguous host**: ask the user, recommending the host in the existing config if any.
   - **Changed host**: call out when the detected host differs from the existing config.
   - **Missing auth or push access**: machine-local, not repo-level — note it for the report and carry on.
2. Check allowed merge methods (**Merge methods & merge queue**) and recommend the first allowed of squash, merge commit, and rebase (`landing`'s fallback order). The user may pick another, or none to decide per run.

Done when you hold the host, its code host reference, its push remote, and a recommended merge method.

## 3. Confirm and write

Show the user drafts of both files below and **wait for confirmation before writing**.

`docs/agents/code-host.md` (omit the merge method line if the user chose none):

```md
# Code host: <host>

- **Reference:** `<reference file>`
- **Push remote:** `<remote>`
- **Merge method:** <squash | merge commit | rebase>
```

A `### Code host` entry in the `## Agent skills` block, in whichever of `AGENTS.md` or `CLAUDE.md` holds it, after `### Issue tracker`:

```md
### Code host

<Host>, via `<remote>`. See `docs/agents/code-host.md`.
```

On a rerun, update the config and entry in place while preserving the user's edits around them.

Done when both are written as the user confirmed or edited them.

## 4. Capture product context

- **No UI, or non-web desktop / terminal UI only**: skip this step.
- **Web, Electron, webview desktop, or mobile UI, `impeccable` missing**: leave this step with the user, pointing to the README's install commands from step 1.
- **Web, Electron, webview desktop, or mobile UI, `impeccable` installed**: run `impeccable`'s `init` to interview the user about users, purpose, and constraints and write `PRODUCT.md` (read by `audit` and `critique` during `validating-ui`; on a rerun it asks only what has gone stale).

Done when this step is skipped, `PRODUCT.md` holds the confirmed product record, or the step is left with the user.

## 5. Tiered testing

Ask whether to configure tiered testing (or update an existing `docs/agents/testing.md`).

- **No**: skip this step.
- **Yes**: run `tiered-testing`'s Setup workflow to configure the verify bucket, exclusions, workflows (where applicable), `docs/agents/testing.md`, and the `### Testing` pointer under `## Agent skills`.

Done when this step is skipped or `tiered-testing`'s Setup workflow finishes.

## 6. Report

Summarize for the user:

- files written (including any files `init` or `tiered-testing` says to commit);
- any auth, push access, or repo settings still missing (such as GitHub Actions PR-creation permission for `prune-verify.yml`);
- any prerequisites or steps left with the user;
- that `code-host` reads `docs/agents/code-host.md` from now on (and the landing skills read its merge method), and `tiered-testing`, `landing`, and `code-review` read `docs/agents/testing.md` when configured. The user can edit either file directly or rerun this skill to detect afresh.
