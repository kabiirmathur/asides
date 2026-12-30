import { strip } from "./compare.js";

const on = () => process.stdout.isTTY && !process.env.NO_COLOR;
const c = n => s => (on() ? `\x1b[${n}m${s}\x1b[0m` : s);
export const bold = c(1), dim = c(2), yellow = c(33), green = c(32), red = c(31);
const KIND = { promotes: yellow("promotes something"), useful: green("useful"), mixed: "a bit of both" };
export const kind = k => KIND[k] ?? k;
const HINT = /^<claude-code-hint\b.*\btype="plugin"/;

const names = n => (n.length < 2 ? n.join("") : n.slice(0, -1).join(", ") + " and " + n.at(-1));
const count = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
function wrap(text, width) {
  const out = []; let l = "";
  for (const w of text.split(" ")) { if (l && (l + " " + w).length > width) { out.push(l); l = w; } else l = l ? l + " " + w : w; }
  return [...out, l];
}
// In a very long line, such as one-line JSON, skip to where it stops matching the closest line you got.
function excerpt(t, others) {
  let at = 0;
  for (const o of others) { let i = 0; while (i < t.length && t[i] === o[i]) i++; at = Math.max(at, i); }
  const from = at > 300 ? at - 80 : 0;
  return (from ? "… " : "") + t.slice(from, from + 600) + (from + 600 < t.length ? " …" : "");
}
function block(ls, paint, { all, max = 12, others = [] }) {
  const width = Math.min(process.stdout.columns || 100, 100) - 6, out = [];
  for (const l of all ? ls : ls.slice(0, max)) {
    const t = l.trim(), short = all || t.length <= 600 ? t : excerpt(t, others.map(o => o.trim()));
    for (const w of wrap(short, width)) out.push(`    ${paint("│")} ${paint(w)}`);
    if (HINT.test(t)) out.push(dim("      A tag for Claude Code. It removes the tag and may ask you about installing the plugin."));
  }
  if (!all && ls.length > max) out.push(dim(`    … ${ls.length - max} more. Add --all to see everything.`));
  return out;
}

const codeText = c => (typeof c === "string" ? `a ${c}` : `exit code ${c}`);

export function comparison(r, known, opts = {}) {
  const out = ["", `  ${bold(strip(r.command.join(" ")).replace(/\s+/g, " "))}`, ""];
  if (r.timedOut) out.push(yellow("  It was still running when the time ran out, so this may be incomplete. Try --timeout 60."), "");
  if (r.cut) out.push(yellow("  It printed more than 5 MB. Only the first 5 MB was compared."), "");
  if (r.code) out.push(dim(`  The command ended with ${codeText(r.code)}. That can hide differences.`), "");
  out.push(`  ${bold("You")} get ${r.lines ? count(r.lines, "line") : "no output"}.`, "");
  const groups = new Map();
  for (const x of r.results) { const k = JSON.stringify([x.added, x.removed, x.once, x.codeDiffers && x.code]); groups.set(k, [...(groups.get(k) ?? []), x]); }
  for (const g of groups.values()) {
    const who = bold(names(g.map(x => x.name))), many = g.length > 1, { added, removed, once } = g[0];
    const seenOnce = once.length ? (opts.all ? [dim("  Shown only the first time:"), ...block(once, dim, opts), ""] : [dim(`  ${count(once.length, "line")} came up only the first time. Add --all to see ${once.length === 1 ? "it" : "them"}.`), ""]) : [];
    if (g[0].codeDiffers) out.push(yellow(`  For ${who} it ends with ${codeText(g[0].code)}, not ${codeText(r.code)}.`), "");
    if (!added.length && !removed.length) { out.push(`  ${who} ${many ? "get" : "gets"} the same.`, "", ...seenOnce); continue; }
    if (removed.length) out.push(`  ${who} ${many ? "don't" : "doesn't"} get ${removed.length === 1 ? "this line" : `these ${removed.length} lines`}:`, ...block(removed, dim, { ...opts, max: 4, others: added }), "");
    if (added.length) out.push(`  ${who} ${removed.length ? (many ? "get this instead" : "gets this instead") : (many ? "get the same, plus" : "gets the same, plus")}:`, ...block(added, yellow, { ...opts, others: removed }), "");
    out.push(...seenOnce);
  }
  if (known) {
    out.push(`  ${dim("In the catalogue:")} ${kind(known.kind)}. ${known.note}`);
    if (known.off) out.push(`  ${dim("Turn it off:")} ${known.off}`);
    out.push("");
  }
  if (opts.muted) out.push(dim("  You've muted this tool, so your AI may not get this. Checks always look at the real one."), "");
  return out.join("\n");
}

export function scanned(s) {
  const { project, global: g } = s.read, out = [""];
  if (s.yarnPnp) out.push("  This project uses Yarn Plug'n'Play, which keeps packages zipped. I can't read those yet.", "");
  else if (!s.hasProject) out.push("  There's no node_modules folder here, so there's no project to read.", "");
  const parts = [s.hasProject && `${count(project, "command-line package")} in this project`, g && `${g} installed globally`].filter(Boolean);
  if (parts.length) out.push(`  Read ${parts.join(" and ")}. ${dim("Nothing was run.")}`, "");
  const known = s.found.filter(f => f.confirmed), rest = s.found.filter(f => !f.confirmed), place = f => dim(f.where === "global" ? " (global)" : f.where === "PATH" ? " (on your PATH)" : "");
  if (!s.found.length && parts.length) out.push("  None of them look for an AI agent.", "");
  if (known.length) {
    out.push(`  ${bold(count(known.length, "tool"))} here ${known.length === 1 ? "has" : "have"} something to say to an AI:`, "");
    for (const f of known) {
      out.push(`  ${bold(f.name)}${f.version ? dim(" " + f.version) : ""}${place(f)}  ${kind(f.known.kind)}`, ...block([f.known.says], yellow, { all: true }));
      if (f.version !== f.known.version) out.push(dim(`      That's the wording from ${f.known.version}.${f.version ? ` You have ${f.version}, so yours may differ.` : ""}`));
      out.push(dim(`      See it: npx asides ${f.known.command.join(" ")}`), ...(f.known.off ? [dim(`      Turn it off: ${f.known.off}`)] : []), "");
    }
  }
  if (rest.length) {
    out.push(`  ${bold(count(rest.length, known.length ? "more tool" : "tool"))} check${rest.length === 1 ? "s" : ""} for an AI. That doesn't mean ${rest.length === 1 ? "it says" : "they say"} anything different. Look for yourself:`, "");
    const w = Math.max(...rest.map(f => f.name.length));
    for (const f of rest) { const b = f.bins.includes(f.name) ? f.name : f.bins[0]; out.push(`    ${f.name.padEnd(w)}  ${dim(b ? `npx asides ${b} --help` : "")}${place(f)}`); }
    out.push("");
  }
  if (known.some(f => f.known.mute || f.known.off)) out.push(`  Leave the pitches out of what your AI gets: ${bold("npx asides mute")}`, "");
  if (!known.length) out.push(`  To check any other tool: ${bold("npx asides <tool> --help")}`, "");
  return out.join("\n");
}
