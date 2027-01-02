# AGENTS.md — Hireable Agents

Guidance for AI agents working on this repository.

## Project

Hireable Agents is an evidence-cited trust checker for agentic websites, built for the
[Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). A visitor pastes any
agentic site's address; the checker fetches its public agent files in the browser and renders a
scorecard (score / 100, verdict `hireable` / `review` / `avoid`) with the exact file and field
behind every finding.

Live at https://summersalt827.github.io/hireable-agents/ (GitHub Pages, repo root). MIT licensed.
Everything runs client-side: no server, no tracking, no keys; the chat assistant is BYOK.

## How to run

No build step for the site itself — static files are served from the repo root. Tooling lives in a
sibling repo `../agentic-web` (cognizant-ai-labs):

```shell
# Regenerate hireable_trust.network.json from hireable_trust.hocon (see Rules)
node ../agentic-web/skills/agentify-website/scripts/build_network.mjs hireable_trust.hocon --manifest agent-manifest.json

# Serve locally with CORS
node ../agentic-web/skills/agentify-website/scripts/serve_site.mjs . --port 8080

# Conformance check (must PASS before pushing)
node ../agentic-web/conformance/check_site.mjs http://localhost:8080/ --local-site
```

## Repo layout

- **Root** — the static site: `index.html`, `script.js` (checker engine), `site.js`,
  `site-actions.js` (read-only actions), `style.css`, `assistant.css` (chat assistant UI).
- **Agent surface files** — `agent-manifest.json`, `agent-mcp.json`, `hireable_trust.hocon`
  (source of truth), `hireable_trust.network.json` (generated), `links.json`, `llms.txt`.
  These are what the checker (and other agents) read — keep them valid.
- **`runtime/`** — vendored agent runtime (engine, kernel, MCP, LLM, BYOK, sandbox worker).
  Treat as third-party code; don't refactor casually.
- **`bridge/`**, **`.well-known/`** — action bridge and discovery files.
- **`.nojekyll`** — required for GitHub Pages. Do not delete.
- `SUBMISSION.md` — Devpost submission kit (video script, screenshots checklist).
- `PRICING.md` — paid-tier description; the checker itself is free.

## Where things live

- The 12 weighted checks: `CHECKS` array in `script.js` (ids `manifest_read`, `cors_open`,
  `llms_open`, `manifest_shape`, `network_read`, `network_shape`, `grounded`, `peers_sane`,
  `secrets_clean`, `https_ok`, `effects_marked`, `consent_labels`).
- Site actions: `site-actions.js` — `check_agent_site`, `explain_report`, `get_hireability_state`.
- The chat assistant: defined in `hireable_trust.hocon` (`trust_assistant`), runs on `runtime/`
  and calls the same site actions.

## Rules

1. **Eat your own dogfood.** This repo's agent surface files must themselves pass the checker:
   manifest readable and complete, network file answers, CORS open, no secrets in public files.
   Run the conformance check before pushing — it must PASS (the known P5 WARN about fetching the
   site a visitor asks to check is by design; don't "fix" it).
2. **Never hand-edit `hireable_trust.network.json`.** Edit `hireable_trust.hocon`, then rebuild
   with `build_network.mjs`. The manifest and network files must stay consistent.
3. **No secrets in public files.** This repo is public; `secrets_clean` applies to us. Assistant
   keys are BYOK (visitor-supplied, never committed).
4. **No server, no build output committed.** Everything is static and browser-only.
5. **Scorecard is a screening aid, not a conformance verdict.** Copy that stays: "the human
   decides."

## Before you claim done

- `check_site.mjs` local conformance: PASS (only the known WARN).
- Live smoke: paste https://summersalt827.github.io/hireable-agents/ into the checker itself and
  confirm a passing scorecard.
- Push to `main` deploys via GitHub Pages (repo root).
