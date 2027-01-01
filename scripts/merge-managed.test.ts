import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";
import { afterEach, describe, expect, test } from "vite-plus/test";
import {
  mergeManaged,
  mergePiSettings,
  mergeT3Keybindings,
  mergeT3Settings,
  ternSettingsPath,
} from "./merge-managed.js";

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function writeText(filePath: string, content: string): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
}

function writeJson(filePath: string, data: unknown): void {
  writeText(filePath, `${JSON.stringify(data, null, 2)}\n`);
}

function setupRepo(repoRoot: string): void {
  writeJson(join(repoRoot, "tern", "settings.managed.json"), {
    font_size: 11,
    keybinds: {
      "ctrl+space>q": "reload_config",
      "ctrl+h": "plugin.herdr.navigate_left",
    },
  });

  writeJson(join(repoRoot, "merges", "t3", "client-settings.managed.json"), {
    browserDefaultViewport: { _tag: "fill" },
    wordWrap: true,
  });

  writeJson(join(repoRoot, "merges", "t3", "settings.managed.json"), {
    defaultAutoPull: true,
    storageCleanup: { logsAfterDays: 3 },
    providerInstances: {
      antigravity: {
        driver: "antigravity",
        enabled: true,
        environment: [{ name: "AGY_CLI_FORCE_FILE_TOKEN_STORAGE", value: "1", sensitive: false }],
      },
      opencode: {
        driver: "opencode",
        enabled: true,
      },
    },
    mcpServers: {
      "executor-cloud": {
        enabled: true,
        transport: { type: "http", url: "https://mcp.executor.sh/mcp" },
      },
      "executor-local": {
        enabled: true,
        transport: { type: "http", url: "http://127.0.0.1:4312/mcp" },
      },
    },
  });

  writeJson(join(repoRoot, "merges", "t3", "keybindings.managed.json"), [
    { key: "ctrl+f", command: "preview.find", when: "previewFocus" },
    { key: "ctrl+=", command: "preview.zoomIn", when: "previewFocus" },
    { key: "ctrl++", command: "preview.zoomIn", when: "previewFocus" },
    { key: "ctrl+`", command: "terminal.toggle" },
  ]);

  writeJson(join(repoRoot, "home", ".pi", "agent", "settings.defaults.json"), {
    defaultProvider: "anthropic",
    defaultModel: "claude-opus-5-5",
    defaultThinkingLevel: "high",
  });

  writeJson(join(repoRoot, "home", ".pi", "agent", "settings.managed.json"), {
    tuiMode: "fullscreen",
    packages: ["npm:@ff-labs/pi-fff"],
  });
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("merge-managed unit helpers", () => {
  test("resolves Tern settings path per platform", () => {
    expect(ternSettingsPath("/home/u", "darwin")).toBe(
      join("/home/u", "Library", "Application Support", "Tern", "settings.json"),
    );
    expect(ternSettingsPath("/home/u", "linux")).toBe(
      join("/home/u", ".config", "tern", "settings.json"),
    );
    expect(ternSettingsPath("/home/u", "win32")).toBe(
      join("/home/u", "AppData", "Roaming", "Tern", "settings.json"),
    );
  });

  test("mergeT3Settings does shallow top-level replace, 1-level mcpServers merge, and OP stub injection", () => {
    const current = {
      onboardingComplete: true,
      storageCleanup: { logsAfterDays: 99, staleKey: true },
      mcpServers: {
        "executor-cloud": { enabled: false, stale: true },
        "ui-added": { enabled: true, transport: { type: "stdio" } },
      },
      providerInstances: {
        antigravity: {
          driver: "antigravity",
          environment: [{ name: "OP_SERVICE_ACCOUNT_TOKEN", value: "old", sensitive: true }],
        },
      },
    };
    const managed = {
      storageCleanup: { logsAfterDays: 3 },
      mcpServers: {
        "executor-cloud": { enabled: true },
      },
      providerInstances: {
        antigravity: {
          driver: "antigravity",
          environment: [{ name: "AGY_CLI_FORCE_FILE_TOKEN_STORAGE", value: "1", sensitive: false }],
        },
        opencode: { driver: "opencode" },
      },
    };

    const merged = mergeT3Settings(current, managed, true);
    expect(merged.onboardingComplete).toBe(true);
    // Shallow replace drops staleKey
    expect(merged.storageCleanup).toEqual({ logsAfterDays: 3 });
    // 1-level merge keeps ui-added while replacing executor-cloud wholesale
    expect(merged.mcpServers).toEqual({
      "executor-cloud": { enabled: true },
      "ui-added": { enabled: true, transport: { type: "stdio" } },
    });
    // OP stub injected into every provider instance without duplicating
    const providers = merged.providerInstances as Record<string, { environment: unknown[] }>;
    expect(providers.antigravity!.environment).toEqual([
      { name: "AGY_CLI_FORCE_FILE_TOKEN_STORAGE", value: "1", sensitive: false },
      { name: "OP_SERVICE_ACCOUNT_TOKEN", value: "", sensitive: true, valueRedacted: true },
    ]);
    expect(providers.opencode!.environment).toEqual([
      { name: "OP_SERVICE_ACCOUNT_TOKEN", value: "", sensitive: true, valueRedacted: true },
    ]);
  });

  test("mergeT3Settings injects darwin agent shell env only on antigravity/opencode", () => {
    const homeDir = "/Users/test";
    const providerInstances = {
      antigravity: {
        driver: "antigravity",
        environment: [
          { name: "AGY_CLI_FORCE_FILE_TOKEN_STORAGE", value: "1", sensitive: false },
          { name: "ZDOTDIR", value: "/stale", sensitive: false },
          { name: "ZDOTDIR", value: "/stale-2", sensitive: false },
        ],
      },
      opencode: {
        driver: "opencode",
        environment: [{ name: "BASH_ENV", value: "/stale", sensitive: false }],
      },
      claudeAgent: {
        driver: "claudeAgent",
        environment: [{ name: "KEEP", value: "1", sensitive: false }],
      },
      codex: { driver: "codex" },
    };

    const merged = mergeT3Settings(
      { providerInstances },
      { providerInstances: structuredClone(providerInstances) },
      true,
      { homeDir, platform: "darwin" },
    );
    const providers = merged.providerInstances as Record<string, { environment?: unknown[] }>;
    expect(providers.antigravity!.environment).toEqual([
      { name: "AGY_CLI_FORCE_FILE_TOKEN_STORAGE", value: "1", sensitive: false },
      { name: "ZDOTDIR", value: posix.join(homeDir, ".config", "zsh-agent"), sensitive: false },
      { name: "OP_SERVICE_ACCOUNT_TOKEN", value: "", sensitive: true, valueRedacted: true },
    ]);
    expect(providers.opencode!.environment).toEqual([
      {
        name: "BASH_ENV",
        value: posix.join(homeDir, ".config", "shell", "bash-agent-env.sh"),
        sensitive: false,
      },
      { name: "OP_SERVICE_ACCOUNT_TOKEN", value: "", sensitive: true, valueRedacted: true },
    ]);
    expect(providers.claudeAgent!.environment).toEqual([
      { name: "KEEP", value: "1", sensitive: false },
      { name: "OP_SERVICE_ACCOUNT_TOKEN", value: "", sensitive: true, valueRedacted: true },
    ]);
    expect(providers.codex!.environment).toEqual([
      { name: "OP_SERVICE_ACCOUNT_TOKEN", value: "", sensitive: true, valueRedacted: true },
    ]);

    const linuxProviders = {
      antigravity: {
        driver: "antigravity",
        environment: [{ name: "AGY_CLI_FORCE_FILE_TOKEN_STORAGE", value: "1", sensitive: false }],
      },
      opencode: { driver: "opencode" },
    };
    const linuxMerged = mergeT3Settings(
      { providerInstances: linuxProviders },
      { providerInstances: structuredClone(linuxProviders) },
      true,
      { homeDir, platform: "linux" },
    );
    const linuxResult = linuxMerged.providerInstances as Record<
      string,
      { environment?: unknown[] }
    >;
    expect(linuxResult.antigravity!.environment).toEqual([
      { name: "AGY_CLI_FORCE_FILE_TOKEN_STORAGE", value: "1", sensitive: false },
      { name: "OP_SERVICE_ACCOUNT_TOKEN", value: "", sensitive: true, valueRedacted: true },
    ]);
    expect(linuxResult.opencode!.environment).toEqual([
      { name: "OP_SERVICE_ACCOUNT_TOKEN", value: "", sensitive: true, valueRedacted: true },
    ]);
  });

  test("mergeT3Keybindings replaces in-place by (command, when), dedupes extras, preserves unmanaged, appends unseen", () => {
    const existing = [
      { key: "cmd+1", command: "unmanaged.first" },
      { key: "old+z", command: "preview.zoomIn", when: "previewFocus" },
      { key: "cmd+2", command: "unmanaged.middle" },
      { key: "dup+z", command: "preview.zoomIn", when: "previewFocus" },
      { key: "old+f", command: "preview.find", when: "otherFocus" },
    ];
    const managed = [
      { key: "ctrl+=", command: "preview.zoomIn", when: "previewFocus" },
      { key: "ctrl++", command: "preview.zoomIn", when: "previewFocus" },
      { key: "ctrl+`", command: "terminal.toggle" },
    ];

    expect(mergeT3Keybindings(existing, managed)).toEqual([
      { key: "cmd+1", command: "unmanaged.first" },
      { key: "ctrl+=", command: "preview.zoomIn", when: "previewFocus" },
      { key: "ctrl++", command: "preview.zoomIn", when: "previewFocus" },
      { key: "cmd+2", command: "unmanaged.middle" },
      { key: "old+f", command: "preview.find", when: "otherFocus" },
      { key: "ctrl+`", command: "terminal.toggle" },
    ]);
  });

  test("mergePiSettings seeds defaults, keeps Pi state, overrides managed, and sets darwin shellPath only on darwin", () => {
    const defaults = { defaultModel: "claude-opus-5-5", defaultThinkingLevel: "high" };
    const managed = { tuiMode: "fullscreen" };
    const current = {
      defaultModel: "custom-model",
      lastChangelogVersion: "1.2.3",
      tuiMode: "inline",
    };

    const macResult = mergePiSettings(current, defaults, managed, "darwin");
    expect(macResult).toEqual({
      defaultModel: "custom-model",
      defaultThinkingLevel: "high",
      lastChangelogVersion: "1.2.3",
      tuiMode: "fullscreen",
      shellPath: "/opt/homebrew/bin/bash",
    });

    const linuxResult = mergePiSettings(current, defaults, managed, "linux");
    expect(linuxResult).toEqual({
      defaultModel: "custom-model",
      defaultThinkingLevel: "high",
      lastChangelogVersion: "1.2.3",
      tuiMode: "fullscreen",
    });
    expect("shellPath" in linuxResult).toBe(false);
  });
});

describe("mergeManaged end-to-end", () => {
  test("syncs T3 OP secret bins with 0600 mode and merges all 5 targets", () => {
    const repoRoot = makeTempDir("merge-repo-");
    const homeDir = makeTempDir("merge-home-");
    setupRepo(repoRoot);

    // Pre-populate T3 userdata dir, token, and sparse/existing target files
    mkdirSync(join(homeDir, ".t3", "userdata"), { recursive: true });
    writeText(
      join(homeDir, ".config", "op", "agent-service-account-token"),
      "  ops_secret_token_123\n",
    );
    writeJson(join(homeDir, "Library", "Application Support", "Tern", "settings.json"), {
      unmanaged_state: "keep-me",
      keybinds: { "stale+bind": "old_action" },
    });
    writeJson(join(homeDir, ".t3", "userdata", "client-settings.json"), {
      defaultTheme: "kanagawa",
      browserDefaultViewport: { _tag: "fixed", width: 1280, height: 720 },
    });
    writeText(join(homeDir, ".t3", "userdata", "settings.json"), "   \n");
    writeJson(join(homeDir, ".t3", "userdata", "keybindings.json"), [
      { key: "cmd+x", command: "custom.action" },
    ]);
    writeText(join(homeDir, ".pi", "agent", "settings.json"), "");

    const result = mergeManaged({ homeDir, repoRoot, platform: "darwin" });
    expect(result.changed).toBe(true);

    // Check secret bins
    const varB64 = Buffer.from("OP_SERVICE_ACCOUNT_TOKEN", "utf8").toString("base64url");
    for (const provider of ["antigravity", "opencode"]) {
      const provB64 = Buffer.from(provider, "utf8").toString("base64url");
      const binPath = join(
        homeDir,
        ".t3",
        "userdata",
        "secrets",
        `provider-env-${provB64}-${varB64}.bin`,
      );
      expect(readFileSync(binPath, "utf8")).toBe("ops_secret_token_123");
      if (process.platform !== "win32") {
        expect(statSync(binPath).mode & 0o777).toBe(0o600);
      }
    }

    // Check Tern shallow replace dropped stale keybind while keeping unmanaged state
    const tern = JSON.parse(
      readFileSync(
        join(homeDir, "Library", "Application Support", "Tern", "settings.json"),
        "utf8",
      ),
    ) as Record<string, unknown>;
    expect(tern.unmanaged_state).toBe("keep-me");
    expect(tern.keybinds).toEqual({
      "ctrl+space>q": "reload_config",
      "ctrl+h": "plugin.herdr.navigate_left",
    });

    // Check T3 client-settings discriminated union replaced cleanly without stale width/height
    const clientSettings = JSON.parse(
      readFileSync(join(homeDir, ".t3", "userdata", "client-settings.json"), "utf8"),
    ) as Record<string, unknown>;
    expect(clientSettings.defaultTheme).toBe("kanagawa");
    expect(clientSettings.browserDefaultViewport).toEqual({ _tag: "fill" });

    // Check T3 settings has redacted stub and NO plaintext token
    const t3SettingsRaw = readFileSync(join(homeDir, ".t3", "userdata", "settings.json"), "utf8");
    expect(t3SettingsRaw).not.toContain("ops_secret_token_123");
    const t3Settings = JSON.parse(t3SettingsRaw) as {
      providerInstances: Record<string, { environment: unknown[] }>;
    };
    expect(t3Settings.providerInstances.antigravity!.environment).toEqual([
      { name: "AGY_CLI_FORCE_FILE_TOKEN_STORAGE", value: "1", sensitive: false },
      {
        name: "ZDOTDIR",
        value: posix.join(homeDir, ".config", "zsh-agent"),
        sensitive: false,
      },
      { name: "OP_SERVICE_ACCOUNT_TOKEN", value: "", sensitive: true, valueRedacted: true },
    ]);
    expect(t3Settings.providerInstances.opencode!.environment).toEqual([
      {
        name: "BASH_ENV",
        value: posix.join(homeDir, ".config", "shell", "bash-agent-env.sh"),
        sensitive: false,
      },
      { name: "OP_SERVICE_ACCOUNT_TOKEN", value: "", sensitive: true, valueRedacted: true },
    ]);

    // Check Pi settings has NO trailing newline and has darwin shellPath
    const piRaw = readFileSync(join(homeDir, ".pi", "agent", "settings.json"), "utf8");
    expect(piRaw.endsWith("\n")).toBe(false);
    const piSettings = JSON.parse(piRaw) as Record<string, unknown>;
    expect(piSettings.defaultModel).toBe("claude-opus-5-5");
    expect(piSettings.shellPath).toBe("/opt/homebrew/bin/bash");

    // Second run is a clean idempotent no-op
    let secondDiffOut = "";
    const second = mergeManaged({
      homeDir,
      repoRoot,
      platform: "darwin",
      diff: true,
      stdout: {
        write(chunk: string | Uint8Array): boolean {
          secondDiffOut += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
          return true;
        },
      },
    });
    expect(second.changed).toBe(false);
    expect(secondDiffOut).toBe("");
  });

  test("--diff is strictly read-only and never leaks secret values", () => {
    const repoRoot = makeTempDir("merge-diff-repo-");
    const homeDir = makeTempDir("merge-diff-home-");
    setupRepo(repoRoot);

    mkdirSync(join(homeDir, ".t3", "userdata"), { recursive: true });
    writeText(
      join(homeDir, ".config", "op", "agent-service-account-token"),
      "super_secret_ops_token",
    );

    let output = "";
    const result = mergeManaged({
      homeDir,
      repoRoot,
      platform: "linux",
      diff: true,
      stdout: {
        write(chunk: string | Uint8Array): boolean {
          output += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
          return true;
        },
      },
    });

    expect(result.changed).toBe(true);
    expect(output).toContain("value redacted");
    expect(output).not.toContain("super_secret_ops_token");
    expect(existsSync(join(homeDir, ".t3", "userdata", "secrets"))).toBe(false);
    expect(existsSync(join(homeDir, ".t3", "userdata", "settings.json"))).toBe(false);
    expect(existsSync(join(homeDir, ".config", "tern", "settings.json"))).toBe(false);
    expect(existsSync(join(homeDir, ".pi", "agent", "settings.json"))).toBe(false);
  });

  test("skips T3 targets when ~/.t3/userdata does not exist", () => {
    const repoRoot = makeTempDir("merge-not3-repo-");
    const homeDir = makeTempDir("merge-not3-home-");
    setupRepo(repoRoot);

    const result = mergeManaged({ homeDir, repoRoot, platform: "linux" });
    expect(result.secrets).toEqual([]);
    expect(
      result.targets.filter((t) => t.name.startsWith("t3-")).every((t) => t.action === "skipped"),
    ).toBe(true);
    expect(existsSync(join(homeDir, ".t3"))).toBe(false);
    expect(existsSync(join(homeDir, ".config", "tern", "settings.json"))).toBe(true);
    expect(existsSync(join(homeDir, ".pi", "agent", "settings.json"))).toBe(true);
  });

  test("enforces 0600 on t3-settings even when JSON content is already unchanged", () => {
    const repoRoot = makeTempDir("merge-chmod-repo-");
    const homeDir = makeTempDir("merge-chmod-home-");
    setupRepo(repoRoot);

    mkdirSync(join(homeDir, ".t3", "userdata"), { recursive: true });
    // First apply creates all targets including 0600 t3-settings
    mergeManaged({ homeDir, repoRoot, platform: "darwin" });

    const t3SettingsPath = join(homeDir, ".t3", "userdata", "settings.json");
    chmodSync(t3SettingsPath, 0o644);
    expect(statSync(t3SettingsPath).mode & 0o777).toBe(0o644);

    // --diff reports the permission drift without mutating mode
    let diffOut = "";
    const diffRes = mergeManaged({
      homeDir,
      repoRoot,
      platform: "darwin",
      diff: true,
      stdout: {
        write(chunk: string | Uint8Array): boolean {
          diffOut += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
          return true;
        },
      },
    });
    expect(diffRes.changed).toBe(true);
    expect(diffRes.targets.find((t) => t.name === "t3-settings")?.action).toBe("updated");
    expect(diffOut).toContain("mode 0644");
    expect(diffOut).toContain("mode 0600");
    expect(statSync(t3SettingsPath).mode & 0o777).toBe(0o644);

    // Apply fixes permissions back to 0600
    const applyRes = mergeManaged({ homeDir, repoRoot, platform: "darwin" });
    expect(applyRes.changed).toBe(true);
    expect(applyRes.targets.find((t) => t.name === "t3-settings")?.action).toBe("updated");
    expect(statSync(t3SettingsPath).mode & 0o777).toBe(0o600);

    // Subsequent run is clean
    const cleanRes = mergeManaged({ homeDir, repoRoot, platform: "darwin" });
    expect(cleanRes.changed).toBe(false);
  });
});
