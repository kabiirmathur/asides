// "asides mute": leaves the pitches out of what AI agents get, and keeps everything else.
// It writes one folder, ~/.asides, and with your OK adds one line to your shell's startup files.
import { appendFileSync, chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { basename, delimiter, join, resolve } from "node:path";
import { programWith } from "./scan.js";

export const LINE = '[ -f "$HOME/.asides/env" ] && . "$HOME/.asides/env" # asides';
const NOTE = "Made by asides. To undo everything: npx asides unmute";
const AGENT_VARS = ["CLAUDECODE", "CLAUDE_CODE", "CODEX_THREAD_ID", "CODEX_CI", "CODEX_SANDBOX", "GEMINI_CLI", "CURSOR_AGENT", "OPENCODE", "COPILOT_CLI", "CLINE_ACTIVE", "KIRO_SESSION_ID", "GROK_AGENT", "GROK_SESSION_ID",
  "KILO_RUN_ID", "KILOCODE_VERSION", "AMP_CURRENT_THREAD_ID", "AUGMENT_AGENT", "PI_CODING_AGENT", "QWEN_CODE", "AI_AGENT", "AGENT"];
const quote = s => `'${s.replaceAll("'", `'\\''`)}'`;

// Finds the tool on your PATH, and makes sure it's the one we know and not something else with the same name.
export function installed(c, path) {
  const name = c.command[0];
  if (!c.npm) return programWith(name, c.find, path);
  for (const d of path.split(delimiter).filter(Boolean)) {
    const f = join(d, name);
    if (existsSync(f)) try { return realpathSync(f).includes(`/node_modules/${c.npm}/`) ? f : null; } catch { return null; }
  }
  return null;
}

// Stands in front of the real tool. It only steps in when an AI asks for a help, version or whoami screen.
// Everything else, and everything a person runs, goes straight to the real tool.
const wrapper = (name, bin, node, bareIsHelp) => `#!/bin/sh
# ${NOTE}
_asides_dir=${quote(bin)}; _asides_node=${quote(node)}; _asides_real=; _asides_last=; _asides_info=
set -f; IFS=:
for _asides_d in $PATH; do
  [ -n "$_asides_d" ] && [ ! "$_asides_d" -ef "$_asides_dir" ] && [ -f "$_asides_d/${name}" ] && [ -x "$_asides_d/${name}" ] && { _asides_real=$_asides_d/${name}; break; }
done
unset IFS; set +f
[ -n "$_asides_real" ] || { echo "${name}: command not found (asides was muting it, run: npx asides mute)" >&2; exit 127; }
_asides_opts=1
for _asides_last do case "$_asides_opts$_asides_last" in 1--) _asides_opts= ;; 1--help) _asides_info=1 ;; esac; done
case "\${1-}" in help|version|whoami|--version) _asides_info=1 ;; esac
[ "$_asides_last" = -h ] && _asides_info=1
${bareIsHelp ? "[ $# -eq 0 ] && _asides_info=1 # without arguments it shows its help screen\n" : ""}if [ -n "$_asides_info" ] && [ -n "${AGENT_VARS.map(v => `\${${v}-}`).join("")}" ] && [ ! -t 1 ] && [ ! -t 2 ] && [ -r "$_asides_dir/../filter.mjs" ]; then
  [ -x "$_asides_node" ] || { node -e 'process.exit(parseInt(process.versions.node) < 20 ? 1 : 0)' >/dev/null 2>&1 && _asides_node=node || _asides_node=; }
  [ -n "$_asides_node" ] && exec "$_asides_node" "$_asides_dir/../filter.mjs" --run ${name} "$_asides_real" "$@"
fi
exec "$_asides_real" "$@"
`;
// PATH as it is without us, and without the folders npx and npm scripts add for themselves.
const real = d => { try { return realpathSync(d); } catch { return resolve(d); } };
export const cleanPath = (path, home) => { const ours = real(join(home, ".asides", "bin")); return path.split(delimiter).filter(d => !d || real(d) !== ours).join(delimiter); };
const lasting = path => path.split(delimiter).filter(d => !d.includes("node_modules")).join(delimiter);

export function mute({ home, catalogue, path }) {
  const dir = join(home, ".asides"), bin = join(dir, "bin"), clean = lasting(cleanPath(path, home));
  const lines = catalogue.filter(c => c.mute && installed(c, clean)), switches = catalogue.filter(c => c.off);
  rmSync(bin, { recursive: true, force: true }); mkdirSync(bin, { recursive: true });
  copyFileSync(new URL("filter.mjs", import.meta.url), join(dir, "filter.mjs"));
  writeFileSync(join(dir, "rules.json"), JSON.stringify(Object.fromEntries(lines.map(c => [c.command[0], c.mute])), null, 2) + "\n");
  for (const c of lines) { const f = join(bin, c.command[0]); writeFileSync(f, wrapper(c.command[0], bin, process.execPath, c.bareIsHelp)); chmodSync(f, 0o755); }
  writeFileSync(join(dir, "env"), `# ${NOTE}
