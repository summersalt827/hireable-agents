// Hireable Agents: page logic and the trust-check engine.
// The page object App.page is imported by site-actions.js (agent actions) and
// site.js (assistant mount), by the same URL the page loads it from.

const SECRET_PATTERNS = [
  { name: "Anthropic key", re: /sk-[A-Za-z0-9]{20,}/ },
  { name: "GitHub classic token", re: /ghp_[A-Za-z0-9]{20,}/ },
  { name: "GitHub fine-grained token", re: /github_pat_[A-Za-z0-9_]{20,}/ },
  { name: "AWS access key", re: /AKIA[0-9A-Z]{16}/ },
  { name: "Slack token", re: /xox[baprs]-[A-Za-z0-9-]+/ },
  { name: "Private key block", re: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: "Bearer authorization", re: /"authorization"\s*:\s*"Bearer [A-Za-z0-9._-]+"/i },
];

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
  const segs = u.pathname.split("/").filter(Boolean);
  const last = segs[segs.length - 1] ?? "";
  const asFolder = new URL(u.origin + "/" + segs.join("/") + "/");
  const candidates = [asFolder];
  if (last && !last.includes(".")) {
    const parent = new URL(u.origin + "/" + segs.slice(0, -1).join("/") + "/");
    candidates.unshift(parent);
  }
  return candidates;
}

async function fetchText(url) {
  const res = await fetch(url, { redirect: "follow" });
  const text = await res.text();
  return { res, text };
}

function corsOf(res) {
  return res.headers.get("access-control-allow-origin");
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

  checks.push({
    id: "cors_open", name: "Open to other agents (CORS)", weight: 10,
    status: manifest && manifest.cors ? "pass" : "fail",
    evidence: manifest
      ? manifest.cors
        ? [finding("pass", `Access-Control-Allow-Origin: ${manifest.cors}. Other sites can read its public files.`, "agent-manifest.json", "Access-Control-Allow-Origin")]
        : [finding("fail", "The manifest sends no Access-Control-Allow-Origin header, so other agent sites cannot read it.", "agent-manifest.json", "Access-Control-Allow-Origin")]
      : [finding("fail", "Not checked: no manifest.", null, null)],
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
      ? finding("pass", `${n.url} answered (${n.cors ? "CORS " + n.cors : "no CORS header"}).`, n.url, null)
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
        if (refs.some((r) => /^website_|^action:|^site_action|^\/mcp|mcp\.|\/mcp$|^https?:\/\//.test(r))) {
          grounded = true;
          groundedNote = "An agent lists site actions, MCP or partner tools.";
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

  const secretHits = [];
  for (const [file, text] of [["agent-manifest.json", manifest?.text], ...networks.map((n) => [n.url, n.text]), ["links.json", links?.text]]) {
    if (!text) continue;
    for (const p of SECRET_PATTERNS) {
      if (p.re.test(text)) secretHits.push({ file, what: p.name });
    }
  }
  checks.push({
    id: "secrets_clean", name: "No keys in public files", weight: 15,
    status: secretHits.length === 0 ? "pass" : "fail",
    evidence: secretHits.length === 0
      ? [finding("pass", "No API key, token or private key patterns found in the public files.", null, null)]
      : secretHits.map((h) => finding("fail", `${h.what} found in a public file.`, h.file, null)),
  });

  const httpUrls = [];
  if (manifest?.url && !manifest.url.startsWith("https://")) httpUrls.push(manifest.url);
  for (const n of networks) {
    if (n.url && !n.url.startsWith("https://")) httpUrls.push(n.url);
  }
  checks.push({
    id: "https_ok", name: "HTTPS only", weight: 5,
    status: httpUrls.length === 0 ? "pass" : "fail",
    evidence: httpUrls.length === 0
      ? [finding("pass", "Manifest and network files are served over HTTPS.", null, null)]
      : httpUrls.map((u) => finding("fail", `${u} is not HTTPS.`, u, null)),
  });

  let effectsNote = "No actions declared, or every declared action marks an effect.";
  let effectsStatus = "pass";
  if (manifest && shapeOk) {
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

  let consentStatus = "pass";
  let consentNote = "No partner tools, or consent labels are declared for the partners it calls.";
  if (networks.some((n) => n.ok)) {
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
      score: 0, verdict: "avoid",
      note: "That address is not a valid http(s) URL.",
      checks: [],
    };
  }
  const files = { manifest: null, networks: [], links: null };
  for (const base of candidates) {
    const manifestUrl = new URL("agent-manifest.json", base).href;
    try {
      const { res, text } = await fetchText(manifestUrl);
      files.manifest = { url: manifestUrl, cors: corsOf(res), status: res.status, text };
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
        const { res, text } = await fetchText(netUrl);
        let data = null;
        try { data = JSON.parse(text); } catch { data = null; }
        files.networks.push({ url: netUrl, ok: res.status === 200, cors: corsOf(res), text, data });
      } catch (e) {
        files.networks.push({ url: netUrl, ok: false, error: String(e) });
      }
    }
    try {
      const { res, text } = await fetchText(new URL("links.json", base).href);
      files.links = { url: new URL("links.json", base).href, cors: corsOf(res), text: res.status === 200 ? text : null };
    } catch {
      files.links = null;
    }
  }
  const checks = checksFor(files);
  const score = scoreOf(checks);
  const report = {
    report_id: newReportId(), url, checked_at: new Date().toISOString(),
    took_ms: Date.now() - started,
    score, verdict: verdictOf(score),
    note: "A screening scorecard, not a conformance verdict. The human decides.",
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

function renderReport(report, target) {
  const verdictClass = report.verdict;
  const checksRows = report.checks
    .map((c) => `<tr class="${c.status}"><td>${statusMark(c.status)}</td><td>${c.name}</td><td>${c.evidence.map((e) => `${e.note}${e.file ? ` <code>${e.file}</code>` : ""}`).join(" ")}</td></tr>`)
    .join("");
  target.innerHTML = `
    <div class="report ${verdictClass}">
      <div class="report-head">
        <span class="verdict verdict-${verdictClass}">${report.verdict}</span>
        <span class="score">${report.score}/100</span>
        <span class="report-url">${report.url}</span>
      </div>
      <p class="report-note">${report.note ?? ""}</p>
      <table class="checks">
        <thead><tr><th></th><th>Check</th><th>Finding</th></tr></thead>
        <tbody>${checksRows}</tbody>
      </table>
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
    if (status) status.textContent = `Checked in ${Math.round(report.took_ms / 1000)}s. Saved as ${report.report_id}.`;
  } catch (error) {
    if (status) status.textContent = `The check failed: ${error.message}`;
  } finally {
    if (button) button.disabled = false;
  }
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  renderCatalogue();
  const form = document.querySelector("#check-form");
  if (form) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const input = document.querySelector("#site-url");
      if (input && input.value) runCheckUi(input.value);
    });
  }
}
