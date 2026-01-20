/**
 * Minimal Node.js static server for the web demo.
 *
 * Run with: node web/server.js
 */

const http = require("http");
const fs = require("fs");
const path = require("path");

const rootDir = path.join(__dirname);
const port = Number(process.env.PORT) || 3000;
const reloadClients = new Set();
let reloadTimer = null;

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".map": "application/json; charset=utf-8",
};

const reloadScript = `
(() => {
  const source = new EventSource("/__reload");
  source.onmessage = (event) => {
    if (event.data === "reload") {
      window.location.reload();
    }
  };
  source.onerror = () => {
    source.close();
  };
})();
`;

function safePath(requestPath) {
  const decoded = decodeURIComponent(requestPath.split("?")[0]);
  const normalized = path.normalize(decoded).replace(/^(\.\.(\/|\\|$))+/, "");
  return path.join(rootDir, normalized);
}

const server = http.createServer((req, res) => {
  if (req.url === "/__reload") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.write("retry: 1000\n\n");
    reloadClients.add(res);
    req.on("close", () => reloadClients.delete(res));
    return;
  }

  if (req.url === "/reload.js") {
    res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
    res.end(reloadScript);
    return;
  }

  const urlPath = req.url === "/" ? "/index.html" : req.url || "/index.html";
  const filePath = safePath(urlPath);

  if (!filePath.startsWith(rootDir)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const type = contentTypes[ext] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": type });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(port, () => {
  console.log(`Graphmaster web demo running at http://localhost:${port}/`);
});

fs.watch(rootDir, { recursive: true }, () => {
  if (reloadTimer) {
    return;
  }
  reloadTimer = setTimeout(() => {
    reloadTimer = null;
    for (const client of reloadClients) {
      client.write("data: reload\n\n");
    }
  }, 120);
});
