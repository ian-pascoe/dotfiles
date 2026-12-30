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
import { syncAntigravitySkills } from "./sync-antigravity-skills.js";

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

describe("syncAntigravitySkills", () => {
  test("skips on Windows and when ~/.agents/skills does not exist", () => {
    const homeDir = makeTempDir("agy-skip-");
    expect(syncAntigravitySkills({ homeDir, platform: "win32" })).toEqual({
      skipped: true,
      reason: "windows",
      synced: [],
      pruned: [],
      untouched: [],
    });
    expect(syncAntigravitySkills({ homeDir, platform: "darwin" })).toEqual({
      skipped: true,
      reason: "no-source",
      synced: [],
      pruned: [],
      untouched: [],
    });
  });

  test("copies real files dereferencing symlinks, protects unmanaged skills, and prunes removed skills and legacy symlinks", () => {
    const homeDir = makeTempDir("agy-skills-");
    const repoSkillTarget = join(homeDir, "dotfiles-repo", "skill-alpha");
    mkdirSync(repoSkillTarget, { recursive: true });
    writeFileSync(join(repoSkillTarget, "SKILL.md"), "# Alpha");
    writeFileSync(join(repoSkillTarget, "helper.txt"), "v1");

    const src = join(homeDir, ".agents", "skills");
    const dst = join(homeDir, ".gemini", "config", "skills");
    mkdirSync(src, { recursive: true });
    mkdirSync(dst, { recursive: true });

    // Symlinked skill in ~/.agents/skills (like mise dot symlink-each)
    symlinkSync(repoSkillTarget, join(src, "alpha"));

    // Regular skill dir in ~/.agents/skills
    mkdirSync(join(src, "beta"), { recursive: true });
    writeFileSync(join(src, "beta", "SKILL.md"), "# Beta");

    // Dir without SKILL.md should be ignored
    mkdirSync(join(src, "not-a-skill"), { recursive: true });
    writeFileSync(join(src, "not-a-skill", "README.md"), "ignore me");

    // Pre-existing unmanaged skill (e.g. gemini-frontend-design)
    mkdirSync(join(dst, "gemini-frontend-design"), { recursive: true });
    writeFileSync(join(dst, "gemini-frontend-design", "SKILL.md"), "# Owned by gemini");
    // Even if ~/.agents/skills also has same name, unmanaged skill is left untouched
    mkdirSync(join(src, "gemini-frontend-design"), { recursive: true });
    writeFileSync(join(src, "gemini-frontend-design", "SKILL.md"), "# Agents copy");

    // Foreign symlink in dst (should be left untouched)
    symlinkSync("/opt/other-skills/foreign", join(dst, "foreign"));

    // Legacy symlink for an active skill (should be replaced by real files)
    symlinkSync("../../../.agents/skills/beta", join(dst, "beta"));

    // Legacy symlink for a removed skill (should be pruned)
    symlinkSync(join(src, "removed-legacy"), join(dst, "removed-legacy"));

    const first = syncAntigravitySkills({ homeDir, platform: "darwin" });
    expect(first.skipped).toBe(false);
    expect(first.synced).toEqual(["alpha", "beta"]);
    expect(first.untouched).toEqual(["gemini-frontend-design"]);
    expect(first.pruned).toEqual(["removed-legacy"]);

    // Copied dirs and files are REAL (not symlinks)
    expect(lstatSync(join(dst, "alpha")).isDirectory()).toBe(true);
    expect(lstatSync(join(dst, "alpha")).isSymbolicLink()).toBe(false);
    expect(readFileSync(join(dst, "alpha", "SKILL.md"), "utf8")).toBe("# Alpha");
    expect(lstatSync(join(dst, "beta")).isSymbolicLink()).toBe(false);
    expect(existsSync(join(dst, "not-a-skill"))).toBe(false);
    expect(existsSync(join(dst, "removed-legacy"))).toBe(false);

    // Unmanaged skill and foreign symlink remain untouched
    expect(readFileSync(join(dst, "gemini-frontend-design", "SKILL.md"), "utf8")).toBe(
      "# Owned by gemini",
    );
    expect(readlinkSync(join(dst, "foreign"))).toBe("/opt/other-skills/foreign");
    expect(readFileSync(join(dst, ".synced-from-agents"), "utf8")).toBe("alpha\nbeta\n");

    // Remove beta from ~/.agents/skills and update alpha -> beta is pruned, alpha updated
    rmSync(join(src, "beta"), { recursive: true, force: true });
    writeFileSync(join(repoSkillTarget, "helper.txt"), "v2");

    const second = syncAntigravitySkills({ homeDir, platform: "darwin" });
    expect(second.synced).toEqual(["alpha"]);
    expect(second.pruned).toEqual(["beta"]);
    expect(existsSync(join(dst, "beta"))).toBe(false);
    expect(readFileSync(join(dst, "alpha", "helper.txt"), "utf8")).toBe("v2");
    expect(readFileSync(join(dst, ".synced-from-agents"), "utf8")).toBe("alpha\n");
    expect(existsSync(join(dst, "gemini-frontend-design"))).toBe(true);
  });
});
