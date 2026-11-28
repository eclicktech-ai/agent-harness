import { NavLink, Outlet } from "react-router-dom";

const NAV = [
  { to: "/", label: "Home", end: true },
  { to: "/playground", label: "Playground" },
  { to: "/evals", label: "Evals" },
  { to: "/docs", label: "Docs & notes" },
];

export function AppShell() {
  return (
    <div className="app-shell">
      <aside className="app-nav" aria-label="Primary">
        <div className="brand-mark">
          <div className="brand-glyph" aria-hidden="true" />
          <div className="brand-copy">
            <span className="brand-name">Agent Harness</span>
            <span className="brand-tag">dual track · bot + evals</span>
          </div>
        </div>
        <nav className="nav-list">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className="nav-link"
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="nav-footer">
          Visual language adapted from Mamba Engage workspace. Agent API via local
          `agent-sdk serve`.
        </div>
      </aside>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
