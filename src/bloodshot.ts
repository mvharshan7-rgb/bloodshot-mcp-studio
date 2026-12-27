import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";

const root = path.resolve(process.env.BLOODSHOT_DIR ?? "./vendor/bloodshot");
const launcher = path.join(root, "scripts", "bloodshot");
const defaultTimeout = Math.max(5000, Math.min(Number(process.env.COMMAND_TIMEOUT_MS ?? 120000), 30 * 60_000));
const maxOutput = 1_000_000;

export function bloodshotRoot(): string { return root; }
export function isBloodshotInstalled(): boolean { return fs.existsSync(launcher); }

export async function runBloodshot(args: string[], timeoutMs = defaultTimeout): Promise<string> {
  if (!isBloodshotInstalled()) {
    throw new Error(`Bloodshot checkout missing at ${root}. Run: bash scripts/setup-bloodshot.sh`);
  }
  return new Promise((resolve, reject) => {
    const child = spawn(launcher, args, {
      cwd: root, shell: false, stdio: ["ignore", "pipe", "pipe"], env: {
        ...process.env,
        WGPU_HOME: process.env.WGPU_HOME ?? path.join(process.env.HOME ?? "", ".local/opt/wgpu-29")
      }
    });
    let stdout = "", stderr = "", settled = false;
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 2500).unref();
      finish(new Error(`Command timed out after ${timeoutMs} ms.`));
    }, timeoutMs);
    const append = (s: string, b: Buffer) => (s + b.toString("utf8")).slice(-maxOutput);
    child.stdout.on("data", (b: Buffer) => { stdout = append(stdout, b); });
    child.stderr.on("data", (b: Buffer) => { stderr = append(stderr, b); });
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
    };
    child.on("error", finish);
    child.on("close", (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const output = [stdout.trim(), stderr.trim() ? `STDERR:\n${stderr.trim()}` : ""].filter(Boolean).join("\n\n");
      if (code === 0) resolve(output || "Command completed with no output.");
      else reject(new Error(`Bloodshot exited with code ${code ?? "unknown"}${signal ? ` (${signal})` : ""}.\n${output}`));
    });
  });
}
