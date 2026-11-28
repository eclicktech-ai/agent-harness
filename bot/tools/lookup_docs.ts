import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { lookupDocs } from "../lib/docs.js";

export default defineTool({
  description: prompt`
    Look up a topic in the local frozen knowledge base.
    Use this before answering domain questions about harnesses, evals, or hillclimb.
    Do not invent facts that are not in the lookup result.
  `,
  execution: "server",
  effect: "read",
  inputSchema: z.object({
    query: z.string().describe("Short topic or question keywords to look up."),
  }),
  async execute({ query }) {
    return lookupDocs(query);
  },
});
