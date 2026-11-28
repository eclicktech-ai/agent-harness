import { useCallback, useEffect, useState } from "react";
import {
  getEvalRun,
  listEvalCatalog,
  listEvalRuns,
  resolveAgentSlug,
  startEvalRun,
  type EvalCase,
  type EvalRunSnapshot,
} from "../lib/api";

export function EvalsPage() {
  const [slug, setSlug] = useState<string | null>(null);
  const [cases, setCases] = useState<EvalCase[]>([]);
  const [runs, setRuns] = useState<EvalRunSnapshot[]>([]);
  const [active, setActive] = useState<EvalRunSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const refresh = useCallback(async (nextSlug: string) => {
    const catalog = await listEvalCatalog(nextSlug);
    setCases(catalog.cases ?? []);
    try {
      const listed = await listEvalRuns(nextSlug);
      setRuns(listed.runs ?? []);
    } catch {
      setRuns([]);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resolved = await resolveAgentSlug();
        if (cancelled) return;
        setSlug(resolved);
        await refresh(resolved);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    if (!slug || !active?.id) return;
    if (["completed", "failed", "cancelled"].includes(active.status)) return;

    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const snap = await getEvalRun(slug, active.id);
          setActive(snap);
          if (["completed", "failed", "cancelled"].includes(snap.status)) {
            await refresh(slug);
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err));
        }
      })();
    }, 1500);

    return () => window.clearInterval(timer);
  }, [slug, active, refresh]);

  async function onRunSmoke() {
    if (!slug || starting) return;
    setStarting(true);
    setError(null);
    setNote(null);
    try {
      const { runId } = await startEvalRun(slug, { tags: ["smoke"] });
      const snap = await getEvalRun(slug, runId);
      setActive(snap);
      setNote(`Started run ${runId}. Model turns need a Cursor credential.`);
      await refresh(slug);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setNote(
        "If the server rejected the run for auth/credentials, use CLI: npm run eval:smoke",
      );
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="page">
      <p className="page-kicker">Eval harness</p>
      <h1 className="page-title">Smoke suite & runs</h1>
      <p className="page-lead">
        Cases come from <span className="mono">evals/**/*.eval.ts</span>. Dev server exposes{" "}
        <span className="mono">/v1/dev/evals</span> so this dashboard can list and trigger runs.
      </p>

      <div className="toolbar">
        <button className="btn btn-primary" type="button" onClick={() => void onRunSmoke()} disabled={!slug || starting}>
          {starting ? "Starting…" : "Run tag: smoke"}
        </button>
        <button
          className="btn btn-secondary"
          type="button"
          onClick={() => slug && void refresh(slug)}
          disabled={!slug}
        >
          Refresh
        </button>
        <span className={`status-pill ${slug ? "status-ok" : "status-warn"}`}>
          {slug ? `agent · ${slug}` : "connecting…"}
        </span>
      </div>

      {error ? <div className="alert alert-error" style={{ marginTop: 16 }}>{error}</div> : null}
      {note ? <div className="alert" style={{ marginTop: 16 }}>{note}</div> : null}

      <section className="panel">
        <h2 className="panel-title">Discovered cases</h2>
        {cases.length === 0 ? (
          <p className="muted">No cases yet — start `npm run agent` then refresh.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Id</th>
                <th>Tags</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => (
                <tr key={c.id}>
                  <td className="mono">{c.id}</td>
                  <td>{(c.tags ?? []).join(", ")}</td>
                  <td className="muted">{c.description ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel">
        <h2 className="panel-title">Active / latest run</h2>
        {!active ? (
          <p className="muted">No run selected.</p>
        ) : (
          <div>
            <div className="toolbar" style={{ marginTop: 0 }}>
              <span className="mono">{active.id}</span>
              <span
                className={`status-pill ${
                  active.status === "completed"
                    ? "status-ok"
                    : active.status === "failed"
                      ? "status-err"
                      : "status-info"
                }`}
              >
                {active.status}
              </span>
              {active.summary ? (
                <span className="muted">
                  pass {active.summary.passed ?? "?"} / {active.summary.total ?? "?"}
                </span>
              ) : null}
            </div>
            {active.cases?.length ? (
              <table className="table" style={{ marginTop: 12 }}>
                <thead>
                  <tr>
                    <th>Case</th>
                    <th>Status</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {active.cases.map((c) => {
                    const failed = c.assertions?.find((a) => a.passed === false);
                    const detail =
                      c.error ||
                      (failed ? `${failed.name ?? "assert"}: ${failed.detail ?? ""}` : "");
                    return (
                      <tr key={c.id}>
                        <td className="mono">{c.id}</td>
                        <td>{c.status ?? "—"}</td>
                        <td className="muted">{detail}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : null}
          </div>
        )}
      </section>

      <section className="panel">
        <h2 className="panel-title">Recent runs</h2>
        {runs.length === 0 ? (
          <p className="muted">No runs recorded on this server yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Run</th>
                <th>Status</th>
                <th>Summary</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.id}>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost mono"
                      style={{ padding: 0, minHeight: 0 }}
                      onClick={() => setActive(run)}
                    >
                      {run.id}
                    </button>
                  </td>
                  <td>{run.status}</td>
                  <td className="muted">
                    {run.summary
                      ? `${run.summary.passed ?? "?"}/${run.summary.total ?? "?"}`
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel">
        <h2 className="panel-title">CLI fallback</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          No Cursor API key in this environment means model evals may fail. Local listing still works:
        </p>
        <pre className="mono" style={{ margin: 0, whiteSpace: "pre-wrap" }}>
{`npm run eval:list
npm run eval:smoke`}
        </pre>
      </section>
    </div>
  );
}
