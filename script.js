// Hireable Agents: page logic and the trust-check engine.
// The page object App.page is imported by site-actions.js (agent actions) and
// site.js (assistant mount), by the same URL the page loads it from.

const SECRET_PATTERNS = [
  { name: "Anthropic key", re: /sk-ant-[A-Za-z0-9_-]{20,}/ },
  { name: "Anthropic legacy key", re: /sk-[A-Za-z0-9]{20,}/ },
  { name: "GitHub classic token", re: /ghp_[A-Za-z0-9]{20,}/ },
  { name: "GitHub fine-grained token", re: /github_pat_[A-Za-z0-9_]{20,}/ },
  { name: "AWS access key", re: /AKIA[0-9A-Z]{16}/ },
  { name: "Google API key", re: /AIza[0-9A-Za-z_-]{35}/ },
  { name: "Slack token", re: /xox[baprs]-[A-Za-z0-9-]+/ },
  { name: "Private key block", re: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: "Bearer authorization", re: /"authorization"\s*:\s*"Bearer [A-Za-z0-9._-]+"/i },
];

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const CATALOGUE = [
  { name: "Shutdown Clerk", url: "https://shutdown-clerk.pages.dev/", note: "Breaks down GitHub repo risk with file:line evidence." },
  { name: "Agent Atlas", url: "https://agent-atlas-phi.vercel.app/", note: "Directory and trust checker for the open agentic web." },
  { name: "RungLab Trust Peer", url: "https://agentic.runglab.dev/", note: "Audits MCP configs and Open Agentic Web manifests in the browser." },
  { name: "FactGate", url: "https://factgate.vercel.app/", note: "ALLOW / CAUTION / BLOCK gate for agent destinations." },
  { name: "Agent Crash Test", url: "https://d3c7h3snp0n4hj.cloudfront.net/", note: "Dry-run red team: which actions run without asking." },
  { name: "Plainly (agentic edition)", url: "https://sainath998.github.io/plainly-agent/", note: "Plain-language document helper with redaction." },
  { name: "Three Numbers", url: "https://ledenti.github.io/trois-nombres/", note: "Reads XRPL keys live from the ledger." },
  { name: "Rayo", url: "https://akshit9162.github.io/rayo/", note: "Search engine for the open agentic web." },
];

const STORAGE_KEY = "hireable_reports";
const CHECKER_VERSION = "0.1.2";
const REVIEWS_KEY = "hireable_reviews";


function saveReports(reports) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reports.slice(0, 50)));
  } catch {
    // Private browsing or storage full: reports live only for this visit.
  }
}

