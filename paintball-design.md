# Paintball marker for Go To Ann Arbor

## Player experience

The marker is always available in Walk mode. The avatar carries it lowered, raises it to aim, and leaves colored splats on nearby walls, pavement, and street props.

## Controls

| Action | Default | Behavior |
| --- | --- | --- |
| Toggle aim | `Tab` | Raise or lower the marker during Walk gameplay. |
| Aim | Mouse movement | Capture the pointer. Use a close shoulder camera and center reticle. Turn the avatar with mouse yaw and limit vertical aim. |
| Walk while aiming | `W/A/S/D` | Move relative to the camera. `A/D` strafe while aiming. |
| Fire | `Left mouse button` | Press for one shot, or hold to keep firing while moving the mouse to aim. Requires aim mode and pointer lock. |
| Exit aim | `Tab` or `Esc` | Lower the marker and restore the cursor, previous camera, and left-drag orbit. `Esc` retains the browser's pointer-lock exit. |

Keep the paintball keyboard and mouse bindings in one editable configuration in code. Use it for input handling and the in-game control hints. Show the aim hint during Walk and the fire and exit hints while aiming.

Accept the aim binding only on a fresh keydown during Walk gameplay. Ignore held-key repeats and modifier shortcuts. Keep the binding inactive when the map is open or a text field or other interactive control has focus, where `Tab` keeps its normal navigation behavior. Exit aim on pointer-lock loss, window blur, map opening, or departure from free walking. Require a fresh press to re-enter. A denied pointer lock leaves normal Walk controls active.

## Pose and paint hits

Use the walker rig's two-bone arm solver to keep both hands on the marker's grip points, following the golf club's two-handed pose. Blend the upper body between carry and aim while the legs continue their walking animation.

Choose the aim point through the reticle, then trace from the muzzle toward it. Splat the first surface hit, including obstructions the shoulder camera can see past. Cap the number of visible splats.

## Demo checks

Enter Walk and verify the marker is ready. Aim and strafe, check both hands stay on the marker, and splat a wall and the pavement. Test muzzle obstruction, held `Tab`, `Esc`, the open map, a focused text field, and switching to Drive. Change the aim binding in code and verify the HUD and action update together.
