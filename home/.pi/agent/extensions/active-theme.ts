import { lstatSync, readlinkSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

const DEFAULT_POLL_INTERVAL_MS = 250;

export interface FollowSystemThemeOptions {
  /** Poll interval in ms for checking `<configDir>/theme` symlink changes. */
  pollIntervalMs?: number;
}

/**
 * Follows the system theme: `set-theme` points `<configDir>/theme` at
 * `~/.themes/<name>`, and this applies the Pi theme of that name, at startup
 * and whenever the link changes. Pi loads the themes themselves: the `themes`
 * setting points at `~/.themes`, so each theme's `pi.json` is available by name.
 */
export function followSystemTheme(configDir: string, options?: FollowSystemThemeOptions) {
  const link = join(configDir, "theme");
  const pollIntervalMs = options?.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;

  /**
   * Reads the `theme` symlink's target and identity (inode/ctime + target), so
   * polling detects both target changes and same-target link replacements
   * without reacting to unrelated writes in `configDir`.
   */
  const readLink = (): { target: string; signature: string } | undefined => {
    try {
      const stat = lstatSync(link, { bigint: true });
      const rawTarget = readlinkSync(link);
      return {
        target: resolve(configDir, rawTarget),
        signature: `${stat.dev}:${stat.ino}:${stat.ctimeNs}:${rawTarget}`,
      };
    } catch {
      return undefined;
    }
  };

  return (pi: ExtensionAPI) => {
    let pollTimer: NodeJS.Timeout | undefined;
    let discoverTimer: NodeJS.Timeout | undefined;
    let lastSignature: string | undefined;

    const apply = (ctx: ExtensionContext, current = readLink()) => {
      if (!current) return;
      lastSignature = current.signature;
      const themeName = basename(current.target);
      // Passing the Theme, not its name, keeps the switch out of settings.json.
      const theme = ctx.ui.getTheme(themeName);
      const result = theme
        ? ctx.ui.setTheme(theme)
        : { success: false, error: "theme is not loaded" };
      if (!result.success) {
        ctx.ui.notify(`Could not activate theme '${themeName}': ${result.error}`, "error");
      }
    };

    const stop = () => {
      clearTimeout(discoverTimer);
      discoverTimer = undefined;
      clearInterval(pollTimer);
      pollTimer = undefined;
    };

    pi.on("session_start", (_event, ctx) => {
      if (!ctx.hasUI) return;
      stop();
      lastSignature = readLink()?.signature;

      // Poll the symlink directly instead of `fs.watch(configDir)`: on macOS,
      // directory watches go through `fseventsd`, which silently drops events
      // and blocks `watcher.close()` when the daemon is unhealthy, and polling
      // one link avoids waking on unrelated edits under `~/.config`.
      pollTimer = setInterval(() => {
        const current = readLink();
        if (!current || current.signature === lastSignature) return;
        apply(ctx, current);
      }, pollIntervalMs);
      pollTimer.unref();
    });

    // Fires after session_start, at startup and on reload.
    pi.on("resources_discover", (_event, ctx) => {
      if (!ctx.hasUI) return;
      // Pi registers themes once this event's handlers return, then (on
      // reload) re-applies the theme in settings.json; apply after both.
      clearTimeout(discoverTimer);
      discoverTimer = setTimeout(() => {
        discoverTimer = undefined;
        apply(ctx);
      }, 0);
    });

    pi.on("session_shutdown", stop);
  };
}

export default followSystemTheme(process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"));
