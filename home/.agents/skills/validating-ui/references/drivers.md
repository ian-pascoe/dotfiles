# Drivers and launch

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
