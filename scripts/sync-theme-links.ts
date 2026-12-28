import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  statSync,
  symlinkSync,
  unlinkSync,
} from "node:fs";
import { homedir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export interface SyncThemeLinksOptions {
  homeDir?: string;
  repoRoot?: string;
  platform?: NodeJS.Platform;
}

export interface LinkAction {
  linkPath: string;
  target: string;
  action: "created" | "updated" | "unchanged";
}

export interface SyncThemeLinksResult {
  skipped: boolean;
  reason?: "windows";
  yaziFlavors: LinkAction[];
  activeThemePointers: LinkAction[];
  pruned: string[];
}

const DEFAULT_REPO_ROOT = resolve(import.meta.dirname, "..");
const NON_THEME_DIRS = new Set(["docs", "tools", "node_modules"]);

function ensureSymlink(linkPath: string, target: string): LinkAction {
  mkdirSync(dirname(linkPath), { recursive: true });
  let existed = false;
  try {
    const st = lstatSync(linkPath);
    if (st.isSymbolicLink() && readlinkSync(linkPath) === target) {
      return { linkPath, target, action: "unchanged" };
    }
    if (st.isDirectory()) {
      throw new Error(`Refusing to overwrite directory with symlink at ${linkPath}`);
    }
    unlinkSync(linkPath);
    existed = true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
  symlinkSync(target, linkPath);
  return { linkPath, target, action: existed ? "updated" : "created" };
}

function activePointerSpecs(
  homeDir: string,
  platform: NodeJS.Platform,
): { linkPath: string; target: string }[] {
  const themeDir = join(homeDir, ".config", "theme");
  const specs: { linkPath: string; target: string }[] = [
    {
      linkPath: join(homeDir, ".config", "bat", "themes", "current.tmTheme"),
      target: join(themeDir, "bat.tmTheme"),
    },
    {
      linkPath: join(homeDir, ".config", "btop", "themes", "current.theme"),
      target: join(themeDir, "btop.theme"),
    },
    {
      linkPath: join(homeDir, ".config", "k9s", "skins", "current.yaml"),
      target: join(themeDir, "k9s.yaml"),
    },
    {
      linkPath: join(homeDir, ".config", "lsd", "colors.yaml"),
      target: join(themeDir, "lsd.yaml"),
    },
    {
      linkPath: join(homeDir, ".config", "yazi", "theme.toml"),
      target: join(themeDir, "yazi", "theme.toml"),
    },
  ];

  if (platform === "darwin") {
    specs.push({
      linkPath: join(homeDir, "Library", "Application Support", "Tern", "themes", "current.json"),
      target: join(themeDir, "tern.json"),
    });
  } else if (platform === "linux") {
    specs.push({
      linkPath: join(homeDir, ".config", "tern", "themes", "current.json"),
      target: join(themeDir, "tern.json"),
    });
  }

  return specs;
}

export function syncThemeLinks(options: SyncThemeLinksOptions = {}): SyncThemeLinksResult {
  const homeDir = options.homeDir ?? homedir();
  const repoRoot = options.repoRoot ?? DEFAULT_REPO_ROOT;
  const platform = options.platform ?? process.platform;

  if (platform === "win32") {
    return {
      skipped: true,
      reason: "windows",
      yaziFlavors: [],
      activeThemePointers: [],
      pruned: [],
    };
  }

  const themesRoot = join(repoRoot, "themes");
  const yaziFlavorsDstDir = join(homeDir, ".config", "yazi", "flavors");
  const expectedFlavorNames = new Set<string>();
  const yaziFlavors: LinkAction[] = [];

  if (existsSync(themesRoot)) {
    const variants = readdirSync(themesRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !NON_THEME_DIRS.has(entry.name))
      .map((entry) => entry.name)
      .sort();

    for (const variant of variants) {
      const flavorsSrcDir = join(themesRoot, variant, "yazi", "flavors");
      if (!existsSync(flavorsSrcDir)) continue;
      let flavorEntries: string[];
      try {
        flavorEntries = readdirSync(flavorsSrcDir).sort();
      } catch {
        continue;
      }
      for (const flavor of flavorEntries) {
        if (!flavor.endsWith(".yazi")) continue;
        const flavorSrcPath = join(flavorsSrcDir, flavor);
        try {
          if (!statSync(flavorSrcPath).isDirectory()) continue;
        } catch {
          continue;
        }
        expectedFlavorNames.add(flavor);
        const linkPath = join(yaziFlavorsDstDir, flavor);
        const target = join(homeDir, ".themes", variant, "yazi", "flavors", flavor);
        yaziFlavors.push(ensureSymlink(linkPath, target));
      }
    }
  }

  // Prune stale symlinks in ~/.config/yazi/flavors/ that point into ~/.themes/*/yazi/flavors/*
  const pruned: string[] = [];
  if (existsSync(yaziFlavorsDstDir)) {
    const themesPrefix = `${join(homeDir, ".themes")}/`;
    for (const entry of readdirSync(yaziFlavorsDstDir).sort()) {
      if (expectedFlavorNames.has(entry)) continue;
      const entryPath = join(yaziFlavorsDstDir, entry);
      try {
        const st = lstatSync(entryPath);
        if (!st.isSymbolicLink()) continue;
        const linkTarget = readlinkSync(entryPath);
        if (linkTarget.startsWith(themesPrefix) && linkTarget.includes("/yazi/flavors/")) {
          unlinkSync(entryPath);
          pruned.push(entryPath);
        }
      } catch {
        // Ignore transient entries.
      }
    }
  }

  const activeThemePointers = activePointerSpecs(homeDir, platform).map(({ linkPath, target }) =>
    ensureSymlink(linkPath, target),
  );

  return {
    skipped: false,
    yaziFlavors,
    activeThemePointers,
    pruned,
  };
}

function main(): void {
  syncThemeLinks();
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
