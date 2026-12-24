import { cp, mkdir, rm, writeFile } from "node:fs/promises";

const output = new URL("../dist/", import.meta.url);
await rm(output, { recursive: true, force: true });
await mkdir(new URL("src/", output), { recursive: true });
await cp(new URL("../index.html", import.meta.url), new URL("index.html", output));
await cp(new URL("../src/main.js", import.meta.url), new URL("src/main.js", output));
await cp(new URL("../src/paper-engine.js", import.meta.url), new URL("src/paper-engine.js", output));
await cp(new URL("../src/styles.css", import.meta.url), new URL("src/styles.css", output));
await writeFile(new URL(".nojekyll", output), "");
console.log("Static frontend built in dist/.");
