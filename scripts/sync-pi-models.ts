import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export interface OpCommandResult {
  status: number | null;
  stdout: string;
  stderr: string;
  errorCode?: string;
}

export type OpRunner = (args: string[], env: NodeJS.ProcessEnv) => OpCommandResult;

export interface SyncPiModelsOptions {
  homeDir?: string;
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  force?: boolean;
  t3flareMarkerPath?: string;
  runOp?: OpRunner;
}

export interface SyncPiModelsResult {
  status: "written" | "skipped";
  reason?: "t3flare" | "exists" | "op-missing";
  targetPath: string;
}

const COMMISSARY_REF = "op://Agents/Commissary/credential";

function defaultRunOp(args: string[], env: NodeJS.ProcessEnv): OpCommandResult {
  const result = spawnSync("op", args, {
    env,
    encoding: "utf8",
  });
  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    errorCode: (result.error as NodeJS.ErrnoException | undefined)?.code,
  };
}

function readOpTokenFromDisk(homeDir: string): string | null {
  const tokenPath = join(homeDir, ".config", "op", "agent-service-account-token");
  try {
    if (!statSync(tokenPath).isFile()) return null;
    const trimmed = readFileSync(tokenPath, "utf8").trim();
    return trimmed.length > 0 ? trimmed : null;
  } catch {
    return null;
  }
}

export function buildPiModelsJson(commissaryKey: string): string {
  const models = {
    $schema:
      "https://raw.githubusercontent.com/earendil-works/pi/refs/heads/main/packages/coding-agent/schemas/models.schema.json",
    providers: {
      anthropic: {
        name: "Anthropic (Proxy)",
        baseUrl: "https://api.ai.ianpascoe.dev",
        apiKey: commissaryKey,
      },
      antigravity: {
        name: "Antigravity (proxy)",
        api: "google-generative-ai",
        baseUrl: "https://api.ai.ianpascoe.dev/v1beta",
        apiKey: commissaryKey,
        models: [],
      },
      opencode: {
        name: "OpenCode Zen (Proxy)",
        baseUrl: "https://api.ai.ianpascoe.dev",
        apiKey: commissaryKey,
      },
      "opencode-go": {
        name: "OpenCode Go (Proxy)",
        baseUrl: "https://api.ai.ianpascoe.dev",
        apiKey: commissaryKey,
      },
    },
  };
  return `${JSON.stringify(models, null, 2)}\n`;
}

function atomicWritePrivate(targetPath: string, content: string, platform: NodeJS.Platform): void {
  mkdirSync(dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    writeFileSync(tmpPath, Buffer.from(content, "utf8"), { mode: 0o600 });
    if (platform !== "win32") {
      chmodSync(tmpPath, 0o600);
    }
    renameSync(tmpPath, targetPath);
  } catch (error) {
    try {
      unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup failure.
    }
    throw error;
  }
}

export function syncPiModels(options: SyncPiModelsOptions = {}): SyncPiModelsResult {
  const homeDir = options.homeDir ?? homedir();
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;
  const force = options.force ?? false;
  const t3flareMarkerPath = options.t3flareMarkerPath ?? "/var/lib/t3flare";
  const runOp = options.runOp ?? defaultRunOp;
  const targetPath = join(homeDir, ".pi", "agent", "models.json");

  if (existsSync(t3flareMarkerPath)) {
    return { status: "skipped", reason: "t3flare", targetPath };
  }

  if (!force && existsSync(targetPath)) {
    return { status: "skipped", reason: "exists", targetPath };
  }

  const childEnv: NodeJS.ProcessEnv = { ...env };
  if (!childEnv.OP_SERVICE_ACCOUNT_TOKEN?.trim()) {
    const diskToken = readOpTokenFromDisk(homeDir);
    if (diskToken) {
      childEnv.OP_SERVICE_ACCOUNT_TOKEN = diskToken;
    }
  }

  const opResult = runOp(["read", COMMISSARY_REF], childEnv);
  if (opResult.errorCode === "ENOENT") {
    return { status: "skipped", reason: "op-missing", targetPath };
  }
  if (opResult.status !== 0) {
    const detail = opResult.stderr.trim() || `exit code ${String(opResult.status)}`;
    throw new Error(`Failed to read ${COMMISSARY_REF} via 1Password CLI: ${detail}`);
  }

  const commissaryKey = opResult.stdout.trim();
  if (!commissaryKey) {
    throw new Error(`1Password CLI returned an empty credential for ${COMMISSARY_REF}`);
  }

  const content = buildPiModelsJson(commissaryKey);
  atomicWritePrivate(targetPath, content, platform);

  return { status: "written", targetPath };
}

function main(argv: string[]): void {
  const force = argv.includes("--force");
  syncPiModels({ force });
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
  main(process.argv.slice(2));
}
