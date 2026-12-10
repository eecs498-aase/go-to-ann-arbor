# Paintball range

## Player experience

Open **Paintball** from the city toolbar to enter a target gallery styled as a pop-up range at Gallup Park. The range is a short side activity. Closing it takes the player back to their city view without changing their vehicle or location.

Choose **Start round** to begin. Aim and click or tap to fire colored paint at the targets. Keyboard players can move the crosshair with the arrow keys or WASD and fire with Space. The target plates slide along their lanes and show paint where shots land. Misses leave a brief mark on the backstop.

## Rules

- A round lasts 30 seconds. The marker starts with six paintballs. Press **R** or use **Reload** to refill.
- A target takes one hit to clear and returns after a short delay. The three progressively smaller targets award 100, 150, and 200 points.
- The scoreboard shows remaining time, score, and paintballs. The end screen shows hits, shots, and accuracy. **Play again** starts a fresh round.
- The range accepts one player at a time and only scores its own targets.

## Implementation and checks

Use a native dialog for the range and a lightweight Canvas 2D scene for moving targets, paintballs, and splats. Keep the feature in its own module with a single city toolbar entry. Use actual canvas bounds to translate input at different screen sizes. Keep the timer, scoring, and reload state local to each round.

Test the city entry point, aim and fire with pointer and keyboard, confirm hit and miss feedback, run out of paint and reload, let the timer expire, replay, and return to the city. Check the layout and touch input at a narrow viewport.
