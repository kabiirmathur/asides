import { spawn } from "node:child_process";
import { AGENTS, envFor } from "./agents.js";

const LIMIT = 5_000_000;
const ANSI = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b[@-Z\\-_]/g;
const hex = c => c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0");

const tags = t => [...t].map(c => String.fromCharCode(c.codePointAt(0) - 0xe0000)).join("").replace(/[^ -~]/g, "");
// Characters you can't see: direction marks, zero-width characters, tag letters, and selectors used to smuggle data.
const UNSEEN = /\u{1f3f4}[\u{e0020}-\u{e007f}]+|[\u{e0000}-\u{e007f}]{2,}|[\ufe00-\ufe0f]{2,}|[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}]/gu;
const reveal = t => {
  if (t.startsWith("\u{1f3f4}")) { const x = t.slice(2); return /^gb(eng|sct|wls)$/.test(tags(x)) ? t : "\u{1f3f4}" + `<invisible text: ${tags(x)}>`; } // England, Scotland and Wales are flags
  return /^[\u{e0000}-\u{e007f}]{2,}$/u.test(t) ? `<invisible text: ${tags(t)}>` : [...t].map(c => `<U+${hex(c)}>`).join("");
};

// Removes colours and anything that could move the cursor. Characters you can't see are spelled out,
// because text that only an AI would notice is exactly what this tool is for.
export const strip = s => s.replace(ANSI, "").replace(/\t/g, "  ").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/g, "").replace(UNSEEN, reveal);

// The exact wording, minus spinners, spacing, and things that are different every time: milliseconds, clock times and random ids.
export const exact = line => line
  .replace(/[\u2800-\u28ff◐◓◑◒]/g, "")
  .replace(/\b\d+(?:\.\d+)? ?ms\b|\b\d+\.\d+ ?s\b/g, "<time>")
  .replace(/\b\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?\b/g, "<time>")
  .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<id>")
  .replace(/\s+/g, " ").trim();
// A looser form that ignores all numbers, long ids and the values in links. Only used for lines seen to change between two runs of the same kind.
export const loose = line => exact(line)
  .replace(/(https?:\/\/[^\s?]+\?)(\S+)/g, (_, u, q) => u + q.split("&").map(p => p.split("=")[0]).join("&"))
  .replace(/[\w-]{16,}/g, w => (/\d/.test(w) ? "<id>" : w))
  .replace(/[0-9a-f]{7,}/gi, w => (/\d/.test(w) ? "<id>" : w))
  .replace(/\d+/g, "#");
export const lines = s => strip(s).split(/\r\n|\n|\r/).map(l => l.trimEnd()).filter(l => exact(l));

const running = new Set();
const killGroup = pid => { try { process.kill(-pid, "SIGKILL"); } catch {} };
export const killAll = () => { for (const pid of running) killGroup(pid); };

export function runOnce(cmd, args, { env, cwd, timeout }) {
  return new Promise((resolve, reject) => {
    // Its own process group, so helpers it leaves behind are stopped too.
    const p = spawn(cmd, args, { env, cwd, stdio: ["ignore", "pipe", "pipe"], detached: true });
    if (p.pid) running.add(p.pid);
    let out = "", timedOut = false, cut = false, ended = false;
    const timer = setTimeout(() => { timedOut = true; killGroup(p.pid); setTimeout(finish, 300, null); }, timeout);
    const add = d => { if (out.length < LIMIT) out += d; else cut = true; };
    p.stdout.setEncoding("utf8").on("data", add);
    p.stderr.setEncoding("utf8").on("data", add);
    function finish(code, signal) {
      if (ended) return;
      ended = true; clearTimeout(timer); killGroup(p.pid); running.delete(p.pid);
      p.stdout.destroy(); p.stderr.destroy();
      resolve({ code: timedOut ? null : signal ? `crash (${signal})` : code, timedOut, cut, out, lines: lines(out) });
    }
    p.on("error", e => { clearTimeout(timer); running.delete(p.pid); reject(e); });
    p.on("close", finish);
    // A helper can hold the output open after the command itself has ended.
    p.on("exit", (code, signal) => setTimeout(finish, 500, code, signal));
  });
}

// What an agent gets that you don't, and the other way round. A line only counts if it shows up every time.
export function diff(plainRuns, agentRuns) {
  const index = runs => runs.map(r => ({ exact: new Set(r.lines.map(exact)), loose: new Set(r.lines.map(loose)) }));
  const plain = index(plainRuns), agent = index(agentRuns);
  // Lines whose wording changed between two runs of the same kind are compared loosely. Everything else must match exactly.
  const changing = new Set();
  for (const group of [plain, agent]) for (const a of group) for (const b of group) if (a !== b) for (const l of a.exact) if (!b.exact.has(l) && b.loose.has(loose(l))) changing.add(loose(l));
  const has = (run, l) => (changing.has(loose(l)) ? run.loose.has(loose(l)) : run.exact.has(exact(l)));
  const uniq = ls => { const seen = new Set(); return ls.filter(l => { const k = changing.has(loose(l)) ? loose(l) : exact(l); return !seen.has(k) && seen.add(k); }); };
  const mine = uniq(agentRuns[0].lines).filter(l => !plain.some(r => has(r, l)));
  return {
    added: mine.filter(l => agent.every(r => has(r, l))),
    once: mine.filter(l => !agent.every(r => has(r, l))), // shown the first time and not again
    removed: uniq(plainRuns[0].lines).filter(l => plain.every(r => has(r, l)) && !agent.some(r => has(r, l))),
  };
}
const steady = runs => (runs.every(r => r.code === runs[0].code) ? runs[0].code : undefined);

export const maxRuns = agents => 2 + agents.length * 3;
export async function compare(cmd, args, { agents, cwd = process.cwd(), timeout = 20_000, base = process.env, onRun = () => {} }) {
  const go = a => { onRun(a); return runOnce(cmd, args, { env: envFor(a, base), cwd, timeout }); };
  // One at a time: some tools write files or take locks.
  const plain = [await go(null), await go(null)], seen = [];
  for (const a of agents) {
    const runs = [await go(a)], d = diff(plain, runs);
    // Anything different gets a second look, both as the agent and as you, so a message that merely turned up late isn't blamed on the agent.
    if (d.added.length || d.removed.length || runs[0].code !== steady(plain)) { runs.push(await go(a)); plain.push(await go(null)); }
    seen.push([a, runs]);
  }
  const code = steady(plain), text = strip(plain[0].out).replace(/\r/g, "").trimEnd().replace(/^\n+/, "");
  const results = seen.map(([a, runs]) => {
    const c = steady(runs);
    return { agent: a, name: AGENTS[a].name, ...diff(plain, runs), code: c, codeDiffers: code != null && c != null && c !== code };
  });
  const every = [...plain, ...seen.flatMap(s => s[1])];
  return { command: [cmd, ...args], lines: text ? text.split("\n").length : 0, code, timedOut: every.some(r => r.timedOut), cut: every.some(r => r.cut), runs: every.length, results };
}
