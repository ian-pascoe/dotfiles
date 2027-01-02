---
name: code-host
description: Find a repo's code host and its PR, review, check, and merge commands. Use when acting on a PR.
---

Find the repo's **code host** and load its **code host reference** from `references/`: that host's commands, under the same headings in every reference. A skill that runs this one points at a heading in parentheses, like (**Checks**), and takes the command from there.

**Harness-native tools first:** if your harness provides native or MCP PR/check tools for the detected host (e.g., `pull_request_read`, `watch_pull_request`), prefer them where they preserve the reference's semantics and safety guards (such as pinning merges to a head commit and leaving merge rules intact); use the reference for anything else. For (**Checks**), prefer reactive, non-blocking PR watch tools over blocking shell commands; delegated child agents never watch and instead return the PR URL, head SHA, and check/review state to the parent. Fall back to the reference's CLI watch command only when no reactive watch tool exists — never hand-roll `sleep` or shell poll loops where the reference has a watch command (use bounded polling only where the reference has none).

## 1. Pick the push remote

Resolve the remote in order:

1. The branch's configured push remote.
2. The remote named in the **code host config** (`docs/agents/code-host.md`).
3. `origin`.

If `docs/agents/code-host.md` names a remote this repo doesn't have, stop and report it as **stale** rather than detecting past it.

## 2. Identify the code host

Resolve the host in order:

1. A host explicitly told to you by the user or a brief.
2. The host and reference in `docs/agents/code-host.md` (when it names this remote).
3. The host named in `docs/agents/issue-tracker.md`.
4. The remote's hostname from this table:

| Hostname                                                   | Reference         |
| ---------------------------------------------------------- | ----------------- |
| `github.com`, `*.ghe.com`                                  | `github.md`       |
| `gitlab.com`                                               | `gitlab.md`       |
| `bitbucket.org`                                            | `bitbucket.md`    |
| `dev.azure.com`, `ssh.dev.azure.com`, `*.visualstudio.com` | `azure-devops.md` |
| `codeberg.org`                                             | `forgejo.md`      |
| `gitea.com`                                                | `gitea.md`        |
| `git.cafe`                                                 | `gitcafe.md`      |

5. For any other hostname, probe in order:
   - `https://<host>/api/forgejo/v1/version` answers → Forgejo (`forgejo.md`).
   - `https://<host>/api/v1/version` answers → Gitea (`gitea.md`).
   - Otherwise, the host whose CLI (`gh`, `glab`, `cafe`) recognises the repo.
   - If none recognises it, or more than one does, report the host as **ambiguous**.

Take the merge method from `docs/agents/code-host.md` too, if listed and it names this remote, for the calling skill.

## 3. Check access

Verify that the host's tool or token works and that you can push to the remote — or learn push access on the first push where the host can't check ahead of time (**Detect & auth**).

Done when you hold one reference whose tool works and can push (plus the config's merge method, if taken); or can name exactly what is missing: no remote, a stale code host config, an ambiguous host, an uncovered host or edition, missing auth, or no push access.
