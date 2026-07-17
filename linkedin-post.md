I built an interactive physics experiment around a simple question:

**Is a coin toss actually random—or only unpredictable because we do not know its initial state precisely enough?**

Deterministic Flip Lab lets you define a coin’s launch velocity, angular velocity, initial tilt, axial spin, wind, and air resistance. A 3D rigid-body solver then evolves the same state into the same trajectory and predicts heads, tails, or an edge case.

The part I find most interesting is the uncertainty view. Every exact initial state still has one definite result, but a small measurement-error region can cross the boundary between heads and tails. That is the difference between classical determinism and practical predictability.

The model uses Newton’s equation for translation, Euler’s equations for rotation, quaternion orientation, aerodynamic drag, and oriented-cylinder contact geometry.

This is an educational simulation—not a claim that ordinary cameras already provide perfect real-world prediction. The next step would be testing it with synchronized high-speed video of real tosses.

Try the simulation: https://deterministic-flip-lab.kiarash-karami.chatgpt.site

Source code: [GITHUB URL]

I would love feedback from people working in classical mechanics, dynamical systems, computer vision, or uncertainty quantification.

#Physics #ClassicalMechanics #Simulation #DynamicalSystems #ScienceCommunication #OpenSource
