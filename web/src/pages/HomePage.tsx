import { Link } from "react-router-dom";

export function HomePage() {
  return (
    <div className="page" style={{ maxWidth: "100%" }}>
      <section className="hero" aria-labelledby="hero-brand">
        <div className="hero-inner">
          <p className="page-kicker" style={{ color: "rgba(255,248,240,0.72)" }}>
            eclick · agent sdk
          </p>
          <h1 id="hero-brand" className="hero-brand">
            Agent Harness
          </h1>
          <p className="hero-line">Measure the agent you ship.</p>
          <p className="hero-support">
            Chat against the live bot, run smoke evals on frozen fixtures, and keep the
            hillclimb loop honest — one lever, one lock, no weakened gates.
          </p>
          <div className="hero-actions">
            <Link className="btn btn-primary" to="/playground">
              Open playground
            </Link>
            <Link className="btn btn-secondary" to="/evals">
              Run smoke evals
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
