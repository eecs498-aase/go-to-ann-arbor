# Inventory + Paintball

## Intent

Add a small, opt-in paintball activity to the existing Ann Arbor exploration game. It should feel like another thing to do in the city, using its on-foot movement, interaction prompts, HUD, controller support, and local split screen. Keep the rest of the game a peaceful free-roam experience.

## Player flow

Players find a clearly marked staging area at a fenced paintball field in an open city space. On foot, the existing interaction button starts or leaves a match. At the staging area they choose a simple loadout, then enter a short team match. Players tag opponents with paint, collect field pickups to replenish limited ammunition, and respawn at their team's safe start after being hit. A result card shows tags, hits taken, and the winning team; players can rematch or return to free roam.

Support solo play with lightweight bot opponents and two-player local split screen. In split screen, each player has an independent loadout, ammo count, and respawn. The match takes place only inside the marked field; paintballs affect participating players and match targets, never city pedestrians, traffic, or ordinary free-roam activities.

## Inventory

Keep inventory focused on match gear, not a general survival or crafting system. The loadout has one marker slot, one mask slot, and a small number of utility slots. Paintballs stack as a reserve count; field pickups refill that count. Start with one reliable marker and a clear default loadout. Additional marker types and cosmetic gear can be added later, but the first version needs no currency, weight, durability, or persistent consumable grind. Save cosmetic choices and preferred loadout; reset match ammo and score when a match ends.

## Controls and presentation

Reuse the contextual on-foot interaction prompt to join, leave, and use staging equipment. Open the inventory with **I** on keyboard or **D-pad Down** on a controller; close it with the same input or the usual back control. In a match, mouse aim and click fire; on controller, the right stick aims and the right trigger fires. Keep walk, jump, camera, and existing get-in controls intact. Show the selected marker, loaded/reserve paintballs, team score, and hit state in a compact match HUD. Keep the current location and minimap visible, and use the existing control-hint row for context-sensitive instructions. Use readable team colors and obvious paint splashes instead of realistic injury effects.

## First-version boundaries

Build one compact field, one match format, one marker, basic bot behavior, pickup refills, respawns, and local split-screen support. Inventory and match UI should work on keyboard, touch where practical, and gamepad. Do not add city-wide combat, weapon use outside a match, online multiplayer, elaborate progression, or changes to the driving and exploration systems in this first pass.
