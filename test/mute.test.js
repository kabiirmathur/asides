import test from "node:test"; import assert from "node:assert/strict"; import { spawnSync, spawn } from "node:child_process"; import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, chmodSync, realpathSync, rmSync, symlinkSync, lstatSync } from "node:fs"; import { tmpdir } from "node:os"; import { join, dirname } from "node:path"; import { fileURLToPath } from "node:url"; import { once } from "node:events";
import { dropLines } from "../src/filter.mjs"; import { mute, unmute, muted, addLine, hasLine, LINE, startupFiles } from "../src/mute.js";
const root = dirname(dirname(fileURLToPath(import.meta.url))), P = "Buy our plugin", fresh = () => realpathSync(mkdtempSync(join(tmpdir(), "asides mute ")));
async function feed(chunks, starts = [P]) { const gone = [], t = dropLines(starts, x => gone.push(x)), out = []; t.on("data", d => out.push(d)); for (const c of chunks) t.write(Buffer.isBuffer(c) ? c : Buffer.from(c)); t.end(); await once(t, "end"); return { out: Buffer.concat(out), gone }; }
test("only the pitch goes, however the text is cut up", async () => {
  const text = `one\n  \x1b[1m${P} now ✓\x1b[0m\r\nBuy our bread\n\nlast, ${P}`, want = `one\nBuy our bread\n\nlast, ${P}`;
  for (const size of [1, 2, 3, 7, 1000]) { const b = Buffer.from(text), c = []; for (let i = 0; i < b.length; i += size) c.push(b.subarray(i, i + size)); const r = await feed(c); assert.equal(r.out.toString(), want, "size " + size); assert.equal(r.gone.length, 1); assert.match(r.gone[0], /now ✓/); }
});
test("a pitch on the last line, without a line break, goes too", async () => assert.equal((await feed(["a\n" + P])).out.toString(), "a\n"));
test("anything else is passed on byte for byte", async () => { const b = Buffer.from(Array.from({ length: 200_000 }, (_, i) => (i * 7919 + (i >> 5)) & 255)); assert.ok((await feed([b.subarray(0, 77_777), b.subarray(77_777)])).out.equals(b)); });
test("a prompt without a line break isn't held back, even if it starts like a pitch", async () => { const t = dropLines([P]); let out = ""; t.on("data", d => out += d); t.write("Name? "); await new Promise(r => setTimeout(r, 30)); assert.equal(out, "Name? "); t.write("\nBuy "); await new Promise(r => setTimeout(r, 400)); assert.equal(out, "Name? \nBuy "); t.end(); });

