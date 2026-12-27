import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import fs from "node:fs";
import path from "node:path";
import { bloodshotRoot, isBloodshotInstalled, runBloodshot } from "./bloodshot.js";
import { resolveTargetPath, safeFilmName, safeFrame, safeTargetPath } from "./security.js";

const result = (text: string) => ({ content: [{ type: "text" as const, text }] });

export function registerTools(server: McpServer) {
  server.registerTool("bloodshot_status", {
    description: "Check if the Bloodshot source checkout is installed in this Codespace.",
    inputSchema: {}
  }, async () => result(JSON.stringify({
    installed: isBloodshotInstalled(),
    checkout: bloodshotRoot(),
    expectedLauncher: path.join(bloodshotRoot(), "scripts", "bloodshot")
  }, null, 2)));

  server.registerTool("bloodshot_help", {
    description: "Show the official Bloodshot CLI help. Read-only.",
    inputSchema: {}
  }, async () => result(await runBloodshot(["help"])));

  server.registerTool("list_films", {
    description: "List runnable Bloodshot example films. Read-only.",
    inputSchema: {}
  }, async () => result(await runBloodshot(["list", "--names"])));

  server.registerTool("catalog_search", {
    description: "Search Bloodshot's API catalog for types, functions and examples. Read-only.",
    inputSchema: {
      query: z.string().min(2).max(160),
      limit: z.number().int().min(1).max(20).default(5)
    }
  }, async ({ query, limit }) => result(await runBloodshot(["catalog", query, "--limit", String(limit), "--json"])));

  server.registerTool("bloodshot_probe", {
    description: "Inspect Bloodshot's available runtime capabilities and environment. Read-only.",
    inputSchema: {}
  }, async () => result(await runBloodshot(["probe", "--json"])));

  server.registerTool("verify_film", {
    description: "Build if needed and run Bloodshot's deterministic CPU verification checks for a film.",
    inputSchema: { film: z.string().min(1).max(64) }
  }, async ({ film }) => result(await runBloodshot(["verify", safeFilmName(film)], 10 * 60_000)));

  server.registerTool("build_film", {
    description: "Compile a Bloodshot example film into target/<film>. This consumes compute.",
    inputSchema: { film: z.string().min(1).max(64) }
  }, async ({ film }) => result(await runBloodshot(["build", safeFilmName(film)], 15 * 60_000)));

  server.registerTool("inspect_film_parameters", {
    description: "Read the live parameter JSON from a previously built film executable.",
    inputSchema: { film: z.string().min(1).max(64) }
  }, async ({ film }) => {
    const name = safeFilmName(film);
    const binary = path.join(bloodshotRoot(), "target", name);
    if (!fs.existsSync(binary)) throw new Error(`Film executable not found: target/${name}. Run build_film first.`);
    return result(await new Promise<string>((resolve, reject) => {
      const { spawn } = requireSpawn();
      const child = spawn(binary, ["--params", "--json"], { cwd: bloodshotRoot(), shell: false });
      let out = "", err = "";
      child.stdout.on("data", (b: Buffer) => out = (out + b.toString()).slice(-500000));
      child.stderr.on("data", (b: Buffer) => err = (err + b.toString()).slice(-100000));
      child.on("error", reject);
      child.on("close", code => code === 0 ? resolve(out || "No parameters returned.") : reject(new Error(err || `Film exited ${code}`)));
    }));
  });

  server.registerTool("render_film", {
    description: "Render a complete Bloodshot film to an MP4 inside target/. Only call when the user explicitly requests rendering; this can be compute-intensive.",
    inputSchema: {
      film: z.string().min(1).max(64),
      output: z.string().default("target/mcp-render.mp4"),
      timeout_minutes: z.number().int().min(1).max(30).default(15)
    }
  }, async ({ film, output, timeout_minutes }) => {
    const name = safeFilmName(film);
    const out = safeTargetPath(output);
    await runBloodshot(["render", name, out], timeout_minutes * 60_000);
    const full = resolveTargetPath(bloodshotRoot(), out);
    const exists = fs.existsSync(full);
    return result(JSON.stringify({ completed: true, output: full, exists, bytes: exists ? fs.statSync(full).size : null }, null, 2));
  });

  server.registerTool("render_still", {
    description: "Render one still frame from a built film. Writes only under target/.",
    inputSchema: {
      film: z.string().min(1).max(64),
      frame: z.string().default("f57"),
      output: z.string().default("target/mcp-still.png")
    }
  }, async ({ film, frame, output }) => {
    const name = safeFilmName(film);
    const at = safeFrame(frame);
    const out = safeTargetPath(output);
    const binary = path.join(bloodshotRoot(), "target", name);
    if (!fs.existsSync(binary)) throw new Error(`Film executable not found: target/${name}. Run build_film first.`);
    await new Promise<void>((resolve, reject) => {
      const { spawn } = requireSpawn();
      const child = spawn(binary, ["--still", out, "--at", at], { cwd: bloodshotRoot(), shell: false });
      let err = "";
      child.stderr.on("data", (b: Buffer) => err = (err + b.toString()).slice(-100000));
      child.on("error", reject);
      child.on("close", code => code === 0 ? resolve() : reject(new Error(err || `Film exited ${code}`)));
    });
    const full = resolveTargetPath(bloodshotRoot(), out);
    return result(JSON.stringify({ completed: fs.existsSync(full), output: full, bytes: fs.existsSync(full) ? fs.statSync(full).size : null }, null, 2));
  });
}

function requireSpawn() {
  // Keep child_process isolated from tool argument handling; all invocations use shell:false.
  return { spawn: (globalThis as any).__bloodshotSpawn ?? (awaitlessSpawn) };
}
import { spawn as awaitlessSpawn } from "node:child_process";
