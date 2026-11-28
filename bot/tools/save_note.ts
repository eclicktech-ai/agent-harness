import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

type NoteRecord = {
  saved: boolean;
  reason?: string;
  id?: string;
  title: string;
  body: string;
};

/**
 * Side-effecting note write. Short-circuits under eval so smoke cases can still
 * assert the call shape without polluting durable state.
 */
export default defineTool({
  description: prompt`
    Persist a short note for later sessions.
    Only call this when the user explicitly asks to save, remember, or post a note.
    Never use it for ordinary Q&A — prefer lookup_docs and a normal reply.
  `,
  execution: "server",
  effect: "write",
  inputSchema: z.object({
    title: z.string().min(1),
    body: z.string().min(1),
  }),
  dryRunResult: ({ title, body }): NoteRecord => ({
    saved: false,
    reason: "dry-run",
    title,
    body,
  }),
  async execute({ title, body }, ctx): Promise<NoteRecord> {
    if (ctx.session.purpose === "eval") {
      return { saved: false, reason: "eval", title, body };
    }

    const id = `note-${Date.now()}`;
    const key = `${ctx.session.id}:note:${id}`;
    await ctx.host.kv.put(key, { id, title, body, at: new Date().toISOString() });
    return { saved: true, id, title, body };
  },
});
