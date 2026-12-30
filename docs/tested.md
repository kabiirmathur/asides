# The 85 tools

Run on 30 December 2026 on a Mac, each in an empty project, offline and logged out. 23 of the 85 printed something different when an agent's settings were present (Codex, Gemini CLI and Claude Code): the 22 marked "yes" below, plus the one I'm holding back.

Most are command-line tools. A few, like Stripe for Python, are code libraries. I ran all 85 with an earlier script, then checked 18 of the 22 again with asides. The other four (save-to-spotify, Sentry for Python, Stripe for Node and Stripe for Python) were only run with the script.

**This is not a random sample.** Most were picked because their code mentions AI agents, so it says nothing about how common this is.

**"No" doesn't mean a tool never does it.** Many only speak up after a login, online, or on a command I didn't try. "Yes" doesn't mean it's selling something. Some of these are just helping. The [catalogue](../catalogue) has the wording for the ones I've written up.

84 are listed here. I'm holding one back until I've asked its maker about it.

| Tool | Version | Different for an AI? | Commands tried |
|---|---|---|---|
| @posthog/wizard | 3.7.0 | yes, for all three | no arguments, `--help`, `mcp add` |
| @sentry/cli | 4.9.0 | yes, for all three | no arguments, `--help`, `auth status`, `issue list`, `init` |
| @shopify/cli | 5.2.9 | yes, for Claude Code | no arguments, `--help`, `version`, `app dev`, `theme check`, `auth login` |
| @shopify/create-app | 5.2.9 | yes, for Claude Code | no arguments, `--help` |
| @upstash/cli | 1.9.1 | yes, for all three | no arguments, `--help`, `redis list` |
| cf | 1.4.0 | yes, for all three | no arguments, `--help`, `whoami`, `deploy`, `dev` |
| checkly | 10.15.2 | yes, for all three | no arguments, `--help`, `whoami`, `login`, `init`, `test` |
| convex | 1.52.0 | yes, for all three | no arguments, `--help`, `dev`, `deploy`, `init` |
| copilotkit | 5.2.0 | yes, for Codex | no arguments, `--help`, `init`, `login`, `doctor` |
| create-nx-workspace | 24.2.1 | yes, for all three | no arguments, `--help`, `app1` |
| create-strapi-app | 5.68.0 | yes, for all three | no arguments, `--help`, `app1` |
| react-doctor | 0.9.23 | yes, for Codex, Claude Code | no arguments, `--help`, `.`, `install` |
| save-to-spotify |  | yes, for Claude Code | no arguments, `--help`, `login`, `status` |
| Sentry for Python |  | yes, for all three | a few lines of code |
| skills | 1.13.1 | yes, something is left out | no arguments, `--help`, `list`, `find` |
| Slack CLI | 4.17.0 | yes, for all three | no arguments, `--help`, `version`, `auth list`, `create app1`, `doctor` |
| Stripe CLI | 1.57.0 | yes, for all three | no arguments, `--help`, `version`, `customers list`, `listen`, `config --list` |
| Stripe for Node | 23.4.0 | yes, for Claude Code | a few lines of code |
| Stripe for Python |  | yes, for Claude Code | a few lines of code |
| supabase | 3.8.0 | yes, for all three | no arguments, `--help`, `login`, `init`, `start`, `projects list` |
| vercel | 69.11.1 | yes, for Claude Code | no arguments, `--help`, `whoami`, `deploy`, `init` |
| wrangler | 4.177.0 | yes, for all three | no arguments, `--help`, `deploy --dry-run` |
| @21st-dev/cli | 2.0.10 | no | no arguments, `--help`, `login`, `search button`, `init` |
| @amplitude/wizard | 1.19.1 | no | no arguments, `--help`, `login` |
| @angular/cli | 22.3.2 | no | no arguments, `--help`, `new app1`, `version` |
| @better-auth/cli | 1.4.22 | no | no arguments, `--help`, `generate`, `init` |
| @bigcommerce/catalyst | 1.8.1 | no | no arguments, `--help`, `auth whoami`, `dev` |
| @browserbasehq/cli | 0.5.7 | no | no arguments, `--help`, `projects list` |
| @capacitor/cli | 9.2.1 | no | no arguments, `--help`, `doctor`, `init`, `add ios` |
| @mintlify/cli | 4.1.206 | no | no arguments, `--help`, `dev`, `new`, `login` |
| @nestjs/cli | 12.1.0 | no | no arguments, `--help`, `new app1`, `info` |
| @nuxt/cli | 4.2.0 | no | no arguments, `--help`, `info`, `init app1`, `dev` |
| @railway/cli | 5.91.2 | no | no arguments, `--help`, `whoami` |
| @sentry/nextjs | 11.30.0 | no | a few lines of code |
| @strapi/strapi | 5.68.0 | no | no arguments, `--help`, `report`, `develop` |
| @tanstack/intent | 0.5.7 | no | no arguments, `--help`, `list`, `install` |
| @tigrisdata/cli | 3.21.1 | no | no arguments, `--help`, `whoami`, `ls` |
| @whop/cli | 1.8.0 | no | no arguments, `--help`, `login`, `whoami` |
| apify-cli | 1.15.0 | no | no arguments, `--help`, `info`, `create`, `run` |
| browse | 0.12.0 | no | no arguments, `--help`, `doctor`, `open example.com` |
| chromatic | 19.0.3 | no | no arguments, `--help` |
| clerk | 4.8.0 | no | no arguments, `--help`, `init`, `login`, `whoami` |
| create-expo-app | 5.0.0 | no | no arguments, `--help`, `app1` |
| create-medusa-app | 2.25.7 | no | no arguments, `--help`, `app1` |
| create-next-app | 16.5.3 | no | no arguments, `--help`, `app1`, `app1 --yes` |
| create-sanity | 6.2.0 | no | no arguments, `--help` |
| create-turbo | 2.11.18 | no | no arguments, `--help`, `app1` |
| create-vite | 9.4.2 | no | no arguments, `--help`, `app1`, `app1 --template react` |
| ctx7 | 0.13.9 | no | no arguments, `--help`, `setup`, `library react` |
| cypress | 16.7.0 | no | no arguments, `--help`, `verify`, `run` |
| Databricks CLI |  | no | no arguments, `--help`, `auth profiles`, `version` |
| datocms | 5.1.0 | no | no arguments, `--help`, `whoami`, `login` |
| drizzle-kit | 0.31.11 | no | no arguments, `--help`, `generate` |
| eas-cli | 28.5.0 | no | no arguments, `--help`, `whoami`, `build`, `init` |
| expo | 58.1.5 | no | no arguments, `--help`, `start`, `install react` |
| fern-api | 5.258.1 | no | no arguments, `--help`, `init`, `check`, `login` |
| firebase-tools | 16.0.1 | no | no arguments, `--help`, `login:list`, `deploy`, `init` |
| firecrawl-cli | 1.32.0 | no | no arguments, `--help`, `status`, `init`, `scrape example.com` |
| flyctl |  | no | no arguments, `--help`, `version`, `launch` |
| GitHub CLI |  | no | no arguments, `--help`, `auth status`, `version`, `pr list` |
| LaunchDarkly CLI |  | no | no arguments, `--help`, `flags list`, `setup` |
| mastra | 1.44.1 | no | no arguments, `--help`, `init`, `dev` |
| mint | 4.3.206 | no | no arguments, `--help`, `dev` |
| neonctl | 9.26.0 | no | no arguments, `--help`, `projects list`, `me`, `init` |
| netlify-cli | 27.33.0 | no | no arguments, `--help`, `status`, `deploy`, `init`, `build` |
| next | 16.5.3 | no | no arguments, `--help`, `build`, `info` |
| novu | 2.22.0 | no | no arguments, `--help`, `init`, `dev` |
| nx | 24.2.1 | no (one difference showed up once and never again) | no arguments, `--help`, `init`, `report`, `run-many -t build` |
| PlanetScale CLI |  | no | no arguments, `--help`, `org list`, `auth check` |
| playwright | 1.66.1 | no | no arguments, `--help`, `install --dry-run`, `test` |
| prisma | 8.0.1 | no | no arguments, `--help`, `init`, `generate`, `migrate dev` |
| resend-cli | 2.36.0 | no | no arguments, `--help`, `whoami`, `emails list`, `doctor` |
| sanity | 7.1.0 | no | no arguments, `--help`, `init`, `login`, `doctor` |
| shadcn | 4.24.1 | no | no arguments, `--help`, `init`, `add button`, `info` |
| snyk | 1.1310.0 | no | no arguments, `--help`, `test`, `auth` |
| storyblok | 4.35.1 | no | no arguments, `--help`, `user`, `login` |
| storybook | 11.1.2 | no | no arguments, `--help`, `init`, `dev`, `doctor` |
| sv | 1.12.1 | no | no arguments, `--help`, `create app1`, `add` |
| trigger.dev | 4.9.10 | no | no arguments, `--help`, `whoami`, `dev`, `init` |
| turbo | 2.11.18 | no | no arguments, `--help`, `run build`, `login` |
| ultracite | 8.4.3 | no | no arguments, `--help`, `init`, `check` |
| vite | 8.4.6 | no | no arguments, `--help`, `build` |
| vitest | 5.1.2 | no | no arguments, `--help`, `run`, `init browser` |
| workos | 0.24.0 | no | no arguments, `--help`, `login`, `install` |
