import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export interface GitFileEntry {
  path: string;
  mode: string;
}

export interface MiseDotfileDecl {
  target: string;
  permissions?: string;
  source?: string;
  mode?: string;
}

export interface AuditIssue {
  category: "unaccounted" | "executable-mode" | "private-permissions" | "missing-source";
  originPath: string;
  migratedPath?: string;
  message: string;
}

export interface AuditResult {
  ok: boolean;
  totalOriginFiles: number;
  migratedCount: number;
  deletedCount: number;
  issues: AuditIssue[];
}

export interface AuditMigrationOptions {
  repoRoot?: string;
  originRef?: string;
  originFiles?: string[];
  currentFiles?: Map<string, string>;
  miseTomlContents?: string[];
}

const DEFAULT_REPO_ROOT = resolve(import.meta.dirname, "..");

const EXACT_TEMPLATE_MAP: Record<string, string> = {
  "GLOBAL_AGENTS.md.tmpl": "templates/agents/GLOBAL_AGENTS.md.tera",
  "dot_config/opencode/AGENTS.md.tmpl": "templates/agents/opencode-AGENTS.md.tera",
  "dot_gemini/AGENTS.md.tmpl": "templates/agents/gemini-AGENTS.md.tera",
  "dot_pi/agent/AGENTS.md.tmpl": "templates/agents/pi-AGENTS.md.tera",
  "dot_config/agents/subagent-models.md.tmpl": "templates/agents/subagent-models.md.tera",
  "dot_config/private_offrig/private_config.toml.tmpl": "templates/offrig/config.toml.tera",
  "private_dot_ssh/config.tmpl": "templates/ssh/config.tera",
  "dot_config/mise/config.toml": ".config/mise/config.toml",
  "dot_cargo/config.toml.tmpl": "home/.cargo/config.toml",
};

const ROOT_FILES_UNCHANGED = new Set([
  ".gitignore",
  "AGENTS.md",
  "Brewfile",
  "GLOSSARY-MAP.md",
  "LICENSE",
  "README.md",
  "offrig.toml",
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "tsconfig.json",
  "vite.config.ts",
  "vitest.config.ts",
]);

const ROOT_DIRS_UNCHANGED = [".vite-hooks/", "docs/", "tern/"];

const ACTIVE_THEME_SYMLINKS = new Set([
  "Library/private_Application Support/private_Tern/themes/symlink_current.json.tmpl",
  "dot_config/tern/themes/symlink_current.json.tmpl",
  "dot_config/bat/themes/symlink_current.tmTheme.tmpl",
  "dot_config/btop/themes/symlink_current.theme.tmpl",
  "dot_config/k9s/skins/symlink_current.yaml.tmpl",
  "dot_config/lsd/symlink_colors.yaml.tmpl",
  "dot_config/yazi/symlink_theme.toml.tmpl",
]);

const SCRIPT_HANDLED_PRIVATE_ORIGIN_PATHS = new Set([
  "dot_pi/agent/private_models.json.tmpl",
  "dot_t3/private_userdata/modify_private_settings.json",
  "dot_t3/private_userdata/modify_client-settings.json",
  "dot_t3/private_userdata/modify_keybindings.json",
  "Library/private_Application Support/private_Tern/modify_settings.json",
  "Library/private_Application Support/private_Tern/themes/symlink_current.json.tmpl",
]);

const MISE_MERGE_PRIVATE_TARGETS: Record<string, string> = {
  "dot_gemini/antigravity-cli/modify_private_settings.json":
    "~/.gemini/antigravity-cli/settings.json",
};

function stripChezmoiSegment(segment: string): string {
  let out = segment;
  let changed = true;
  while (changed) {
    changed = false;
    for (const prefix of [
      "private_",
      "readonly_",
      "empty_",
      "executable_",
      "symlink_",
      "modify_",
    ]) {
      if (out.startsWith(prefix)) {
        out = out.slice(prefix.length);
        changed = true;
      }
    }
  }
  if (out.startsWith("dot_")) {
    out = `.${out.slice("dot_".length)}`;
  }
  return out;
}

export function stripChezmoiPath(chezmoiPath: string): string {
  const parts = chezmoiPath.split("/").map(stripChezmoiSegment);
  const last = parts[parts.length - 1]!;
  if (last.endsWith(".tmpl")) {
    parts[parts.length - 1] = last.slice(0, -".tmpl".length);
  }
  return parts.join("/");
}

