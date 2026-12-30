import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ExtensionAPI, ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import { afterEach, test, vi } from "vite-plus/test";
import { followSystemTheme } from "./active-theme.js";

type Handler = (event: unknown, ctx: ExtensionContext) => unknown;

let tempRoot: string | undefined;
let cleanupSession: (() => void) | undefined;

afterEach(() => {
  cleanupSession?.();
  cleanupSession = undefined;
  if (tempRoot) {
    rmSync(tempRoot, { recursive: true, force: true });
    tempRoot = undefined;
  }
});

function linkTheme(dir: string, name: string) {
  const link = join(dir, "theme");
  try {
    unlinkSync(link);
  } catch {}
  symlinkSync(join(dir, "themes", name), link);
}

function createHarness() {
  const handlers = new Map<string, Handler>();
  const recordingPi = {
    on(event: string, handler: Handler) {
      handlers.set(event, handler);
    },
  } as unknown as ExtensionAPI;
  const themes = new Map(["kanagawa", "dracula"].map((name) => [name, { name } as Theme]));
  const applied: unknown[] = [];
  const ctx = {
    hasUI: true,
    ui: {
      getTheme: (name: string) => themes.get(name),
      setTheme(theme: unknown) {
        applied.push(theme);
        return { success: true };
      },
      notify() {},
    },
  } as unknown as ExtensionContext;

  cleanupSession = () => {
    handlers.get("session_shutdown")?.({ type: "session_shutdown" }, ctx);
  };

  return { handlers, recordingPi, themes, applied, ctx };
}

test("applies the linked theme at startup and follows the link without saving it", async () => {
  tempRoot = mkdtempSync(join(tmpdir(), "active-theme-"));
  const configDir = tempRoot;
  for (const name of ["kanagawa", "dracula"]) {
    mkdirSync(join(configDir, "themes", name), { recursive: true });
  }
  linkTheme(configDir, "kanagawa");

  const { handlers, recordingPi, themes, applied, ctx } = createHarness();

  followSystemTheme(configDir)(recordingPi);
  handlers.get("session_start")?.({ type: "session_start" }, ctx);
  // Pi registers discovered themes after session_start, so nothing applies yet.
  assert.deepEqual(applied, []);

  // Pi loads the themes from the `themes` setting; the extension adds none.
  const discovered = handlers.get("resources_discover")?.({ type: "resources_discover" }, ctx);
  assert.equal(discovered, undefined);
  // Applied once pi has registered them, after the handler returns.
  assert.deepEqual(applied, []);
  await vi.waitFor(() => assert.deepEqual(applied, [themes.get("kanagawa")]), { timeout: 2000 });

  linkTheme(configDir, "dracula");
  await vi.waitFor(() => assert.deepEqual(applied.at(-1), themes.get("dracula")), {
    timeout: 2000,
  });
  // Instances, not names: setting by name would persist to settings.json.
  assert.ok(applied.every((theme) => typeof theme === "object"));

  handlers.get("session_shutdown")?.({ type: "session_shutdown" }, ctx);
  const count = applied.length;
  linkTheme(configDir, "kanagawa");
  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.equal(applied.length, count);
});

test("follows same-target link replacements and ignores unrelated directory writes", async () => {
  tempRoot = mkdtempSync(join(tmpdir(), "active-theme-"));
  const configDir = tempRoot;
  for (const name of ["kanagawa", "dracula"]) {
    mkdirSync(join(configDir, "themes", name), { recursive: true });
  }
  linkTheme(configDir, "kanagawa");

  const { handlers, recordingPi, themes, applied, ctx } = createHarness();

  followSystemTheme(configDir, { pollIntervalMs: 50 })(recordingPi);
  handlers.get("session_start")?.({ type: "session_start" }, ctx);
  handlers.get("resources_discover")?.({ type: "resources_discover" }, ctx);
  await vi.waitFor(() => assert.deepEqual(applied, [themes.get("kanagawa")]), { timeout: 2000 });

  writeFileSync(join(configDir, "unrelated.json"), "{}");
  await new Promise((resolve) => setTimeout(resolve, 250));
  assert.equal(applied.length, 1);

  linkTheme(configDir, "kanagawa");
  await vi.waitFor(() => assert.equal(applied.length, 2), { timeout: 2000 });
  assert.deepEqual(applied.at(-1), themes.get("kanagawa"));
});

test("handles a missing config directory at startup and applies once the link appears", async () => {
  tempRoot = mkdtempSync(join(tmpdir(), "active-theme-"));
  const configDir = join(tempRoot, "missing-config");

  const { handlers, recordingPi, themes, applied, ctx } = createHarness();

  followSystemTheme(configDir, { pollIntervalMs: 50 })(recordingPi);
  handlers.get("session_start")?.({ type: "session_start" }, ctx);
  handlers.get("resources_discover")?.({ type: "resources_discover" }, ctx);
  await new Promise((resolve) => setTimeout(resolve, 250));
  assert.deepEqual(applied, []);

  mkdirSync(join(configDir, "themes", "dracula"), { recursive: true });
  linkTheme(configDir, "dracula");
  await vi.waitFor(() => assert.deepEqual(applied, [themes.get("dracula")]), { timeout: 2000 });
});
