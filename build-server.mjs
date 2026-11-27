import { build } from "esbuild";
import { join } from "node:path";
await build({
  entryPoints: [join("src", "server", "index.ts")],
  outfile: join("dist-server", "index.js"),
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  logLevel: "info",
});
