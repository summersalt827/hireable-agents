# Hireable Agents — Trust & Readiness Checker for Agentic Websites

Evidence-cited trust checks for the open agentic web. Paste any agentic website's
address and get a hireability scorecard: a score out of 100, a verdict
(`hireable` / `review` / `avoid`), and the exact file and field behind every finding.

**Live:** https://summersalt827.github.io/hireable-agents/ · Built for the
[Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/) · MIT licensed

## Why this exists

AI agents increasingly call other agents and agentic websites — MCP servers, A2A
endpoints, published agent manifests. Before you let your agent call a site, or
before you publish yours for other agents to call, you need **evidence, not
vibes**. Hireable Agents runs 11 evidence-cited checks entirely in the visitor's
browser and shows the file and field behind every pass or fail.

## Who it's for

- **Agent builders & operators** — before you connect your agent to another
  agentic site, get evidence about whether it can be read, called and trusted.
- **Agentic site publishers** — see exactly what a visitor's checker sees, and
  what to fix before you share your site with other agents.
- **AI marketplaces & hiring platforms** — a free screening aid for evaluating
  agent listings before a deeper review.

The checker is the free entry point. A scorecard is a screening aid, not a
conformance verdict — the human decides.

## What it checks

| Check | Why it matters for hiring |
| --- | --- |
| Manifest readable | An agent site publishes `agent-manifest.json` at its base. |
| Open to other agents (CORS) | Other sites can read its public files, or interop fails. |
| Manifest declares networks | `name`, `front_man` and `hocon` are present and complete. |
| Network file readable | Its network definition actually answers. |
| Network has agents | The network defines at least one agent. |
| Grounded capability | Its agents can act on real data or functions, not just chat. |
| Peer policy stated | It says who may call it and who it may call. |
| No keys in public files | No API keys, tokens or private keys leaked in public files. |
| HTTPS only | No plaintext downgrades anywhere in the chain. |
| Action effects marked | Writes are declared, so visitors can be asked first. |
| Partner consent labels | Every partner call has a consent-card label. |

A scorecard is a screening aid, **not** a conformance verdict — passing the
Open Agentic Web spec checks is not the same as being trustworthy. The human decides.

## Why trust the checks

| Approach | Verdict | Evidence cited |
| --- | --- | --- |
| **Hireable Agents** | Instant, free, in-browser | File + field per finding, `checker_version` in every report |
| Conformance suites | Spec compliance | Pass/fail per spec rule |
| Manual review | Deep, contextual | Human notes, slow and costly |
| LLM-as-judge | Quick | Hard to cite, varies per run |

Every report carries a `checker_version`, so results are reproducible and
checkable — a finding can always be traced back to the exact public file and
field that produced it.

## How it works

Everything runs in the visitor's browser. The checker fetches the site's public
files (`agent-manifest.json`, the network files it declares, `links.json`),
runs the checks above and renders evidence-cited findings. No server, no
tracking, no keys needed for the checker itself.

The chat assistant (the agent network in `hireable_trust.hocon`) uses the same
checks as three read-only site actions: `check_agent_site`, `explain_report` and
`get_hireability_state`.

## Roadmap

Extend coverage from `agent-manifest.json` to the wider agent accessibility
surface: MCP servers, `/.well-known/ucp`, `llms.txt`, A2A cards and payment
endpoints — "can your site be discovered, read and used by an agent?"

## Development

```shell
# Build the network file and discovery files
node ../agentic-web/skills/agentify-website/scripts/build_network.mjs hireable_trust.hocon --manifest agent-manifest.json

# Serve locally with CORS
node ../agentic-web/skills/agentify-website/scripts/serve_site.mjs . --port 8080

# Stage 1 conformance check (local)
node ../agentic-web/conformance/check_site.mjs http://localhost:8080/ --local-site
```

Hosted on GitHub Pages: `https://summersalt827.github.io/hireable-agents/`.
