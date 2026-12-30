import {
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
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export interface SyncT3AntigravityMcpOptions {
  homeDir?: string;
  platform?: NodeJS.Platform;
}

export interface SyncT3AntigravityMcpResult {
  skipped: boolean;
  reason?: "windows" | "no-providers-dir";
  configLinked: string[];
  authLinked: string[];
}

function isRegularFile(targetPath: string): boolean {
  try {
    return statSync(targetPath).isFile();
  } catch {
    return false;
  }
}

function isDirectory(targetPath: string): boolean {
  try {
    return statSync(targetPath).isDirectory();
  } catch {
    return false;
  }
}

function existsOrSymlink(targetPath: string): boolean {
  try {
    lstatSync(targetPath);
    return true;
  } catch {
    return false;
  }
}

export function syncT3AntigravityMcp(
  options: SyncT3AntigravityMcpOptions = {},
): SyncT3AntigravityMcpResult {
  const homeDir = options.homeDir ?? homedir();
  const platform = options.platform ?? process.platform;

  if (platform === "win32") {
    return {
      skipped: true,
      reason: "windows",
      configLinked: [],
      authLinked: [],
    };
  }

  const providersDir = join(homeDir, ".t3", "userdata", "providers", "antigravity");
  if (!isDirectory(providersDir)) {
    return {
      skipped: true,
      reason: "no-providers-dir",
      configLinked: [],
      authLinked: [],
    };
  }

  const configSrc = join(homeDir, ".gemini", "config", "mcp_config.json");
  const authSrc = join(homeDir, ".gemini", "antigravity-cli", "mcp_oauth_tokens.json");
  const hasConfigSrc = isRegularFile(configSrc);
  const hasAuthSrc = isRegularFile(authSrc);

  const configLinked: string[] = [];
  const authLinked: string[] = [];

  for (const entry of readdirSync(providersDir).sort()) {
    const profile = join(providersDir, entry);
    if (!isDirectory(profile)) continue;

    if (hasConfigSrc) {
      const configDir = join(profile, "config");
      mkdirSync(configDir, { recursive: true });
      const configDst = join(configDir, "mcp_config.json");

      let alreadyCorrect = false;
      let exists = false;
      try {
        const st = lstatSync(configDst);
        exists = true;
        if (st.isSymbolicLink() && readlinkSync(configDst) === configSrc) {
          alreadyCorrect = true;
        }
      } catch {
        exists = false;
      }

      if (!alreadyCorrect) {
        if (exists) unlinkSync(configDst);
        symlinkSync(configSrc, configDst);
        configLinked.push(configDst);
      }
    }

    const authDir = join(profile, "antigravity-acp");
    const authDst = join(authDir, "mcp_oauth_tokens.json");
    if (hasAuthSrc && isDirectory(authDir) && !existsOrSymlink(authDst)) {
      symlinkSync(authSrc, authDst);
      authLinked.push(authDst);
    }
  }

  return {
    skipped: false,
    configLinked,
    authLinked,
  };
}

function main(): void {
  syncT3AntigravityMcp();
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
