import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, test } from "vite-plus/test";

const repoRoot = resolve(import.meta.dirname, "..");
const pathZsh = join(repoRoot, "home/.config/shell/path.zsh");
const pathBash = join(repoRoot, "home/.config/shell/path.bash");
const setThemeAll = join(repoRoot, "home/.local/bin/set-theme-all");
const rollTheme = join(repoRoot, "home/.local/bin/roll-theme");

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeFakeExec(dir: string, name: string, body = "#!/bin/sh\nexit 0\n"): string {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, name);
  writeFileSync(file, body, "utf8");
  chmodSync(file, 0o755);
  return file;
}

function runPathOrder(
  shell: string,
  script: string,
  fn: string,
  home: string,
  ostype: string,
): string[] {
  const out = execFileSync(
    shell,
    ["-c", `OSTYPE=${ostype}; source "$1"; ${fn}; printf '%s\\n' "$PATH"`, "--", script],
    {
      encoding: "utf8",
      env: {
        HOME: home,
        XDG_DATA_HOME: join(home, ".local/share"),
        XDG_CACHE_HOME: join(home, ".cache"),
        PATH: "/usr/bin:/bin",
      },
    },
  );
  return out.trim().split(":");
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("shell PATH order", () => {
  for (const [label, shell, script, fn] of [
    ["zsh", "zsh", pathZsh, "_zsh_apply_base_path_order"],
    ["bash", "/opt/homebrew/bin/bash", pathBash, "_bash_apply_base_path_order"],
  ] as const) {
    test(`${label}: macOS puts offrig shims then blood shims ahead of mise shims without gnubin`, () => {
      const home = makeTempDir("dotfiles-path-");
      const bloodShims = join(home, ".blood/shims");
      const localBin = join(home, ".local/bin");
      const miseShims = join(home, ".local/share/mise/shims");
      const offrigShims = join(home, ".local/share/offrig/shims");

      mkdirSync(bloodShims, { recursive: true });
      mkdirSync(miseShims, { recursive: true });
      makeFakeExec(localBin, "offrig");

      const parts = runPathOrder(shell, script, fn, home, "darwin24");
      expect(parts.slice(0, 4)).toEqual([offrigShims, bloodShims, localBin, miseShims]);
      expect(parts.some((p) => p.includes("gnubin") || p.includes("gnu-getopt"))).toBe(false);
    });

    test(`${label}: macOS skips missing ~/.blood/shims`, () => {
      const home = makeTempDir("dotfiles-path-");
      const bloodShims = join(home, ".blood/shims");
      const localBin = join(home, ".local/bin");
      const miseShims = join(home, ".local/share/mise/shims");

      mkdirSync(localBin, { recursive: true });
      mkdirSync(miseShims, { recursive: true });

      const parts = runPathOrder(shell, script, fn, home, "darwin24");
      expect(parts).not.toContain(bloodShims);
      expect(parts.indexOf(localBin)).toBeLessThan(parts.indexOf(miseShims));
    });

    test(`${label}: linux prepends ~/.blood/shims when present (e.g. t3flare) and skips when absent`, () => {
      const home = makeTempDir("dotfiles-path-");
      const bloodShims = join(home, ".blood/shims");
      const localBin = join(home, ".local/bin");
      const miseShims = join(home, ".local/share/mise/shims");
      mkdirSync(localBin, { recursive: true });
      mkdirSync(miseShims, { recursive: true });

      const withoutBlood = runPathOrder(shell, script, fn, home, "linux-gnu");
      expect(withoutBlood).not.toContain(bloodShims);

      mkdirSync(bloodShims, { recursive: true });
      const withBlood = runPathOrder(shell, script, fn, home, "linux-gnu");
      expect(withBlood.slice(0, 3)).toEqual([bloodShims, localBin, miseShims]);
    });
  }
});

describe("portable script helpers", () => {
  test("set-theme-all run_with_timeout fallback preserves stdin and exit codes without GNU timeout", () => {
    const src = readFileSync(setThemeAll, "utf8");
    const match = src.match(/run_with_timeout\(\) \{[\s\S]*?\n\}/);
    expect(match).not.toBeNull();
    const fnDef = match![0];

    // Pass stdin through and exit 0.
    const ok = spawnSync(
      "/opt/homebrew/bin/bash",
      ["-c", `${fnDef}\nrun_with_timeout 5 /bin/cat`],
      {
        input: "hello-blood\n",
        encoding: "utf8",
        env: { PATH: "/usr/bin:/bin" },
      },
    );
    expect(ok.status).toBe(0);
    expect(ok.stdout).toBe("hello-blood\n");

    // Preserve non-zero exit code (e.g. ssh 255).
    const fail = spawnSync(
      "/opt/homebrew/bin/bash",
      ["-c", `${fnDef}\nrun_with_timeout 5 /bin/sh -c 'exit 255'`],
      {
        encoding: "utf8",
        env: { PATH: "/usr/bin:/bin" },
      },
    );
    expect(fail.status).toBe(255);

    // Timeout returns 124.
    const timedOut = spawnSync(
      "/opt/homebrew/bin/bash",
      ["-c", `${fnDef}\nrun_with_timeout 0.2 /bin/sleep 5`],
      {
        encoding: "utf8",
        env: { PATH: "/usr/bin:/bin" },
      },
    );
    expect(timedOut.status).toBe(124);
  });

  test("roll-theme picks a theme without shuf", () => {
    const binDir = makeTempDir("dotfiles-roll-bin-");
    makeFakeExec(binDir, "list-themes", "#!/bin/sh\nprintf 'alpha\\nbeta\\ngamma\\n'\n");

    const res = spawnSync("/opt/homebrew/bin/bash", [rollTheme], {
      encoding: "utf8",
      env: { PATH: `${binDir}:/usr/bin:/bin` },
    });
    expect(res.status).toBe(0);
    expect(["alpha", "beta", "gamma"]).toContain(res.stdout.trim());
  });
});
