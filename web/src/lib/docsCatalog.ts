/** Mirrors bot/lib/docs.ts so the Docs page works offline from the UI bundle. */
export type DocEntry = {
  id: string;
  title: string;
  topics: string[];
  body: string;
};

export const DOCS: DocEntry[] = [
  {
    id: "agent-harness",
    title: "Agent harness",
    topics: ["agent", "harness", "bot", "tools", "scaffold"],
    body: "The agent harness is the bot/ tree: instructions, tools, channels, and runtime that let a model act. Prefer Agent SDK defineAgent over a custom tool loop.",
  },
  {
    id: "eval-harness",
    title: "Eval harness",
    topics: ["eval", "evals", "defineEval", "smoke", "grader"],
    body: "The eval harness lives in evals/: defineEval cases, fixtures, and agent-sdk eval. Gate on tool decisions and output shape, not fixed phrasing. Tag smoke cases for PR checks.",
  },
  {
    id: "hillclimb",
    title: "Hillclimb loop",
    topics: ["hillclimb", "regression", "fixture", "improve"],
    body: "Hillclimb: pin a fixture, name one failure mode, change one lever, remeasure, keep only if smoke still passes, then lock the win with a new eval. Never weaken an old gate to pass.",
  },
];

export function searchDocs(query: string): DocEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return DOCS;
  const tokens = q.split(/[^a-z0-9]+/).filter(Boolean);
  return DOCS.filter((doc) => {
    const hay = `${doc.title} ${doc.topics.join(" ")} ${doc.body}`.toLowerCase();
    return tokens.every((t) => hay.includes(t)) || tokens.some((t) => hay.includes(t));
  });
}
