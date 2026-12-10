# Combat Quests

## Purpose

Combat quests put the player in a hand-to-hand fight at a real place. They add the game's first fist mechanics
(`melee.js`), which later quests can reuse.

## Fist mechanics

**Two controls:**

| Action | Keyboard | Controller | Touch |
| --- | --- | --- | --- |
| Attack | Left click / J | X | Attack button |
| Parry | Right click / K | B | Parry button |

The combat buttons only show while a fight is active. Outside a fight these inputs do what they do today.

**Attack.** A punch hits the nearest enemy in front of the player within about 1.5 m. Each hit does 1 damage, and
enemies have 3 health. There's a short recovery of about 0.4 s after each punch, so mashing is slower than timing.

**Enemy telegraph.** Before an enemy attacks, a red indicator appears above their head for about 0.6 s. Then the
punch lands.

**Parry.** Parry is timed against the telegraph:

- **Parry while the red indicator is showing:** the attack is blocked. The enemy staggers for about 1 s and takes
  double damage from the player's next punch.
- **Parry too early or with no indicator:** the player whiffs and is open for about 0.5 s.
- **No parry:** the player takes 1 damage.

**Player health.** 5 hearts, shown on the HUD only during a fight. At 0 the player is knocked down (the existing
ragdoll, `knockDown`) and the fight is lost.

**Knockdown.** An enemy at 0 health goes limp through the existing pedestrian ragdoll (`startRagdoll` in
pedestrians.js). Unlike today's ragdolls, they stay down until the fight ends.

**Enemies** are pedestrians from the existing crowd (`PersonRig`) with a fight brain: approach, circle, telegraph,
punch. No more than two attack at once; the rest circle and wait, so the parry stays readable.

## Pilot: Break up a fight on the Diag

### Flow

1. **Go there.** HUD objective: *Head to the Diag*. Marker at the block M.
2. **Arrive.** Within about 25 m, two students are shoving each other by the M, with a crowd ring standing around
   them. The hint reads *Break it up*.
3. **Wave 1.** Pressing the hint turns both brawlers on the player.
4. **Wave 2.** When both are down, a notice reads *Their friends jumped in*, and 2 more arrive from the crowd.
5. **Wave 3.** One last brawler, tougher at 5 health with a shorter 0.45 s telegraph.
6. **Win.** When everyone is down, the notice reads *Fight broken up* and the status becomes *Won*. The crowd
   disperses and the downed brawlers get up and leave.
7. **Lose.** At 0 hearts the notice reads *You got knocked out* and the status becomes *Lost*. The quest can be
   retried from the panel.

### Data

```js
{ id: 'diag-fight', type: 'fight', name: 'Break up a fight on the Diag',
  at: 'diag',                                  // city-config.js view
  playerHealth: 5,
  waves: [ { count: 2, health: 3, telegraph: 0.6 },
           { count: 2, health: 3, telegraph: 0.6 },
           { count: 1, health: 5, telegraph: 0.45 } ] }
```

## Rules

- On foot only. Getting in a vehicle or leaving a 40 m arena around the M counts as a loss.
- Passers-by aren't enemies. Punching a bystander does nothing for the pilot.
- Police don't respond to the fight in the pilot.

## Open questions

- Animations: can `PersonRig` play a punch pose, or do we need new keyframes? This is the largest unknown.
- Mouse buttons currently orbit the camera when dragged. A click (not a drag) can be an attack, or we can use J/K only.
- Tuning: the telegraph length and the damage numbers need a playtest.
