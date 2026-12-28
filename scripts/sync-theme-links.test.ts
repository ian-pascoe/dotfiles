import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readlinkSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { syncThemeLinks } from "./sync-theme-links.js";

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

describe("syncThemeLinks", () => {
  test("skips all links on Windows", () => {
    const repoRoot = makeTempDir("links-win-repo-");
    const homeDir = makeTempDir("links-win-home-");
    mkdirSync(join(repoRoot, "themes", "nord", "yazi", "flavors", "nord.yazi"), {
      recursive: true,
    });

    const res = syncThemeLinks({ homeDir, repoRoot, platform: "win32" });
    expect(res).toEqual({
      skipped: true,
      reason: "windows",
      yaziFlavors: [],
      activeThemePointers: [],
      pruned: [],
    });
    expect(existsSync(join(homeDir, ".config"))).toBe(false);
  });

  test("creates yazi flavor symlinks and macOS-scoped active-theme pointers idempotently", () => {
    const repoRoot = makeTempDir("links-mac-repo-");
    const homeDir = makeTempDir("links-mac-home-");

    for (const variant of ["nord", "kanagawa"]) {
      mkdirSync(join(repoRoot, "themes", variant, "yazi", "flavors", `${variant}.yazi`), {
        recursive: true,
      });
    }
    // Non-theme dirs and variants without yazi flavors are ignored
    mkdirSync(join(repoRoot, "themes", "docs"), { recursive: true });
    mkdirSync(join(repoRoot, "themes", "tokyo-night"), { recursive: true });

    // Pre-create a stale flavor symlink and a user-owned external flavor symlink
    const flavorsDir = join(homeDir, ".config", "yazi", "flavors");
    mkdirSync(flavorsDir, { recursive: true });
    symlinkSync(
      join(homeDir, ".themes", "deleted-theme", "yazi", "flavors", "deleted-theme.yazi"),
      join(flavorsDir, "deleted-theme.yazi"),
    );
    symlinkSync("/opt/custom/my-flavor.yazi", join(flavorsDir, "my-flavor.yazi"));

    const first = syncThemeLinks({ homeDir, repoRoot, platform: "darwin" });
    expect(first.skipped).toBe(false);
    expect(first.yaziFlavors.map((l) => l.action)).toEqual(["created", "created"]);
    expect(first.activeThemePointers).toHaveLength(6);
    expect(first.pruned).toEqual([join(flavorsDir, "deleted-theme.yazi")]);

    // Verify flavor targets match ~/.themes/<variant>/yazi/flavors/<variant>.yazi
    expect(readlinkSync(join(flavorsDir, "nord.yazi"))).toBe(
      join(homeDir, ".themes", "nord", "yazi", "flavors", "nord.yazi"),
    );
    // Custom external flavor untouched
    expect(readlinkSync(join(flavorsDir, "my-flavor.yazi"))).toBe("/opt/custom/my-flavor.yazi");

    // Verify macOS Tern pointer created and Linux Tern pointer NOT created
    expect(
      readlinkSync(
        join(homeDir, "Library", "Application Support", "Tern", "themes", "current.json"),
      ),
    ).toBe(join(homeDir, ".config", "theme", "tern.json"));
    expect(existsSync(join(homeDir, ".config", "tern", "themes", "current.json"))).toBe(false);

    // Verify common active pointers
    expect(readlinkSync(join(homeDir, ".config", "bat", "themes", "current.tmTheme"))).toBe(
      join(homeDir, ".config", "theme", "bat.tmTheme"),
    );
    expect(readlinkSync(join(homeDir, ".config", "btop", "themes", "current.theme"))).toBe(
      join(homeDir, ".config", "theme", "btop.theme"),
    );
    expect(readlinkSync(join(homeDir, ".config", "k9s", "skins", "current.yaml"))).toBe(
      join(homeDir, ".config", "theme", "k9s.yaml"),
    );
    expect(readlinkSync(join(homeDir, ".config", "lsd", "colors.yaml"))).toBe(
      join(homeDir, ".config", "theme", "lsd.yaml"),
    );
    expect(readlinkSync(join(homeDir, ".config", "yazi", "theme.toml"))).toBe(
      join(homeDir, ".config", "theme", "yazi", "theme.toml"),
    );

    // Second run is a clean no-op
    const second = syncThemeLinks({ homeDir, repoRoot, platform: "darwin" });
    expect(second.yaziFlavors.every((l) => l.action === "unchanged")).toBe(true);
    expect(second.activeThemePointers.every((l) => l.action === "unchanged")).toBe(true);
    expect(second.pruned).toEqual([]);
  });

  test("uses Linux Tern pointer path on Linux", () => {
    const repoRoot = makeTempDir("links-linux-repo-");
    const homeDir = makeTempDir("links-linux-home-");

    const res = syncThemeLinks({ homeDir, repoRoot, platform: "linux" });
    expect(res.skipped).toBe(false);
    expect(res.activeThemePointers).toHaveLength(6);
    const linuxTernLink = join(homeDir, ".config", "tern", "themes", "current.json");
    expect(lstatSync(linuxTernLink).isSymbolicLink()).toBe(true);
    expect(readlinkSync(linuxTernLink)).toBe(join(homeDir, ".config", "theme", "tern.json"));
    expect(existsSync(join(homeDir, "Library"))).toBe(false);
  });
});
