# Dogs: interactive companions

## Goal

Add friendly dogs as NPCs the player can meet around Ann Arbor, pet, walk, and adopt. They should feel responsive while staying safe and lightweight in the streamed city.

## Player experience

Dogs appear on sidewalks, park paths, and lawns; most have an owner, while a few are available for adoption. Labradors, Rottweilers, and pit bulls should make up more than half of the dogs in the world; vary their size, coat, and temperament alongside a smaller mix of other breeds. Nearby dogs notice the player, then glance, sniff, wag, sit, or resume exploring. They keep clear of traffic and never get hurt.

When the player is on foot and close enough, the existing contextual interaction hint offers the relevant action:

- **Pet**: play a short animation; the dog leans in, wags, or sits. Repeat visits help shy dogs warm up.
- **Fetch**: offer or throw a ball or toy; a willing dog retrieves it and returns. Playing fetch builds familiarity and helps shy dogs warm up over repeated play.
- **Walk**: attach a visible leash and have the dog follow beside or behind the player, pause at curbs, and catch up safely. Offer sit, come, and stay commands; end the walk to release the leash.
- **Adopt**: after meeting an eligible dog, make it the player's persistent companion. Let the player name it, pet it, give commands, and start or end walks at any time.

Target the nearest dog; name it in the prompt and show actions available for its state. Use the existing F/context action and its controller/touch equivalents. Interactions happen on foot; a companion waits safely nearby while the player uses another mode.

## Behavior and boundaries

Use a small state machine: **roam**, **notice**, **approach**, **pet**, **fetch**, **leashed**, **sit/stay**, and **companion waiting**. Fetch is optional; the player can invite a dog to play, and repeated successful play increases its familiarity with the player. Dogs use grounded movement, simple avoidance, and tail/head/ear animations. Keep navigation on walkable paths and open ground; avoid buildings, NPCs, and traffic. If blocked or left behind, pause and catch up safely. No combat, breeding, injury, or hunger systems.

Adoption is an in-game choice, not a real-world rescue simulation. Save the dog's name and appearance locally so it persists between sessions. Support one adopted dog per save.

## Implementation notes

Add a dedicated dog system alongside `animals.js`; reuse its near-player update and culling patterns, with interaction state separate from wildlife. Limit visible dogs, share models and materials, and simplify distant dogs. Place dogs deterministically in parks and residential areas; identify adoptable dogs in-world without map markers. Integrate with the context action flow and support keyboard, gamepad, touch, split screen, and Xbox performance limits.

## First-release checks

The player can find, pet, play fetch with, walk, command, adopt, and name a dog, then find their companion after reloading. Fetch visibly completes and repeated play helps a shy dog warm up. Labradors, Rottweilers, and pit bulls account for more than half of dogs placed in the world. Dogs respond visibly and audibly, stay on safe ground, do not block movement, and work across supported controls and performance tiers.
