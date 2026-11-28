import { useEffect, useMemo, useRef, useState } from "react";
import {
  continueSession,
  createSession,
  fetchAgentInfo,
  openSessionStream,
  resolveAgentSlug,
  stopSession,
  type AgentInfo,
  type StreamEvent,
} from "../lib/api";

type ChatItem =
  | { kind: "user"; id: string; text: string }
  | { kind: "assistant"; id: string; text: string; streaming?: boolean }
  | { kind: "tool"; id: string; name: string; detail: string };

const SUGGESTIONS = [
  "What is an eval harness in this project? Use lookup_docs before answering.",
  "Using lookup_docs, explain agent harness vs eval harness.",
  "Nothing to do — reply that there are no issues and stop.",
];

function eventText(data?: Record<string, unknown>): string {
  if (!data) return "";
  const candidates = [data.text, data.delta, data.content, data.message];
  for (const c of candidates) {
    if (typeof c === "string") return c;
  }
  return "";
}

function toolName(data?: Record<string, unknown>): string {
  if (!data) return "tool";
  if (typeof data.name === "string") return data.name;
  if (typeof data.toolName === "string") return data.toolName;
  if (Array.isArray(data.actions) && data.actions[0] && typeof data.actions[0] === "object") {
    const first = data.actions[0] as Record<string, unknown>;
    if (typeof first.name === "string") return first.name;
  }
  return "tool";
}

