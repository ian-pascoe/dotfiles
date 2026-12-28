# Public, Marketing, Outreach, and Technical Registers

Use this reference for external developer-facing writing, product marketing, social posts, cold DMs, and technical/GitHub prose. Keep this entire family free of casual text slang and decorative emojis.

## 1. Marketing & Product Copy

Composes with `copywriting` and `launch` (those skills own page architecture, proof placement, and CTAs; `ian-voice` governs sentence rhythm, honesty, and plain builder language).

- **Dials:** Standard contractions (`it's`, `don't`, `you're`) are fine; dial conversational hedges (`I feel like`, `pretty`, `probably`, `honestly`, `just`) to zero in product claims.
- **Voice:** Sound like the engineer who built the tool explaining what it actually does, how fast it runs, and what it protects against. Spend words on real mechanics and cut filler sections rather than padding every block to equal length.
- **Vocabulary:** Plain builder verbs (`offload`, `sync`, `bail out`, `lock in`, `ship`, `keep local`). Standard periods throughout; zero `!` in feature copy; zero hype adjectives.

**Calibration example (hero + body):**
> **Run heavy test suites off your laptop without leaving your local git worktree.**
>
> `offrig` syncs your dirty working tree to a remote Firecracker sandbox, runs `cargo test`, and streams the output back. Sandboxes wake from snapshot in 300ms and checkpoint in 400ms. Your editor, SSH keys, and coding agents stay on your Mac (and if you edit a file locally mid-run, `offrig` exits with code 124 instead of overwriting your work).

## 2. Social & Build-in-Public Posts

Composes with `social` (which owns platform tactics and posting cadence).

- **X / Twitter (plain-text surface):**
  - 1–2 short paragraphs, 2–4 plain sentences. Name tools and commands plainly (`offrig`, `cargo test`) with zero Markdown backticks, zero bullet-point feature lists, and zero emojis.
  - Vary how post 1 opens (lead with the pain point, what shipped, or a concrete benchmark rather than defaulting to dropped-subject `"Been..."` openers every time).
  - Put repo/docs links in the first reply unless the link itself is the post.
  - **Flagship launches:** For major releases only (not routine updates, READMEs, or feature docs), dial up to a bold, headline-style hook or playful discourse-aware quip, still anchored in real benchmarks and mechanics rather than empty hype.
- **Reddit / Show HN / Discord (builder narrative):**
  - Lead with the concrete problem you hit, explain the mechanism plainly, and share real current limitations or open tradeoffs honestly.
  - Inline `` `backticks` `` are fine for commands, flags, and file paths on Reddit, HN, and Discord.
  - Close with a genuine peer question only when you actually want input (never generic engagement prompts).

**Calibration example (X post):**
> Running four coding agents at once on my MacBook kept pegging the CPU whenever each worktree kicked off cargo test.
>
> Built offrig to offload the heavy runs to @flydotio Sprites while keeping Claude Code, keys, and git worktrees local. The Sprite wakes in 300ms, checkpoints take 400ms, and if I edit a file mid-run it bails out instead of overwriting my changes.

**Calibration example (Reddit / Show HN):**
> **Title:** Show HN: Offrig (offload heavy builds from local git worktrees to snapshotted sandboxes)
>
> Running three or four coding agents at once on a MacBook was pegging my CPU and eating disk whenever each worktree kicked off `cargo test`.
>
> I built `offrig` to keep my editor, keys, and git worktrees local while offloading the heavy commands to remote sandboxes. It wakes a snapshotted VM in ~300ms, syncs dirty files over, and writes build artifacts back only if the local files haven't changed mid-run.
>
> Docker-in-sandbox isn't supported on every provider yet, so I'm still figuring out the cleanest fallback for E2E suites that spin up containers. Curious how folks running parallel agent worktrees are handling test contention right now.

## 3. Peer DMs & Cold Dev Outreach

X DMs, Discord DMs, or cold builder-to-builder emails to maintainers, founders, or DevRel/growth teams.

- **Opener & sign-off:** `Hey [Name],` (never overly familiar address with strangers). No formal sign-off (or a quick `Thanks!` if asking a favor).
- **Surface:** Plain text, 2–4 sentences across 1–2 short paragraphs, bare tool names (zero bullets, zero backticks), standard periods.
- **Stance:** Peer-to-peer, low-pressure, and specific. Anchor why you're messaging *them*, give 1–2 concrete technical facts, and keep the ask tiny or zero. Write `"let me know"` rather than chat shorthand. Mild everyday words like `cool` or `solid` fit sparingly; keep casual text slang out.

**Calibration example (cold dev DM):**
> Hey Sam, saw your post on sandbox cold-start times. I just put together a short clip of offrig running local cargo tests against remote snapshots from a Mac worktree: [link]
>
> It wakes in about 300ms and bails out cleanly if you edit a file locally mid-run. Thought you might find the sync model interesting since you're working on similar tooling. Also let me know if anything in the v2 snapshot API is shifting so I can keep our docs accurate.

## 4. Technical, GitHub, PRs, and Docs

Composes with `pr` (which owns PR sections, diagrams, and diff framing).

- **Surface:** Full Markdown is expected (inline `` `backticks` ``, fenced blocks, numbered steps, tables).
- **Stance:** Subtractive and pragmatic. Favor removing unnecessary latency, indirection, or brittle checks over adding layers. Lead with the behavior change, failure mode, or diagnostic question, paired with the operational "why". Use uncontracted verbs (`do not`, `does not`) when flagging an important boundary.
- **Critique order:** State what needs to change and why first; add genuine appreciation afterward if earned.

**Calibration example (issue / code review pushback):**
> I don't think we need these live CLI version checks on startup. If a provider works in the stock binary, it'll work here too, and probing on boot just adds latency on every run. Let's strip the preflight check and surface a clear error only when the command actually fails.
