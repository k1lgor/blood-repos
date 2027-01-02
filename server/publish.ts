import { readFile, writeFile } from "node:fs/promises";
import { gather } from "../api/_lib/gather.js";
import type { Snapshot } from "../src/lib/types.js";
import type { Range } from "../api/_lib/discovery.js";

const previous: Snapshot = JSON.parse(await readFile("registry/index.json", "utf8"));
const queue: Range[] = JSON.parse(await readFile("registry/state.json", "utf8"));
const next = await gather(previous.repos, Date.now(), queue);
if (next.warnings?.length) throw new Error(next.warnings.join("\n"));
if (!next.repos.length) throw new Error("Refusing to publish an empty index");
console.log(`Verified registry: ${previous.repos.length} -> ${next.repos.length} repositories`);
await writeFile("registry/index.json", JSON.stringify(next) + "\n");
await writeFile("registry/state.json", JSON.stringify(queue) + "\n");
