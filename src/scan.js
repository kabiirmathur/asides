// Reads installed packages and lists the ones that look for an AI agent. It only reads files and never starts a program.
import { readdirSync, readFileSync, realpathSync, statSync, existsSync } from "node:fs";
import { join, dirname, delimiter } from "node:path";
import { strip } from "./compare.js";

const MARK = /\b(CLAUDECODE|CODEX_THREAD_ID|CODEX_CI|CODEX_SANDBOX|GEMINI_CLI|CURSOR_AGENT|AI_AGENT|COPILOT_CLI)\b/;
const LIBRARY = /^(@vercel\/detect-agent|am-i-vibing|agent-cli-detector|is-ai-agent|detect-ai-agent)$/;
const json = f => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };
const list = d => { try { return readdirSync(d, { withFileTypes: true }); } catch { return []; } };
const isDir = d => { try { return statSync(d).isDirectory(); } catch { return false; } };
// Names go into commands people may copy, so anything unusual is left out.
const NAME = /^(@[\w.~-]+\/)?[\w.~][\w.~-]*$/, BIN = /^[\w.@][\w.@+-]*$/;

export function packagesIn(nm) {
  const dirs = [];
  for (const e of list(nm)) {
    if (e.name.startsWith(".")) continue;
    if (e.name.startsWith("@")) for (const s of list(join(nm, e.name))) dirs.push(join(nm, e.name, s.name));
    else dirs.push(join(nm, e.name));
  }
  const seen = new Set(), out = [];
  for (const d of dirs) {
    let real; try { real = realpathSync(d); } catch { continue; }
    if (seen.has(real)) continue; seen.add(real);
    const p = json(join(real, "package.json"));
    if (typeof p?.name !== "string" || !NAME.test(p.name)) continue;
    const bins = (typeof p.bin === "string" ? [p.name.split("/").pop()] : Object.keys(p.bin ?? {})).filter(b => BIN.test(b));
    out.push({ dir: real, name: p.name, version: strip(String(p.version ?? "")).replace(/[^\w.+-]/g, "").slice(0, 40), bins, deps: Object.keys({ ...p.dependencies, ...p.optionalDependencies }) });
  }
  return out;
}

// Goes through a package's own files, stopping as soon as test() is happy.
function readFiles(dir, test, budget = 60_000_000) {
  const todo = [dir]; let read = 0;
  while (todo.length) {
    const d = todo.pop();
    for (const e of list(d)) {
      const f = join(d, e.name);
      if (e.isDirectory()) { if (e.name !== "node_modules" && !/^(test|tests|__tests__|docs)$/.test(e.name)) todo.push(f); continue; }
      if (!e.isFile() || !/\.[cm]?js$/.test(e.name)) continue;
      try { const size = statSync(f).size; if (size > 40_000_000 || (read += size) > budget) continue; const hit = test(readFileSync(f, "utf8")); if (hit) return hit; } catch {}
    }
  }
  return null;
}
export const looksForAgent = pkg => pkg.deps.find(d => LIBRARY.test(d)) ?? readFiles(pkg.dir, s => s.match(MARK)?.[1]);

// A program on your PATH only counts if the known wording is inside it. Plenty of things are called "slack".
export function programWith(name, text, path = process.env.PATH ?? "") {
  for (const d of path.split(delimiter).filter(Boolean)) {
    try { const f = join(d, name), s = statSync(f); if (s.isFile()) return s.size < 200_000_000 && readFileSync(f).includes(text) ? f : null; } catch {}
  }
  return null;
}

const SKIP = /^(node_modules|\..*|dist|build|out|vendor|target|coverage)$/;
export function projectModules(cwd) {
  const out = [], add = d => { const n = join(d, "node_modules"); if (isDir(n) && !out.includes(n)) out.push(n); };
  // This folder and its parents, as Node looks them up …
  for (let d = cwd; ; d = dirname(d)) { add(d); if (dirname(d) === d) break; }
  // … then workspaces inside this one, up to three folders deep.
  if (existsSync(join(cwd, "package.json"))) {
    let level = [cwd];
    for (let i = 0; i < 3 && level.length < 2000; i++) { level = level.flatMap(d => list(d).filter(e => e.isDirectory() && !SKIP.test(e.name)).map(e => join(d, e.name))); level.forEach(add); }
  }
  return out;
}
export function globalModules(path = process.env.PATH ?? "") {
  const places = [process.env.npm_config_global_prefix, ...path.split(delimiter).filter(d => d.endsWith("/bin") && !d.includes("node_modules")).map(dirname)].filter(Boolean).map(p => join(p, "lib/node_modules"));
  return places.find(isDir) ?? null;
}

export function scan({ cwd = process.cwd(), catalogue, project = projectModules(cwd), global: g = globalModules(), path }) {
  const found = new Map(), read = { project: 0, global: 0 };
  for (const [where, nm] of [...project.map(p => ["project", p]), ...(g ? [["global", g]] : [])]) for (const p of packagesIn(nm)) {
    const known = catalogue.find(c => c.npm === p.name);
    if (p.name === "asides" || (!p.bins.length && !known)) continue;
    read[where]++;
    if (found.has(p.name)) continue;
    const confirmed = known ? !!readFiles(p.dir, s => s.includes(known.find)) : false;
    const sign = confirmed ? null : looksForAgent(p);
    if (confirmed || sign) found.set(p.name, { name: p.name, version: p.version, where, bins: p.bins, sign, confirmed, known: known ?? null });
  }
  for (const c of catalogue) if (!c.npm) { const at = programWith(c.command[0], c.find, path); if (at) found.set(c.tool, { name: c.tool, version: "", where: "PATH", bins: [c.command[0]], sign: null, confirmed: true, known: c }); }
  return { read, hasProject: project.length > 0, yarnPnp: [".pnp.cjs", ".pnp.js"].some(f => existsSync(join(cwd, f))), found: [...found.values()] };
}
