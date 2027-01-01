import { createHash, randomBytes } from "node:crypto";
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export interface MergeManagedOptions {
  homeDir?: string;
  repoRoot?: string;
  platform?: NodeJS.Platform;
  diff?: boolean;
  stdout?: Pick<NodeJS.WritableStream, "write">;
}

export interface SecretSyncChange {
  path: string;
  action: "created" | "updated" | "unchanged";
}

export interface TargetMergeChange {
  name: string;
  path: string;
  action: "created" | "updated" | "unchanged" | "skipped";
  diff?: string;
}

export interface MergeManagedResult {
  secrets: SecretSyncChange[];
  targets: TargetMergeChange[];
  changed: boolean;
}

const DEFAULT_REPO_ROOT = resolve(import.meta.dirname, "..");
const OP_ENV_VAR = "OP_SERVICE_ACCOUNT_TOKEN";
const OP_ENV_VAR_B64 = Buffer.from(OP_ENV_VAR, "utf8").toString("base64url");

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDirectory(targetPath: string): boolean {
  try {
    return statSync(targetPath).isDirectory();
  } catch {
    return false;
  }
}

function isRegularFile(targetPath: string): boolean {
  try {
    return statSync(targetPath).isFile();
  } catch {
    return false;
  }
}

function readOptionalFile(targetPath: string): string | null {
  try {
    if (!statSync(targetPath).isFile()) return null;
    return readFileSync(targetPath, "utf8");
  } catch {
    return null;
  }
}

function readJsonFile(targetPath: string): unknown {
  return JSON.parse(readFileSync(targetPath, "utf8")) as unknown;
}

function parseJsonObject(raw: string | null, filePath: string): Record<string, unknown> {
  if (raw === null || raw.trim() === "") return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to parse JSON in ${filePath}: ${message}`);
  }
  return isPlainObject(parsed) ? parsed : {};
}

function parseJsonArray(raw: string | null, filePath: string): unknown[] {
  if (raw === null || raw.trim() === "") return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to parse JSON in ${filePath}: ${message}`);
  }
  return Array.isArray(parsed) ? parsed : [];
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (isPlainObject(value)) {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      sorted[key] = canonicalize(value[key]);
    }
    return sorted;
  }
  return value;
}

function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

function sha256Buffer(data: Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

function readOpToken(homeDir: string): string | null {
  const tokenPath = join(homeDir, ".config", "op", "agent-service-account-token");
  try {
    const st = lstatSync(tokenPath);
    if (!st.isFile() && !st.isSymbolicLink()) return null;
    if (!statSync(tokenPath).isFile()) return null;
    const trimmed = readFileSync(tokenPath, "utf8").trim();
    return trimmed.length > 0 ? trimmed : null;
  } catch {
    return null;
  }
}

function atomicWriteFile(
  targetPath: string,
  content: Buffer | string,
  platform: NodeJS.Platform,
  mode?: number,
): void {
  const dir = dirname(targetPath);
  mkdirSync(dir, { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    const buffer = typeof content === "string" ? Buffer.from(content, "utf8") : content;
    writeFileSync(tmpPath, buffer, mode !== undefined ? { mode } : undefined);
    if (platform !== "win32" && mode !== undefined) {
      chmodSync(tmpPath, mode);
    }
    renameSync(tmpPath, targetPath);
  } catch (error) {
    try {
      unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup failure if temp file was never created.
    }
    throw error;
  }
}

function formatLineDiff(filePath: string, before: string | null, after: string): string {
  const a = before === null ? [] : before.split("\n");
  const b = after.split("\n");
  const m = a.length;
  const n = b.length;

  // Guard against huge tables; fall back to full before/after block if needed.
  if (m * n > 2_000_000) {
    const removed = a.map((line) => `-${line}`).join("\n");
    const added = b.map((line) => `+${line}`).join("\n");
    return `--- ${filePath}\n+++ ${filePath}\n${removed}${removed ? "\n" : ""}${added}\n`;
  }

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    const row = dp[i]!;
    const nextRow = dp[i + 1]!;
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        row[j] = nextRow[j + 1]! + 1;
      } else {
        row[j] = Math.max(nextRow[j]!, row[j + 1]!);
      }
    }
  }

  const ops: { type: " " | "-" | "+"; line: string }[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      ops.push({ type: " ", line: a[i]! });
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      ops.push({ type: "-", line: a[i]! });
      i++;
    } else {
      ops.push({ type: "+", line: b[j]! });
      j++;
    }
  }
  while (i < m) {
    ops.push({ type: "-", line: a[i]! });
    i++;
  }
  while (j < n) {
    ops.push({ type: "+", line: b[j]! });
    j++;
  }

  const context = 3;
  const changedIndices: number[] = [];
  for (let idx = 0; idx < ops.length; idx++) {
    if (ops[idx]!.type !== " ") changedIndices.push(idx);
  }
  if (changedIndices.length === 0) return "";

  const ranges: [number, number][] = [];
  for (const idx of changedIndices) {
    const start = Math.max(0, idx - context);
    const end = Math.min(ops.length - 1, idx + context);
    const last = ranges[ranges.length - 1];
    if (last && start <= last[1] + 1) {
      last[1] = Math.max(last[1], end);
    } else {
      ranges.push([start, end]);
    }
  }

  const lines = [`--- ${before === null ? "/dev/null" : filePath}`, `+++ ${filePath}`];
  for (const [start, end] of ranges) {
    lines.push("@@");
    for (let k = start; k <= end; k++) {
      const op = ops[k]!;
      lines.push(`${op.type}${op.line}`);
    }
  }
  return `${lines.join("\n")}\n`;
}

