import { execFileSync, spawnSync } from "node:child_process";
import {
  accessSync,
  chmodSync,
  constants,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, isAbsolute, join, resolve } from "node:path";
import { afterEach, describe, expect, test } from "vite-plus/test";

const repoRoot = resolve(import.meta.dirname, "..");
const pathZsh = join(repoRoot, "home/.config/shell/path.zsh");
const pathBash = join(repoRoot, "home/.config/shell/path.bash");
const loginSh = join(repoRoot, "home/.config/shell/login.sh");
const zshAgentDir = join(repoRoot, "home/.config/zsh-agent");
const userZshenv = join(repoRoot, "home/.zshenv");
const userZprofile = join(repoRoot, "home/.zprofile");
const setThemeAll = join(repoRoot, "home/.local/bin/set-theme-all");
const rollTheme = join(repoRoot, "home/.local/bin/roll-theme");

const isWindows = process.platform === "win32";
const tempDirs: string[] = [];

function isExecutable(filePath: string): boolean {
  try {
    accessSync(filePath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function findExecutable(candidates: string[]): string | undefined {
  const pathDirs = (process.env.PATH ?? "").split(delimiter).filter(Boolean);
  for (const candidate of candidates) {
    if (isAbsolute(candidate)) {
      if (isExecutable(candidate)) return candidate;
      continue;
    }
    for (const dir of pathDirs) {
      const full = join(dir, candidate);
      if (isExecutable(full)) return full;
    }
  }
  return undefined;
}

const bashBin = isWindows ? undefined : findExecutable(["/opt/homebrew/bin/bash", "bash"]);
const zshBin = isWindows ? undefined : findExecutable(["zsh"]);
const pythonBin = isWindows ? undefined : findExecutable(["python3"]);
const catBin = isWindows ? undefined : findExecutable(["/bin/cat", "cat"]);
const shBin = isWindows ? undefined : findExecutable(["/bin/sh", "sh"]);
const sleepBin = isWindows ? undefined : findExecutable(["/bin/sleep", "sleep"]);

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
    ["zsh", zshBin, pathZsh, "_zsh_apply_base_path_order"],
    ["bash", bashBin, pathBash, "_bash_apply_base_path_order"],
  ] as const) {
    test.skipIf(isWindows || !shell)(
      `${label}: macOS puts offrig shims then blood shims ahead of mise shims without gnubin`,
      () => {
        const home = makeTempDir("dotfiles-path-");
        const bloodShims = join(home, ".blood/shims");
        const localBin = join(home, ".local/bin");
        const miseShims = join(home, ".local/share/mise/shims");
        const offrigShims = join(home, ".local/share/offrig/shims");

        mkdirSync(bloodShims, { recursive: true });
        mkdirSync(miseShims, { recursive: true });
        makeFakeExec(localBin, "offrig");

        const parts = runPathOrder(shell!, script, fn, home, "darwin24");
        expect(parts.slice(0, 4)).toEqual([offrigShims, bloodShims, localBin, miseShims]);
        expect(parts.some((p) => p.includes("gnubin") || p.includes("gnu-getopt"))).toBe(false);
      },
    );

    test.skipIf(isWindows || !shell)(`${label}: macOS skips missing ~/.blood/shims`, () => {
      const home = makeTempDir("dotfiles-path-");
      const bloodShims = join(home, ".blood/shims");
      const localBin = join(home, ".local/bin");
      const miseShims = join(home, ".local/share/mise/shims");

      mkdirSync(localBin, { recursive: true });
      mkdirSync(miseShims, { recursive: true });

      const parts = runPathOrder(shell!, script, fn, home, "darwin24");
      expect(parts).not.toContain(bloodShims);
      expect(parts.indexOf(localBin)).toBeLessThan(parts.indexOf(miseShims));
    });

    test.skipIf(isWindows || !shell)(
      `${label}: linux prepends ~/.blood/shims when present (e.g. t3flare) and skips when absent`,
      () => {
        const home = makeTempDir("dotfiles-path-");
        const bloodShims = join(home, ".blood/shims");
        const localBin = join(home, ".local/bin");
        const miseShims = join(home, ".local/share/mise/shims");
        mkdirSync(localBin, { recursive: true });
        mkdirSync(miseShims, { recursive: true });

        const withoutBlood = runPathOrder(shell!, script, fn, home, "linux-gnu");
        expect(withoutBlood).not.toContain(bloodShims);

        mkdirSync(bloodShims, { recursive: true });
        const withBlood = runPathOrder(shell!, script, fn, home, "linux-gnu");
        expect(withBlood.slice(0, 3)).toEqual([bloodShims, localBin, miseShims]);
      },
    );
  }

  for (const withUserZprofile of [true, false]) {
    test.skipIf(isWindows || !zshBin)(
      `zsh-agent login shell preserves shim PATH order and NO_NOMATCH (${
        withUserZprofile ? "with ~/.zprofile" : "without ~/.zprofile fallback"
      })`,
      () => {
        const home = makeTempDir("dotfiles-zsh-agent-");
        const shellDir = join(home, ".config/shell");
        const bloodShims = join(home, ".blood/shims");
        const localBin = join(home, ".local/bin");
        const miseShims = join(home, ".local/share/mise/shims");
        const offrigShims = join(home, ".local/share/offrig/shims");

        mkdirSync(shellDir, { recursive: true });
        mkdirSync(bloodShims, { recursive: true });
        mkdirSync(miseShims, { recursive: true });
        mkdirSync(offrigShims, { recursive: true });
        makeFakeExec(localBin, "offrig");
        symlinkSync(userZshenv, join(home, ".zshenv"));
        symlinkSync(pathZsh, join(shellDir, "path.zsh"));

        if (withUserZprofile) {
          symlinkSync(userZprofile, join(home, ".zprofile"));
          writeFileSync(
            join(shellDir, "login.sh"),
            "if command -v _zsh_apply_base_path_order >/dev/null 2>&1; then\n  _zsh_apply_base_path_order\nfi\n",
            "utf8",
          );
          expect(readFileSync(loginSh, "utf8")).toContain("_zsh_apply_base_path_order");
        }

        const out = execFileSync(
          zshBin!,
          ["-lc", 'printf \'%s\\n%s\\n\' "$PATH" "${options[nomatch]}"'],
          {
            encoding: "utf8",
            env: {
              HOME: home,
              USER: process.env.USER ?? "testuser",
              ZDOTDIR: zshAgentDir,
              XDG_DATA_HOME: join(home, ".local/share"),
              XDG_CACHE_HOME: join(home, ".cache"),
              PATH: "/usr/bin:/bin",
            },
          },
        );
        const [pathOut, nomatchOut] = out.trimEnd().split("\n");
        const parts = pathOut.split(":");
        const usrBinIdx = parts.indexOf("/usr/bin");

        expect(parts.slice(0, 4)).toEqual([offrigShims, bloodShims, localBin, miseShims]);
        expect(usrBinIdx).toBeGreaterThan(parts.indexOf(miseShims));
        expect(nomatchOut).toBe("off");
      },
    );
  }
});

