import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vite-plus/test";
import { parseWallpapersToml, syncWallpapers } from "./sync-wallpapers.js";
import { useTempDirs } from "./test-helpers.js";

const makeTempDir = useTempDirs();

describe("parseWallpapersToml", () => {
  test("parses variants, multi-line arrays, optional sha256, and comments", () => {
    const toml = `
# Header comment
[gruvbox]
files = [
  { name = "background-1.jpg", url = "https://example.com/gruvbox-1.jpg" }, # trailing comment
]

[catppuccin]
files = [
  { name = "background-2.png", url = "https://example.com/cat-2.png", sha256 = "deadbeef" },
  { url = 'https://example.com/cat-3.png', name = 'background-3.png' }
]
`;
    expect(parseWallpapersToml(toml)).toEqual([
      { variant: "gruvbox", name: "background-1.jpg", url: "https://example.com/gruvbox-1.jpg" },
      {
        variant: "catppuccin",
        name: "background-2.png",
        url: "https://example.com/cat-2.png",
        sha256: "deadbeef",
      },
      { variant: "catppuccin", name: "background-3.png", url: "https://example.com/cat-3.png" },
    ]);
  });

  test("handles TOML 1.0 unicode escapes, multiline strings, and array-of-tables", () => {
    const toml = `
[cafe]
files = [
  { name = "caf\\u00e9.jpg", url = """https://example.com/cafe.jpg#v=1""" },
]

[[nord.files]]
name = "aurora.png"
url = "https://example.com/aurora.png"
`;
    expect(parseWallpapersToml(toml)).toEqual([
      { variant: "cafe", name: "café.jpg", url: "https://example.com/cafe.jpg#v=1" },
      { variant: "nord", name: "aurora.png", url: "https://example.com/aurora.png" },
    ]);
  });

  test("rejects empty variant headers, unknown keys, missing required fields, non-tables, and invalid sha256", () => {
    expect(() =>
      parseWallpapersToml(`[""]\nfiles = [{ name = "a.jpg", url = "https://x" }]\n`),
    ).toThrow(/Empty variant section header/);
    expect(() => parseWallpapersToml(`nord = 2027-01-02\n`)).toThrow(/Expected table for \[nord\]/);
    expect(() => parseWallpapersToml(`[nord]\nextra = "nope"\nfiles = []\n`)).toThrow(
      /Unexpected key 'extra'/,
    );
    expect(() =>
      parseWallpapersToml(`[nord]\nfiles = [{ name = "a.jpg", url = "https://x", sha = "abc" }]\n`),
    ).toThrow(/Unexpected key 'sha'/);
    expect(() => parseWallpapersToml(`[nord]\nfiles = [{ name = "a.jpg" }]\n`)).toThrow(
      /missing required 'name' or 'url'/,
    );
    expect(() =>
      parseWallpapersToml(
        `[nord]\nfiles = [{ name = "a.jpg", url = "https://x", sha256 = 123 }]\n`,
      ),
    ).toThrow(/invalid 'sha256'/);
  });
});