export function classifyDeletedSurface(originPath: string): string | null {
  if (
    originPath === ".chezmoiexternal.toml.tmpl" ||
    originPath === ".chezmoiignore" ||
    originPath === ".chezmoiremove" ||
    originPath === "docs/chezmoi-hooks.md" ||
    originPath.startsWith(".chezmoiscripts/") ||
    originPath.startsWith(".chezmoitemplates/")
  ) {
    return "chezmoi engine file";
  }

  if (/^dot_config\/yazi\/flavors\/symlink_.+\.yazi\.tmpl$/.test(originPath)) {
    return "yazi flavor symlink stub (replaced by scripts/sync-theme-links.ts)";
  }

  if (
    originPath.startsWith("AppData/Roaming/Tern/plugins/") ||
    originPath.startsWith("Library/private_Application Support/private_Tern/plugins/") ||
    originPath.startsWith("dot_config/tern/plugins/")
  ) {
    return "Tern OS plugin stub (replaced by symlink-each variants)";
  }

  if (originPath === "tern/os-trees.test.ts" || originPath === "tern/vitest.config.ts") {
    return "Tern OS stub tree test";
  }

  if (ACTIVE_THEME_SYMLINKS.has(originPath)) {
    return "active-theme symlink stub (replaced by scripts/sync-theme-links.ts)";
  }

  if (/^Library\/LaunchAgents\/.+\.plist\.tmpl$/.test(originPath)) {
    return "macOS LaunchAgent plist template (replaced by bootstrap.macos.launchd.agents)";
  }

  const baseName = originPath.split("/").pop() ?? "";
  if (baseName.startsWith("modify_")) {
    return "chezmoi modify script (replaced by native merge=true or scripts/merge-managed.ts)";
  }

  if (originPath === "dot_pi/agent/private_models.json.tmpl") {
    return "Pi models template (replaced by scripts/sync-pi-models.ts)";
  }

  return null;
}

export function candidateMigratedPaths(originPath: string): string[] {
  const exact = EXACT_TEMPLATE_MAP[originPath];
  if (exact) return [exact];

  if (ROOT_FILES_UNCHANGED.has(originPath)) return [originPath];
  if (ROOT_DIRS_UNCHANGED.some((prefix) => originPath.startsWith(prefix))) {
    return [originPath];
  }

  if (originPath.startsWith("t3/")) {
    return [`merges/${originPath}`];
  }
  if (originPath.startsWith("hex/")) {
    return [`merges/${originPath}`];
  }
  if (originPath.startsWith("dot_themes/")) {
    const rest = stripChezmoiPath(originPath.slice("dot_themes/".length));
    return [`themes/${rest}`];
  }

  const stripped = stripChezmoiPath(originPath);
  return [`home/${stripped}`];
}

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

export function parseMiseDotfileDecls(tomlContents: string[]): MiseDotfileDecl[] {
  const decls: MiseDotfileDecl[] = [];

  for (const content of tomlContents) {
    const lines = content.split(/\r?\n/);
    let section: string | null = null;
    let activeDecl: MiseDotfileDecl | null = null;

    const flushActive = (): void => {
      if (activeDecl) {
        decls.push(activeDecl);
        activeDecl = null;
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const cleaned = stripTomlComment(lines[i]!).trim();
      if (!cleaned) continue;

      if (cleaned.startsWith("[")) {
        flushActive();
        const headerMatch = /^\[([^\]]+)\]$/.exec(cleaned);
        if (!headerMatch) continue;
        section = headerMatch[1]!.trim();

        // Match [dotfiles."~/.claude/settings.json/managed"]
        const subMatch = /^dotfiles\."([^"]+)"$/.exec(section);
        if (subMatch) {
          activeDecl = { target: subMatch[1]! };
        }
        continue;
      }

      if (activeDecl) {
        const permMatch = /^permissions\s*=\s*"([^"]+)"/.exec(cleaned);
        if (permMatch) activeDecl.permissions = permMatch[1]!;
        const sourceMatch = /^source\s*=\s*"([^"]+)"/.exec(cleaned);
        if (sourceMatch) activeDecl.source = sourceMatch[1]!;
        const modeMatch = /^mode\s*=\s*"([^"]+)"/.exec(cleaned);
        if (modeMatch) activeDecl.mode = modeMatch[1]!;
        continue;
      }

      if (section === "dotfiles") {
        // Inline entry: "~/.npmrc" = { ... } (possibly multi-line if unclosed braces)
        const keyMatch = /^"([^"]+)"\s*=\s*(.*)$/.exec(cleaned);
        if (!keyMatch) continue;
        const target = keyMatch[1]!;
        let rhs = keyMatch[2]!;
        let braceDepth = (rhs.match(/\{/g)?.length ?? 0) - (rhs.match(/\}/g)?.length ?? 0);
        while (braceDepth > 0 && i + 1 < lines.length) {
          i++;
          const nextClean = stripTomlComment(lines[i]!).trim();
          rhs += ` ${nextClean}`;
          braceDepth +=
            (nextClean.match(/\{/g)?.length ?? 0) - (nextClean.match(/\}/g)?.length ?? 0);
        }

        const decl: MiseDotfileDecl = { target };
        const permMatch = /permissions\s*=\s*"([^"]+)"/.exec(rhs);
        if (permMatch) decl.permissions = permMatch[1]!;
        const sourceMatch = /source\s*=\s*"([^"]+)"/.exec(rhs);
        if (sourceMatch) decl.source = sourceMatch[1]!;
        const modeMatch = /mode\s*=\s*"([^"]+)"/.exec(rhs);
        if (modeMatch) decl.mode = modeMatch[1]!;
        decls.push(decl);

        // Also record variant targets inheriting permissions if present.
        for (const variantTargetMatch of rhs.matchAll(/target\s*=\s*"([^"]+)"/g)) {
          decls.push({
            target: variantTargetMatch[1]!,
            permissions: decl.permissions,
            source: decl.source,
            mode: decl.mode,
          });
        }
      }
    }

    flushActive();
  }

  return decls;
}

