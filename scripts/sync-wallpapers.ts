import { createHash, randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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

function stripTomlComment(line: string): string {
  let quote: '"' | "'" | null = null;
  let escaped = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quote === '"') {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        quote = null;
      }
    } else if (quote === "'") {
      if (ch === "'") quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "#") {
      return line.slice(0, i);
    }
  }
  return line;
}

function parseTomlString(input: string, start: number): { value: string; next: number } {
  const quote = input[start];
  if (quote === "'") {
    const end = input.indexOf("'", start + 1);
    if (end === -1) throw new Error(`Unterminated single-quoted TOML string at offset ${start}`);
    return { value: input.slice(start + 1, end), next: end + 1 };
  }
  if (quote !== '"') {
    throw new Error(`Expected quoted TOML string at offset ${start}`);
  }
  let out = "";
  let i = start + 1;
  while (i < input.length) {
    const ch = input[i]!;
    if (ch === '"') {
      return { value: out, next: i + 1 };
    }
    if (ch === "\\") {
      const esc = input[i + 1];
      if (esc === undefined) throw new Error("Unterminated escape in TOML string");
      switch (esc) {
        case '"':
          out += '"';
          break;
        case "\\":
          out += "\\";
          break;
        case "n":
          out += "\n";
          break;
        case "r":
          out += "\r";
          break;
        case "t":
          out += "\t";
          break;
        default:
          out += esc;
      }
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  throw new Error(`Unterminated double-quoted TOML string at offset ${start}`);
}

function skipWsAndCommas(input: string, start: number): number {
  let i = start;
  while (i < input.length && /[\s,]/.test(input[i]!)) i++;
  return i;
}

function skipWs(input: string, start: number): number {
  let i = start;
  while (i < input.length && /\s/.test(input[i]!)) i++;
  return i;
}

function parseInlineTable(
  input: string,
  start: number,
): {
  record: Record<string, string>;
  next: number;
} {
  if (input[start] !== "{") {
    throw new Error(`Expected '{' at offset ${start}`);
  }
  const record: Record<string, string> = {};
  let i = skipWs(input, start + 1);
  while (i < input.length && input[i] !== "}") {
    const keyStart = i;
    while (i < input.length && /[A-Za-z0-9_-]/.test(input[i]!)) i++;
    const key = input.slice(keyStart, i);
    if (!key) throw new Error(`Expected key in inline table at offset ${keyStart}`);
    i = skipWs(input, i);
    if (input[i] !== "=") throw new Error(`Expected '=' after '${key}' at offset ${i}`);
    i = skipWs(input, i + 1);
    const { value, next } = parseTomlString(input, i);
    record[key] = value;
    i = skipWsAndCommas(input, next);
  }
  if (input[i] !== "}") throw new Error(`Unterminated inline table starting at offset ${start}`);
  return { record, next: i + 1 };
}

export function parseWallpapersToml(content: string): WallpaperEntry[] {
  const cleaned = content.split(/\r?\n/).map(stripTomlComment).join("\n");

  const entries: WallpaperEntry[] = [];
  let i = 0;
  let currentVariant: string | null = null;

  while (i < cleaned.length) {
    i = skipWs(cleaned, i);
    if (i >= cleaned.length) break;

    if (cleaned[i] === "[") {
      const close = cleaned.indexOf("]", i + 1);
      if (close === -1) throw new Error(`Unterminated section header at offset ${i}`);
      const rawHeader = cleaned.slice(i + 1, close).trim();
      if (
        (rawHeader.startsWith('"') && rawHeader.endsWith('"')) ||
        (rawHeader.startsWith("'") && rawHeader.endsWith("'"))
      ) {
        currentVariant = rawHeader.slice(1, -1);
      } else {
        currentVariant = rawHeader;
      }
      if (!currentVariant) throw new Error(`Empty section header at offset ${i}`);
      i = close + 1;
      continue;
    }

    const keyStart = i;
    while (i < cleaned.length && /[A-Za-z0-9_-]/.test(cleaned[i]!)) i++;
    const key = cleaned.slice(keyStart, i);
    if (key !== "files") {
      throw new Error(`Unexpected key '${key || cleaned[i]}' at offset ${keyStart}`);
    }
    if (!currentVariant) {
      throw new Error(`'files' declared before any [variant] header at offset ${keyStart}`);
    }
    i = skipWs(cleaned, i);
    if (cleaned[i] !== "=") throw new Error(`Expected '=' after 'files' at offset ${i}`);
    i = skipWs(cleaned, i + 1);
    if (cleaned[i] !== "[") throw new Error(`Expected '[' for 'files' array at offset ${i}`);
    i++;

    while (i < cleaned.length) {
      i = skipWsAndCommas(cleaned, i);
      if (cleaned[i] === "]") {
        i++;
        break;
      }
      const { record, next } = parseInlineTable(cleaned, i);
      i = next;
      if (!record.name || !record.url) {
        throw new Error(`Wallpaper entry in [${currentVariant}] missing required 'name' or 'url'`);
      }
      const entry: WallpaperEntry = {
        variant: currentVariant,
        name: record.name,
        url: record.url,
      };
      if (record.sha256) entry.sha256 = record.sha256;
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

function atomicWriteBuffer(dst: string, data: Buffer): void {
  mkdirSync(dirname(dst), { recursive: true });
  const tmp = `${dst}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    writeFileSync(tmp, data);
    renameSync(tmp, dst);
  } catch (error) {
    try {
      unlinkSync(tmp);
    } catch {
      // Ignore cleanup errors.
    }
    throw error;
  }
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
        atomicWriteBuffer(item.dst, buf);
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

async function main(): Promise<void> {
  await syncWallpapers();
}

function isDirectExecution(): boolean {
  if (!process.argv[1]) return false;
  try {
    const selfPath = realpathSync(fileURLToPath(import.meta.url));
    const entryPath = realpathSync(process.argv[1]);
    return process.platform === "win32"
      ? selfPath.toLowerCase() === entryPath.toLowerCase()
      : selfPath === entryPath;
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
