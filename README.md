# Hireable Agents

Evidence-cited trust checks for the open agentic web. Paste any agentic website's
address and get a hireability scorecard: a score out of 100, a verdict
(`hireable` / `review` / `avoid`), and the file and field behind every finding.

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/).
MIT licensed.

## Who it's for

- **Before you connect**: you are building or running an agent that may call
  another agentic site, and you want evidence before you let it.
- **Before you publish**: you run an agentic site and want to see what a
  visitor's checker sees, and what to fix before you share it.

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

## How it works

Everything runs in the visitor's browser. The checker fetches the site's public
files (`agent-manifest.json`, the network files it declares, `links.json`),
runs the checks above and renders evidence-cited findings. No server, no tracking,
no keys needed for the checker itself.

The chat assistant (the agent network in `hireable_trust.hocon`) uses the same
checks as three read-only site actions: `check_agent_site`, `explain_report` and
`get_hireability_state`.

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
