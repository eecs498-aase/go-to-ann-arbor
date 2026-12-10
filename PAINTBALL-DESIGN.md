# Open-world paintball

## Player experience

Equip the paintball marker from the city toolbar while walking. The view switches to first person with a reticle and a paintball counter. Keep using the city's walking and camera controls to explore. Drag the view to aim, click or tap to fire, and press R or use the reload button when the marker runs low.

Paintballs travel across the 3D city and leave colorful splats on walls and ground. Walk up to a splat or look back from another angle and it stays where it landed. Put the marker away to return to the previous camera and continue exploring. Getting into a vehicle puts it away automatically.

## Rules and scope

- The marker holds six paintballs and takes a moment to reload.
- Paint hits solid scenery within range. It does not affect pedestrians, animals, traffic behavior, or the player's movement.
- Paint fades after a short time. The game keeps a bounded number of temporary marks.
- The feature uses the existing city, terrain, camera, and player controls. It adds no separate level or round.

## Implementation and checks

Use the camera reticle to select a point in the world and check the shot from the player to that point. Use nearby collision geometry and terrain heights to find the first impact. Animate the paintball to its impact and orient the splat to the surface. Keep effects in the city scene and dispose of the group on teardown.

In Chrome, equip on foot, aim by dragging, and verify a click fires while a drag does not consume paint. Check wall and ground hits, paint remaining in the scene as the camera moves, empty and reload behavior, and automatic stowing on a vehicle switch.
