// Runs a tool for an AI agent and leaves out the pitches listed in rules.json. Everything else goes through byte for byte.
// "asides mute" copies this file to ~/.asides, so it can't import anything from asides itself.
import { spawn } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { Transform } from "node:stream";
import { constants } from "node:os";

const LEAD = /^(?:\s|\x1b\[[0-9;?]*[ -/]*[@-~])*/;
const NL = 10, WAIT = 250;

// Drops every line that starts with one of the given texts. Only a line that could still turn out to be one is held back,
// and never for long, so prompts and progress bars show up as usual.
export function dropLines(starts, onDrop = () => {}) {
  const pitches = starts.map(s => Buffer.from(s, "utf8").toString("latin1")); // one character per byte, so nothing gets re-encoded
  let held = "", mode = "start", timer = null; // start: the line is still open. pass: let the rest through. drop: skip the rest
  const verdict = () => {
    const t = held.replace(LEAD, "");
    if (pitches.some(p => t.startsWith(p))) return "drop";
    return held.length < 4096 && (/^\x1b(\[[0-9;?]*[ -/]*)?$/.test(t) || pitches.some(p => p.startsWith(t))) ? "start" : "pass";
  };
  return new Transform({
    transform(chunk, _, done) {
      clearTimeout(timer);
      for (let i = 0; i < chunk.length;) {
        const n = chunk.indexOf(NL, i), end = n < 0 ? chunk.length : n + 1, part = chunk.subarray(i, end), last = n >= 0;
        i = end;
        if (mode === "pass") this.push(part);
        else {
          held += part.toString("latin1");
          if (mode === "start") mode = verdict();
          if (mode === "pass" || (last && mode === "start")) { this.push(Buffer.from(held, "latin1")); held = ""; }
        }
        if (last) { if (mode === "drop") onDrop(Buffer.from(held, "latin1").toString("utf8")); held = ""; mode = "start"; }
      }
      if (held && mode === "start") timer = setTimeout(() => { this.push(Buffer.from(held, "latin1")); held = ""; mode = "pass"; }, WAIT);
      done();
    },
    flush(done) { clearTimeout(timer); if (mode === "drop") onDrop(Buffer.from(held, "latin1").toString("utf8")); else if (held) this.push(Buffer.from(held, "latin1")); done(); },
  });
}

export function run(tool, real, args, dir) {
  const starts = JSON.parse(readFileSync(new URL("rules.json", dir), "utf8"))[tool] ?? [];
  const log = text => { try { appendFileSync(new URL("log", dir), JSON.stringify({ at: new Date().toISOString(), tool, text: text.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "").trim().slice(0, 2000) }) + "\n"); } catch {} }; // some agents can't write here
  const p = spawn(real, args, { stdio: ["inherit", "pipe", "pipe"], argv0: tool });
  for (const [from, to] of [[p.stdout, process.stdout], [p.stderr, process.stderr]]) {
    to.on("error", () => from.destroy()); // the reader went away, as in "tool | head"
    from.pipe(dropLines(starts, log)).pipe(to, { end: false });
  }
  for (const s of ["SIGINT", "SIGTERM", "SIGHUP", "SIGQUIT"]) process.on(s, () => p.kill(s));
  p.on("error", e => { console.error(`asides: can't start ${real}: ${e.message}`); process.exitCode = 126; });
  let left = false;
  const leave = (code, signal) => { if (left) return; left = true; process.exitCode = signal ? 128 + (constants.signals[signal] ?? 0) : code; setTimeout(() => process.exit(), 1500).unref(); };
  p.on("close", leave);
  p.on("exit", (c, s) => setTimeout(leave, 1500, c, s).unref()); // something it started may keep the output open
}

if (process.argv[2] === "--run") run(process.argv[3], process.argv[4], process.argv.slice(5), new URL(".", import.meta.url));
