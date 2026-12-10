# Diag postcard and guide

## Player flow

A new game starts in the car on Main Street. Open **Teleport → Diag Guide & Postcard** to arrive on foot at the Diag, facing Ingalls Mall and Burton Tower. The Walk shortcut can leave the player beside their starting car, so this menu entry uses the existing on-foot teleport flow. Press **I** to see an empty inventory, then press **I**, **Esc**, or **Close** to dismiss it. Walk straight ahead with **W**. A stationary guide with a maize GUIDE label stands just to the right, about four metres ahead of the walking spawn. At the **F Talk to the guide** prompt, press **F** to read a tip about the Diag. Close the tip and continue straight toward the postcard on the left, about nine metres from the spawn. Press **F** at the pickup prompt, then **I** to read the card.

## Integration and state

- Use the walking scenic start in `Web/js/main.js` as the demo arrival at (845, 242), facing toward (797, 23). Place the guide at (845.52, 237.79) and the postcard at (841.80, 233.49) in world X/Z, on the approach to Ingalls Mall. Use the controller's pedestrian floor height for both. Each interaction reaches 2.2 metres and checks height as well as horizontal distance.
- Reuse the existing pedestrian model for the guide. Use the game's canvas-texture pattern to draw a small maize-and-blue postcard and label the guide in the scene.
- Route both actions through `getInNow()` and `getInOrOut()` so the HUD, touch button, and gamepad X agree with F. Keep the existing activity exit and start checks for golf, fishing, seating, and the bus. Offer the new actions only to an available player on foot, with eligibility recomputed when F is pressed.
- One page-local boolean owns the postcard. A successful pickup hides the world card and exposes one readable card in the inventory. The guide can repeat its tip at any time in range. A shared dialog displays the inventory or the guide tip and uses the existing HUD colors; it holds no conversation progress.

## Verification

Serve with `python3 -m http.server 8000 --directory Web`. From a clean Chrome page, test an empty inventory and F out of range. Walk to the guide and talk before pickup, then collect the card, read it, close the inventory, and try pickup again at the same spot. Return to the guide and talk again. Check ordinary walking and F to exit the starting car. Reload to verify the postcard starts a new page session.
