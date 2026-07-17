import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "../SiteChrome";

export const metadata: Metadata = {
  title: "Explanation — Deterministic Flip Lab",
  description: "The equations, assumptions, uncertainty, limitations, and research behind the deterministic coin-flip simulation.",
};

export default function ExplanationPage() {
  return (
    <>
      <SiteHeader active="explanation" />

      <main className="explanation-page">
        <section className="hero explanation-hero" id="top">
          <div className="hero-copy">
            <p className="eyebrow">MODEL, ASSUMPTIONS & EVIDENCE</p>
            <h1>Deterministic in the equations. Uncertain in the measurement.</h1>
            <p className="hero-deck">
              Classical mechanics assigns every complete initial state one trajectory. Probability enters when that state—or the environment—is known only approximately.
            </p>
            <div className="hero-actions">
              <Link className="primary-button" href="/">Try the simulation <span aria-hidden="true">→</span></Link>
            </div>
          </div>
          <div className="hero-proof" aria-label="Deterministic state mapping">
            <span className="proof-label">THE CENTRAL CLAIM</span>
            <code>X₀ = (r₀, v₀, q₀, ω₀)</code>
            <span className="proof-arrow" aria-hidden="true">⟶</span>
            <code>F(X₀) = one contact class</code>
            <p>Uncertainty belongs to our estimate of X₀, not to the classical mapping F.</p>
          </div>
        </section>

        <section className="concept-section" aria-label="Determinism and predictability">
          <article>
            <span>01 · DETERMINISM</span>
            <h2>One exact state</h2>
            <p>Specify position, velocity, orientation, angular velocity, coin geometry, forces, and contact law.</p>
          </article>
          <article>
            <span>02 · EVOLUTION</span>
            <h2>One trajectory</h2>
            <p>Newton’s and Euler’s equations advance that state through time with no random draw.</p>
          </article>
          <article>
            <span>03 · OUTCOME</span>
            <h2>One contact class</h2>
            <p>The orientation at first soft contact is classified as heads, tails, or near-edge.</p>
          </article>
        </section>

      <section className="method-section" id="method">
        <div className="method-intro">
          <p className="eyebrow">HOW THE MODEL WORKS</p>
          <h2>From an initial state to one contact orientation.</h2>
          <p>
            This educational model evolves planar translation and three-dimensional rigid-body rotation. It uses a symmetric cylindrical coin,
            orientation-dependent aerodynamic drag, constant wind, and an ideal soft-capture surface—a soft surface that absorbs the first impact.
          </p>
        </div>
        <ol className="method-steps">
          <li><span>01</span><div><h3>Define the state</h3><p>Position, velocity, quaternion orientation, and angular velocity, with fixed coin geometry and model constants.</p></div></li>
          <li><span>02</span><div><h3>Integrate the equations</h3><p>Newton’s equation advances the centre of mass; Euler’s rigid-body equations advance rotation.</p></div></li>
          <li><span>03</span><div><h3>Evaluate contact</h3><p>The coin’s oriented cylindrical support function determines first contact with the landing plane.</p></div></li>
          <li><span>04</span><div><h3>Classify the orientation</h3><p>The coin-normal’s vertical component determines heads, tails, or a narrow near-edge band at soft capture.</p></div></li>
        </ol>
      </section>

      <section className="equations-section" aria-label="Equations used">
        <div><span>TRANSLATION</span><code>m r̈ = mg + F_drag(v − v_wind, q)</code></div>
        <div><span>ROTATION</span><code>I ω̇ + ω × (Iω) = τ</code></div>
        <div><span>ORIENTATION</span><code>q̇ = ½ q ⊗ (0, ω)</code></div>
        <div><span>CONTACT RULE</span><code>|nᵧ(t_c)| &lt; 0.035 → E; otherwise sign(nᵧ) → H / T</code></div>
      </section>

      <section className="uncertainty-explanation">
        <div>
          <p className="eyebrow">WHY IT STILL LOOKS RANDOM</p>
          <h2>Finite precision turns a point into a cloud.</h2>
        </div>
        <div className="uncertainty-copy">
          <p>An exact initial state is a point in phase space. A real measurement returns a region around that point because every camera, calibration, and model parameter has finite precision.</p>
          <p>If the region lies inside one outcome basin, the prediction is robust. If it overlaps an outcome boundary, multiple classifications remain compatible with the measurement—even though each exact point still has one deterministic result.</p>
          <Link className="text-link" href="/#lab">Explore the boundary in the simulation →</Link>
        </div>
      </section>

      <section className="limits-section">
        <div>
          <p className="eyebrow">SCIENTIFIC SCOPE</p>
          <h2>What this demonstrates—and what it does not.</h2>
        </div>
        <div className="limits-grid">
          <article><span>DEMONSTRATES</span><p>Within a specified classical model, the complete initial state maps reproducibly to one first-contact classification.</p></article>
          <article><span>DOES NOT CLAIM</span><p>That ordinary cameras can measure every real-world variable precisely enough for perfect prediction.</p></article>
          <article><span>NEXT EXPERIMENT</span><p>Estimate a real coin’s 6-DoF state from synchronized high-speed video and compare prediction with observation.</p></article>
        </div>
      </section>

      <section className="sources-section" id="sources">
        <div>
          <p className="eyebrow">BACKGROUND LITERATURE</p>
          <h2>Mechanics that motivated the model.</h2>
        </div>
        <div className="source-list">
          <a href="https://doi.org/10.1016/j.physrep.2008.08.003" target="_blank" rel="noreferrer"><span>2008 · PHYSICS REPORTS</span><strong>Dynamics of coin tossing is predictable</strong><em>Strzałko, Grabski, Stefański, Perlikowski & Kapitaniak ↗</em></a>
          <a href="https://doi.org/10.1137/S0036144504446436" target="_blank" rel="noreferrer"><span>2007 · SIAM REVIEW</span><strong>Dynamical Bias in the Coin Toss</strong><em>Diaconis, Holmes & Montgomery ↗</em></a>
          <a href="https://doi.org/10.1119/1.3630934" target="_blank" rel="noreferrer"><span>2011 · AMERICAN JOURNAL OF PHYSICS</span><strong>Probability, geometry, and dynamics in the toss of a thick coin</strong><em>Yong & Mahadevan ↗</em></a>
        </div>
      </section>

      </main>

      <SiteFooter active="explanation" />
    </>
  );
}
