import Link from "next/link";

type SiteHeaderProps = {
  active: "simulation" | "explanation";
};

export function SiteHeader({ active }: SiteHeaderProps) {
  return (
    <header className="site-header">
      <Link className="wordmark" href="/" aria-label="Deterministic Flip Lab home">
        <span className="mark">φ</span>
        <span>Deterministic Flip Lab</span>
      </Link>
      <nav aria-label="Main navigation">
        <Link className={active === "simulation" ? "active" : ""} href="/" aria-current={active === "simulation" ? "page" : undefined}>Simulation</Link>
        <Link className={active === "explanation" ? "active" : ""} href="/explanation" aria-current={active === "explanation" ? "page" : undefined}>Explanation</Link>
      </nav>
    </header>
  );
}

export function SiteFooter({ active }: SiteHeaderProps) {
  return (
    <footer>
      <div className="wordmark"><span className="mark">φ</span><span>Deterministic Flip Lab</span></div>
      <p>An open educational simulation about classical determinism and epistemic uncertainty.</p>
      {active === "simulation"
        ? <Link href="/explanation">Read the explanation →</Link>
        : <Link href="/">Open the simulation →</Link>}
    </footer>
  );
}
