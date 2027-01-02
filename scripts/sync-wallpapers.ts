import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { atomicWriteFile, isDirectExecution } from "./lib.ts";

export interface WallpaperEntry {
  variant: string;
  name: string;
  url: string;
  sha256?: string;
}

export interface SyncWallpapersOptions {
  homeDir?: string;
  repoRoot?: string;
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  t3flareMarkerPath?: string;
  concurrency?: number;
  fetchFn?: typeof globalThis.fetch;
}

export interface SyncWallpapersResult {
  skipped: boolean;
  reason?: "t3flare" | "headless-linux";
  downloaded: string[];
  existing: string[];
}

const DEFAULT_REPO_ROOT = resolve(import.meta.dirname, "..");

interface BunTomlRuntime {
  TOML?: {
    parse(input: string): unknown;
  };
}

const ALLOWED_FILE_KEYS = new Set(["name", "url", "sha256"]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function parseTomlDocument(content: string): unknown {
  const bunRuntime = (globalThis as { Bun?: BunTomlRuntime }).Bun;
  if (!bunRuntime?.TOML?.parse) {
    throw new Error("scripts/sync-wallpapers.ts requires the Bun runtime (Bun.TOML.parse)");
  }
  return bunRuntime.TOML.parse(content);
}

export function parseWallpapersToml(content: string): WallpaperEntry[] {
  const doc = parseTomlDocument(content);
  if (!isPlainObject(doc)) {
    throw new Error("Expected TOML document root to be a table");
  }

  const entries: WallpaperEntry[] = [];
  for (const [variant, section] of Object.entries(doc)) {
    if (variant.trim().length === 0) {
      throw new Error("Empty variant section header");
    }
    if (!isPlainObject(section)) {
      throw new Error(`Expected table for [${variant}]`);
    }
    for (const key of Object.keys(section)) {
      if (key !== "files") {
        throw new Error(`Unexpected key '${key}' in [${variant}]`);
      }
    }
    if (!Array.isArray(section.files)) {
      throw new Error(`Expected 'files' array in [${variant}]`);
    }
    for (const item of section.files) {
      if (!isPlainObject(item)) {
        throw new Error(`Expected table entry in [${variant}].files`);
      }
      for (const key of Object.keys(item)) {
        if (!ALLOWED_FILE_KEYS.has(key)) {
          throw new Error(`Unexpected key '${key}' in [${variant}].files entry`);
        }
      }
      if (
        typeof item.name !== "string" ||
        item.name.length === 0 ||
        typeof item.url !== "string" ||
        item.url.length === 0
      ) {
        throw new Error(`Wallpaper entry in [${variant}] missing required 'name' or 'url'`);
      }
      const entry: WallpaperEntry = {
        variant,
        name: item.name,
        url: item.url,
      };
      if (item.sha256 !== undefined) {
        if (typeof item.sha256 !== "string" || item.sha256.length === 0) {
          throw new Error(`Wallpaper entry in [${variant}] has invalid 'sha256'`);
        }
        entry.sha256 = item.sha256;
      }
      entries.push(entry);
    }
  }

  return entries;
}

function shouldSkip(
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
  t3flareMarkerPath: string,
): "t3flare" | "headless-linux" | null {
  if (existsSync(t3flareMarkerPath)) return "t3flare";
  if (platform === "linux") {
    const hasGui =
      Boolean(env.DISPLAY?.trim()) ||
      Boolean(env.WAYLAND_DISPLAY?.trim()) ||
      Boolean(env.XDG_CURRENT_DESKTOP?.trim());
    if (!hasGui) return "headless-linux";
  }
  return null;
}

export async function syncWallpapers(
  options: SyncWallpapersOptions = {},
): Promise<SyncWallpapersResult> {
  const homeDir = options.homeDir ?? homedir();
  const repoRoot = options.repoRoot ?? DEFAULT_REPO_ROOT;
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;
  const t3flareMarkerPath = options.t3flareMarkerPath ?? "/var/lib/t3flare";
  const concurrency = Math.max(1, options.concurrency ?? 8);
  const fetchFn = options.fetchFn ?? globalThis.fetch;

  const skipReason = shouldSkip(platform, env, t3flareMarkerPath);
  if (skipReason) {
    return { skipped: true, reason: skipReason, downloaded: [], existing: [] };
  }

  const manifestPath = join(repoRoot, "themes", "wallpapers.toml");
  const entries = parseWallpapersToml(readFileSync(manifestPath, "utf8"));

  const existing: string[] = [];
  const missing: { entry: WallpaperEntry; dst: string }[] = [];

  for (const entry of entries) {
    const dst = join(homeDir, ".themes", entry.variant, "backgrounds", entry.name);
    if (existsSync(dst)) {
      existing.push(dst);
    } else {
      missing.push({ entry, dst });
    }
  }

  const downloaded: string[] = [];
  const errors: string[] = [];
  let cursor = 0;

  const worker = async (): Promise<void> => {
    while (cursor < missing.length) {
      const idx = cursor++;
      const item = missing[idx]!;
      try {
        const response = await fetchFn(item.entry.url);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status} ${response.statusText}`);
        }
        const buf = Buffer.from(await response.arrayBuffer());
        if (item.entry.sha256) {
          const actual = createHash("sha256").update(buf).digest("hex");
          if (actual.toLowerCase() !== item.entry.sha256.toLowerCase()) {
            throw new Error(
              `SHA-256 mismatch for ${item.entry.variant}/${item.entry.name}: expected ${item.entry.sha256}, got ${actual}`,
            );
          }
        }
        atomicWriteFile(item.dst, buf);
        downloaded.push(item.dst);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.push(`${item.entry.variant}/${item.entry.name} (${item.entry.url}): ${message}`);
      }
    }
  };

  const workerCount = Math.min(concurrency, missing.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  if (errors.length > 0) {
    throw new Error(`Failed to download ${errors.length} wallpaper(s):\n${errors.join("\n")}`);
  }

  return { skipped: false, downloaded, existing };
}

if (isDirectExecution(import.meta.url)) {
  syncWallpapers().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