${switches.map(c => `export ${c.off}`).join("\n")}
# Puts ~/.asides/bin first, even if something else changed PATH in between.
_asides_bin=${quote(bin)}; _asides_path=":$PATH:"
while :; do case "$_asides_path" in *":$_asides_bin:"*) _asides_path="\${_asides_path%%":$_asides_bin:"*}:\${_asides_path#*":$_asides_bin:"}" ;; *) break ;; esac; done
_asides_path="\${_asides_path#:}"; export PATH="$_asides_bin:\${_asides_path%:}"
unset _asides_bin _asides_path
`);
  return { dir, lines, switches };
}

// Agents start shells in different ways, so the line goes in both files each shell reads.
export function startupFiles(home, env = process.env) {
  const s = basename(env.SHELL ?? ""), z = env.ZDOTDIR || home;
  if (s === "zsh") return [join(z, ".zprofile"), join(z, ".zshrc")];
  if (s === "bash") return [[".bash_profile", ".bash_login", ".profile"].map(f => join(home, f)).find(f => existsSync(f)) ?? join(home, ".bash_profile"), join(home, ".bashrc")];
  return [];
}
// latin1 keeps every byte as it is, whatever the file's encoding.
const read = f => { try { return readFileSync(f, "latin1"); } catch { return ""; } };
const undoFile = home => join(home, ".asides", "undo.json");
const undoList = home => { try { return JSON.parse(readFileSync(undoFile(home), "utf8")); } catch { return {}; } };
export const hasLine = f => read(f).split("\n").includes(LINE);
const there = f => { try { lstatSync(f); return true; } catch { return false; } }; // also true for a link that points nowhere
export function addLine(home, f) {
  if (hasLine(f)) return;
  const s = read(f), gap = s && !s.endsWith("\n") ? "\n" : "", undo = undoList(home), before = { created: !there(f), gap: !!gap };
  appendFileSync(f, gap + LINE + "\n");
  writeFileSync(undoFile(home), JSON.stringify({ ...undo, [f]: before }, null, 2) + "\n");
}

export function unmute({ home, env = process.env }) {
  const undo = undoList(home), changed = [], failed = [], names = [".zprofile", ".zshrc", ".bash_profile", ".bash_login", ".profile", ".bashrc"];
  for (const f of new Set([...Object.keys(undo), ...[home, env.ZDOTDIR].filter(Boolean).flatMap(d => names.map(n => join(d, n)))])) {
    if (!hasLine(f)) continue;
    const all = read(f), atEnd = all.endsWith("\n" + LINE + "\n");
    let left = all.split("\n").filter(l => l !== LINE).join("\n");
    if (undo[f]?.gap && atEnd) left = left.replace(/\n$/, "");
    try { if (!left && undo[f]?.created) rmSync(f); else writeFileSync(f, left, "latin1"); changed.push(f.replace(home, "~")); } catch { failed.push(f.replace(home, "~")); }
  }
  const dir = join(home, ".asides"), had = existsSync(dir);
  // Only our own files. If anything else is in there, it stays.
  for (const f of ["bin", "env", "filter.mjs", "rules.json", "log", "undo.json"]) rmSync(join(dir, f), { recursive: true, force: true });
  try { if (!readdirSync(dir).length) rmSync(dir, { recursive: true }); } catch {}
  return { had, changed, failed };
}

export function muted({ home }) {
  const seen = new Map();
  for (const l of read(join(home, ".asides", "log")).split("\n")) try { const e = JSON.parse(l), k = e.tool + "\n" + e.text, s = seen.get(k) ?? { tool: String(e.tool), text: String(e.text), times: 0 }; s.times++; s.last = String(e.at); seen.set(k, s); } catch {}
  return [...seen.values()].sort((a, b) => b.times - a.times);
}
