import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm"
};

export function serve(root, port = 8080) {
  const base = resolve(root);
  return createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/") {
      res.writeHead(302, { location: "/web/index.html" }).end();
      return;
    }
    const pathname = url.pathname;
    const target = resolve(join(base, decodeURIComponent(pathname)));
    if (!target.startsWith(base + sep)) {
      res.writeHead(403).end("forbidden");
      return;
    }
    const headers = {
      "content-type": TYPES[extname(target)] ?? "application/octet-stream",
      vary: "Accept-Encoding"
    };
    try {
      let body = null;
      if (String(req.headers["accept-encoding"] ?? "").includes("br")) {
        try {
          body = await readFile(target + ".br");
          headers["content-encoding"] = "br";
        } catch {
          body = null;
        }
      }
      if (body === null) body = await readFile(target);
      res.writeHead(200, headers);
      res.end(body);
    } catch {
      res.writeHead(404).end("not found");
    }
  }).listen(port);
}
