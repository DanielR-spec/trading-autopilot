import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { AIServiceError, explainPaperState } from "./src/ai-explainer.js";

const root = resolve(fileURLToPath(new URL(".", import.meta.url)));
const port = Number(process.env.PORT ?? 4173);
const MAX_REQUEST_BYTES = 8_192;
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

function sendJson(response, status, body) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request) {
  const chunks = [];
  let byteCount = 0;
  for await (const chunk of request) {
    byteCount += chunk.length;
    if (byteCount > MAX_REQUEST_BYTES) {
      throw new AIServiceError("payload_too_large", "Request is too large.");
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new AIServiceError("invalid_json", "Request body must be valid JSON.");
  }
}

export function createAppServer({ env = process.env, fetchImpl = fetch } = {}) {
  return createServer(async (request, response) => {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;

    if (pathname === "/api/ai/status") {
      if (request.method !== "GET") {
        sendJson(response, 405, { error: "Method not allowed." });
        return;
      }
      sendJson(response, 200, { configured: Boolean(env.OPENAI_API_KEY && env.OPENAI_MODEL) });
      return;
    }

    if (pathname === "/api/ai/explain") {
      if (request.method !== "POST") {
        sendJson(response, 405, { error: "Method not allowed." });
        return;
      }
      try {
        const snapshot = await readJsonBody(request);
        const explanation = await explainPaperState(snapshot, {
          apiKey: env.OPENAI_API_KEY,
          model: env.OPENAI_MODEL,
          fetchImpl,
        });
        sendJson(response, 200, { explanation });
      } catch (error) {
        const knownError = error instanceof AIServiceError;
        const status = knownError
          ? ({
            invalid_input: 400,
            invalid_json: 400,
            payload_too_large: 413,
            not_configured: 503,
            timeout: 504,
            upstream_error: 502,
          }[error.code] ?? 500)
          : 500;
        if (!knownError) console.error("AI explanation request failed.", error);
        sendJson(response, status, { error: knownError ? error.message : "AI explanation failed." });
      }
      return;
    }

    if (pathname.startsWith("/api/")) {
      sendJson(response, 404, { error: "API route not found." });
      return;
    }

    let requested;
    try {
      requested = pathname === "/" ? "/index.html" : decodeURIComponent(pathname);
    } catch {
      response.writeHead(400).end("Bad request");
      return;
    }
    const filePath = resolve(root, `.${requested}`);
    if (filePath !== root && !filePath.startsWith(`${root}${sep}`)) {
      response.writeHead(403).end("Forbidden");
      return;
    }

    try {
      const content = await readFile(filePath);
      response.writeHead(200, { "content-type": mimeTypes[extname(filePath)] ?? "application/octet-stream" });
      response.end(content);
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "EISDIR") {
        response.writeHead(404).end("Not found");
        return;
      }
      response.writeHead(500).end("Internal server error");
      console.error(error);
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createAppServer().listen(port, "127.0.0.1", () => {
    console.log(`Northstar Paper Desk available at http://127.0.0.1:${port}`);
  });
}