describe("syncWallpapers", () => {
  test("skips on t3flare or headless linux without fetching", async () => {
    const repoRoot = makeTempDir("wp-skip-repo-");
    const homeDir = makeTempDir("wp-skip-home-");
    const marker = join(homeDir, "t3flare-marker");
    writeFileSync(marker, "");

    let calls = 0;
    const fetchFn: typeof globalThis.fetch = async () => {
      calls++;
      return new Response("img");
    };

    const t3flareRes = await syncWallpapers({
      homeDir,
      repoRoot,
      platform: "darwin",
      t3flareMarkerPath: marker,
      fetchFn,
    });
    expect(t3flareRes).toEqual({
      skipped: true,
      reason: "t3flare",
      downloaded: [],
      existing: [],
    });

    const headlessRes = await syncWallpapers({
      homeDir,
      repoRoot,
      platform: "linux",
      env: {},
      t3flareMarkerPath: join(homeDir, "nonexistent-marker"),
      fetchFn,
    });
    expect(headlessRes).toEqual({
      skipped: true,
      reason: "headless-linux",
      downloaded: [],
      existing: [],
    });
    expect(calls).toBe(0);
  });

  test("downloads missing files, verifies sha256, skips existing, and runs on GUI linux", async () => {
    const repoRoot = makeTempDir("wp-dl-repo-");
    const homeDir = makeTempDir("wp-dl-home-");

    const img1 = Buffer.from("fake-jpeg-bytes-1");
    const img2 = Buffer.from("fake-png-bytes-2");
    const sha2 = createHash("sha256").update(img2).digest("hex");

    mkdirSync(join(repoRoot, "themes"), { recursive: true });
    writeFileSync(
      join(repoRoot, "themes", "wallpapers.toml"),
      `[gruvbox]
files = [
  { name = "background-1.jpg", url = "https://example.test/1.jpg" },
]

[nord]
files = [
  { name = "background-1.png", url = "https://example.test/2.png", sha256 = "${sha2}" },
  { name = "background-2.jpg", url = "https://example.test/existing.jpg" },
]
`,
    );

    const existingDst = join(homeDir, ".themes", "nord", "backgrounds", "background-2.jpg");
    mkdirSync(join(homeDir, ".themes", "nord", "backgrounds"), { recursive: true });
    writeFileSync(existingDst, "already-here");

    const fetchedUrls: string[] = [];
    const fetchFn: typeof globalThis.fetch = async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      fetchedUrls.push(url);
      if (url.endsWith("/1.jpg")) return new Response(img1, { status: 200 });
      if (url.endsWith("/2.png")) return new Response(img2, { status: 200 });
      return new Response("not found", { status: 404 });
    };

    const res = await syncWallpapers({
      homeDir,
      repoRoot,
      platform: "linux",
      env: { WAYLAND_DISPLAY: "wayland-1" },
      t3flareMarkerPath: join(homeDir, "no-t3flare"),
      fetchFn,
    });

    expect(res.skipped).toBe(false);
    expect(res.existing).toEqual([existingDst]);
    expect(res.downloaded.sort()).toEqual(
      [
        join(homeDir, ".themes", "gruvbox", "backgrounds", "background-1.jpg"),
        join(homeDir, ".themes", "nord", "backgrounds", "background-1.png"),
      ].sort(),
    );
    expect(fetchedUrls.sort()).toEqual([
      "https://example.test/1.jpg",
      "https://example.test/2.png",
    ]);
    expect(
      readFileSync(join(homeDir, ".themes", "gruvbox", "backgrounds", "background-1.jpg")),
    ).toEqual(img1);
    expect(readFileSync(existingDst, "utf8")).toBe("already-here");
  });

  test("rejects sha256 mismatch without leaving partial file", async () => {
    const repoRoot = makeTempDir("wp-badsha-repo-");
    const homeDir = makeTempDir("wp-badsha-home-");

    mkdirSync(join(repoRoot, "themes"), { recursive: true });
    writeFileSync(
      join(repoRoot, "themes", "wallpapers.toml"),
      `[dracula]
files = [
  { name = "background-1.jpg", url = "https://example.test/bad.jpg", sha256 = "0000000000000000000000000000000000000000000000000000000000000000" },
]
`,
    );

    const fetchFn: typeof globalThis.fetch = async () => new Response("corrupted", { status: 200 });

    await expect(
      syncWallpapers({
        homeDir,
        repoRoot,
        platform: "darwin",
        t3flareMarkerPath: join(homeDir, "no-t3flare"),
        fetchFn,
      }),
    ).rejects.toThrow(/SHA-256 mismatch/);

    expect(existsSync(join(homeDir, ".themes", "dracula", "backgrounds", "background-1.jpg"))).toBe(
      false,
    );
  });
});
