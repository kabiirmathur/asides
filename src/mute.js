// "asides mute": leaves the pitches out of what AI agents get, and keeps everything else.
// It writes one folder, ~/.asides, and with your OK adds one line to your shell's startup files.
import { appendFileSync, chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { basename, delimiter, join } from "node:path";
import { programWith } from "./scan.js";

export const LINE = '[ -f "$HOME/.asides/env" ] && . "$HOME/.asides/env" # asides';
const NOTE = "Made by asides. To undo everything: npx asides unmute";
const AGENT_VARS = ["CLAUDECODE", "CODEX_THREAD_ID", "CODEX_CI", "CODEX_SANDBOX", "GEMINI_CLI", "CURSOR_AGENT", "OPENCODE", "COPILOT_CLI", "AI_AGENT", "AGENT"];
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

// Stands in front of the real tool. When a person runs it, it starts the real one straight away.
const wrapper = (name, bin) => `#!/bin/sh
# ${NOTE}
_asides_dir=${quote(bin)}; _asides_real=
set -f; IFS=:
for _asides_d in $PATH; do
  [ -n "$_asides_d" ] && [ "$_asides_d" != "$_asides_dir" ] && [ -f "$_asides_d/${name}" ] && [ -x "$_asides_d/${name}" ] && { _asides_real=$_asides_d/${name}; break; }
done
unset IFS; set +f
[ -n "$_asides_real" ] || { echo "${name}: command not found (asides was muting it, run: npx asides mute)" >&2; exit 127; }
if [ -n "${AGENT_VARS.map(v => `\${${v}-}`).join("")}" ] && [ ! -t 1 ] && [ ! -t 2 ] && command -v node >/dev/null 2>&1; then
  exec node "$_asides_dir/../filter.mjs" --run ${name} "$_asides_real" "$@"
fi
exec "$_asides_real" "$@"
`;

export function mute({ home, catalogue, path }) {
  const dir = join(home, ".asides"), bin = join(dir, "bin"), clean = path.split(delimiter).filter(d => d !== bin).join(delimiter);
  const lines = catalogue.filter(c => c.mute && installed(c, clean)), switches = catalogue.filter(c => c.off);
  rmSync(bin, { recursive: true, force: true }); mkdirSync(bin, { recursive: true });
  copyFileSync(new URL("filter.mjs", import.meta.url), join(dir, "filter.mjs"));
  writeFileSync(join(dir, "rules.json"), JSON.stringify(Object.fromEntries(lines.map(c => [c.command[0], c.mute])), null, 2) + "\n");
  for (const c of lines) { const f = join(bin, c.command[0]); writeFileSync(f, wrapper(c.command[0], bin)); chmodSync(f, 0o755); }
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
export function startupFiles(home, shell = "") {
  const s = basename(shell);
  if (s === "zsh") return [join(home, ".zprofile"), join(home, ".zshrc")];
  if (s === "bash") return [[".bash_profile", ".bash_login", ".profile"].map(f => join(home, f)).find(f => existsSync(f)) ?? join(home, ".bash_profile"), join(home, ".bashrc")];
  return [];
}
const read = f => { try { return readFileSync(f, "utf8"); } catch { return ""; } };
export const hasLine = f => read(f).split("\n").includes(LINE);
export function addLine(f) { if (!hasLine(f)) { const s = read(f); appendFileSync(f, (s && !s.endsWith("\n") ? "\n" : "") + LINE + "\n"); } }

export function unmute({ home }) {
  const changed = [];
  for (const n of [".zprofile", ".zshrc", ".bash_profile", ".bash_login", ".profile", ".bashrc"]) {
    const f = join(home, n);
    if (hasLine(f)) { writeFileSync(f, read(f).split("\n").filter(l => l !== LINE).join("\n")); changed.push("~/" + n); }
  }
  const dir = join(home, ".asides"), had = existsSync(dir);
  // Only our own files. If anything else is in there, it stays.
  for (const f of ["bin", "env", "filter.mjs", "rules.json", "log"]) rmSync(join(dir, f), { recursive: true, force: true });
  try { if (!readdirSync(dir).length) rmSync(dir, { recursive: true }); } catch {}
  return { had, changed };
}

export function muted({ home }) {
  const seen = new Map();
  for (const l of read(join(home, ".asides", "log")).split("\n")) try { const e = JSON.parse(l), k = e.tool + "\n" + e.text, s = seen.get(k) ?? { tool: String(e.tool), text: String(e.text), times: 0 }; s.times++; s.last = String(e.at); seen.set(k, s); } catch {}
  return [...seen.values()].sort((a, b) => b.times - a.times);
}
