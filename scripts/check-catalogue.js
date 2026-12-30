// Installs each npm tool in the catalogue and checks that its message is still there. Usage: node scripts/check-catalogue.js [id …]
// ASIDES_WRAP can hold a command to run every tool inside, such as a sandbox.
import { spawnSync } from "node:child_process"; import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs"; import { join, dirname } from "node:path"; import { tmpdir } from "node:os";
import { catalogue } from "../src/catalogue.js"; import { compare } from "../src/compare.js"; import { AGENTS } from "../src/agents.js"; import { dropLines } from "../src/filter.mjs"; import { once } from "node:events";
const afterMute = async (lines, starts) => { const t = dropLines(starts); let out = ""; t.on("data", d => out += d); t.end(lines.join("\n") + "\n"); await once(t, "end"); return out; };
const only = process.argv.slice(2), wrap = (process.env.ASIDES_WRAP ?? "").split(" ").filter(Boolean), todo = catalogue.filter(c => !only.length || only.includes(c.id));
let bad = 0; const row = (id, v, m) => console.log(`${id.padEnd(20)} ${v.padEnd(10)} ${m}`);
async function check(c) {
  if (!c.npm) return row(c.id, c.version, "not from npm, check by hand");
  const root = mkdtempSync(join(process.env.ASIDES_TMP ?? tmpdir(), "asides-check-")), home = join(root, "home"), proj = join(root, "proj"), inst = join(root, "tool");
  try {
    mkdirSync(inst); writeFileSync(join(inst, "package.json"), '{"name":"check","private":true}');
    const i = spawnSync("npm", ["i", "--ignore-scripts", "--no-audit", "--no-fund", "--legacy-peer-deps", "--loglevel=error", "--cache", join(root, "cache"), c.npm], { cwd: inst, encoding: "utf8" });
    if (i.status) throw new Error("install failed: " + i.stderr.slice(-200));
    const version = JSON.parse(readFileSync(join(inst, "node_modules", c.npm, "package.json"), "utf8")).version;
    const reset = () => { for (const d of [home, proj]) { rmSync(d, { recursive: true, force: true, maxRetries: 5 }); mkdirSync(d, { recursive: true }); } for (const [f, s] of Object.entries({ "package.json": '{"name":"demo-app","version":"1.0.0","private":true}', ...c.files })) { mkdirSync(dirname(join(proj, f)), { recursive: true }); writeFileSync(join(proj, f), s); } };
    const run = env => { const cmd = [...wrap, process.execPath, join(inst, "node_modules/.bin", c.command[0]), ...c.command.slice(1)]; return compare(cmd[0], cmd.slice(1), { agents: c.agents, cwd: proj, timeout: 20_000, onRun: reset, base: { PATH: process.env.PATH, HOME: home, TMPDIR: home, TERM: "dumb", LANG: "en_US.UTF-8", CI: "", ...env } }); };
    const has = r => r.results.filter(x => x.added.some(l => l.includes(c.find))).map(x => x.name);
    const first = await run({}), seen = has(first);
    let mute = ""; if (c.mute) { const left = await afterMute(first.results.flatMap(x => x.added), c.mute); mute = left.includes(c.find) ? ", MUTE DOES NOT WORK" : ", mute works"; }
    const missing = c.agents.map(a => AGENTS[a].name).filter(n => !seen.includes(n));
    let off = ""; if (c.off) { const [k, v] = c.off.split("="); off = has(await run({ [k]: v })).length ? ", OFF SWITCH DOES NOT WORK" : ", off switch works"; }
    if (missing.length || (off + mute).includes("NOT")) bad++;
    row(c.id, version, (missing.length ? `GONE for ${missing.join(", ")}` : `still there for ${seen.join(", ")}`) + off + mute);
  } catch (e) { bad++; row(c.id, "?", "FAILED: " + e.message); } finally { rmSync(root, { recursive: true, force: true, maxRetries: 5 }); }
}
await Promise.all([0, 1, 2].map(async () => { while (todo.length) await check(todo.shift()); }));
process.exit(bad ? 1 : 0);