export function ternSettingsPath(homeDir: string, platform: NodeJS.Platform): string {
  if (platform === "darwin") {
    return join(homeDir, "Library", "Application Support", "Tern", "settings.json");
  }
  if (platform === "win32") {
    return join(homeDir, "AppData", "Roaming", "Tern", "settings.json");
  }
  return join(homeDir, ".config", "tern", "settings.json");
}

export function mergeShallowTopLevel(
  current: Record<string, unknown>,
  managed: Record<string, unknown>,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...current };
  for (const [key, value] of Object.entries(managed)) {
    next[key] = structuredClone(value);
  }
  return next;
}

export interface MergeT3SettingsOptions {
  homeDir?: string;
  platform?: NodeJS.Platform;
}

function upsertProviderEnvironment(
  providers: Record<string, unknown>,
  providerName: string,
  name: string,
  value: string,
): void {
  const provider = providers[providerName];
  if (!isPlainObject(provider)) return;
  const existingEnv = Array.isArray(provider.environment) ? provider.environment : [];
  const filteredEnv = existingEnv.filter((entry) => !(isPlainObject(entry) && entry.name === name));
  filteredEnv.push({ name, value, sensitive: false });
  providers[providerName] = { ...provider, environment: filteredEnv };
}

export function mergeT3Settings(
  current: Record<string, unknown>,
  managed: Record<string, unknown>,
  hasOpToken: boolean,
  options: MergeT3SettingsOptions = {},
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...current };
  for (const [key, value] of Object.entries(managed)) {
    if (key === "mcpServers" && isPlainObject(next.mcpServers) && isPlainObject(value)) {
      const mergedServers: Record<string, unknown> = { ...next.mcpServers };
      for (const [srvName, srvCfg] of Object.entries(value)) {
        mergedServers[srvName] = structuredClone(srvCfg);
      }
      next.mcpServers = mergedServers;
    } else {
      next[key] = structuredClone(value);
    }
  }

  if (
    options.platform === "darwin" &&
    typeof options.homeDir === "string" &&
    options.homeDir.length > 0 &&
    isPlainObject(next.providerInstances)
  ) {
    const nextProviders: Record<string, unknown> = { ...next.providerInstances };
    upsertProviderEnvironment(
      nextProviders,
      "antigravity",
      "ZDOTDIR",
      posix.join(options.homeDir, ".config", "zsh-agent"),
    );
    upsertProviderEnvironment(
      nextProviders,
      "opencode",
      "BASH_ENV",
      posix.join(options.homeDir, ".config", "shell", "bash-agent-env.sh"),
    );
    next.providerInstances = nextProviders;
  }

  if (hasOpToken && isPlainObject(next.providerInstances)) {
    const nextProviders: Record<string, unknown> = {};
    for (const [providerName, provider] of Object.entries(next.providerInstances)) {
      if (!isPlainObject(provider)) {
        nextProviders[providerName] = provider;
        continue;
      }
      const existingEnv = Array.isArray(provider.environment) ? provider.environment : [];
      const filteredEnv = existingEnv.filter(
        (entry) => !(isPlainObject(entry) && entry.name === OP_ENV_VAR),
      );
      filteredEnv.push({
        name: OP_ENV_VAR,
        value: "",
        sensitive: true,
        valueRedacted: true,
      });
      nextProviders[providerName] = {
        ...provider,
        environment: filteredEnv,
      };
    }
    next.providerInstances = nextProviders;
  }

  return next;
}

