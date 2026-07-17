# Deterministic Coin Flip Lab

[![CI](https://github.com/Kia-Karami/Deterministic-Coin-Flip-Lab/actions/workflows/ci.yml/badge.svg)](https://github.com/Kia-Karami/Deterministic-Coin-Flip-Lab/actions/workflows/ci.yml)

An interactive rigid-body physics experiment showing how a specified classical initial state maps reproducibly to a heads, tails, or near-edge orientation at idealized first contact.

[Open the live simulation](https://deterministic-flip-lab.kiarash-karami.chatgpt.site) · [Read the model explanation](https://deterministic-flip-lab.kiarash-karami.chatgpt.site/explanation)

![Deterministic Coin Flip Lab](public/og.png)

## What it demonstrates

The project separates two ideas that are often confused:

- **Classical determinism:** within the specified model, one exact state produces one exact trajectory and first-contact classification.
- **Practical predictability:** a real measurement describes a small region of possible states. That region can cross an outcome boundary even though every individual state still has one result.

No random-number generator is used by the trajectory solver or uncertainty experiment.

## Explore the simulation

- Set the initial face phase, flip speed, upward velocity, and release height.
- Expand the full state to control forward velocity, cant, wobble, axial spin, wind, and air resistance.
- Play or scrub the solved trajectory. The frame keeps the predicted side and contact-orientation equation visible.
- Inspect the exact-state fingerprint, copy the initial-state JSON, and replay the same state.
- Explore a solver-generated outcome map over upward velocity and flip speed.
- Expand the measurement-error radius across 81 deterministic neighboring states.

The site has two routes:

- `/` — simulation, phase map, and uncertainty experiment
- `/explanation` — equations, assumptions, limitations, and background literature

## State, equations, and contact rule

The initial state is

```text
X₀ = (r₀, v₀, q₀, ω₀)
```

where `r₀` is position, `v₀` is linear velocity, `q₀` is quaternion orientation, and `ω₀` is body-frame angular velocity. The model advances

```text
m r̈ = mg + F_drag(v − v_wind, q)
I ω̇ + ω × (Iω) = τ_damp
q̇ = ½ q ⊗ (0, ω)
```

At first geometric contact `t_c`, the rotated coin normal is

```text
n(t_c) = R(q(t_c)) e_z
```

and its vertical component is classified using the exact rule implemented by the solver:

```text
HEADS  if  n_y(t_c) ≥ +0.035
TAILS  if  n_y(t_c) ≤ −0.035
EDGE   if |n_y(t_c)| <  0.035
```

`EDGE` means a near-edge orientation at first contact; it does not claim that the coin ultimately settles on its edge.

## Numerical model

- Planar centre-of-mass motion with three-dimensional rigid-body orientation and angular velocity
- Symmetric cylindrical coin: 7 g mass, 12 mm radius, and 1.8 mm thickness
- Euler rigid-body equations with quaternion orientation
- Fixed 1 ms integration step with midpoint velocity/angular-velocity estimates and exponential quaternion updates
- Orientation-dependent projected-area drag, horizontal wind, and simple angular damping
- Oriented-cylinder support geometry with interpolation inside the final timestep
- 1 ms / 0.5 ms / 0.25 ms convergence comparison

## Scientific scope

This is an educational airborne and first-contact model—not an experimental validation of perfect real-world coin prediction.

The landing surface is treated as an ideal soft-capture plane. Bounce, restitution, friction, rocking, rolling, and final settling are outside the model. The uncertainty view perturbs only upward velocity and flip speed, so it is a two-dimensional demonstration rather than a full experimental error model.

A real validation experiment would need synchronized high-speed cameras, six-degree-of-freedom state reconstruction, airflow estimation, calibrated surface properties, and comparison between predictions and observed outcomes.

## Run locally

Requirements: Node.js 22.13 or newer.

```bash
npm ci
npm run dev
```

Open the local URL printed by the development server.

## Validate

```bash
npm run check
```

The release check runs linting, strict TypeScript validation, a production build, server-rendered page checks, and physics regressions for determinism, face classification, ballistic flight, energy conservation, timestep convergence, contact equations, responsive trajectory fitting, and finite control extremes.

## Project structure

```text
app/FlipLab.tsx              physics solver, controls, and canvas visualizations
app/explanation/page.tsx     equations, assumptions, and scientific scope
tests/physics.test.ts        deterministic and numerical regression tests
tests/rendered-html.test.mjs route and public-content checks
worker/index.ts              Cloudflare-compatible application entry point
```

## Background literature

This project is a simplified educational model informed by—not a reproduction or validation of—the following work:

- J. Strzałko, J. Grabski, A. Stefański, P. Perlikowski, and T. Kapitaniak, “Dynamics of coin tossing is predictable,” *Physics Reports* 469 (2008), 59–92. [doi:10.1016/j.physrep.2008.08.003](https://doi.org/10.1016/j.physrep.2008.08.003)
- P. Diaconis, S. Holmes, and R. Montgomery, “Dynamical Bias in the Coin Toss,” *SIAM Review* 49 (2007), 211–235. [doi:10.1137/S0036144504446436](https://doi.org/10.1137/S0036144504446436)
- E. H. Yong and L. Mahadevan, “Probability, geometry, and dynamics in the toss of a thick coin,” *American Journal of Physics* 79 (2011), 1195–1201. [doi:10.1119/1.3630934](https://doi.org/10.1119/1.3630934)

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md), and run `npm run check` before opening a pull request.

## License

[MIT](LICENSE) © 2026 Kiarash Karami
