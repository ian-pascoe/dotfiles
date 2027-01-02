# Reporting and media

## Hand back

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