describe("portable script helpers", () => {
  test.skipIf(isWindows || !bashBin || !pythonBin || !catBin || !shBin || !sleepBin)(
    "set-theme-all run_with_timeout fallback preserves stdin, exit codes, and signal codes without GNU timeout",
    () => {
      const src = readFileSync(setThemeAll, "utf8");
      const match = src.match(/run_with_timeout\(\) \{[\s\S]*?\n\}/);
      expect(match).not.toBeNull();
      const fnDef = match![0];

      // Expose only python3 on PATH so GNU /usr/bin/timeout cannot bypass the fallback on Linux.
      const binDir = makeTempDir("dotfiles-no-timeout-");
      symlinkSync(pythonBin!, join(binDir, "python3"));
      const env = { PATH: binDir };

      // Pass stdin through and exit 0.
      const ok = spawnSync(bashBin!, ["-c", `${fnDef}\nrun_with_timeout 5 "${catBin!}"`], {
        input: "hello-blood\n",
        encoding: "utf8",
        env,
      });
      expect(ok.status).toBe(0);
      expect(ok.stdout).toBe("hello-blood\n");

      // Preserve non-zero exit code (e.g. ssh 255).
      const fail = spawnSync(
        bashBin!,
        ["-c", `${fnDef}\nrun_with_timeout 5 "${shBin!}" -c 'exit 255'`],
        {
          encoding: "utf8",
          env,
        },
      );
      expect(fail.status).toBe(255);

      // Map signal termination to POSIX 128 + signal (SIGTERM = 15 -> 143).
      const signaled = spawnSync(
        bashBin!,
        ["-c", `${fnDef}\nrun_with_timeout 5 "${shBin!}" -c 'kill -TERM $$'`],
        {
          encoding: "utf8",
          env,
        },
      );
      expect(signaled.status).toBe(143);

      // Timeout returns 124.
      const timedOut = spawnSync(
        bashBin!,
        ["-c", `${fnDef}\nrun_with_timeout 0.2 "${sleepBin!}" 5`],
        {
          encoding: "utf8",
          env,
        },
      );
      expect(timedOut.status).toBe(124);
    },
  );

  test.skipIf(isWindows || !bashBin)("roll-theme picks a theme without shuf", () => {
    const binDir = makeTempDir("dotfiles-roll-bin-");
    makeFakeExec(binDir, "list-themes", "#!/bin/sh\nprintf 'alpha\\nbeta\\ngamma\\n'\n");

    const res = spawnSync(bashBin!, [rollTheme], {
      encoding: "utf8",
      env: { PATH: binDir },
    });
    expect(res.status).toBe(0);
    expect(["alpha", "beta", "gamma"]).toContain(res.stdout.trim());
  });
});