function normalizeHomeTarget(target: string): string {
  return target.replace(/\/+$/, "");
}

function hasPrivatePermissionInMise(homeTarget: string, decls: MiseDotfileDecl[]): boolean {
  const normalized = normalizeHomeTarget(homeTarget);
  return decls.some((decl) => {
    if (decl.permissions !== "0600" && decl.permissions !== "0700") return false;
    const declTarget = normalizeHomeTarget(decl.target);
    // Exact match, partial merge edit match (<target>/<editName>), or enclosing directory match.
    return (
      declTarget === normalized ||
      declTarget.startsWith(`${normalized}/`) ||
      normalized.startsWith(`${declTarget}/`)
    );
  });
}

function isDeclaredInlineInMise(homeTarget: string, decls: MiseDotfileDecl[]): boolean {
  const normalized = normalizeHomeTarget(homeTarget);
  return decls.some((decl) => normalizeHomeTarget(decl.target) === normalized);
}

function hasPrivateSegment(chezmoiPath: string): boolean {
  return chezmoiPath.split("/").some((segment) => segment.includes("private_"));
}

function hasExecutableSegment(chezmoiPath: string): boolean {
  return chezmoiPath.split("/").some((segment) => segment.includes("executable_"));
}

function listOriginFiles(repoRoot: string, originRef: string): string[] {
  const out = execFileSync("git", ["ls-tree", "-r", "--name-only", originRef], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  return out
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function listCurrentFiles(repoRoot: string): Map<string, string> {
  const out = execFileSync("git", ["ls-files", "-s"], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  const map = new Map<string, string>();
  for (const line of out.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const tabIdx = line.indexOf("\t");
    if (tabIdx === -1) continue;
    const mode = line.slice(0, line.indexOf(" "));
    const filePath = line.slice(tabIdx + 1);
    map.set(filePath, mode);
  }
  return map;
}

interface LoadedMiseToml {
  path: string;
  content: string;
}

function loadMiseTomls(repoRoot: string): LoadedMiseToml[] {
  const files: LoadedMiseToml[] = [];
  for (const rel of ["config.toml", "config.macos.toml"]) {
    const abs = join(repoRoot, ".config", "mise", rel);
    if (existsSync(abs)) {
      files.push({ path: abs, content: readFileSync(abs, "utf8") });
    }
  }
  const confDir = join(repoRoot, ".config", "mise", "conf.d");
  if (existsSync(confDir)) {
    for (const name of readdirSync(confDir).sort()) {
      if (name.endsWith(".toml")) {
        const abs = join(confDir, name);
        files.push({ path: abs, content: readFileSync(abs, "utf8") });
      }
    }
  }
  return files;
}

export function auditMigration(options: AuditMigrationOptions = {}): AuditResult {
  const repoRoot = options.repoRoot ?? DEFAULT_REPO_ROOT;
  const originRef = options.originRef ?? "origin/main";
  const originFiles = options.originFiles ?? listOriginFiles(repoRoot, originRef);
  const currentFiles = options.currentFiles ?? listCurrentFiles(repoRoot);
  const loadedMiseTomls = options.miseTomlContents
    ? options.miseTomlContents.map((content, idx) => ({ path: `<inline:${idx}>`, content }))
    : loadMiseTomls(repoRoot);
  const miseDecls = parseMiseDotfileDecls(loadedMiseTomls.map((f) => f.content));

  const issues: AuditIssue[] = [];
  if (!options.miseTomlContents) {
    for (const tomlFile of loadedMiseTomls) {
      const decls = parseMiseDotfileDecls([tomlFile.content]);
      const baseDir = resolve(tomlFile.path, "..");
      for (const decl of decls) {
        if (!decl.source) continue;
        const resolvedSource = resolve(baseDir, decl.source);
        if (!existsSync(resolvedSource)) {
          issues.push({
            category: "missing-source",
            originPath: decl.target,
            migratedPath: decl.source,
            message: `Declared mise dotfile source ${decl.source} in ${tomlFile.path} does not exist (${resolvedSource})`,
          });
        }
      }
    }
  }
  let migratedCount = 0;
  let deletedCount = 0;

  for (const originPath of originFiles) {
    const deletedReason = classifyDeletedSurface(originPath);
    if (deletedReason) {
      deletedCount++;
      // Verify private_ permission retention for deleted modify_ targets migrated to native merge=true.
      const mergePrivateTarget = MISE_MERGE_PRIVATE_TARGETS[originPath];
      if (mergePrivateTarget && !hasPrivatePermissionInMise(mergePrivateTarget, miseDecls)) {
        issues.push({
          category: "private-permissions",
          originPath,
          message: `Former private target ${mergePrivateTarget} missing 0600/0700 permissions in .config/mise/conf.d/*.toml`,
        });
      }
      continue;
    }

    const candidates = candidateMigratedPaths(originPath);
    const matched = candidates.find((candidate) => currentFiles.has(candidate));

    // Special cases: static content/symlink targets may be declared inline in .config/mise/conf.d/*.toml.
    const homeTarget = `~/${stripChezmoiPath(originPath)}`;
    const baseName = originPath.split("/").pop() ?? "";
    const declaredInline =
      (originPath === "dot_gemini/config/private_mcp_config.json.tmpl" ||
        (baseName.startsWith("symlink_") && !baseName.endsWith(".tmpl"))) &&
      isDeclaredInlineInMise(homeTarget, miseDecls);

    if (!matched && !declaredInline) {
      issues.push({
        category: "unaccounted",
        originPath,
        message: `Unaccounted origin/main file (expected one of: ${candidates.join(", ")})`,
      });
      continue;
    }

    migratedCount++;

    if (matched && hasExecutableSegment(originPath)) {
      const mode = currentFiles.get(matched);
      if (mode !== "100755") {
        issues.push({
          category: "executable-mode",
          originPath,
          migratedPath: matched,
          message: `Former executable_* file ${matched} has git mode ${mode ?? "unknown"}, expected 100755`,
        });
      }
    }

    if (
      hasPrivateSegment(originPath) &&
      !SCRIPT_HANDLED_PRIVATE_ORIGIN_PATHS.has(originPath) &&
      !hasPrivatePermissionInMise(homeTarget, miseDecls)
    ) {
      issues.push({
        category: "private-permissions",
        originPath,
        migratedPath: matched,
        message: `Former private_* target ${homeTarget} missing 0600/0700 permissions in .config/mise/conf.d/*.toml`,
      });
    }
  }

  return {
    ok: issues.length === 0,
    totalOriginFiles: originFiles.length,
    migratedCount,
    deletedCount,
    issues,
  };
}

function main(argv: string[]): void {
  const originRefIdx = argv.indexOf("--origin");
  const originRef =
    originRefIdx !== -1 && argv[originRefIdx + 1] ? argv[originRefIdx + 1]! : "origin/main";
  const result = auditMigration({ originRef });

  console.log(
    `Audited ${result.totalOriginFiles} files from ${originRef}: ${result.migratedCount} migrated, ${result.deletedCount} intentionally deleted, ${result.issues.length} issue(s).`,
  );

  if (!result.ok) {
    for (const issue of result.issues) {
      console.error(`[${issue.category}] ${issue.originPath}: ${issue.message}`);
    }
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
