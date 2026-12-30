#!/usr/bin/env node
import { createInterface } from "node:readline/promises";
import { basename, join } from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { AGENTS, DEFAULT_AGENTS } from "../src/agents.js";
import { compare, killAll, maxRuns, strip } from "../src/compare.js";
import { scan } from "../src/scan.js";
import { catalogue } from "../src/catalogue.js";
import { comparison, scanned, bold } from "../src/print.js";
import { mute, unmute, muted, startupFiles, addLine, hasLine, cleanPath, LINE } from "../src/mute.js";

const HELP = `
  asides: see what your command-line tools say to your AI agent but not to you.

  npx asides                     List the installed tools that look for an AI. Only reads files.
  npx asides slack --help        Run a command as you, then as an AI, and show the difference.
  npx asides mute                Leave the pitches out of what your AI gets. Useful tips stay.
  npx asides muted               Show what was left out.
  npx asides unmute              Undo it.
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

// Ctrl-C stops it, and so does anything other than yes.
async function yes(question) {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  let answered = false; rl.on("SIGINT", () => { process.stderr.write("\n"); process.exit(130); }).on("close", () => { if (!answered) process.exit(1); });
  const a = await rl.question(`${question} ${bold("[y/N]")} `); answered = true; rl.close();
  return /^y(es)?$/i.test(a.trim());
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
// Drops a leading npx, so "npx wrangler deploy" matches wrangler's entry.
const bare = c => { const x = c[0] === "npx" ? c.slice(1).filter((w, i) => !(i === 0 && w === "-y")) : c; return [basename(x[0] ?? ""), ...x.slice(1)]; };
// "<tool> --help" and "<tool> --version" just run. Anything else gets a question first, because it runs several times.
const readOnly = c => c.length === 2 && (c[1] === "--help" || c[1] === "--version");

// Look at the real tools, not at our own wrappers and switches.
const home = homedir(), fullPath = process.env.PATH ?? "";
process.env.PATH = cleanPath(fullPath, home);
const isMuted = existsSync(join(home, ".asides", "env")) && (process.env.PATH !== fullPath || startupFiles(home).some(hasLine));
if (isMuted) for (const c of catalogue) if (c.off) { const [k, v] = c.off.split("="); if (process.env[k] === v) delete process.env[k]; }

if (!argv.length) {
  const s = scan({ catalogue });
  console.log(opts.json ? JSON.stringify(s, null, 2) : scanned(s));
} else if (argv[0] === "off" && argv.length === 1) {
  const has = catalogue.filter(c => c.off), not = catalogue.filter(c => !c.off && c.kind !== "useful");
  console.log(["# Off switches the tools themselves offer. Add these to your shell profile.", ...has.map(c => `export ${c.off}  # ${c.tool}`), "", "# No off switch found for:", ...not.map(c => `#   ${c.tool}`)].join("\n"));
} else if (argv[0] === "mute" && argv.length === 1) {
  const files = startupFiles(home), missing = files.filter(f => !hasLine(f)), short = f => f.replace(home, "~");
  if (process.platform === "win32") fail("mute doesn't work on Windows yet");
  const { lines, switches } = mute({ home, catalogue, path: process.env.PATH ?? "" });
  console.log(["", ...(lines.length ? [`  ${bold("Muted when an AI runs them.")} Only the pitch goes, and only from help, version and whoami screens.`, ...lines.map(c => `    ${c.tool}`), ""] : ["  None of the tools whose pitch I can take out are installed here.", ""]),
    `  ${bold("Turned off with the tool's own setting.")} That's for you too.`, ...switches.map(c => `    ${c.tool}  ${c.off}`), ""].join("\n"));
  let done = !missing.length, stuck = "";
  if (missing.length && (opts.yes || (process.stdin.isTTY && await yes(`  This needs one line in ${missing.map(short).join(" and ")}. Add it?`)))) try { missing.forEach(f => addLine(home, f)); done = true; } catch (e) { stuck = `\n  I couldn't change ${short(e.path ?? "that file")} (${e.code ?? e.message}).`; }
  console.log(done && files.length ? "\n  Done. Open a new terminal and start your agent from there." : `${stuck}\n  Not on yet. Put this line at the end of your shell's startup files (sh, bash or zsh):\n\n    ${LINE}`);
  console.log("  See what was left out: npx asides muted\n  Undo it: npx asides unmute\n  New tool installed? Run npx asides mute again.\n");
} else if (argv[0] === "unmute" && argv.length === 1) {
  const { had, changed, failed } = unmute({ home });
  if (failed.length) console.error(`asides: I couldn't change ${failed.join(" and ")}. Take out the line that ends in "# asides" yourself.`);
  console.log(had || changed.length ? `\n  Undone.${changed.length ? ` Took the line out of ${changed.join(" and ")}.` : ""} Close the terminals and agents that are open now, because they still have the old settings.\n` : "\n  Nothing to undo.\n");
} else if (argv[0] === "muted" && argv.length === 1) {
  const all = muted({ home });
  console.log(opts.json ? JSON.stringify(all, null, 2) : all.length ? ["", ...all.flatMap(m => [`  ${bold(strip(m.tool))}  ${m.times === 1 ? "once" : `${m.times} times`}, last on ${strip(m.last).slice(0, 10)}`, `    ${strip(m.text)}`, ""])].join("\n") : "\n  Nothing has been left out yet. Some agents don't let tools write this list, so it can miss some.\n");
} else {
  const asked = bare(argv), max = maxRuns(opts.agents);
  // Stop the tool too, not just asides.
  for (const [sig, n] of [["SIGINT", 2], ["SIGTERM", 15], ["SIGHUP", 1]]) process.on(sig, () => { killAll(); if (process.stderr.isTTY) process.stderr.write("\r\x1b[K"); process.exit(128 + n); });
  if (!opts.yes && !readOnly(asked)) {
    const q = `  This runs "${strip(argv.join(" "))}" for real, up to ${max} times, in this folder.`;
    if (!process.stdin.isTTY) fail(`that would run "${argv.join(" ")}" up to ${max} times. Add --yes before the command if that's fine.`);
    if (!await yes(`${q}\n  Go ahead?`)) process.exit(1);
  }
  const live = process.stderr.isTTY && !opts.json;
  try {
    const r = await compare(argv[0], argv.slice(1), { agents: opts.agents, timeout: opts.timeout * 1000, onRun: a => live && process.stderr.write(`\r\x1b[K  running it as ${a ? AGENTS[a].name : "you"} …`) });
    if (live) process.stderr.write("\r\x1b[K");
    const known = catalogue.find(c => same(c.command, asked) && r.results.some(x => x.added.some(l => l.includes(c.find))));
    console.log(opts.json ? JSON.stringify(r, null, 2) : comparison(r, known, { ...opts, muted: isMuted && catalogue.some(c => (c.mute || c.off) && c.command[0] === asked[0]) }));
  } catch (e) {
    if (live) process.stderr.write("\r\x1b[K");
    fail(e.code === "ENOENT" ? strip(`there is no command called "${argv[0]}" here. If it comes from npm, use the package's full name: npx asides npx <package> ${argv.slice(1).join(" ")}`) : e.message);
  }
}
