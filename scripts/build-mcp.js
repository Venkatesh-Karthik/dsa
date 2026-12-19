/**
 * Bundles the DSA Notebook STDIO MCP entrypoint into dist/mcp-stdio.mjs
 * so external MCP clients (Claude Desktop, Gemini CLI, Cursor, etc.) can invoke
 * `node /path/to/dist/mcp-stdio.mjs` directly with zero TypeScript loader flags.
 */

const path = require("node:path");
const fs = require("node:fs");
const esbuild = require("esbuild");

async function buildMcp() {
  const rootDir = path.resolve(__dirname, "..");
  const outDir = path.join(rootDir, "dist");
  fs.mkdirSync(outDir, { recursive: true });

  await esbuild.build({
    entryPoints: [path.join(rootDir, "server/mcp/stdioEntry.ts")],
    outfile: path.join(outDir, "mcp-stdio.mjs"),
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node20",
    packages: "external",
    banner: {
      js: "#!/usr/bin/env node",
    },
    sourcemap: true,
  });

  // eslint-disable-next-line no-console
  console.log("[build-mcp] Built dist/mcp-stdio.mjs");
}

buildMcp().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("[build-mcp] Failed:", err);
  process.exit(1);
});