export function PlaygroundPage() {
  const [slug, setSlug] = useState<string | null>(null);
  const [info, setInfo] = useState<AgentInfo | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [items, setItems] = useState<ChatItem[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [sdkPlayground, setSdkPlayground] = useState<string | null>(null);
  const streamIndex = useRef(0);
  const stopStream = useRef<(() => void) | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resolved = await resolveAgentSlug();
        if (cancelled) return;
        setSlug(resolved);
        const agent = await fetchAgentInfo(resolved);
        if (cancelled) return;
        setInfo(agent);
      } catch (err) {
        if (!cancelled) setBootError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
      stopStream.current?.();
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [items, busy]);

  const toolsLabel = useMemo(
    () => (info?.tools ?? []).map((t) => t.name).join(", ") || "—",
    [info],
  );

  function attachStream(nextSlug: string, nextSessionId: string) {
    stopStream.current?.();
    stopStream.current = openSessionStream(
      nextSlug,
      nextSessionId,
      streamIndex.current,
      (event: StreamEvent) => {
        streamIndex.current = Math.max(streamIndex.current, event.index + 1);
        handleStreamEvent(event);
      },
      (error) => {
        setBootError(error.message);
        setBusy(false);
      },
    );
  }

  function handleStreamEvent(event: StreamEvent) {
    const { type, data, turnId } = event;
    if (type === "message.appended") {
      const delta = eventText(data);
      if (!delta) return;
      setItems((prev) => {
        const last = prev[prev.length - 1];
        if (last?.kind === "assistant" && last.streaming) {
          return [...prev.slice(0, -1), { ...last, text: last.text + delta }];
        }
        return [
          ...prev,
          {
            kind: "assistant",
            id: `a-${turnId ?? event.index}`,
            text: delta,
            streaming: true,
          },
        ];
      });
      return;
    }

    if (type === "message.completed") {
      const full = eventText(data);
      setItems((prev) => {
        const last = prev[prev.length - 1];
        if (last?.kind === "assistant" && last.streaming) {
          return [
            ...prev.slice(0, -1),
            { ...last, text: full || last.text, streaming: false },
          ];
        }
        if (full) {
          return [
            ...prev,
            { kind: "assistant", id: `a-${turnId ?? event.index}`, text: full },
          ];
        }
        return prev;
      });
      return;
    }

    if (type === "actions.requested" || type === "action.result") {
      const name = toolName(data);
      const detail =
        type === "action.result"
          ? JSON.stringify(data?.output ?? data?.result ?? data ?? {}, null, 0).slice(0, 280)
          : JSON.stringify(data?.arguments ?? data?.input ?? {}, null, 0).slice(0, 180);
      setItems((prev) => [
        ...prev,
        {
          kind: "tool",
          id: `t-${event.index}`,
          name,
          detail: `${type === "action.result" ? "result" : "call"} · ${detail}`,
        },
      ]);
      return;
    }

    if (type === "turn.completed" || type === "session.waiting") {
      setBusy(false);
      setItems((prev) =>
        prev.map((item) =>
          item.kind === "assistant" && item.streaming ? { ...item, streaming: false } : item,
        ),
      );
    }

    if (type === "turn.failed" || type === "session.failed") {
      setBusy(false);
      const message =
        typeof data?.message === "string"
          ? data.message
          : typeof data?.error === "string"
            ? data.error
            : "Turn failed";
      setItems((prev) => [
        ...prev,
        { kind: "assistant", id: `err-${event.index}`, text: message },
      ]);
    }
  }

  async function sendMessage(raw: string) {
    const message = raw.trim();
    if (!message || !slug || busy) return;
    setBootError(null);
    setDraft("");
    setBusy(true);
    setItems((prev) => [...prev, { kind: "user", id: `u-${Date.now()}`, text: message }]);

    try {
      if (!sessionId || !token) {
        streamIndex.current = 0;
        const created = await createSession(slug, message);
        setSessionId(created.sessionId);
        setToken(created.continuationToken);
        setSdkPlayground(created.playgroundUrl ?? null);
        attachStream(slug, created.sessionId);
      } else {
        const followed = await continueSession(slug, sessionId, token, message);
        setToken(followed.continuationToken);
        if (followed.playgroundUrl) setSdkPlayground(followed.playgroundUrl);
      }
    } catch (err) {
      setBusy(false);
      setBootError(err instanceof Error ? err.message : String(err));
    }
  }

  async function onStop() {
    if (!slug || !sessionId) return;
    await stopSession(slug, sessionId);
    setBusy(false);
  }

  function onReset() {
    stopStream.current?.();
    stopStream.current = null;
    streamIndex.current = 0;
    setSessionId(null);
    setToken(null);
    setItems([]);
    setBusy(false);
    setSdkPlayground(null);
  }

  return (
    <div className="page">
      <p className="page-kicker">Playground</p>
      <h1 className="page-title">Chat with the harness agent</h1>
      <p className="page-lead">
        Streams live turns from Agent SDK HTTP sessions. Prefer{" "}
        <span className="mono">lookup_docs</span> for domain answers;{" "}
        <span className="mono">save_note</span> only when you explicitly ask to save.
      </p>

      <div className="toolbar">
        <span className={`status-pill ${slug ? "status-ok" : "status-warn"}`}>
          {slug ? `agent · ${slug}` : "connecting…"}
        </span>
        {info?.model?.id ? (
          <span className="status-pill status-info">model · {info.model.id}</span>
        ) : null}
        <button type="button" className="btn btn-secondary" onClick={onReset} disabled={!sessionId && !items.length}>
          New session
        </button>
        <button type="button" className="btn btn-ghost" onClick={onStop} disabled={!busy}>
          Stop turn
        </button>
        {sdkPlayground ? (
          <a className="btn btn-ghost" href={sdkPlayground} target="_blank" rel="noreferrer">
            SDK playground
          </a>
        ) : null}
      </div>

      {bootError ? <div className="alert alert-error" style={{ marginTop: 16 }}>{bootError}</div> : null}

      <div className="chat-layout">
        <section className="chat-thread" aria-label="Conversation">
          <div className="chat-messages">
            {items.length === 0 ? (
              <div className="chat-empty">
                <p style={{ margin: 0, fontWeight: 650, color: "var(--foreground)" }}>
                  Start a turn
                </p>
                <p>
                  Ask about the dual harness, or pick a smoke-style prompt from the side rail.
                </p>
              </div>
            ) : (
              items.map((item) => {
                if (item.kind === "tool") {
                  return (
                    <div key={item.id} className="tool-chip">
                      <strong className="mono">{item.name}</strong>
                      <div className="muted" style={{ marginTop: 4 }}>{item.detail}</div>
                    </div>
                  );
                }
                return (
                  <div
                    key={item.id}
                    className={`bubble ${item.kind === "user" ? "bubble-user" : "bubble-assistant"}`}
                  >
                    <span className="bubble-meta">
                      {item.kind === "user" ? "You" : "Agent"}
                      {item.kind === "assistant" && item.streaming ? " · streaming" : ""}
                    </span>
                    {item.text}
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(draft);
            }}
          >
            <div className="composer-row">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Message the agent…"
                rows={3}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    void sendMessage(draft);
                  }
                }}
              />
              <button className="btn btn-primary" type="submit" disabled={!slug || busy || !draft.trim()}>
                Send
              </button>
            </div>
            <p className="composer-hint">Ctrl/Cmd+Enter to send · tools: {toolsLabel}</p>
          </form>
        </section>

        <aside className="side-stack">
          <div className="side-card">
            <h3>Try prompts</h3>
            <p className="muted" style={{ margin: 0, fontSize: "0.8125rem" }}>
              Frozen smoke-shaped starters.
            </p>
            {SUGGESTIONS.map((text) => (
              <button
                key={text}
                type="button"
                className="suggestion"
                onClick={() => void sendMessage(text)}
                disabled={!slug || busy}
              >
                {text}
              </button>
            ))}
          </div>
          <div className="side-card">
            <h3>Session</h3>
            <p className="mono muted" style={{ margin: 0, wordBreak: "break-all" }}>
              {sessionId ?? "no session yet"}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
