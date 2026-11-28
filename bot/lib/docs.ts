/** Frozen starter knowledge for the domain assistant. Pin new facts here or under fixtures/. */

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

export function lookupDocs(query: string): {
  query: string;
  found: boolean;
  matches: Array<{ id: string; title: string; excerpt: string }>;
} {
  const q = query.trim().toLowerCase();
  if (!q) {
    return { query, found: false, matches: [] };
  }

  const tokens = q.split(/[^a-z0-9]+/).filter(Boolean);
  const scored = DOCS.map((doc) => {
    const hay = `${doc.title} ${doc.topics.join(" ")} ${doc.body}`.toLowerCase();
    const hits = tokens.filter((t) => hay.includes(t)).length;
    return { doc, hits };
  })
    .filter((row) => row.hits > 0)
    .sort((a, b) => b.hits - a.hits);

  return {
    query,
    found: scored.length > 0,
    matches: scored.slice(0, 3).map(({ doc }) => ({
      id: doc.id,
      title: doc.title,
      excerpt: doc.body,
    })),
  };
}
