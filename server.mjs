import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
await import(pathToFileURL(resolve("dist-server", "index.js")).href);