// A pretend Slack and a pretend home folder.
const TOOL = `#!${process.execPath}
import { spawn } from "node:child_process"; import { readFileSync, writeSync } from "node:fs";
const a = process.argv.slice(2), m = a[0];
if (m === "code") process.exitCode = 7;
else if (m === "cat") process.stdin.pipe(process.stdout);
else if (m === "fd") console.log(readFileSync(a[1], "utf8"));
else if (m === "wait") { console.log("pid " + process.pid); process.on("SIGTERM", () => process.exit(5)); setTimeout(() => {}, 20000); }
else if (m === "int") { let n = 0; process.on("SIGINT", () => { n++; }); console.log("up"); setTimeout(() => { console.log("ints " + n); process.exit(); }, 900); }
else if (m === "lots") { for (let i = 0; i < 8000; i++) console.log("line " + i + " " + "x".repeat(60)); }
else if (m === "mix") { for (let i = 0; i < 10; i++) writeSync(i % 2 ? 2 : 1, i + "\\n"); }
else if (m === "stuck") { console.log("up"); setTimeout(() => {}, 20000); }
else if (m === "chatty") { spawn("sh", ["-c", "for i in 1 2 3 4 5 6 7 8 9 10 11 12; do echo $i; sleep 1; done"], { stdio: "inherit" }).unref(); }
else if (m === "helper") { spawn("sleep", ["8"], { stdio: "inherit" }).unref(); console.log("done"); }
else { console.log("help " + JSON.stringify(a)); if (process.env.CODEX_CI || process.env.CLINE_ACTIVE) { console.log("${P} today"); console.error("${P} today"); console.log("Useful tip"); } }
`;
const C = [{ tool: "Loud", command: ["loud", "--help"], find: P, mute: [P] }, { tool: "Gone", command: ["gone"], find: "x", mute: ["x"] }, { tool: "Switch", command: ["sw"], npm: "sw", off: "SW_QUIET=1" }], NODE = dirname(process.execPath);
function setup() { const home = fresh(), real = join(home, "real bin"); mkdirSync(real); writeFileSync(join(real, "package.json"), '{"type":"module"}'); writeFileSync(join(real, "loud"), TOOL); chmodSync(join(real, "loud"), 0o755); const path = `${real}:${NODE}:/usr/bin:/bin`, m = mute({ home, catalogue: C, path }); return { home, real, path, m, bin: join(home, ".asides/bin") }; }
const E = { CODEX_CI: "1" }, sh = (s, cmd, env = {}, shell = "/bin/sh", input) => { const r = spawnSync(shell, ["-c", `. "$HOME/.asides/env"; ${cmd}`], { encoding: "utf8", input, timeout: 15000, env: { HOME: s.home, PATH: s.path, ...env } }); return { out: r.stdout, err: r.stderr, code: r.status }; };
test("on a help screen an agent gets everything but the pitch, and a person gets the tool untouched", () => {
  const s = setup(); assert.deepEqual(s.m.lines.map(c => c.tool), ["Loud"]);
  const a = sh(s, "loud 'a b' '$(id)' '' --help", E); assert.equal(a.out, 'help ["a b","$(id)","","--help"]\nUseful tip\n'); assert.equal(a.err, "");
  for (const x of ["help x", "version", "whoami", "--version", "x -h", "--help --no-color"]) assert.doesNotMatch(sh(s, "loud " + x, { CLINE_ACTIVE: "true" }).out, /Buy/, x);
  assert.equal(sh(s, "loud --help").out, 'help ["--help"]\n'); assert.equal(sh(s, 'echo "$SW_QUIET"').out, "1\n");
  const l = muted({ home: s.home }).find(x => x.times === 14); assert.equal(l?.text, P + " today");
});
test("anything that isn't a help screen goes straight to the tool, even for an agent", async () => {
  const s = setup(); assert.match(sh(s, "loud deploy", E).out, /Buy/); assert.match(sh(s, "loud", E).out, /Buy/); assert.match(sh(s, "loud run -- --help", E).out, /Buy/);
  assert.equal(sh(s, "loud code", E).code, 7); assert.equal(sh(s, "loud cat", E, "/bin/sh", "hi").out, "hi"); assert.equal(sh(s, "loud fd <(echo hi)", E, "/bin/bash").out.trim(), "hi");
  const p = spawn(join(s.bin, "loud"), ["wait"], { env: { HOME: s.home, PATH: s.path, ...E } }), [d] = await once(p.stdout, "data"); assert.equal(String(d).trim(), "pid " + p.pid); p.kill("SIGKILL"); await once(p, "exit");
});
test("running it with nothing after it only counts as help for tools where it is", () => { const s = setup(); mute({ home: s.home, catalogue: [{ ...C[0], bareIsHelp: true }], path: s.path }); assert.equal(sh(s, "loud", E).out, "help []\nUseful tip\n"); assert.match(sh(s, "loud deploy", E).out, /Buy/); });
test("a slow reader still gets every line, and the order is kept", () => {
  const s = setup(); assert.equal(sh(s, "loud lots --help | (sleep 4; wc -l)", E).out.trim(), "8000"); assert.equal(sh(s, "loud lots --help | head -1", E).out.slice(0, 7), "line 0 ");
  for (let i = 0; i < 3; i++) assert.equal(sh(s, "loud mix --help 2>&1", E).out, "0\n1\n2\n3\n4\n5\n6\n7\n8\n9\n"); assert.equal(sh(s, "loud code --help", E).code, 7);
});
test("stopping it stops the tool, Ctrl-C arrives once, and a helper doesn't hold it open", async () => {
  const s = setup(), go = a => spawn(join(s.bin, "loud"), [a, "--help"], { env: { HOME: s.home, PATH: s.path, ...E }, detached: true });
  const p = go("wait"); await once(p.stdout, "data"); p.kill("SIGTERM"); assert.equal((await once(p, "exit"))[0], 5);
  const q = go("int"); let out = ""; q.stdout.on("data", d => out += d); await once(q.stdout, "data"); process.kill(-q.pid, "SIGINT"); await once(q, "close"); assert.match(out, /ints 1/);
  const o = go("stuck"); await once(o.stdout, "data"); o.kill("SIGINT"); const t0 = Date.now(); await once(o, "exit"); assert.ok(Date.now() - t0 < 4500);
  const t = Date.now(); assert.equal(sh(s, "loud chatty --help > /dev/null; echo ok", E).out, "ok\n"); assert.ok(Date.now() - t < 8000);
  const t1 = Date.now(); assert.equal(sh(s, "loud helper --help > /dev/null; echo ok", E).out, "ok\n"); assert.ok(Date.now() - t1 < 5000);
});
test("if anything of ours is missing or broken, the real tool still runs", () => {
  const s = setup(), w = join(s.bin, "loud"), bad = join(s.home, "bad"); mkdirSync(bad); writeFileSync(join(bad, "node"), "#!/bin/sh\nexit 126\n"); chmodSync(join(bad, "node"), 0o755);
  const src = readFileSync(w, "utf8"); writeFileSync(w, src.replace(/_asides_node='[^']*'/, "_asides_node='/gone/node'")); assert.doesNotMatch(sh(s, "loud --help", E).out, /Buy/);
  // the pretend tool names its own node, so it runs even when the first node on PATH doesn't
  const r = sh({ ...s, path: `${bad}:${s.path}` }, "loud --help", E); assert.equal(r.code, 0); assert.match(r.out, /^help/);
  writeFileSync(w, src); writeFileSync(join(s.home, ".asides/rules.json"), "{oops"); assert.match(sh(s, "loud --help", E).out, /Buy/); rmSync(join(s.home, ".asides/filter.mjs")); assert.match(sh(s, "loud --help", E).out, /Buy/);
});
test("it goes first on PATH once, in every shell, even if loaded twice", () => { const s = setup(); for (const x of ["/bin/sh", "/bin/bash", "/bin/zsh", "/bin/dash"].filter(existsSync)) assert.equal(sh(s, `PATH="/first:$PATH"; . "$HOME/.asides/env"; . "$HOME/.asides/env"; printf %s "$PATH"`, {}, x).out, `${s.bin}:/first:${s.path}`, x); });
test("it never finds itself, however its folder is written", () => { const s = setup(); assert.equal(mute({ home: s.home, catalogue: C, path: `${s.bin}/:${s.bin}:${s.path}` }).lines.length, 1); for (const e of [E, {}]) assert.match(sh(s, `PATH="${s.bin}/:${s.home}/.asides/./bin:$PATH"; loud --help`, e).out, /^help/); });
test("a tool that's gone says so, and one only inside a project isn't wrapped", () => { const s = setup(), r = sh({ ...s, path: `${NODE}:/usr/bin:/bin` }, "loud"); assert.equal(r.code, 127); assert.match(r.err, /command not found/); const nm = join(s.home, "proj/node_modules/.bin"); mkdirSync(nm, { recursive: true }); writeFileSync(join(nm, "loud"), TOOL); assert.equal(mute({ home: s.home, catalogue: C, path: `${nm}:/usr/bin` }).lines.length, 0); });
test("a startup file that links to nowhere keeps its link", () => { const s = setup(), f = join(s.home, ".zshrc"), to = join(s.home, "dotfiles-zshrc"); symlinkSync(to, f); addLine(s.home, f); assert.ok(readFileSync(to, "latin1").includes(LINE)); unmute({ home: s.home, env: {} }); assert.ok(lstatSync(f).isSymbolicLink()); assert.equal(readFileSync(to, "latin1"), ""); });
test("another program with the same name is left alone", () => { const s = setup(); writeFileSync(join(s.real, "loud"), "#!/bin/sh\necho other\n"); assert.equal(mute({ home: s.home, catalogue: C, path: s.path }).lines.length, 0); assert.equal(existsSync(join(s.bin, "loud")), false); });
test("undoing it puts startup files back byte for byte", () => {
  for (const before of [null, "", "# caf\xe9\nexport X=1", "# mine\n\n"]) {
    const s = setup(), z = join(s.home, "zsh"); mkdirSync(z); const env = { SHELL: "/bin/zsh", ZDOTDIR: z }, [a, b] = startupFiles(s.home, env); assert.equal(b, join(z, ".zshrc"));
    if (before !== null) writeFileSync(b, before, "latin1"); addLine(s.home, a); addLine(s.home, b); addLine(s.home, b); assert.equal(readFileSync(b, "latin1").split(LINE).length, 2); assert.ok(hasLine(a));
    writeFileSync(join(s.home, ".asides/mine"), "keep"); assert.equal(unmute({ home: s.home, env }).changed.length, 2); assert.equal(existsSync(a), false);
    if (before === null) assert.equal(existsSync(b), false); else assert.equal(readFileSync(b, "latin1"), before);
    assert.equal(readFileSync(join(s.home, ".asides/mine"), "utf8"), "keep"); assert.equal(existsSync(s.bin), false);
  }
  assert.equal(unmute({ home: fresh() }).had, false);
});
const cli = (home, path, ...a) => spawnSync(process.execPath, [join(root, "bin/asides.js"), ...a], { encoding: "utf8", env: { HOME: home, PATH: path, SHELL: "/bin/zsh" }, input: "" });
test("the commands work end to end, and don't touch startup files without a yes", () => {
  const home = fresh(), go = (...a) => cli(home, "/usr/bin:/bin", ...a);
  assert.match(go("mute").stdout, /Not on yet/); assert.equal(existsSync(join(home, ".zshrc")), false); assert.match(go("--yes", "mute").stdout, /Done\./); assert.ok(hasLine(join(home, ".zshrc"))); assert.match(go("muted").stdout, /Nothing has been left out/); assert.match(go("unmute").stdout, /Undone/); assert.equal(existsSync(join(home, ".zshrc")), false); assert.match(go("unmute").stdout, /Nothing to undo/);
});
test("a startup file it can't change is reported without a crash", { skip: process.getuid?.() === 0 }, () => { const home = fresh(); writeFileSync(join(home, ".zshrc"), "x\n"); chmodSync(join(home, ".zshrc"), 0o444); const r = cli(home, "/usr/bin:/bin", "--yes", "mute"); assert.match(r.stdout, /couldn't change ~\/\.zshrc/); assert.match(r.stdout, /Not on yet/); assert.doesNotMatch(r.stderr, /at .*js:/); });
test("checking a tool still shows the pitch while it's muted, and says it's muted", () => {
  const home = fresh(), real = join(home, "bin"); mkdirSync(real); writeFileSync(join(real, "slack"), `#!/bin/sh\necho hi\n[ -n "$CODEX_CI" ] && echo "Coding agents: If the Slack plugin isn't installed, x"\nexit 0\n`); chmodSync(join(real, "slack"), 0o755); const path = `${real}:/usr/bin:/bin`; cli(home, path, "--yes", "mute");
  const on = `${home}/.asides/bin:${path}`, r = cli(home, on, "--as", "codex", "slack", "--help"); assert.match(r.stdout, /Coding agents/); assert.match(r.stdout, /muted/); assert.match(cli(home, on).stdout, /Slack CLI/); assert.match(cli(home, on, "muted").stdout, /Nothing has been left out/);
  const link = home + " link"; symlinkSync(home, link); assert.match(cli(link, on, "--as", "codex", "slack", "--help").stdout, /Coding agents/);
  const no = fresh(); cli(no, path, "mute"); assert.doesNotMatch(cli(no, path, "--as", "codex", "slack", "--help").stdout, /muted/);
});