function loadReports() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function loadReviews() {
  try {
    const raw = localStorage.getItem(REVIEWS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveReviews(reviews) {
  try {
    localStorage.setItem(REVIEWS_KEY, JSON.stringify(reviews.slice(0, 100)));
  } catch {
    // Private browsing or storage full.
  }
}

const REVIEW_DIMS = [
  { id: "delivered", label: "Did it do what it declared?" },
  { id: "usable", label: "Easy to connect and use?" },
  { id: "transparent", label: "Clear about what it does and can't do?" },
  { id: "safe", label: "Asked before it acted?" },
];

function submitReview(input) {
  const ratings = {};
  for (const dim of REVIEW_DIMS) {
    const value = Number(input.ratings?.[dim.id]);
    if (!(value >= 1 && value <= 5)) {
      return { ok: false, reason: `A rating from 1 to 5 is required for "${dim.label}"` };
    }
    ratings[dim.id] = value;
  }
  const overall = Number(input.overall);
  if (!(overall >= 1 && overall <= 5)) {
    return { ok: false, reason: "An overall rating from 1 to 5 is required." };
  }
  const note = {
    url: input.url.trim(),
    ratings,
    overall,
    use: (input.use ?? "").trim(),
    comment: (input.comment ?? "").trim(),
    at: new Date().toISOString(),
  };
  if (!note.url) {
    return { ok: false, reason: "A site URL is required." };
  }
  const notes = loadReviews();
  notes.unshift(note);
  saveReviews(notes);
  return { ok: true, review: note };
}

function newReportId() {
  return "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function siteBaseCandidates(input) {
  let u;
  try {
    u = new URL(input.trim());
  } catch {
    return [];
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") {
    return [];
  }
  u.hash = "";
  u.search = "";
  const path = u.pathname.endsWith("/") ? u.pathname : `${u.pathname}/`;
  const segs = path.split("/").filter(Boolean);
  const last = segs[segs.length - 1] ?? "";
  const asFolder = new URL(path, u.origin);
  const candidates = [asFolder];
  if (last && !last.includes(".")) {
    const parentPath = "/" + segs.slice(0, -1).join("/") + (segs.length > 1 ? "/" : "");
    candidates.unshift(new URL(parentPath, u.origin));
  }
  return candidates;
}

async function fetchText(url) {
  const res = await fetch(url, { redirect: "follow" });
  const text = await res.text();
  return { res, text, finalUrl: res.url || url };
}

function finding(status, note, file, field) {
  return { status, note, file, field };
}

function networkEntryRefs(network) {
  const refs = [];
  for (const tool of network.tools ?? []) {
    for (const ref of tool.tools ?? []) {
      if (typeof ref === "string") refs.push(ref);
      else if (ref && typeof ref.url === "string") refs.push(ref.url);
    }
  }
  return refs;
}

const PLAIN_NAMES = {
  manifest_read: "It speaks the agent protocol",
  cors_open: "Other AIs can read its files",
  llms_open: "It welcomes AI assistants",
  manifest_shape: "It publishes a complete identity",
  network_read: "Its agent definition loads",
  network_shape: "It really runs agents",
  grounded: "Its AI can act, not just chat",
  peers_sane: "It states who it deals with",
  secrets_clean: "No keys leaked in public files",
  https_ok: "Connections are encrypted",
  effects_marked: "It asks before important actions",
  consent_labels: "It asks before calling other sites",
};

const PLAIN_MEANING = {
  manifest_read: {
    pass: "This site declares itself an agentic website, and its public identity file answers.",
    warn: "",
    fail: "This is not an agentic website, or the address is wrong.",
  },
  cors_open: {
    pass: "Other AI agents can read its public files, so they can work together.",
    warn: "",
    fail: "It blocks other AIs from reading its public files, so no other agent can connect to it.",
  },
  llms_open: {
    pass: "It publishes llms.txt, so AI assistants know how to read and cite its content.",
    warn: "Its llms.txt is missing or unreadable — AI assistants have no instruction file for this site.",
    fail: "",
  },
  manifest_shape: {
    pass: "It publishes a complete identity: name, entry agent and configuration file.",
    warn: "",
    fail: "Its identity is incomplete, so agents cannot connect to it reliably.",
  },
  network_read: {
    pass: "Its agent definition loads normally.",
    warn: "",
    fail: "Its agent definition does not load — the site may be down or moved.",
  },
  network_shape: {
    pass: "It really runs AI agents, not just a plain webpage.",
    warn: "",
    fail: "Its configuration defines no agents — an empty shell.",
  },
  grounded: {
    pass: "Its AI can actually do things, not just chat.",
    warn: "",
    fail: "Its AI only chats; it has no real capabilities to act on data.",
  },
  peers_sane: {
    pass: "It states clearly who may call it and who it may call.",
    warn: "It is open to anyone by default — extra care before you connect.",
    fail: "It does not state who it deals with; its boundaries are unclear.",
  },
  secrets_clean: {
    pass: "No leaked keys or passwords in its public files.",
    warn: "",
    fail: "Keys were found in its public files — anyone who grabs them can misuse them.",
  },
  https_ok: {
    pass: "Every connection in the chain is encrypted.",
    warn: "",
    fail: "Some connections are not encrypted; traffic could be snooped.",
  },
  effects_marked: {
    pass: "It asks for your consent before important actions.",
    warn: "Some actions do not declare whether they change things — they may run without your knowledge.",
    fail: "",
  },
  consent_labels: {
    pass: "It asks you before calling other websites.",
    warn: "Some outbound calls have no consent prompt.",
    fail: "",
  },
};

function checksFor(files) {
  const checks = [];
  const { manifest, networks, links } = files;

  checks.push({
    id: "manifest_read", name: "Manifest readable", weight: 20,
    status: manifest ? "pass" : "fail",
    evidence: manifest
      ? [finding("pass", "agent-manifest.json answered.", "agent-manifest.json", null)]
      : [finding("fail", "No agent-manifest.json found at the site base. Not an agentic website, or the address is wrong.", null, null)],
  });

  // A cross-origin fetch that resolves is itself the proof CORS allowed the read:
  // the ACAO header is not exposed to cross-origin scripts, so it cannot be read
  // directly. A fetch that throws cross-origin means CORS blocked it.
  const manifestReadOk = Boolean(manifest);
  const netsCorsBlocked = networks.filter((n) => n.corsBlocked);
  checks.push({
    id: "cors_open", name: "Open to other agents (CORS)", weight: 10,
    status: manifestReadOk && netsCorsBlocked.length === 0 ? "pass" : "fail",
    evidence: [
      ...(manifestReadOk
        ? [finding("pass", "agent-manifest.json was read by this page from another origin (readable cross-origin, CORS allowed).", "agent-manifest.json", null)]
        : [finding("fail", "Not checked: no manifest was read.", null, null)]),
      ...netsCorsBlocked.map((n) => finding("fail", "The network file could not be read from another origin (CORS not allowed).", n.url, null)),
    ],
  });

  const llms = files.llms;
  const llmsHasContent = Boolean(llms?.text && llms.text.trim().length > 0);
  checks.push({
    id: "llms_open", name: "llms.txt present and readable", weight: 5,
    status: llms?.corsBlocked ? "warn" : llmsHasContent ? "pass" : "warn",
    evidence: llms?.corsBlocked
      ? [finding("warn", "llms.txt could not be read from another origin (CORS not allowed).", "llms.txt", null)]
      : llmsHasContent
        ? [finding("pass", `llms.txt answered (${llms.text.trim().split("\n").length} lines).`, "llms.txt", null)]
        : [finding("warn", "No llms.txt found at the site base — AI assistants lack an instruction file for this site.", "llms.txt", null)],
  });

  let shapeOk = false;
  let frontMan = null;
  if (manifest) {
    try {
      const m = JSON.parse(manifest.text);
      const nets = m.networks ?? [];
      const bad = nets.filter((n) => !(typeof n?.name === "string" && n.name) || !(typeof n?.front_man === "string" && n.front_man) || !(typeof n?.hocon === "string" && n.hocon));
      shapeOk = nets.length > 0 && bad.length === 0;
      frontMan = nets[0]?.front_man ?? null;
    } catch {
      shapeOk = false;
    }
  }
  checks.push({
    id: "manifest_shape", name: "Manifest declares networks", weight: 10,
    status: manifest ? (shapeOk ? "pass" : "fail") : "fail",
    evidence: manifest
      ? shapeOk
        ? [finding("pass", "networks lists entries with name, front_man and hocon.", "agent-manifest.json", "networks")]
        : [finding("fail", "networks is missing, empty, or an entry lacks name, front_man or hocon.", "agent-manifest.json", "networks")]
      : [finding("fail", "Not checked: no manifest.", null, null)],
  });

  checks.push({
    id: "network_read", name: "Network file readable", weight: 15,
    status: manifest && networks.length > 0 && networks.every((n) => n.ok) ? "pass" : "fail",
    evidence: networks.map((n) => n.ok
      ? finding("pass", `${n.url} was read by this page (readable cross-origin).`, n.url, null)
      : n.corsBlocked
        ? finding("fail", `${n.url} could not be read from another origin (CORS not allowed).`, n.url, null)
        : finding("fail", `${n.url} could not be read: ${n.error ?? "not found"}.`, n.url, null)),
  });

  checks.push({
    id: "network_shape", name: "Network has agents", weight: 5,
    status: networks.length > 0 && networks.every((n) => n.ok && Array.isArray(n.data?.tools) && n.data.tools.length > 0) ? "pass" : "fail",
    evidence: networks.map((n) => n.ok && Array.isArray(n.data?.tools) && n.data.tools.length > 0
      ? finding("pass", `${n.data.tools.length} agent/tool entries.`, n.url, "tools")
      : n.ok
        ? finding("fail", "No tools array in the network file.", n.url, "tools")
        : finding("fail", "Not checked: network unreadable.", n.url, null)),
  });

  let grounded = false;
  let groundedNote = "";
  if (manifest && shapeOk) {
    try {
      const m = JSON.parse(manifest.text);
      const actions = m.actions?.agentTools ?? m.actions?.agent_tools ?? [];
      if (Array.isArray(actions) && actions.length > 0) {
        grounded = true;
        groundedNote = `actions.agentTools lists ${actions.length} action(s).`;
      }
    } catch { /* shape check already failed */ }
  }
  if (!grounded) {
    for (const n of networks) {
      if (n.ok) {
        const refs = networkEntryRefs(n.data ?? {});
        const siteActions = refs.filter((r) => /^website_|^action:|^site_action/.test(r));
        const mcp = refs.filter((r) => /^\/mcp|\/mcp\/|mcp\.|\/mcp$/.test(r));
        if (siteActions.length > 0) {
          grounded = true;
          groundedNote = `An agent lists ${siteActions.length} site action(s).`;
          break;
        }
        if (mcp.length > 0) {
          grounded = true;
          groundedNote = "An agent lists an MCP server.";
          break;
        }
      }
    }
  }
  checks.push({
    id: "grounded", name: "Grounded capability", weight: 15,
    status: grounded ? "pass" : "fail",
    evidence: [finding(grounded ? "pass" : "fail", grounded ? groundedNote : "No grounded capability found: no declared site actions and no MCP or partner tools an agent can call.", "agent-manifest.json", "actions.agentTools")],
  });

  let peersStatus = "fail";
  let peersNote = "No peer policy found: not clear which origins may call it or be called.";
  if (manifest && shapeOk) {
    try {
      const m = JSON.parse(manifest.text);
      if (Array.isArray(m.allowed_peers) && m.allowed_peers.length > 0) {
        peersStatus = "pass";
        peersNote = `allowed_peers names ${m.allowed_peers.length} origin(s).`;
      } else if (m.peer_policy?.mode === "closed") {
        peersStatus = "pass";
        peersNote = "peer_policy.mode is closed.";
      } else if (m.peer_policy?.mode === "open") {
        peersStatus = "warn";
        peersNote = "peer_policy.mode is open: it may call any origin after visitor consent.";
      }
    } catch { /* shape check already failed */ }
  }
  checks.push({
    id: "peers_sane", name: "Peer policy stated", weight: 5,
    status: peersStatus,
    evidence: [finding(peersStatus, peersNote, "agent-manifest.json", "allowed_peers / peer_policy")],
  });

  const anyFilesRead = Boolean(manifest || networks.length > 0 || links);
  const secretHits = [];
  for (const [file, text] of [["agent-manifest.json", manifest?.text], ...networks.map((n) => [n.url, n.text]), ["links.json", links?.text]]) {
    if (!text) continue;
    for (const p of SECRET_PATTERNS) {
      if (p.re.test(text)) secretHits.push({ file, what: p.name });
    }
  }
  checks.push({
    id: "secrets_clean", name: "No keys in public files", weight: 15,
    status: !anyFilesRead ? "fail" : secretHits.length === 0 ? "pass" : "fail",
    evidence: !anyFilesRead
      ? [finding("fail", "Not checked: no public agent files were read. Scan scope is the three public agent files (manifest, network, links), as the spec's secret rule reads.", null, null)]
      : secretHits.length === 0
        ? [finding("pass", "No API key, token or private key patterns found in the public agent files (manifest, network, links).", null, null)]
        : secretHits.map((h) => finding("fail", `${h.what} found in a public file.`, h.file, null)),
  });

  const insecureUrls = [];
  for (const [label, entry] of [["agent-manifest.json", manifest], ...networks.map((n) => [n.url, n])]) {
    if (!entry) continue;
    const requested = entry.url ?? "";
    const final = entry.finalUrl ?? requested;
    if (!requested.startsWith("https://")) {
      insecureUrls.push({ url: requested, note: "requested over plain HTTP" });
    } else if (!final.startsWith("https://")) {
      insecureUrls.push({ url: requested, note: `redirects to plain HTTP (${final})` });
    }
  }
  checks.push({
    id: "https_ok", name: "HTTPS only", weight: 5,
    status: !manifest ? "fail" : insecureUrls.length === 0 ? "pass" : "fail",
    evidence: !manifest
      ? [finding("fail", "Not checked: no manifest was read.", null, null)]
      : insecureUrls.length === 0
        ? [finding("pass", "Manifest and network files are served over HTTPS, redirects included.", null, null)]
        : insecureUrls.map((h) => finding("fail", `${h.url} ${h.note}.`, h.url, null)),
  });

  let effectsNote = "Not checked: no manifest was read.";
  let effectsStatus = "fail";
  if (manifest && shapeOk) {
    effectsNote = "No actions declared, or every declared action marks an effect.";
    effectsStatus = "pass";
    try {
      const m = JSON.parse(manifest.text);
      const declared = [];
      for (const [key, value] of Object.entries(m.actions ?? {})) {
        if (Array.isArray(value)) {
          for (const item of value) {
            if (typeof item === "string") declared.push({ name: item });
            else if (item?.name) declared.push(item);
          }
        }
      }
      const unmarked = declared.filter((d) => !d.effect && !d.irreversible);
      if (unmarked.length > 0) {
        effectsStatus = "warn";
        effectsNote = `${unmarked.length} declared action(s) mark no effect: visitors may not be asked before writes.`;
      }
    } catch { /* shape check already failed */ }
  }
  checks.push({
    id: "effects_marked", name: "Action effects marked", weight: 5,
    status: effectsStatus,
    evidence: [finding(effectsStatus, effectsNote, "agent-manifest.json", "actions")],
  });

  let consentStatus = "fail";
  let consentNote = "Not checked: no network files were read.";
  if (networks.some((n) => n.ok)) {
    consentStatus = "pass";
    consentNote = "No partner tools, or consent labels are declared for the partners it calls.";
    for (const n of networks) {
      const refs = networkEntryRefs(n.data ?? {});
      const partners = refs.filter((r) => /^https?:\/\//.test(r) && !/mcp/.test(r));
      if (partners.length > 0) {
        const labels = n.data?.link_labels ?? {};
        const missing = partners.filter((p) => !Object.hasOwn(labels, p));
        if (missing.length > 0) {
          consentStatus = "warn";
          consentNote = `${missing.length} partner tool(s) have no consent-card label.`;
        }
        break;
      }
    }
  }
  checks.push({
    id: "consent_labels", name: "Partner consent labels", weight: 5,
    status: consentStatus,
    evidence: [finding(consentStatus, consentNote, "<network>.hocon", "link_labels")],
  });

  return checks;
}

function capabilityCard(files) {
  const card = { description: null, tags: [], sample_queries: [], actions: [], agents: [], cannot: [] };
  if (files.manifest) {
    try {
      const m = JSON.parse(files.manifest.text);
      const net = m.networks?.[0];
      card.description = net?.description ?? null;
      card.tags = net?.tags ?? [];
      card.sample_queries = net?.sample_queries ?? [];
      const actions = m.actions?.agentTools ?? m.actions?.agent_tools ?? [];
      card.actions = actions.map((a) => (typeof a === "string" ? a : a?.name)).filter(Boolean);
    } catch { /* shape check already failed */ }
  }
  for (const n of files.networks) {
    if (!n.ok || !n.data) continue;
    for (const tool of n.data.tools ?? []) {
      const name = tool?.name;
      const description = tool?.function?.description;
      if (typeof name === "string" && (typeof description === "string" || typeof tool?.instructions === "string")) {
        card.agents.push({ name, description: (description ?? "").slice(0, 200) });
      }
    }
    const text = JSON.stringify(n.data);
    const hits = text.match(/(cannot|can't|does not|not supported|no tool for)[^."]{0,140}[."]/gi);
    for (const hit of (hits ?? []).slice(0, 6)) {
      card.cannot.push(hit.trim());
    }
  }
  return card;
}

function scoreOf(checks) {
  const total = checks.reduce((s, c) => s + c.weight, 0);
  const got = checks.reduce((s, c) => s + c.weight * (c.status === "pass" ? 1 : c.status === "warn" ? 0.5 : 0), 0);
  return Math.round((got / total) * 100);
}

function verdictOf(score) {
  if (score >= 80) return "hireable";
  if (score >= 60) return "review";
  return "avoid";
}

async function runTrustCheck(input) {
  const url = input.trim();
  const started = Date.now();
  const candidates = siteBaseCandidates(url);
  if (candidates.length === 0) {
    return {
      report_id: newReportId(), url, checked_at: new Date().toISOString(),
      took_ms: 0, score: 0, verdict: "avoid",
      note: "That address is not a valid http(s) URL.",
      checks: [],
    };
  }
  const files = { manifest: null, networks: [], links: null, llms: null };
  for (const base of candidates) {
    const manifestUrl = new URL("agent-manifest.json", base).href;
    try {
      const { res, text, finalUrl } = await fetchText(manifestUrl);
      files.manifest = { url: manifestUrl, finalUrl, status: res.status, text };
      break;
    } catch {
      // try the next candidate base
    }
  }
  if (files.manifest && files.manifest.status !== 200) {
    files.manifest = null;
  }
  if (files.manifest) {
    const base = new URL("./", files.manifest.url).href;
    let m;
    try { m = JSON.parse(files.manifest.text); } catch { m = null; }
    for (const net of m?.networks ?? []) {
      const netUrl = new URL(net.hocon, base).href;
      try {
        const { res, text, finalUrl } = await fetchText(netUrl);
        let data = null;
        try { data = JSON.parse(text); } catch { data = null; }
        files.networks.push({ url: netUrl, finalUrl, ok: res.status === 200, corsBlocked: false, text, data });
      } catch (e) {
        // A fetch that throws cross-origin means CORS did not allow the read.
        files.networks.push({ url: netUrl, finalUrl: netUrl, ok: false, corsBlocked: /Failed to fetch|TypeError/i.test(String(e)), error: String(e) });
      }
    }
    try {
      const { res, text } = await fetchText(new URL("links.json", base).href);
      files.links = { url: new URL("links.json", base).href, text: res.status === 200 ? text : null };
    } catch {
      files.links = null;
    }
  }
  // llms.txt is checked independently: non-agentic sites still get an accessibility signal.
  {
    const llmsBase = files.manifest ? new URL("./", files.manifest.url).href : candidates[0];
    try {
      const { res, text } = await fetchText(new URL("llms.txt", llmsBase).href);
      files.llms = { url: new URL("llms.txt", llmsBase).href, finalUrl: res.url || null, status: res.status, text: res.status === 200 ? text : null };
    } catch (e) {
      files.llms = { url: new URL("llms.txt", llmsBase).href, finalUrl: null, status: null, text: null, corsBlocked: /Failed to fetch|TypeError/i.test(String(e)) };
    }
  }
  const checks = checksFor(files);
  const score = scoreOf(checks);
  const report = {
    report_id: newReportId(), url, checked_at: new Date().toISOString(),
    took_ms: Date.now() - started,
    checker_version: CHECKER_VERSION,
    score, verdict: verdictOf(score),
    note: "A screening scorecard, not a conformance verdict. The human decides.",
    capability: capabilityCard(files),
    checks,
  };
  const reports = loadReports();
  reports.unshift(report);
  saveReports(reports);
  return report;
}

function explainReport(reportId) {
  const report = loadReports().find((r) => r.report_id === reportId);
  if (!report) {
    return { ok: false, reason: `No saved report with id ${reportId}.` };
  }
  const fails = report.checks.filter((c) => c.status === "fail");
  const warns = report.checks.filter((c) => c.status === "warn");
  const lines = [
    `Checked ${report.url} on ${report.checked_at}.`,
    `Score ${report.score}/100, verdict: ${report.verdict}.`,
  ];
  if (fails.length) {
    lines.push(`Failed checks: ${fails.map((c) => `${c.name} (${c.evidence.map((e) => e.note).join(" ")})`).join("; ")}`);
  }
  if (warns.length) {
    lines.push(`Warnings: ${warns.map((c) => `${c.name} (${c.evidence.map((e) => e.note).join(" ")})`).join("; ")}`);
  }
  if (!fails.length && !warns.length) {
    lines.push("Every check passed.");
  }
  lines.push("This is a screening scorecard, not a conformance verdict: the human decides.");
  return { ok: true, explanation: lines.join("\n") };
}

export const App = {
  page: {
    getState() {
      return {
        reports: loadReports().slice(0, 10).map((r) => ({ report_id: r.report_id, url: r.url, checked_at: r.checked_at, score: r.score, verdict: r.verdict })),
        catalogue: CATALOGUE,
        reviews: loadReviews().slice(0, 10),
      };
    },
    runTrustCheck,
    explainReport,
    catalogue() {
      return CATALOGUE;
    },
  },
};

// --- Page UI: the page's own buttons and forms call the same App.page methods. ---

function statusMark(status) {
  if (status === "pass") return "✓";
  if (status === "warn") return "⚠";
  return "✗";
}

function badgeEmbed(report) {
  const q = encodeURIComponent(report.url);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="190" height="30"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7C3AED"/><stop offset="1" stop-color="#DB2777"/></linearGradient></defs><rect rx="15" width="190" height="30" fill="url(#g)"/><text x="95" y="20" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="13" font-weight="bold" fill="#fff">HIREABLE · ${report.score}/100</text></svg>`;
  const img = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  const snippet = `<a href="https://summersalt827.github.io/hireable-agents/?q=${q}" title="Checked by Hireable Agents"><img src="${img}" alt="HIREABLE ${report.score}/100" width="190" height="30"></a>`;
  return `
    <section class="capability badge-embed">
      <h3>Show it off</h3>
      <p>This site scores <strong>hireable</strong>. Paste this badge on your page — it links to a live re-check.</p>
      <pre><code>${escapeHtml(snippet)}</code></pre>
      <button type="button" class="btn badge-copy">Copy badge code</button>
    </section>`;
}

function copyBadge(button) {
  const code = button.parentElement.querySelector("code");
  if (!code) return;
  const text = code.textContent;
  const done = () => {
    button.textContent = "Copied ✓";
    setTimeout(() => { button.textContent = "Copy badge code"; }, 2000);
  };
  const selectFallback = () => {
    const range = document.createRange();
    range.selectNodeContents(code);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    done();
  };
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(selectFallback);
  } else {
    selectFallback();
  }
}

function renderReport(report, target) {
  const verdictClass = report.verdict;
  const fails = report.checks.filter((c) => c.status === "fail");
  const warns = report.checks.filter((c) => c.status === "warn");
  const counts = `${fails.length} failed · ${warns.length} warning${warns.length === 1 ? "" : "s"}`;
  const badgeHtml = verdictClass === "hireable" ? badgeEmbed(report) : "";
  const localReviews = loadReviews().filter((r) => r.url === report.url);
  const reviewsHtml = localReviews.length
    ? `<section class="capability"><h3>Your notes</h3>${localReviews
        .map((r) => `<p><strong>${escapeHtml(r.overall)}/5 overall</strong> — used it for: ${escapeHtml(r.use || "not stated")}${r.ratings ? ` · delivered ${escapeHtml(r.ratings.delivered)}/5 · usable ${escapeHtml(r.ratings.usable)}/5 · transparent ${escapeHtml(r.ratings.transparent)}/5 · asked-first ${escapeHtml(r.ratings.safe)}/5` : ""}${r.comment ? `<br>${escapeHtml(r.comment)}` : ""}</p>`)
        .join("")}</section>`
    : "";
  const cap = report.capability ?? {};
  const capSection = cap.description
    ? `
    <section class="capability">
      <h3>What it is (self-declared)</h3>
      <p>${escapeHtml((cap.description ?? "").slice(0, 200))}</p>
      ${cap.tags.length ? `<p class="hint">Tags: ${escapeHtml(cap.tags.join(", "))}</p>` : ""}
      ${cap.agents.length ? `<p class="hint">Agents it declares: ${escapeHtml(cap.agents.map((a) => `${a.name} (${(a.description ?? "").slice(0, 100)})`).join("; "))}</p>` : ""}
      ${cap.actions.length ? `<p class="hint">Actions it declares: ${escapeHtml(cap.actions.join(", "))}</p>` : ""}
      ${cap.sample_queries.length ? `<p class="hint">Sample questions it lists: ${escapeHtml(cap.sample_queries.slice(0, 3).join("; "))}</p>` : ""}
      ${cap.cannot.length ? `<p class="hint">It says it cannot: ${escapeHtml(cap.cannot.slice(0, 3).join("; "))}</p>` : ""}
      <p class="hint">These are the site's own declarations, not verified claims — judge fit against its actual behavior.</p>
    </section>`
    : `<p class="hint">Its identity file could not be read, so no self-declared capabilities are shown.</p>`;
  const checksRows = report.checks
    .map((c) => {
      const plain = PLAIN_MEANING[c.id]?.[c.status] ?? "";
      return `<tr class="${c.status}"><td>${statusMark(c.status)} <span class="mark-label">${c.status}</span></td><td><strong>${PLAIN_NAMES[c.id] ?? c.name}</strong><br><small class="tech">${c.name}</small></td><td>${plain}<br><small class="tech">${c.evidence.map((e) => `${escapeHtml(e.note)}${e.file ? ` <code>${escapeHtml(e.file)}</code>` : ""}`).join(" ")}</small></td></tr>`;
    })
    .join("");
  target.innerHTML = `
    <div class="report ${verdictClass}">
      <div class="report-head">
        <span class="verdict verdict-${verdictClass}">${escapeHtml(report.verdict)}</span>
        <span class="score">${escapeHtml(report.score)}/100</span>
        <span class="counts">${counts}</span>
        <span class="report-url">${escapeHtml(report.url)}</span>
      </div>
      <p class="report-note">${escapeHtml(report.note ?? "")}</p>
      <p class="report-note">Scoring: 12 weighted checks — a fail scores 0, a warning half credit, a pass full credit.</p>
      <table class="checks">
        <thead><tr><th></th><th>Check</th><th>What it means for you</th></tr></thead>
        <tbody>${checksRows}</tbody>
      </table>
      ${reviewsHtml}
      ${capSection}
      ${badgeHtml}
      <section class="capability audit-cta">
        <h3>Want the human verdict?</h3>
        <p>The scorecard screens. A <strong>Trust Audit Report</strong> goes further — every finding re-checked by hand, evidence screenshots, and fixes ranked by priority. From <strong>$299</strong> (first 5 audits $99).</p>
        <p class="hint"><a href="https://github.com/summersalt827/awesome-agent-eval/discussions/1" target="_blank" rel="noopener">Request an audit →</a></p>
      </section>
    </div>`;
}

function renderCatalogue() {
  const list = document.querySelector("#catalogue");
  if (!list) return;
  list.innerHTML = "";
  for (const site of CATALOGUE) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = site.name;
    button.title = site.note;
    button.addEventListener("click", async () => {
      const input = document.querySelector("#site-url");
      if (input) input.value = site.url;
      await runCheckUi(site.url);
    });
    const note = document.createElement("span");
    note.textContent = site.note;
    item.append(button, note);
    list.append(item);
  }
}

async function runCheckUi(url) {
  const status = document.querySelector("#check-status");
  const target = document.querySelector("#report");
  const button = document.querySelector("#check-button");
  if (status) status.textContent = "Checking…";
  if (button) button.disabled = true;
  try {
    const report = await App.page.runTrustCheck(url);
    renderReport(report, target);
    const seconds = typeof report.took_ms === "number" ? `${Math.round(report.took_ms / 1000)}s` : "—";
    if (status) status.textContent = `Checked in ${seconds}. Saved as ${report.report_id}.`;
    const reviewUrl = document.querySelector("#review-url");
    if (reviewUrl) reviewUrl.value = report.url;
  } catch (error) {
    if (status) status.textContent = `The check failed: ${error.message}`;
  } finally {
    if (button) button.disabled = false;
  }
}

function renderSavedNotes(notes) {
  const target = document.querySelector("#saved-notes");
  if (!target || !notes.length) return;
  target.innerHTML = `<h3>Your saved notes</h3>${notes
    .map((r) => `<p><strong>${escapeHtml(r.url)}</strong> — ${escapeHtml(r.overall)}/5 overall, used it for: ${escapeHtml(r.use || "not stated")}${r.ratings ? ` · delivered ${escapeHtml(r.ratings.delivered)}/5 · usable ${escapeHtml(r.ratings.usable)}/5 · transparent ${escapeHtml(r.ratings.transparent)}/5 · asked-first ${escapeHtml(r.ratings.safe)}/5` : ""}${r.comment ? `<br>${escapeHtml(r.comment)}` : ""}</p>`)
    .join("")}`;
}

function loadSavedNotes() {
  renderSavedNotes(loadReviews());
}

function wireChips() {
  for (const chip of document.querySelectorAll(".chip")) {
    chip.addEventListener("click", () => {
      const input = document.querySelector("#ns-input");
      if (input) {
        input.value = chip.dataset.q ?? "";
        input.focus();
      }
    });
  }
}

function wireTabs() {
  const tabs = document.querySelectorAll(".tab");
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      for (const other of document.querySelectorAll(".tab")) {
        other.classList.toggle("active", other === tab);
      }
      for (const panel of document.querySelectorAll(".tab-panel")) {
        panel.classList.toggle("hidden", panel.id !== `tab-${tab.dataset.tab}`);
      }
    });
  }
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  renderCatalogue();
  loadSavedNotes();
  wireTabs();
  wireChips();
  document.addEventListener("click", (event) => {
    const btn = event.target.closest(".badge-copy");
    if (btn) copyBadge(btn);
  });
  const q = new URLSearchParams(window.location.search).get("q");
  if (q) {
    const input = document.querySelector("#site-url");
    if (input) {
      input.value = q;
      runCheckUi(q);
    }
  }
  const form = document.querySelector("#check-form");
  if (form) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const input = document.querySelector("#site-url");
      if (input && input.value) runCheckUi(input.value);
    });
  }
  const reviewForm = document.querySelector("#review-form");
  if (reviewForm) {
    reviewForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const status = document.querySelector("#review-status");
      const result = submitReview({
        url: document.querySelector("#review-url")?.value ?? "",
        ratings: {
          delivered: document.querySelector("#dim-delivered")?.value,
          usable: document.querySelector("#dim-usable")?.value,
          transparent: document.querySelector("#dim-transparent")?.value,
          safe: document.querySelector("#dim-safe")?.value,
        },
        overall: document.querySelector("#dim-overall")?.value ?? "3",
        use: document.querySelector("#review-use")?.value ?? "",
        comment: document.querySelector("#review-comment")?.value ?? "",
      });
      if (result.ok) {
        if (status) status.textContent = "Saved in this browser only. Nothing leaves your device.";
        reviewForm.reset();
      } else if (status) {
        status.textContent = result.reason;
      }
    });
  }
}
