import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { syncT3AntigravityMcp } from "./sync-t3-antigravity-mcp.js";

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("syncT3AntigravityMcp", () => {
  test("skips on Windows and when providers dir is absent", () => {
    const homeDir = makeTempDir("t3-mcp-skip-");
    expect(syncT3AntigravityMcp({ homeDir, platform: "win32" })).toEqual({
      skipped: true,
      reason: "windows",
      configLinked: [],
      authLinked: [],
    });
    expect(syncT3AntigravityMcp({ homeDir, platform: "darwin" })).toEqual({
      skipped: true,
      reason: "no-providers-dir",
      configLinked: [],
      authLinked: [],
    });
  });

  test("force-links mcp_config.json and soft-links mcp_oauth_tokens.json across profiles", () => {
    const homeDir = makeTempDir("t3-mcp-");
    const configSrc = join(homeDir, ".gemini", "config", "mcp_config.json");
    const authSrc = join(homeDir, ".gemini", "antigravity-cli", "mcp_oauth_tokens.json");
    mkdirSync(join(homeDir, ".gemini", "config"), { recursive: true });
    mkdirSync(join(homeDir, ".gemini", "antigravity-cli"), { recursive: true });
    writeFileSync(configSrc, '{"mcpServers":{}}\n');
    writeFileSync(authSrc, '{"token":"abc"}\n');

    const providersDir = join(homeDir, ".t3", "userdata", "providers", "antigravity");
    const profileA = join(providersDir, "profile-a");
    const profileB = join(providersDir, "profile-b");
    mkdirSync(join(profileA, "antigravity-acp"), { recursive: true });
    mkdirSync(join(profileA, "config"), { recursive: true });
    // Stale regular file in profile-a/config/mcp_config.json must be replaced
    writeFileSync(join(profileA, "config", "mcp_config.json"), "stale");

    // profile-b has an existing mcp_oauth_tokens.json file which must NOT be replaced
    mkdirSync(join(profileB, "antigravity-acp"), { recursive: true });
    writeFileSync(join(profileB, "antigravity-acp", "mcp_oauth_tokens.json"), "existing-auth");

    // Non-directory file under providersDir should be ignored
    writeFileSync(join(providersDir, "ignore.txt"), "not a profile");

    const first = syncT3AntigravityMcp({ homeDir, platform: "darwin" });
    expect(first.skipped).toBe(false);
    expect(first.configLinked).toEqual([
      join(profileA, "config", "mcp_config.json"),
      join(profileB, "config", "mcp_config.json"),
    ]);
    expect(first.authLinked).toEqual([join(profileA, "antigravity-acp", "mcp_oauth_tokens.json")]);

    expect(readlinkSync(join(profileA, "config", "mcp_config.json"))).toBe(configSrc);
    expect(readlinkSync(join(profileB, "config", "mcp_config.json"))).toBe(configSrc);
    expect(readlinkSync(join(profileA, "antigravity-acp", "mcp_oauth_tokens.json"))).toBe(authSrc);
    // Existing auth file untouched
    expect(
      lstatSync(join(profileB, "antigravity-acp", "mcp_oauth_tokens.json")).isSymbolicLink(),
    ).toBe(false);
    expect(readFileSync(join(profileB, "antigravity-acp", "mcp_oauth_tokens.json"), "utf8")).toBe(
      "existing-auth",
    );

    // Profile without antigravity-acp dir does not get auth symlink
    const profileC = join(providersDir, "profile-c");
    mkdirSync(profileC, { recursive: true });
    // Broken symlink for auth in profile-a should still be left alone; verify idempotency
    const second = syncT3AntigravityMcp({ homeDir, platform: "darwin" });
    expect(second.configLinked).toEqual([join(profileC, "config", "mcp_config.json")]);
    expect(second.authLinked).toEqual([]);
    expect(existsSync(join(profileC, "antigravity-acp"))).toBe(false);

    // Stale wrong symlink for mcp_config.json gets corrected
    rmSync(join(profileC, "config", "mcp_config.json"));
    symlinkSync("/wrong/path", join(profileC, "config", "mcp_config.json"));
    const third = syncT3AntigravityMcp({ homeDir, platform: "darwin" });
    expect(third.configLinked).toEqual([join(profileC, "config", "mcp_config.json")]);
    expect(readlinkSync(join(profileC, "config", "mcp_config.json"))).toBe(configSrc);
  });
});
