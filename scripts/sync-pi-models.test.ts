import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { syncPiModels } from "./sync-pi-models.js";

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

describe("syncPiModels", () => {
  test("skips on t3flare without calling op", () => {
    const homeDir = makeTempDir("pi-t3flare-");
    const marker = join(homeDir, "t3flare");
    writeFileSync(marker, "");

    let called = false;
    const res = syncPiModels({
      homeDir,
      t3flareMarkerPath: marker,
      runOp: () => {
        called = true;
        return { status: 0, stdout: "key", stderr: "" };
      },
    });

    expect(res.status).toBe("skipped");
    expect(res.reason).toBe("t3flare");
    expect(called).toBe(false);
  });

  test("skips when models.json exists unless --force is set", () => {
    const homeDir = makeTempDir("pi-exists-");
    const targetPath = join(homeDir, ".pi", "agent", "models.json");
    mkdirSync(join(homeDir, ".pi", "agent"), { recursive: true });
    writeFileSync(targetPath, '{"existing":true}\n');

    let calls = 0;
    const runOp = () => {
      calls++;
      return { status: 0, stdout: "fresh_key\n", stderr: "" };
    };

    const skipped = syncPiModels({
      homeDir,
      t3flareMarkerPath: join(homeDir, "no-t3flare"),
      runOp,
    });
    expect(skipped.status).toBe("skipped");
    expect(skipped.reason).toBe("exists");
    expect(calls).toBe(0);

    const forced = syncPiModels({
      homeDir,
      force: true,
      t3flareMarkerPath: join(homeDir, "no-t3flare"),
      runOp,
    });
    expect(forced.status).toBe("written");
    expect(calls).toBe(1);
    const parsed = JSON.parse(readFileSync(targetPath, "utf8")) as {
      providers: Record<string, { apiKey: string }>;
    };
    expect(parsed.providers.anthropic!.apiKey).toBe("fresh_key");
  });

  test("skips gracefully when op binary is absent", () => {
    const homeDir = makeTempDir("pi-noop-");
    const res = syncPiModels({
      homeDir,
      t3flareMarkerPath: join(homeDir, "no-t3flare"),
      runOp: () => ({ status: null, stdout: "", stderr: "", errorCode: "ENOENT" }),
    });
    expect(res.status).toBe("skipped");
    expect(res.reason).toBe("op-missing");
    expect(existsSync(res.targetPath)).toBe(false);
  });

  test("loads OP_SERVICE_ACCOUNT_TOKEN from disk when env unset and writes 0600 models.json", () => {
    const homeDir = makeTempDir("pi-write-");
    mkdirSync(join(homeDir, ".config", "op"), { recursive: true });
    writeFileSync(
      join(homeDir, ".config", "op", "agent-service-account-token"),
      "  sa_token_xyz \n",
    );

    let receivedArgs: string[] = [];
    let receivedToken: string | undefined;

    const res = syncPiModels({
      homeDir,
      platform: "darwin",
      env: {},
      t3flareMarkerPath: join(homeDir, "no-t3flare"),
      runOp: (args, env) => {
        receivedArgs = args;
        receivedToken = env.OP_SERVICE_ACCOUNT_TOKEN;
        return { status: 0, stdout: "commissary_key_123\n", stderr: "" };
      },
    });

    expect(res.status).toBe("written");
    expect(receivedArgs).toEqual(["read", "op://Agents/Commissary/credential"]);
    expect(receivedToken).toBe("sa_token_xyz");

    if (process.platform !== "win32") {
      expect(statSync(res.targetPath).mode & 0o777).toBe(0o600);
    }

    const parsed = JSON.parse(readFileSync(res.targetPath, "utf8")) as {
      $schema: string;
      providers: Record<
        string,
        { name: string; baseUrl: string; apiKey: string; api?: string; models?: unknown[] }
      >;
    };
    expect(parsed.$schema).toBe(
      "https://raw.githubusercontent.com/earendil-works/pi/refs/heads/main/packages/coding-agent/schemas/models.schema.json",
    );
    expect(Object.keys(parsed.providers)).toEqual([
      "anthropic",
      "antigravity",
      "opencode",
      "opencode-go",
    ]);
    expect(parsed.providers.antigravity).toEqual({
      name: "Antigravity (proxy)",
      api: "google-generative-ai",
      baseUrl: "https://api.ai.ianpascoe.dev/v1beta",
      apiKey: "commissary_key_123",
      models: [],
    });
  });
});
