// The settings each agent puts on the commands it runs. Tools read these to tell who is running them.
export const AGENTS = {
  codex: { name: "Codex", env: { CODEX_THREAD_ID: "asides", CODEX_CI: "1", ...(process.platform === "darwin" && { CODEX_SANDBOX: "seatbelt" }) } }, // the sandbox setting is only there on a Mac
  gemini: { name: "Gemini CLI", env: { GEMINI_CLI: "1" } },
  claude: { name: "Claude Code", env: { CLAUDECODE: "1", CLAUDE_CODE_ENTRYPOINT: "cli", AI_AGENT: "claude-code" } },
  cursor: { name: "Cursor", env: { CURSOR_AGENT: "1" } },
  opencode: { name: "OpenCode", env: { OPENCODE: "1", AGENT: "1", AI_AGENT: "opencode" } },
};
export const DEFAULT_AGENTS = ["codex", "gemini", "claude"];

// Everything agents are known to set on the commands they run. All of it is removed from every run first,
// so the comparison still works when an agent is the one running asides.
export const MARKER = new RegExp("^(" + [
  "CLAUDECODE", "CLAUDE_CODE(_.*)?", "CLAUDE_AGENT_.*", "CLAUDE_PID", "CLAUDE_EFFORT",
  "CODEX_(THREAD_ID|CI|SHELL|SANDBOX.*)", "GEMINI_CLI.*", "CURSOR_(AGENT|TRACE_ID|CONVERSATION_ID|EXTENSION_HOST_ROLE)", "OPENCODE(_.*)?",
  "COPILOT_(CLI|RUN_APP|AGENT.*)", "ANTIGRAVITY_.*", "KIRO_SESSION_ID", "KILO_RUN_ID", "KILOCODE_VERSION", "GROK_(AGENT|SESSION_ID)",
  "AMP_CURRENT_THREAD_ID", "AUGMENT_AGENT", "CLINE_(ACTIVE|WRAPPER_PATH)", "PI_CODING_AGENT", "QWEN_CODE", "AI_AGENT", "AGENT",
].join("|") + ")$");

export function envFor(agent, base = process.env) {
  const env = { ...base, NO_COLOR: "1" };
  delete env.FORCE_COLOR;
  for (const k of Object.keys(env)) if (MARKER.test(k)) delete env[k];
  return agent ? { ...env, ...AGENTS[agent].env } : env;
}
