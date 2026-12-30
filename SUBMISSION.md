# Open Agentic Web — Submission Kit (Hireable Agents)

- **Site URL**: https://summersalt827.github.io/hireable-agents/
- **Repo**: https://github.com/summersalt827/hireable-agents (public)
- **Deadline**: 2027-01-12 00:00 SGT (1/11 16:00 UTC)
- **Conformance**: PASS (local + live, `check_site.mjs`; P5 WARN only — the checker
  fetches the site the visitor asks to check, by design)

## Description (Devpost)

Hireable Agents gives your agent an evidence-cited hireability scorecard for any
open agentic website before it connects. Paste a site's address and it fetches the
site's public agent files (agent-manifest.json, network files, links.json) in your
browser and runs 11 trust checks: manifest completeness, CORS openness, grounded
capabilities, peer policy, secret leaks in public files, HTTPS, action-effect
marking and partner consent labels. Every finding cites the file and field behind
it. Verdicts are hireable / review / avoid — a screening aid, not a conformance
verdict: the human decides. The chat assistant uses the same checks as three
read-only site actions (check_agent_site, explain_report, get_hireability_state)
and explains any saved report in plain language. No server, no tracking, no key
needed for the checker; the assistant runs BYOK in the visitor's browser.

## Video (< 2 min, personal explanation — record yourself)

1. (0:00–0:15) "Hi, I'm Yuxian. This is Hireable Agents — trust scorecards for the
   open agentic web, built for this challenge."
2. (0:15–0:50) Live check: paste https://shutdown-clerk.pages.dev/ → scorecard
   renders: verdict badge, score, per-check evidence with file+field. Read one
   finding aloud.
3. (0:50–1:20) Open the chat assistant: "Should my agent connect to
   shutdown-clerk.pages.dev?" → it calls check_agent_site and answers with the
   evidence.
4. (1:20–1:40) Show a non-agentic URL (any normal site) → low score with evidence.
5. (1:40–1:55) "A scorecard is a screening aid, not a conformance verdict — the
   human decides. Checker runs fully in your browser, BYOK for the assistant."
6. (1:55–2:00) Thank you.

## Screenshots (4)

1. Homepage: hero + checker form + catalogue.
2. A completed scorecard for a real site (verdict badge + score + checks table).
3. Assistant chat answering a check request.
4. The "What the scorecard checks" method table.

## Submit

Devpost: cognizant-agenticweb.devpost.com → submission form → site URL +
description + YouTube link + screenshots.
