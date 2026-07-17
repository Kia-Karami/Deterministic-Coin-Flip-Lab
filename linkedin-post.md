# LinkedIn post draft

Within classical mechanics, can a coin’s initial state determine the result?

I built **Deterministic Coin Flip Lab** to explore that question interactively.

The model starts from

`X₀ = (r₀, v₀, q₀, ω₀) → F(X₀) ∈ {H, T, E}`

and evolves planar translation plus three-dimensional rigid-body rotation with Newton’s equation, Euler’s equations, quaternion orientation, aerodynamic drag, wind, and oriented-cylinder contact geometry.

For a specified state, the solver is deterministic: the same input produces the same trajectory and the same orientation at idealized first contact. The animation now keeps both the predicted side and the contact rule visible in the frame.

The uncertainty experiment is the part I find most interesting. It expands a small measurement region around upward velocity and flip rate. Every exact point still has one result, but the region can cross an outcome boundary. That is the difference between determinism in the model and predictability with finite measurements.

This is an educational first-contact simulation—not a claim that ordinary cameras already provide perfect real-world prediction. Bounce, friction, rocking, rolling, and final settling are intentionally outside its scope.

Live simulation: https://deterministic-flip-lab.kiarash-karami.chatgpt.site

Source code: https://github.com/Kia-Karami/Deterministic-Coin-Flip-Lab

I would love feedback from people working in classical mechanics, dynamical systems, computer vision, numerical methods, or uncertainty quantification.

#Physics #ClassicalMechanics #Simulation #OpenSource #ScienceCommunication
