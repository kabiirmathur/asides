#!/usr/bin/env node
import { createInterface } from "node:readline/promises";
import { basename } from "node:path";
import { readFileSync } from "node:fs";
import { AGENTS, DEFAULT_AGENTS } from "../src/agents.js";
import { compare, killAll, maxRuns, strip } from "../src/compare.js";
import { scan } from "../src/scan.js";
import { catalogue } from "../src/catalogue.js";
import { comparison, scanned, bold } from "../src/print.js";

const HELP = `
  asides: see what your command-line tools say to your AI agent but not to you.

  npx asides                     List the installed tools that look for an AI. Only reads files.
  npx asides slack --help        Run a command as you, then as an AI, and show the difference.
  npx asides off                 Print the off switches tools offer for these messages.

  Options go before the command:
    --as codex,gemini            Which agents to try: ${Object.keys(AGENTS).join(", ")}. Normally ${DEFAULT_AGENTS.join(", ")}.
    --all                        Show every line.
    --json                       Print the result as JSON.
    --timeout 60                 Seconds before a run is stopped. Normally 20.
    --yes                        Don't ask before running a command several times.

  It sends nothing anywhere. The command you check may still use the network, as it always does.
`;
const fail = m => { console.error(`asides: ${m}`); process.exit(2); };
const opts = { agents: DEFAULT_AGENTS, timeout: 20 }, argv = process.argv.slice(2);
while (argv[0]?.startsWith("-")) {
  const a = argv.shift();
  if (a === "--") break;
  if (a === "-h" || a === "--help") { console.log(HELP); process.exit(0); }
  if (a === "-v" || a === "--version") { console.log(JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version); process.exit(0); }
  if (a === "--all" || a === "--json" || a === "--yes") opts[a.slice(2)] = true;
  else if (a === "--as") { opts.agents = (argv.shift() ?? "").split(",").filter(Boolean); const bad = opts.agents.find(x => !Object.hasOwn(AGENTS, x)); if (bad || !opts.agents.length) fail(`${bad ? `I don't know the agent "${bad}"` : "--as needs a name"}. Pick from: ${Object.keys(AGENTS).join(", ")}`); opts.agents = [...new Set(opts.agents)]; }
  else if (a === "--timeout") { opts.timeout = Number(argv.shift()); if (!(opts.timeout > 0)) fail("--timeout needs a number of seconds"); }
  else fail(`I don't know the option ${a}. Options for the tool itself go after its name. See: asides --help`);
}

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
// Drops a leading npx, so "npx wrangler deploy" matches wrangler's entry.
const bare = c => { const x = c[0] === "npx" ? c.slice(1).filter((w, i) => !(i === 0 && w === "-y")) : c; return [basename(x[0] ?? ""), ...x.slice(1)]; };
// "<tool> --help" and "<tool> --version" just run. Anything else gets a question first, because it runs several times.
const readOnly = c => c.length === 2 && (c[1] === "--help" || c[1] === "--version");

if (!argv.length) {
  const s = scan({ catalogue });
  console.log(opts.json ? JSON.stringify(s, null, 2) : scanned(s));
} else if (argv[0] === "off" && argv.length === 1) {
  const has = catalogue.filter(c => c.off), not = catalogue.filter(c => !c.off && c.kind !== "useful");
  console.log(["# Off switches the tools themselves offer. Add these to your shell profile.", ...has.map(c => `export ${c.off}  # ${c.tool}`), "", "# No off switch found for:", ...not.map(c => `#   ${c.tool}`)].join("\n"));
} else {
  const asked = bare(argv), max = maxRuns(opts.agents);
  // Stop the tool too, not just asides.
  for (const [sig, n] of [["SIGINT", 2], ["SIGTERM", 15], ["SIGHUP", 1]]) process.on(sig, () => { killAll(); if (process.stderr.isTTY) process.stderr.write("\r\x1b[K"); process.exit(128 + n); });
  if (!opts.yes && !readOnly(asked)) {
    const q = `  This runs "${strip(argv.join(" "))}" for real, up to ${max} times, in this folder.`;
    if (!process.stdin.isTTY) fail(`that would run "${argv.join(" ")}" up to ${max} times. Add --yes before the command if that's fine.`);
    const rl = createInterface({ input: process.stdin, output: process.stderr });
    let answered = false; rl.on("SIGINT", () => { process.stderr.write("\n"); process.exit(130); }).on("close", () => { if (!answered) process.exit(1); });
    const a = await rl.question(`${q}\n  Go ahead? ${bold("[y/N]")} `); answered = true; rl.close();
    if (!/^y(es)?$/i.test(a.trim())) process.exit(1);
  }
  const live = process.stderr.isTTY && !opts.json;
  try {
    const r = await compare(argv[0], argv.slice(1), { agents: opts.agents, timeout: opts.timeout * 1000, onRun: a => live && process.stderr.write(`\r\x1b[K  running it as ${a ? AGENTS[a].name : "you"} …`) });
    if (live) process.stderr.write("\r\x1b[K");
    const known = catalogue.find(c => same(c.command, asked) && r.results.some(x => x.added.some(l => l.includes(c.find))));
    console.log(opts.json ? JSON.stringify(r, null, 2) : comparison(r, known, opts));
  } catch (e) {
    if (live) process.stderr.write("\r\x1b[K");
    fail(e.code === "ENOENT" ? strip(`there is no command called "${argv[0]}" here. For an npm package, try: npx asides npx ${argv.join(" ")}`) : e.message);
  }
}