function keybindingGroupKey(entry: unknown): string {
  const obj = isPlainObject(entry) ? entry : {};
  const command = typeof obj.command === "string" ? obj.command : "";
  const when = typeof obj.when === "string" ? obj.when : "";
  return `${command}\0${when}`;
}

export function mergeT3Keybindings(existing: unknown[], managed: unknown[]): unknown[] {
  const managedByGroup = new Map<string, unknown[]>();
  for (const entry of managed) {
    const group = keybindingGroupKey(entry);
    const list = managedByGroup.get(group);
    if (list) {
      list.push(structuredClone(entry));
    } else {
      managedByGroup.set(group, [structuredClone(entry)]);
    }
  }

  const emitted = new Set<string>();
  const result: unknown[] = [];

  for (const entry of existing) {
    const group = keybindingGroupKey(entry);
    const replacement = managedByGroup.get(group);
    if (replacement) {
      if (!emitted.has(group)) {
        result.push(...replacement);
        emitted.add(group);
      }
    } else {
      result.push(entry);
    }
  }

  for (const [group, entries] of managedByGroup) {
    if (!emitted.has(group)) {
      result.push(...entries);
    }
  }

  return result;
}

export function mergePiSettings(
  current: Record<string, unknown>,
  defaults: Record<string, unknown>,
  managed: Record<string, unknown>,
  platform: NodeJS.Platform,
): Record<string, unknown> {
  const next: Record<string, unknown> = {
    ...structuredClone(defaults),
    ...current,
  };
  for (const [key, value] of Object.entries(managed)) {
    next[key] = structuredClone(value);
  }
  if (platform === "darwin") {
    next.shellPath = "/opt/homebrew/bin/bash";
  }
  return next;
}

function syncT3OpSecrets(
  homeDir: string,
  t3Managed: Record<string, unknown>,
  token: string | null,
  platform: NodeJS.Platform,
  diff: boolean,
  stdout: Pick<NodeJS.WritableStream, "write">,
): SecretSyncChange[] {
  const userdataDir = join(homeDir, ".t3", "userdata");
  if (!token || !isDirectory(userdataDir) || !isPlainObject(t3Managed.providerInstances)) {
    return [];
  }

  const secretsDir = join(userdataDir, "secrets");
  const tokenBuf = Buffer.from(token, "utf8");
  const tokenHash = sha256Buffer(tokenBuf);
  const providerNames = Object.keys(t3Managed.providerInstances).sort();
  const changes: SecretSyncChange[] = [];

  let ensuredSecretsDir = false;

  for (const providerName of providerNames) {
    const provB64 = Buffer.from(providerName, "utf8").toString("base64url");
    const secretFile = `provider-env-${provB64}-${OP_ENV_VAR_B64}.bin`;
    const secretPath = join(secretsDir, secretFile);

    const existed = isRegularFile(secretPath);
    let inSync = false;
    if (existed) {
      try {
        inSync = sha256Buffer(readFileSync(secretPath)) === tokenHash;
      } catch {
        inSync = false;
      }
    }

    if (inSync) {
      changes.push({ path: secretPath, action: "unchanged" });
      continue;
    }

    const action = existed ? "updated" : "created";
    changes.push({ path: secretPath, action });

    if (diff) {
      const fromLabel = existed ? `${secretPath} (secret)` : "/dev/null";
      stdout.write(
        `--- ${fromLabel}\n+++ ${secretPath} (would ${existed ? "update" : "create"} secret bin, value redacted)\n`,
      );
      continue;
    }

    if (!ensuredSecretsDir) {
      mkdirSync(secretsDir, { recursive: true, mode: 0o700 });
      if (platform !== "win32") {
        chmodSync(secretsDir, 0o700);
      }
      ensuredSecretsDir = true;
    }
    atomicWriteFile(secretPath, tokenBuf, platform, 0o600);
  }

  return changes;
}

