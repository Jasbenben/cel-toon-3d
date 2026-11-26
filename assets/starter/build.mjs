// Bundles src/main.js (+ three.js) into dist/game.js next to the page from public/.
// `node build.mjs --serve` rebuilds and serves http://127.0.0.1:5180 for quick looks.
import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync, readFileSync, existsSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = join(root, "dist");
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(join(root, "public"), dist, { recursive: true });
await build({
  entryPoints: [join(root, "src/main.js")],
  outfile: join(dist, "game.js"),
  bundle: true,
  format: "iife",
  minify: true,
  target: "es2022",
  logLevel: "warning",
  nodePaths: process.env.NODE_PATH ? process.env.NODE_PATH.split(":") : [],
});
console.log("built → dist/");
if (process.argv.includes("--serve")) {
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
  createServer((q, r) => {
    const path = normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    const file = join(dist, path === "/" ? "index.html" : path);
    if (!existsSync(file)) return r.writeHead(404).end("not found");
    r.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream" });
    r.end(readFileSync(file));
  }).listen(5180, "127.0.0.1", () => console.log("http://127.0.0.1:5180"));
}
