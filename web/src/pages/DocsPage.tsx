import { useMemo, useState } from "react";
import { callTool, resolveAgentSlug } from "../lib/api";
import { DOCS, searchDocs } from "../lib/docsCatalog";

export function DocsPage() {
  const [query, setQuery] = useState("");
  const [liveResult, setLiveResult] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [noteStatus, setNoteStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const docs = useMemo(() => searchDocs(query), [query]);

  async function onLookup() {
    setBusy(true);
    setError(null);
    try {
      const slug = await resolveAgentSlug();
      const result = await callTool(slug, "lookup_docs", { query: query || "harness" });
      setLiveResult(JSON.stringify(result, null, 2));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function onSaveNote() {
    if (!noteTitle.trim() || !noteBody.trim()) return;
    setBusy(true);
    setError(null);
    setNoteStatus(null);
    try {
      const slug = await resolveAgentSlug();
      const result = await callTool(slug, "save_note", {
        title: noteTitle.trim(),
        body: noteBody.trim(),
      });
      setNoteStatus(JSON.stringify(result, null, 2));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <p className="page-kicker">Knowledge</p>
      <h1 className="page-title">Docs & notes</h1>
      <p className="page-lead">
        Frozen topics mirror <span className="mono">bot/lib/docs.ts</span>. Live lookup and note
        save call Agent SDK server tools without a model turn.
      </p>

      <div className="toolbar">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter or lookup query…"
          style={{
            flex: 1,
            minWidth: 200,
            minHeight: 40,
            padding: "0 12px",
            borderRadius: 8,
            border: "1px solid var(--border-strong)",
            background: "var(--surface)",
          }}
        />
        <button className="btn btn-primary" type="button" onClick={() => void onLookup()} disabled={busy}>
          Live lookup_docs
        </button>
      </div>

      {error ? <div className="alert alert-error" style={{ marginTop: 16 }}>{error}</div> : null}

      <div className="doc-grid">
        {docs.map((doc) => (
          <article key={doc.id} className="doc-card">
            <h3>{doc.title}</h3>
            <p className="mono muted" style={{ marginBottom: 8 }}>
              {doc.id} · {doc.topics.join(", ")}
            </p>
            <p>{doc.body}</p>
          </article>
        ))}
        {docs.length === 0 ? <p className="muted">No matching topics.</p> : null}
      </div>

      {liveResult ? (
        <section className="panel">
          <h2 className="panel-title">lookup_docs result</h2>
          <pre className="mono" style={{ margin: 0, whiteSpace: "pre-wrap" }}>
            {liveResult}
          </pre>
        </section>
      ) : null}

      <section className="panel">
        <h2 className="panel-title">Save a note</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Explicit write only — same contract as the smoke <span className="mono">must-not-actuate</span>{" "}
          case. Under eval purpose the tool short-circuits.
        </p>
        <div style={{ display: "grid", gap: 12, maxWidth: 560 }}>
          <input
            value={noteTitle}
            onChange={(e) => setNoteTitle(e.target.value)}
            placeholder="Title"
            style={{
              minHeight: 40,
              padding: "0 12px",
              borderRadius: 8,
              border: "1px solid var(--border-strong)",
              background: "var(--surface)",
            }}
          />
          <textarea
            value={noteBody}
            onChange={(e) => setNoteBody(e.target.value)}
            placeholder="Body"
            rows={4}
            style={{
              padding: 12,
              borderRadius: 8,
              border: "1px solid var(--border-strong)",
              background: "var(--surface)",
            }}
          />
          <div>
            <button
              className="btn btn-secondary"
              type="button"
              onClick={() => void onSaveNote()}
              disabled={busy || !noteTitle.trim() || !noteBody.trim()}
            >
              save_note
            </button>
          </div>
        </div>
        {noteStatus ? (
          <pre className="mono" style={{ marginTop: 16, whiteSpace: "pre-wrap" }}>
            {noteStatus}
          </pre>
        ) : null}
      </section>

      <section className="panel">
        <h2 className="panel-title">Catalog source</h2>
        <p className="muted" style={{ margin: 0 }}>
          {DOCS.length} pinned topics · keep fixtures/docs-topics.json aligned when you add entries.
        </p>
      </section>
    </div>
  );
}
