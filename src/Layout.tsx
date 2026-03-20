import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar-inner">
          <Link to="/" className="brand">
            <span className="brand-mark">APEX</span>
            <span className="brand-sub">Friends board</span>
          </Link>
          <nav className="nav-links">
            <Link to="/">Leaderboard</Link>
            <Link to="/squad-history">Squad match log</Link>
          </nav>
        </div>
      </header>
      <main className="main">{children}</main>
      <footer className="foot">
        <p>
          Tracker data via{" "}
          <a href="https://apexlegendsapi.com/" target="_blank" rel="noreferrer">
            Apex Legends API
          </a>
          . Unofficial; outages and schema changes happen.
        </p>
      </footer>
    </div>
  );
}
