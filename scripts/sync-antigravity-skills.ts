import { randomBytes } from "node:crypto";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export interface SyncAntigravitySkillsOptions {
  homeDir?: string;
  platform?: NodeJS.Platform;
}

export interface SyncAntigravitySkillsResult {
  skipped: boolean;
  reason?: "windows" | "no-source";
  synced: string[];
  pruned: string[];
  untouched: string[];
}

const MANIFEST_NAME = ".synced-from-agents";
const LEGACY_REL_PREFIX = "../../../.agents/skills/";

function isLegacyAgentsSymlink(linkTarget: string, srcDir: string): boolean {
  return linkTarget.startsWith(LEGACY_REL_PREFIX) || linkTarget.startsWith(`${srcDir}/`);
}

function readManifest(manifestPath: string): Set<string> {
  try {
    if (!statSync(manifestPath).isFile()) return new Set();
    return new Set(
      readFileSync(manifestPath, "utf8")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0),
    );
  } catch {
    return new Set();
  }
}

function isSafeSkillName(name: string): boolean {
  return (
    name.length > 0 && !name.includes("/") && !name.includes("\\") && name !== "." && name !== ".."
  );
}

export function syncAntigravitySkills(
  options: SyncAntigravitySkillsOptions = {},
): SyncAntigravitySkillsResult {
  const homeDir = options.homeDir ?? homedir();
  const platform = options.platform ?? process.platform;

  if (platform === "win32") {
    return {
      skipped: true,
      reason: "windows",
      synced: [],
      pruned: [],
      untouched: [],
    };
  }

  const src = join(homeDir, ".agents", "skills");
  const dst = join(homeDir, ".gemini", "config", "skills");
  const manifestPath = join(dst, MANIFEST_NAME);

  let srcIsDir = false;
  try {
    srcIsDir = statSync(src).isDirectory();
  } catch {
    srcIsDir = false;
  }
  if (!srcIsDir) {
    return {
      skipped: true,
      reason: "no-source",
      synced: [],
      pruned: [],
      untouched: [],
    };
  }

  mkdirSync(dst, { recursive: true });

  const prevManifest = readManifest(manifestPath);
  const nextManifest = new Set<string>();
  const synced: string[] = [];
  const pruned: string[] = [];
  const untouched: string[] = [];

  for (const name of readdirSync(src).sort()) {
    const dir = join(src, name);
    try {
      if (!statSync(dir).isDirectory()) continue;
      if (!statSync(join(dir, "SKILL.md")).isFile()) continue;
    } catch {
      continue;
    }

    const target = join(dst, name);
    let targetLstat: ReturnType<typeof lstatSync> | null = null;
    try {
      targetLstat = lstatSync(target);
    } catch {
      targetLstat = null;
    }

    if (targetLstat) {
      if (targetLstat.isSymbolicLink()) {
        const linkTarget = readlinkSync(target);
        if (isLegacyAgentsSymlink(linkTarget, src)) {
          unlinkSync(target);
        } else {
          untouched.push(name);
          continue;
        }
      } else if (!prevManifest.has(name)) {
        // Leave Antigravity-installed or dot_gemini-owned skills untouched.
        untouched.push(name);
        continue;
      }
    }

    rmSync(target, { recursive: true, force: true });
    cpSync(dir, target, {
      recursive: true,
      dereference: true,
      preserveTimestamps: true,
    });
    nextManifest.add(name);
    synced.push(name);
  }

  // Prune legacy symlinks pointing into ~/.agents/skills whose skill is gone.
  for (const entry of readdirSync(dst).sort()) {
    const entryPath = join(dst, entry);
    try {
      if (!lstatSync(entryPath).isSymbolicLink()) continue;
      const linkTarget = readlinkSync(entryPath);
      if (isLegacyAgentsSymlink(linkTarget, src)) {
        unlinkSync(entryPath);
        pruned.push(entry);
      }
    } catch {
      // Ignore transient entries.
    }
  }

  // Prune previously synced copies removed from ~/.agents/skills.
  for (const old of [...prevManifest].sort()) {
    if (!isSafeSkillName(old)) continue;
    if (!nextManifest.has(old)) {
      const stalePath = join(dst, old);
      if (existsSync(stalePath)) {
        rmSync(stalePath, { recursive: true, force: true });
        pruned.push(old);
      }
    }
  }

  const manifestContent = nextManifest.size > 0 ? `${[...nextManifest].sort().join("\n")}\n` : "";
  const tmpManifest = join(
    dst,
    `${MANIFEST_NAME}.${process.pid}.${randomBytes(6).toString("hex")}`,
  );
  try {
    writeFileSync(tmpManifest, manifestContent, "utf8");
    renameSync(tmpManifest, manifestPath);
  } catch (error) {
    try {
      unlinkSync(tmpManifest);
    } catch {
      // Ignore cleanup failure.
    }
    throw error;
  }

  return {
    skipped: false,
    synced,
    pruned,
    untouched,
  };
}

function main(): void {
  syncAntigravitySkills();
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
  main();
}
