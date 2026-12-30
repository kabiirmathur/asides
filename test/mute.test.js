import test from "node:test"; import assert from "node:assert/strict"; import { spawnSync, spawn } from "node:child_process"; import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, chmodSync, realpathSync } from "node:fs"; import { tmpdir } from "node:os"; import { join, dirname } from "node:path"; import { fileURLToPath } from "node:url"; import { once } from "node:events";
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
const TOOL = `#!${process.execPath}\nconst a = process.argv.slice(2);\nif (a[0] === "code") process.exit(7);\nif (a[0] === "cat") process.stdin.pipe(process.stdout);\nelse if (a[0] === "wait") { console.log("up"); setTimeout(() => {}, 20000); }\nelse if (a[0] === "lots") { for (let i = 0; i < 200000; i++) console.log("line " + i); }\nelse { console.log("help " + JSON.stringify(a)); if (process.env.CODEX_CI) { console.log("${P} today"); console.error("${P} today"); console.log("Useful tip"); } }\n`;
const C = [{ tool: "Loud", command: ["loud", "--help"], find: P, mute: [P] }, { tool: "Gone", command: ["gone"], find: "x", mute: ["x"] }, { tool: "Switch", command: ["sw"], npm: "sw", off: "SW_QUIET=1" }];
function setup() { const home = fresh(), real = join(home, "real bin"); mkdirSync(real); writeFileSync(join(real, "loud"), TOOL); chmodSync(join(real, "loud"), 0o755); const path = `${real}:${dirname(process.execPath)}:/usr/bin:/bin`; const m = mute({ home, catalogue: C, path }); return { home, real, path, m }; }
const sh = (s, cmd, env = {}, shell = "/bin/sh", input) => { const r = spawnSync(shell, ["-c", `. "$HOME/.asides/env"; ${cmd}`], { encoding: "utf8", input, env: { HOME: s.home, PATH: s.path, ...env } }); return { out: r.stdout, err: r.stderr, code: r.status }; };
test("an agent gets everything but the pitch, a person gets the tool untouched", () => {
  const s = setup(); assert.deepEqual(s.m.lines.map(c => c.tool), ["Loud"]);
  const a = sh(s, "loud 'a b' '$(id)' ''", { CODEX_CI: "1" }); assert.equal(a.out, 'help ["a b","$(id)",""]\nUseful tip\n'); assert.equal(a.err, "");
  assert.equal(sh(s, "loud x").out, 'help ["x"]\n'); assert.equal(sh(s, 'echo "$SW_QUIET"').out, "1\n");
  const l = muted({ home: s.home }); assert.equal(l.length, 1); assert.equal(l[0].times, 2); assert.equal(l[0].text, P + " today");
});
test("exit codes, piped input, early closing and stopping still work", async () => {
  const s = setup(), E = { CODEX_CI: "1" }; assert.equal(sh(s, "loud code", E).code, 7); assert.equal(sh(s, "loud cat", E, "/bin/sh", "hi").out, "hi"); assert.equal(sh(s, "loud lots | tail -1", E).out, "line 199999\n"); assert.equal(sh(s, "loud lots | head -1", E).out, "line 0\n");
  const p = spawn(join(s.home, ".asides/bin/loud"), ["wait"], { env: { HOME: s.home, PATH: s.path, ...E } }); await once(p.stdout, "data"); p.kill("SIGTERM"); const [code, sig] = await once(p, "exit"); assert.ok(code === 143 || sig === "SIGTERM", `${code} ${sig}`);
});
test("it goes first on PATH once, in every shell, even if loaded twice", () => { const s = setup(), bin = join(s.home, ".asides/bin"); for (const x of ["/bin/sh", "/bin/bash", "/bin/zsh", "/bin/dash"].filter(existsSync)) assert.equal(sh(s, `PATH="/first:$PATH"; . "$HOME/.asides/env"; . "$HOME/.asides/env"; printf %s "$PATH"`, {}, x).out, `${bin}:/first:${s.path}`, x); });
test("muting twice doesn't find itself, and a tool that's gone says so", () => { const s = setup(), bin = join(s.home, ".asides/bin"); assert.equal(mute({ home: s.home, catalogue: C, path: `${bin}:${s.path}` }).lines.length, 1); const r = sh({ ...s, path: `${dirname(process.execPath)}:/usr/bin:/bin` }, "loud"); assert.equal(r.code, 127); assert.match(r.err, /command not found/); });
test("another program with the same name is left alone", () => { const s = setup(); writeFileSync(join(s.real, "loud"), "#!/bin/sh\necho other\n"); assert.equal(mute({ home: s.home, catalogue: C, path: s.path }).lines.length, 0); assert.equal(existsSync(join(s.home, ".asides/bin/loud")), false); });
test("undoing it puts startup files back exactly", () => {
  const s = setup(), [a, b] = startupFiles(s.home, "/bin/zsh"), before = "# mine\nexport X=1"; writeFileSync(b, before + "\n"); addLine(a); addLine(b); addLine(b); assert.equal(readFileSync(b, "utf8"), before + "\n" + LINE + "\n"); assert.ok(hasLine(a));
  writeFileSync(join(s.home, ".asides/mine"), "keep"); assert.deepEqual(unmute({ home: s.home }).changed, ["~/.zprofile", "~/.zshrc"]); assert.equal(readFileSync(b, "utf8"), before + "\n"); assert.equal(readFileSync(join(s.home, ".asides/mine"), "utf8"), "keep"); assert.equal(existsSync(join(s.home, ".asides/bin")), false); assert.equal(unmute({ home: fresh() }).had, false);
});
test("the commands work end to end, and don't touch startup files without a yes", () => {
  const home = fresh(), go = (...a) => spawnSync(process.execPath, [join(root, "bin/asides.js"), ...a], { encoding: "utf8", env: { HOME: home, PATH: "/usr/bin:/bin", SHELL: "/bin/zsh" }, input: "" });
  assert.match(go("mute").stdout, /Not on yet/); assert.equal(existsSync(join(home, ".zshrc")), false); assert.match(go("--yes", "mute").stdout, /Done\./); assert.ok(hasLine(join(home, ".zshrc"))); assert.match(go("muted").stdout, /Nothing has been left out/); assert.match(go("unmute").stdout, /Undone/); assert.match(go("unmute").stdout, /Nothing to undo/);
});
