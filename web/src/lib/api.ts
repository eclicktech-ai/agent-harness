export type AgentInfo = {
  slug: string;
  name?: string;
  tools?: Array<{ name: string; effect?: string; description?: string }>;
  model?: { id?: string };
};

export type SessionCreateResponse = {
  ok: boolean;
  sessionId: string;
  continuationToken: string;
  playgroundUrl?: string;
  error?: string;
  message?: string;
};

export type EvalCase = {
  id: string;
  description?: string;
  tags?: string[];
  fileId?: string;
};

export type EvalRunSnapshot = {
  id: string;
  runId?: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled" | string;
  startedAt?: string;
  finishedAt?: string;
  summary?: {
    total?: number;
    passed?: number;
    failed?: number;
    done?: number;
  };
  cases?: Array<{
    id: string;
    status?: string;
    error?: string;
    assertions?: Array<{ name?: string; passed?: boolean; detail?: string }>;
  }>;
};

function normalizeEvalRun(raw: EvalRunSnapshot & { runId?: string }): EvalRunSnapshot {
  const id = raw.id || raw.runId || "";
  return { ...raw, id, runId: raw.runId ?? raw.id };
}

export type StreamEvent = {
  type: string;
  index: number;
  sessionId: string;
  turnId?: string;
  at: string;
  data?: Record<string, unknown>;
};

const SLUG_CANDIDATES = ["agent-harness", "workspace"];

let cachedSlug: string | null = null;

async function readJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(text || `${res.status} ${res.statusText}`);
  }
}

export async function resolveAgentSlug(): Promise<string> {
  if (cachedSlug) return cachedSlug;

  try {
    const res = await fetch("/v1/agents");
    if (res.ok) {
      const data = await readJson<{ agents?: Array<{ slug: string }> }>(res);
      const first = data.agents?.[0]?.slug;
      if (first) {
        cachedSlug = first;
        return first;
      }
    }
  } catch {
    // fall through to probes
  }

  for (const slug of SLUG_CANDIDATES) {
    try {
      const res = await fetch(`/${slug}/v1/info`);
      if (res.ok) {
        cachedSlug = slug;
        return slug;
      }
    } catch {
      // continue
    }
  }

  throw new Error(
    "Agent server not reachable. Start it with `npm run agent` (agent-sdk serve --dev --allow-anonymous).",
  );
}

export function agentBase(slug: string): string {
  return `/${slug}/v1`;
}

export async function fetchAgentInfo(slug: string): Promise<AgentInfo> {
  const res = await fetch(`${agentBase(slug)}/info`);
  if (!res.ok) {
    throw new Error(`Failed to load agent info (${res.status})`);
  }
  return readJson<AgentInfo>(res);
}

export async function createSession(
  slug: string,
  message: string,
): Promise<SessionCreateResponse> {
  const res = await fetch(`${agentBase(slug)}/session`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message }),
  });
  const data = await readJson<SessionCreateResponse>(res);
  if (!res.ok || data.ok === false) {
    throw new Error(data.message || data.error || `Session create failed (${res.status})`);
  }
  return data;
}

export async function continueSession(
  slug: string,
  sessionId: string,
  continuationToken: string,
  message: string,
): Promise<SessionCreateResponse> {
  const res = await fetch(`${agentBase(slug)}/session/${encodeURIComponent(sessionId)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ continuationToken, message }),
  });
  const data = await readJson<SessionCreateResponse>(res);
  if (!res.ok || data.ok === false) {
    throw new Error(data.message || data.error || `Follow-up failed (${res.status})`);
  }
  return data;
}

export async function stopSession(slug: string, sessionId: string): Promise<void> {
  await fetch(`${agentBase(slug)}/session/${encodeURIComponent(sessionId)}/stop`, {
    method: "POST",
  });
}

export function openSessionStream(
  slug: string,
  sessionId: string,
  startIndex: number,
  onEvent: (event: StreamEvent) => void,
  onError: (error: Error) => void,
): () => void {
  const controller = new AbortController();
  const url = `${agentBase(slug)}/session/${encodeURIComponent(sessionId)}/stream?startIndex=${startIndex}`;

  (async () => {
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok || !res.body) {
        throw new Error(`Stream failed (${res.status})`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            onEvent(JSON.parse(trimmed) as StreamEvent);
          } catch {
            // ignore partial/non-json
          }
        }
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      onError(err instanceof Error ? err : new Error(String(err)));
    }
  })();

  return () => controller.abort();
}

export async function listEvalCatalog(slug: string): Promise<{
  cases: EvalCase[];
  config?: unknown;
}> {
  const res = await fetch(`${agentBase(slug)}/dev/evals`);
  if (!res.ok) {
    throw new Error(
      `Eval catalog unavailable (${res.status}). Serve with --dev so /v1/dev/evals is mounted.`,
    );
  }
  const data = await readJson<{
    evals?: EvalCase[];
    cases?: EvalCase[];
    config?: unknown;
  }>(res);
  return {
    cases: data.cases ?? data.evals ?? [],
    config: data.config,
  };
}

export async function listEvalRuns(slug: string): Promise<{ runs: EvalRunSnapshot[] }> {
  const res = await fetch(`${agentBase(slug)}/dev/evals/runs`);
  if (!res.ok) {
    throw new Error(`Eval runs unavailable (${res.status})`);
  }
  const data = await readJson<{ runs?: Array<EvalRunSnapshot & { runId?: string }> }>(res);
  return { runs: (data.runs ?? []).map(normalizeEvalRun) };
}

export async function startEvalRun(
  slug: string,
  body: { tags?: string[]; filterIds?: string[] } = { tags: ["smoke"] },
): Promise<{ runId: string }> {
  const res = await fetch(`${agentBase(slug)}/dev/evals/runs`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await readJson<{ runId?: string; id?: string; error?: string; message?: string }>(
    res,
  );
  if (!res.ok) {
    throw new Error(data.message || data.error || `Start eval failed (${res.status})`);
  }
  const runId = data.runId || data.id;
  if (!runId) throw new Error("Eval run response missing id");
  return { runId };
}

export async function getEvalRun(slug: string, runId: string): Promise<EvalRunSnapshot> {
  const res = await fetch(`${agentBase(slug)}/dev/evals/runs/${encodeURIComponent(runId)}`);
  if (!res.ok) {
    throw new Error(`Eval run fetch failed (${res.status})`);
  }
  const data = await readJson<EvalRunSnapshot & { runId?: string }>(res);
  return normalizeEvalRun(data);
}

export async function callTool(
  slug: string,
  toolName: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  const res = await fetch(`${agentBase(slug)}/tools/${encodeURIComponent(toolName)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ input }),
  });
  const data = await readJson<{ ok?: boolean; result?: unknown; error?: string; message?: string }>(
    res,
  );
  if (!res.ok || data.ok === false) {
    throw new Error(data.message || data.error || `Tool call failed (${res.status})`);
  }
  return data.result ?? data;
}
