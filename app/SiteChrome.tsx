import Link from "next/link";

type SiteHeaderProps = {
  active: "simulation" | "explanation";
};

export function SiteHeader({ active }: SiteHeaderProps) {
  return (
    <header className="site-header">
      <Link className="wordmark" href="/" aria-label="Deterministic Flip Lab home">
        <span className="mark" aria-hidden="true">DFL</span>
        <span>Deterministic Flip Lab</span>
      </Link>
      <nav aria-label="Main navigation">
        <Link className={active === "simulation" ? "active" : ""} href="/" aria-current={active === "simulation" ? "page" : undefined}><span aria-hidden="true">01</span>Simulation</Link>
        <Link className={active === "explanation" ? "active" : ""} href="/explanation" aria-current={active === "explanation" ? "page" : undefined}><span aria-hidden="true">02</span>Explanation</Link>
      </nav>
    </header>
  );
}

export function SiteFooter({ active }: SiteHeaderProps) {
  return (
    <footer>
      <div className="wordmark"><span className="mark" aria-hidden="true">DFL</span><span>Deterministic Flip Lab</span></div>
      {active === "simulation"
        ? <Link href="/explanation"><span aria-hidden="true">02</span> Read the explanation →</Link>
        : <Link href="/"><span aria-hidden="true">01</span> Open the simulation →</Link>}
    </footer>
  );
}
