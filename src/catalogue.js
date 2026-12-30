import { readdirSync, readFileSync } from "node:fs";
const dir = new URL("../catalogue/", import.meta.url);
export const catalogue = readdirSync(dir).filter(f => f.endsWith(".json")).sort().map(f => ({ id: f.slice(0, -5), ...JSON.parse(readFileSync(new URL(f, dir), "utf8")) }));
