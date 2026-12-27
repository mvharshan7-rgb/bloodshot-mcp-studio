import { spawn } from "node:child_process";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import fs from "node:fs";
import path from "node:path";
import { bloodshotRoot, isBloodshotInstalled, runBloodshot } from "./bloodshot.js";
import { resolveTargetPath, safeFilmName, safeFrame, safeTargetPath } from "./security.js";

const result = (text: string) => ({ content: [{ type: "text" as const, text }] });

function runFilmBinary(binary: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { cwd: bloodshotRoot(), shell: false, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    child.stdout.on("data", (b: Buffer) => { stdout = (stdout + b.toString("utf8")).slice(-500_000); });
    child.stderr.on("data", (b: Buffer) => { stderr = (stderr + b.toString("utf8")).slice(-200_000); });
    child.on("error", reject);
    child.on("close", code => {
      if (code === 0) resolve([stdout.trim(), stderr.trim()].filter(Boolean).join("\n\n") || "Command completed.");
      else reject(new Error(stderr.trim() || stdout.trim() || `Film executable exited with code ${code}.`));
    });
  });
}

export function registerTools(server: McpServer) {
  server.registerTool("bloodshot_status", {
    description: "Check whether the Bloodshot source checkout and CLI launcher are installed.",
    inputSchema: {}
  }, async () => result(JSON.stringify({
    installed: isBloodshotInstalled(),
    checkout: bloodshotRoot(),
    launcher: path.join(bloodshotRoot(), "scripts", "bloodshot")
  }, null, 2)));

  server.registerTool("bloodshot_help", {
    description: "Show official Bloodshot CLI help. Read-only.",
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
    description: "Inspect Bloodshot runtime capabilities and environment. Read-only.",
    inputSchema: {}
  }, async () => result(await runBloodshot(["probe", "--json"])));

  server.registerTool("verify_film", {
    description: "Compile if needed and run Bloodshot's deterministic verification checks for a film.",
    inputSchema: { film: z.string().min(1).max(64) }
  }, async ({ film }) => result(await runBloodshot(["verify", safeFilmName(film)], 10 * 60_000)));

  server.registerTool("build_film", {
    description: "Compile a Bloodshot example film into target/<film>. This consumes compute.",
    inputSchema: { film: z.string().min(1).max(64) }
  }, async ({ film }) => result(await runBloodshot(["build", safeFilmName(film)], 15 * 60_000)));

  server.registerTool("inspect_film_parameters", {
    description: "Read live parameter JSON from a previously built film executable.",
    inputSchema: { film: z.string().min(1).max(64) }
  }, async ({ film }) => {
    const name = safeFilmName(film);
    const binary = path.join(bloodshotRoot(), "target", name);
    if (!fs.existsSync(binary)) throw new Error(`Film executable not found: target/${name}. Run build_film first.`);
    return result(await runFilmBinary(binary, ["--params", "--json"]));
  });

  server.registerTool("render_film", {
    description: "Render a complete Bloodshot film to a video file inside target/. Only call when the user explicitly requests rendering.",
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
    return result(JSON.stringify({
      completed: exists,
      output: full,
      bytes: exists ? fs.statSync(full).size : null
    }, null, 2));
  });

  server.registerTool("render_still", {
    description: "Render one still frame from a built film. Writes only inside target/.",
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
    await runFilmBinary(binary, ["--still", out, "--at", at]);
    const full = resolveTargetPath(bloodshotRoot(), out);
    const exists = fs.existsSync(full);
    return result(JSON.stringify({
      completed: exists,
      output: full,
      bytes: exists ? fs.statSync(full).size : null
    }, null, 2));
  });
}
