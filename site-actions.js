// Registers Hireable Agents' operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
import { App } from "./script.js";

/**
 * Describes the site's operations as actions the agents can call.
 *
 * Every action here is a read: it changes nothing on the page and sends no writes,
 * so none is marked irreversible and the visitor is never asked to confirm.
 */
class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.checkAgentSite());
    actions.register(SiteActions.explainReport());
    actions.register(SiteActions.hireabilityState());
  }

  static checkAgentSite() {
    return {
      name: "check_agent_site",
      description:
        "Check an agentic website's public files (agent-manifest.json, network files, links.json) and return an evidence-cited hireability scorecard: a score out of 100, a verdict (hireable, review or avoid) and per-check evidence with the file and field behind each finding. Call it when the visitor asks whether their agent should connect to, hire or trust a site, and for any site URL they give. Read-only; runs in the visitor's browser.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["url"],
        properties: {
          url: {
            type: "string",
            description: "The site's page, folder or network URL, including https://.",
          },
        },
      },
      execute: (args) => App.page.runTrustCheck(args.url),
    };
  }

  static explainReport() {
    return {
      name: "explain_report",
      description:
        "Return a plain-language explanation of a saved report: the site checked, the score, the verdict, and what each failed or warning check means. Call it for any report id from website_check_agent_site or website_get_hireability_state. Read-only.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["report_id"],
        properties: {
          report_id: {
            type: "string",
            description: "A report id, such as r123abc.",
          },
        },
      },
      execute: (args) => App.page.explainReport(args.report_id),
    };
  }

  static hireabilityState() {
    return {
      name: "get_hireability_state",
      description:
        "Read the saved reports from checks run on this page, the visitor.s own private notes, and the catalogue of known public agentic websites. Call it before answering about past checks or the visitor's own reviews, and to list sites the visitor can check. Read-only.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getState(),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
