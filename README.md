# Deterministic Flip Lab

An interactive classical-mechanics experiment exploring a precise claim:

> If the complete initial state and environment of a classical coin toss are known, the equations of motion map that state to one reproducible outcome.

The project separates two ideas that are often confused:

- **Classical determinism:** one exact state produces one exact trajectory.
- **Practical predictability:** real measurements contain uncertainty, and a small uncertainty region can cross a heads–tails boundary.

## Two-page structure

- `/` — the interactive simulation, phase-space map, and measurement-uncertainty experiment
- `/explanation` — the derivation, equations, assumptions, scientific scope, and primary references

## What the simulation includes

- Exact numeric and slider controls for release height, launch velocity, initial face phase, out-of-plane cant, and all three angular-velocity components
- Coupled translational and rotational motion
- Midpoint rigid-body integration with exponential quaternion updates
- Euler equations for a symmetric cylindrical rigid body
- Orientation-dependent aerodynamic drag
- Constant horizontal wind
- Oriented-cylinder contact geometry
- Sub-timestep interpolation of the first geometric contact
- Live position, velocity, phase, face-normal, angular-speed, and energy telemetry
- A solver-generated heads/tails/edge phase-space slice
- A deterministic 81-state uncertainty ensemble with no random-number generator
- A 1 ms / 0.5 ms / 0.25 ms convergence audit
- State fingerprints and replay logging to show that identical input produces identical output

## State and equations

The initial state is represented as

```text
X₀ = (r₀, v₀, q₀, ω₀)
```

where `r₀` is position, `v₀` is linear velocity, `q₀` is quaternion orientation, and `ω₀` is body-frame angular velocity. The environment additionally specifies gravity, air properties, wind, coin geometry, and the contact model.

The numerical model advances

```text
m r̈ = mg + F_drag(v − v_wind, q)
I ω̇ + ω × (Iω) = τ
q̇ = ½ q ⊗ (0, ω)
```

with a nominal 1 ms timestep. The rotational update uses a midpoint angular velocity and an exponential quaternion step. Contact is interpolated within the final timestep; the sign of the vertical component of the coin normal then classifies the upward face.

## Scientific scope

This is an educational airborne and first-contact model, not a claim of perfect real-world measurement. The surface is assumed to capture the coin at first geometric contact. Bounce, friction, rocking, rolling, and final settling are not simulated. The model demonstrates that specified classical equations define a deterministic state-to-outcome map; a real experiment must also estimate camera error, airflow fluctuations, surface microgeometry, restitution, friction, and model mismatch.

The strongest next test is to reconstruct a real coin’s six-degree-of-freedom initial state from synchronized high-speed cameras, predict the result before impact, and compare prediction with observation.

## Run locally

Requirements: Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

Then open the local URL printed by the development server.

## Validate

```bash
npm test
```

The validation builds the production bundle, checks both server-rendered pages, and runs physics regressions for repeatability, face phase, ballistic flight, energy conservation, timestep convergence, presets, and finite extreme states.

## Primary references

- J. Strzałko, J. Grabski, A. Stefański, P. Perlikowski, and T. Kapitaniak, “Dynamics of coin tossing is predictable,” *Physics Reports* 469 (2008), 59–92. https://doi.org/10.1016/j.physrep.2008.08.003
- P. Diaconis, S. Holmes, and R. Montgomery, “Dynamical Bias in the Coin Toss,” *SIAM Review* 49 (2007), 211–235. https://doi.org/10.1137/S0036144504446436
- E. H. Yong and L. Mahadevan, “Probability, geometry, and dynamics in the toss of a thick coin,” *American Journal of Physics* 79 (2011), 1195–1201. https://arxiv.org/abs/1008.4559

## License

MIT
