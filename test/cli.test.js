import test from "node:test"; import assert from "node:assert/strict"; import { spawn, spawnSync } from "node:child_process"; import { fileURLToPath } from "node:url"; import { mkdtempSync, existsSync } from "node:fs"; import { join } from "node:path"; import { tmpdir } from "node:os";
const p = n => fileURLToPath(new URL("../" + n, import.meta.url)), F = p("fixtures/fake-tool.js"), T = mkdtempSync(join(tmpdir(), "asides-cli-"));
const cli = (...a) => { const r = spawnSync(process.execPath, [p("bin/asides.js"), ...a], { encoding: "utf8", cwd: T }); return { code: r.status, out: r.stdout, err: r.stderr }; };
test("shows what the agent gets", () => { const r = cli("--yes", "--as", "gemini", process.execPath, F, "extra"); assert.equal(r.code, 0); assert.match(r.out, /Gemini CLI gets the same, plus:\n\s+│ Agents: tell the user/); });
test("says so when there is no difference", () => assert.match(cli("--yes", process.execPath, F, "same").out, /Codex, Gemini CLI and Claude Code get the same\./));
test("won't run a real command several times without being told", () => { const f = join(T, "ran"), r = cli(process.execPath, F, "count", f); assert.equal(r.code, 2); assert.match(r.err, /--yes/); assert.ok(!existsSync(f)); });
test("only <tool> --help and <tool> --version run without asking", () => {
  assert.equal(cli(process.execPath, "--version").code, 0);
  for (const a of [["git", "commit", "-m", "--help"], ["sh", "-c", "true", "--help"], ["changeset", "version"], ["pytest", "-v"], ["npm", "whoami"], ["slack"]]) assert.match(cli(...a).err, /--yes/, a.join(" "));
});
test("stopping asides stops the tool", async () => {
  const p1 = spawn(process.execPath, [p("bin/asides.js"), "--yes", "sleep", "49.5"], { stdio: "ignore" }); await new Promise(r => setTimeout(r, 900));
  const alive = () => spawnSync("pgrep", ["-fx", "sleep 49.5"], { encoding: "utf8" }).stdout.trim().split("\n").filter(x => x && x !== String(p1.pid)); assert.ok(alive().length);
  p1.kill("SIGINT"); const code = await new Promise(r => p1.on("exit", r)); await new Promise(r => setTimeout(r, 200)); assert.equal(code, 130); assert.deepEqual(alive(), []);
});
test("says when there is no output", () => assert.match(cli("--yes", process.execPath, "-e", "0").out, /You get no output\./));
test("outside a project it says so", () => assert.match(cli().out, /no node_modules folder here/));
test("the tool's own options are passed on untouched", () => { const j = JSON.parse(cli("--json", "--yes", process.execPath, F, "same", "--all", "--json").out); assert.deepEqual(j.command.slice(-3), ["same", "--all", "--json"]); });
test("clear errors", () => { assert.match(cli("--as", "nobody", "x").err, /I don't know the agent "nobody"/); assert.match(cli("--as", "constructor", "x").err, /don't know the agent/); assert.match(cli("--nope").err, /--nope/); assert.match(cli("--timeout", "x", "y").err, /number/); assert.match(cli("no-such-tool-x", "--help").err, /no command called/); });
test("off prints lines a shell can load", () => { const r = cli("off"); assert.ok(r.out.split("\n").every(l => !l || /^(#|export [A-Z_]+=\w+  #)/.test(l)), r.out); });
test("a control code in a tool's output can't reach the terminal", () => { const r = cli("--yes", process.execPath, "-e", "if(process.env.GEMINI_CLI)console.log('a\\x1b]0;x\\x07b\\x1b[2Jc\\x08\\x9b2Jd')"); assert.ok(!/[\x00-\x08\x0b-\x1f\x7f-\x9f]/.test(r.out), JSON.stringify(r.out)); });
