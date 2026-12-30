import { describe, expect, test } from "vite-plus/test";
import {
  auditMigration,
  classifyDeletedSurface,
  parseMiseDotfileDecls,
  stripChezmoiPath,
} from "./audit-migration.js";

describe("audit-migration", () => {
  test("strips chezmoi prefixes and .tmpl suffix", () => {
    expect(stripChezmoiPath("dot_local/bin/executable_set-theme")).toBe(".local/bin/set-theme");
    expect(stripChezmoiPath("private_dot_ssh/config.tmpl")).toBe(".ssh/config");
    expect(stripChezmoiPath("dot_themes/alabaster/empty_light.mode")).toBe(
      ".themes/alabaster/light.mode",
    );
  });

  test("classifies intentionally deleted chezmoi surfaces", () => {
    expect(classifyDeletedSurface(".chezmoiignore")).not.toBeNull();
    expect(classifyDeletedSurface("docs/chezmoi-hooks.md")).not.toBeNull();
    expect(classifyDeletedSurface("dot_config/yazi/flavors/symlink_nord.yazi.tmpl")).not.toBeNull();
    expect(
      classifyDeletedSurface(
        "Library/private_Application Support/private_Tern/plugins/herdr/plugin.toml.tmpl",
      ),
    ).not.toBeNull();
    expect(
      classifyDeletedSurface("Library/LaunchAgents/local.clean-tmp.plist.tmpl"),
    ).not.toBeNull();
    expect(classifyDeletedSurface("tern/os-trees.test.ts")).not.toBeNull();
    expect(classifyDeletedSurface("dot_zshrc")).toBeNull();
  });

  test("parses inline, table-header, and partial block mise dotfile declarations", () => {
    const decls = parseMiseDotfileDecls([
      `[dotfiles]
"~/.npmrc" = { permissions = "0600" }
"~/.ssh/config" = {
  source = "../../../templates/ssh/config.tera",
  mode = "template",
  permissions = "0600",
}

[dotfiles."~/.npmrc/managed"]
comment = "#"
block = '''
prefix=\${HOME}/.npm-global
allow-remote=all
'''

[dotfiles."~/.gemini/antigravity-cli/settings.json/managed"]
source = "../../../merges/antigravity-cli-settings.json"
merge = true
permissions = "0600"
`,
    ]);
    expect(decls).toEqual([
      { target: "~/.npmrc", permissions: "0600" },
      {
        target: "~/.ssh/config",
        source: "../../../templates/ssh/config.tera",
        mode: "template",
        permissions: "0600",
      },
      {
        target: "~/.npmrc/managed",
        hasBlock: true,
      },
      {
        target: "~/.gemini/antigravity-cli/settings.json/managed",
        source: "../../../merges/antigravity-cli-settings.json",
        permissions: "0600",
      },
    ]);
  });

  test("passes when all files are accounted for with valid modes and private permissions", () => {
    const originFiles = [
      ".chezmoiignore",
      "dot_config/yazi/flavors/symlink_nord.yazi.tmpl",
      "dot_local/bin/executable_set-theme",
      "private_dot_npmrc",
      "dot_gemini/antigravity-cli/modify_private_settings.json",
      "dot_pi/agent/private_models.json.tmpl",
      "t3/settings.managed.json",
      "dot_themes/nord/bat.tmTheme",
    ];
    const currentFiles = new Map<string, string>([
      ["home/.local/bin/set-theme", "100755"],
      ["merges/t3/settings.managed.json", "100644"],
      ["themes/nord/bat.tmTheme", "100644"],
    ]);
    const miseTomlContents = [
      `[dotfiles]
"~/.local/bin" = { source = "../../../home/.local/bin", mode = "symlink-each" }
"~/.npmrc" = { permissions = "0600" }
[dotfiles."~/.npmrc/managed"]
comment = "#"
block = '''
prefix=\${HOME}/.npm-global
'''
[dotfiles."~/.gemini/antigravity-cli/settings.json/managed"]
permissions = "0600"
`,
    ];

    const res = auditMigration({ originFiles, currentFiles, miseTomlContents });
    expect(res.ok).toBe(true);
    expect(res.issues).toEqual([]);
    expect(res.migratedCount).toBe(4);
    expect(res.deletedCount).toBe(4);
  });

  test("fails when private_dot_npmrc block edit lacks 0600 permissions", () => {
    const originFiles = ["private_dot_npmrc"];
    const currentFiles = new Map<string, string>();
    const miseTomlContents = [
      `[dotfiles."~/.npmrc/managed"]
comment = "#"
block = '''
prefix=\${HOME}/.npm-global
'''
`,
    ];

    const res = auditMigration({ originFiles, currentFiles, miseTomlContents });
    expect(res.ok).toBe(false);
    expect(res.issues).toHaveLength(1);
    expect(res.issues[0]?.category).toBe("private-permissions");
  });

  test("fails when a file is unaccounted, non-executable, uncovered under home/, or missing private permissions", () => {
    const originFiles = ["dot_zshrc", "dot_local/bin/executable_set-theme", "private_dot_npmrc"];
    const currentFiles = new Map<string, string>([
      ["home/.local/bin/set-theme", "100644"],
      ["home/.npmrc", "100644"],
      ["home/.orphan-file", "100644"],
    ]);

    const res = auditMigration({ originFiles, currentFiles, miseTomlContents: [] });
    expect(res.ok).toBe(false);
    expect([...new Set(res.issues.map((i) => i.category))].sort()).toEqual([
      "executable-mode",
      "private-permissions",
      "unaccounted",
      "uncovered-home",
    ]);
  });

  test("does not allow parent dir 0700 to mask missing child file 0600 permission", () => {
    const originFiles = ["dot_config/private_offrig/private_config.toml.tmpl"];
    const currentFiles = new Map<string, string>([["templates/offrig/config.toml.tera", "100644"]]);
    const miseTomlContents = [
      `[dotfiles]
"~/.config/offrig" = { permissions = "0700" }
"~/.config/offrig/config.toml" = { source = "../../../templates/offrig/config.toml.tera", mode = "template" }
`,
    ];

    const res = auditMigration({ originFiles, currentFiles, miseTomlContents });
    expect(res.ok).toBe(false);
    expect(res.issues).toHaveLength(1);
    expect(res.issues[0]?.category).toBe("private-permissions");
    expect(res.issues[0]?.message).toContain("0600");
  });
});