export function mergeManaged(options: MergeManagedOptions = {}): MergeManagedResult {
  const homeDir = options.homeDir ?? homedir();
  const repoRoot = options.repoRoot ?? DEFAULT_REPO_ROOT;
  const platform = options.platform ?? process.platform;
  const diff = options.diff ?? false;
  const stdout = options.stdout ?? process.stdout;

  const t3UserdataDir = join(homeDir, ".t3", "userdata");
  const hasT3Userdata = isDirectory(t3UserdataDir);
  const opToken = readOpToken(homeDir);
  const hasOpToken = opToken !== null;

  const t3ManagedPath = join(repoRoot, "merges", "t3", "settings.managed.json");
  const t3ManagedRaw = hasT3Userdata ? readJsonFile(t3ManagedPath) : {};
  const t3Managed = isPlainObject(t3ManagedRaw) ? t3ManagedRaw : {};

  // Step 1: T3 OP_SERVICE_ACCOUNT_TOKEN secret bin sync
  const secrets = hasT3Userdata
    ? syncT3OpSecrets(homeDir, t3Managed, opToken, platform, diff, stdout)
    : [];

  const targets: TargetMergeChange[] = [];

  const applyJsonTarget = (params: {
    name: string;
    targetPath: string;
    beforeRaw: string | null;
    unchanged: boolean;
    nextRaw: string;
    mode?: number;
  }): void => {
    let actualMode: number | null = null;
    if (params.mode !== undefined && platform !== "win32" && params.beforeRaw !== null) {
      try {
        actualMode = statSync(params.targetPath).mode & 0o777;
      } catch {
        actualMode = null;
      }
    }
    const modeNeedsUpdate =
      params.mode !== undefined &&
      platform !== "win32" &&
      params.beforeRaw !== null &&
      actualMode !== params.mode;

    if (params.unchanged && !modeNeedsUpdate) {
      targets.push({ name: params.name, path: params.targetPath, action: "unchanged" });
      return;
    }
    if (params.unchanged && modeNeedsUpdate && params.mode !== undefined) {
      const beforeLabel = actualMode === null ? "unknown" : actualMode.toString(8).padStart(4, "0");
      const afterLabel = params.mode.toString(8).padStart(4, "0");
      const diffText = `--- ${params.targetPath} (mode ${beforeLabel})\n+++ ${params.targetPath} (mode ${afterLabel})\n`;
      targets.push({
        name: params.name,
        path: params.targetPath,
        action: "updated",
        diff: diffText,
      });
      if (diff) {
        stdout.write(diffText);
      } else {
        chmodSync(params.targetPath, params.mode);
      }
      return;
    }
    const action = params.beforeRaw === null ? "created" : "updated";
    const diffText = formatLineDiff(params.targetPath, params.beforeRaw, params.nextRaw);
    targets.push({ name: params.name, path: params.targetPath, action, diff: diffText });
    if (diff) {
      stdout.write(diffText);
    } else {
      atomicWriteFile(params.targetPath, params.nextRaw, platform, params.mode);
    }
  };

  // Target 1: Tern settings.json
  {
    const targetPath = ternSettingsPath(homeDir, platform);
    const managedRaw = readJsonFile(join(repoRoot, "tern", "settings.managed.json"));
    const managed = isPlainObject(managedRaw) ? managedRaw : {};
    const beforeRaw = readOptionalFile(targetPath);
    const current = parseJsonObject(beforeRaw, targetPath);
    const next = mergeShallowTopLevel(current, managed);
    const unchanged = beforeRaw !== null && canonicalJson(current) === canonicalJson(next);
    applyJsonTarget({
      name: "tern",
      targetPath,
      beforeRaw,
      unchanged,
      nextRaw: `${JSON.stringify(next, null, 2)}\n`,
    });
  }

  // Target 2: T3 client-settings.json
  {
    const targetPath = join(t3UserdataDir, "client-settings.json");
    if (!hasT3Userdata) {
      targets.push({ name: "t3-client-settings", path: targetPath, action: "skipped" });
    } else {
      const managedRaw = readJsonFile(
        join(repoRoot, "merges", "t3", "client-settings.managed.json"),
      );
      const managed = isPlainObject(managedRaw) ? managedRaw : {};
      const beforeRaw = readOptionalFile(targetPath);
      const current = parseJsonObject(beforeRaw, targetPath);
      const next = mergeShallowTopLevel(current, managed);
      const unchanged = beforeRaw !== null && canonicalJson(current) === canonicalJson(next);
      applyJsonTarget({
        name: "t3-client-settings",
        targetPath,
        beforeRaw,
        unchanged,
        nextRaw: `${JSON.stringify(next, null, 2)}\n`,
      });
    }
  }

  // Target 3: T3 settings.json
  {
    const targetPath = join(t3UserdataDir, "settings.json");
    if (!hasT3Userdata) {
      targets.push({ name: "t3-settings", path: targetPath, action: "skipped" });
    } else {
      const beforeRaw = readOptionalFile(targetPath);
      const current = parseJsonObject(beforeRaw, targetPath);
      const next = mergeT3Settings(current, t3Managed, hasOpToken, { homeDir, platform });
      const unchanged = beforeRaw !== null && canonicalJson(current) === canonicalJson(next);
      applyJsonTarget({
        name: "t3-settings",
        targetPath,
        beforeRaw,
        unchanged,
        nextRaw: `${JSON.stringify(next, null, 2)}\n`,
        mode: 0o600,
      });
    }
  }

  // Target 4: T3 keybindings.json
  {
    const targetPath = join(t3UserdataDir, "keybindings.json");
    if (!hasT3Userdata) {
      targets.push({ name: "t3-keybindings", path: targetPath, action: "skipped" });
    } else {
      const managedRaw = readJsonFile(join(repoRoot, "merges", "t3", "keybindings.managed.json"));
      const managed = Array.isArray(managedRaw) ? managedRaw : [];
      const beforeRaw = readOptionalFile(targetPath);
      const existing = parseJsonArray(beforeRaw, targetPath);
      const next = mergeT3Keybindings(existing, managed);
      const unchanged = beforeRaw !== null && canonicalJson(existing) === canonicalJson(next);
      applyJsonTarget({
        name: "t3-keybindings",
        targetPath,
        beforeRaw,
        unchanged,
        nextRaw: `${JSON.stringify(next, null, 2)}\n`,
      });
    }
  }

  // Target 5: Pi settings.json (no trailing newline, matching `jq -j` / Pi)
  {
    const targetPath = join(homeDir, ".pi", "agent", "settings.json");
    const defaultsRaw = readJsonFile(
      join(repoRoot, "home", ".pi", "agent", "settings.defaults.json"),
    );
    const managedRaw = readJsonFile(
      join(repoRoot, "home", ".pi", "agent", "settings.managed.json"),
    );
    const defaults = isPlainObject(defaultsRaw) ? defaultsRaw : {};
    const managed = isPlainObject(managedRaw) ? managedRaw : {};
    const beforeRaw = readOptionalFile(targetPath);
    const current = parseJsonObject(beforeRaw, targetPath);
    const next = mergePiSettings(current, defaults, managed, platform);
    const nextRaw = JSON.stringify(next, null, 2);
    const unchanged =
      beforeRaw !== null &&
      !beforeRaw.endsWith("\n") &&
      canonicalJson(current) === canonicalJson(next);
    applyJsonTarget({
      name: "pi-settings",
      targetPath,
      beforeRaw,
      unchanged,
      nextRaw,
    });
  }

  const changed =
    secrets.some((s) => s.action !== "unchanged") ||
    targets.some((t) => t.action === "created" || t.action === "updated");

  return { secrets, targets, changed };
}

function main(argv: string[]): void {
  const diff = argv.includes("--diff");
  mergeManaged({ diff });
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
