import http from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isAuthorized } from "./security.js";
import { registerTools } from "./tools.js";

const port = Number(process.env.PORT ?? 8787);
const token = process.env.MCP_AUTH_TOKEN;
if (!token || token.length < 32) {
  console.error("MCP_AUTH_TOKEN is required and must contain at least 32 characters.");
  process.exit(1);
}

const httpServer = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

  if (url.pathname === "/healthz" && req.method === "GET") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, service: "bloodshot-mcp-studio" }));
    return;
  }

  if (url.pathname !== "/mcp") {
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
    return;
  }

  if (!isAuthorized(req.headers.authorization, token)) {
    res.writeHead(401, {
      "content-type": "application/json",
      "www-authenticate": 'Bearer realm="Bloodshot MCP"'
    });
    res.end(JSON.stringify({ error: "Unauthorized" }));
    return;
  }

  if (!["GET", "POST", "DELETE"].includes(req.method ?? "")) {
    res.writeHead(405, { allow: "GET, POST, DELETE" });
    res.end();
    return;
  }

  try {
    const mcp = new McpServer(
      { name: "bloodshot-mcp-studio", version: "0.1.0" },
      {
        instructions: [
          "Operate the official Bloodshot CLI in the configured checkout.",
          "Discover films and API capabilities before making changes.",
          "Do not claim a build, verification, or render succeeded unless the tool confirms it.",
          "Rendering consumes compute and writes files; only render when the user explicitly asks.",
          "All output paths are restricted to Bloodshot's target/ directory."
        ].join(" ")
      }
    );
    registerTools(mcp);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    await mcp.connect(transport);
    await transport.handleRequest(req, res);
  } catch (error) {
    console.error("MCP request failed:", error);
    if (!res.headersSent) {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "MCP request failed" }));
    }
  }
});

httpServer.listen(port, "0.0.0.0", () => {
  console.log(`Bloodshot MCP Studio listening on 0.0.0.0:${port}`);
});
