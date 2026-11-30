---
name: addressing-pr-review
description: Fix or answer every unresolved finding on the current branch's PR, then push the fixes. Use when the current branch's PR has unresolved review threads, or the user asks to address its review.
---

Address every unresolved **finding** on the current branch's PR: every unresolved review thread and every change a reviewer asked for outside any thread (such as a blocking verdict or review body notes on lines outside the diff).

## 1. Gather the findings

1. Find the code host with `code-host`. If anything is missing, stop and say what. Every host operation below maps to its reference heading in parentheses.
2. Find the branch's open PR (**Find PRs**). If there is none, stop.
3. Pull the PR's head into the current checkout if it is behind.
4. Collect every finding on the current head:
   - All unresolved review threads, outdated ones included (**Review threads**).
   - All top-level comments, review bodies, and blocking verdicts (**List comments**, **Blocking verdicts**) for changes asked for outside any thread. A blocking verdict counts while it stands; a comment or review body counts while it still applies to the current head and no reply has settled it.

Done when every unresolved thread and every outside-thread finding is on your list.

## 2. Address each finding

Read the code each finding points at on the current head, then act strictly by author:

- **The user** (**Who am I**): act on it.
- **A bot**: fix it, or dismiss it with a reply stating the reason.
- **Another person**: fix it when you agree; when you disagree, leave the thread open and raise it with the user.

After applying fixes:

1. Typecheck and run the tests covering the changed code.
2. Commit only the paths your fixes touch (leave unrelated dirty files unstaged and note them for the report).
3. Push to the branch's push remote.

Done when every finding is fixed in a pushed commit, dismissed with a reply, or held for the user.

## 3. Close the threads and verify

1. After the push lands, resolve each thread you fixed or dismissed (**Review threads**); where the host can't resolve a thread, follow its reference's equivalent.
2. **Verify by re-listing** the threads (**Review threads**): confirm every thread is either resolved or intentionally held for the user. Findings arriving after your push (such as a bot's re-review) belong to the next run.

Done when the re-listed threads match that state.

## 4. Report

List every finding with its outcome:

- **Fixed**: commit SHA and summary.
- **Dismissed**: reason given in the reply.
- **Held for the user**: your view and why it stays open.
- **Dirty files left out**: any unrelated modified files not committed.
