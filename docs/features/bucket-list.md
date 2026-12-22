# The bucket list

The students' features came as separate mods: each had its own menu entry, its own card and its own idea of a reward, and most paid nothing. The bucket list is what makes them one game. It is one list of everything there is to do, one wallet, one rank, and one card that says what is on now.

## How it works

- A feature says when something is done in it with one call, `report('streetrace', { time })` (`Web/js/game-events.js`). It needs to know nothing else.
- `Web/js/bucket-list.js` has the list and the rules: what each thing pays the first time and after, the years, the tarot luck, and what to suggest next. It has no page or three.js in it, so Node tests it (`tests/bucket-list.test.mjs`).
- `Web/js/things-to-do.js` knows where each thing is, what starts it, and what is under way. `Web/js/one-thing.js` ends the last session when a new one starts.
- `Web/js/game-panel.js` draws the panel (To do, Bag, Garage, Style), the card at the left and the stamp at the top. `Web/js/map-things.js` draws the pins on the full map.
- `Web/js/fire-call.js` sends the fire truck to burning cars.
- Every save is under a name `Web/js/saves.js` knows, so New game clears all of it.

To add a feature: add an entry to `THINGS`, report its id when it is done, and give it a place and a start in `things-to-do.js`.

## The years

Freshman, then Sophomore at 5 things done (everything pays 10% more), Junior at 12 (20%), Senior at 22 (35%), Graduate at 34 (50%), and Legend with all of them (double).

A new player is led through five first: the Diag, a tarot reading, the lost backpack, something maize and blue to wear, and a street race. The welcome card and that lead-in replace the first-visit guide to the toolbar (`QINGPENGLAM`): most of the buttons it pointed at are in the one panel now.

## What is on it, and who made it

### Explore

| Thing | How | By |
| --- | --- | --- |
| Find the Diag | Pick up the postcard by the guide, on foot | `siddikumich` |
| Have your cards read | Sit with one of the three witches: her card brings luck | `torallify` |
| Walk the campus tour | Eight stops on foot, with the story behind each | `JhongLi91` |
| Solve the Clue Hunt | Three landmarks, with a clue to work out at each | `QINGPENGLAM` |
| Finish an Item Hunt | Five crystals somewhere in town, against the clock | `Blanku-cloud` |
| Mural Detective | Find the murals and answer their questions | `andrewle10` |
| Match the Graffiti Alley postcard | Stand where the photo was taken and take it again | `QINGPENGLAM` |
| Break the Curse of the Block M | Step on the M, if you dare, then solve three riddles | `ShuangmingYou` |
| Echo the Carillon | Burton Tower plays a tune: play it back | `hashirm1` |
| Ride the Boober | Hail the downtown pedal cab from the curb and pick a stop | `manishikab` |
| Hear out three strangers | People on the street have things to say: stand by them | `yangtom0516` |
| Bury an acorn | Be a Diag squirrel and put one away for winter | `Shiwenree` |
| Ride a thermal as a bald eagle | Circle in a teal ring on the map until it lifts you | `aaljoudi` |
| Get taken by the UFO | Stand still outside at night, or press the period key | `ayanumich` |
| Wear maize and blue | Buy a shirt or a hat, or get gear at the M Den | `MollyRich1`, `aaljoudi` |
| Adopt a pet | A dog, a cat or a ferret: each has its own way to help | `pereddysruthi21` |
| Try on some powers | Play as the angel, the devil or the frog | `XuiZhen` |

### Races

| Thing | How | By |
| --- | --- | --- |
| Finish a street race | Through live traffic to a landmark, or to your map pin | `vivek-nayyar` |
| Finish the Kerrytown Night Run | Five rivals and 2.1 km, from the Market to the rails | `snkris1` |
| Lap the Circuit de Monaco | The real lap, laid out past the countryside | `vivek-nayyar` |
| Win the North Campus race | Pierpont Commons to the Union, ahead of the clock | `aroraarnav` |

### Work

| Thing | How | By |
| --- | --- | --- |
| Return the lost backpack | A student on the Diag left it by Burton Tower | `wenqiw777` |
| Get coffee at Comet Coffee | Order at the door in Nickels Arcade and wait for it | `aroraarnav` |
| Deliver an A2 Eats order | Take an order on your phone, pick it up and drop it off | `xuz24` |
| Drive for A2 Rides | Take a rider where they are going, and keep them happy | `DrewDame` |
| Work a full shift | Walk up to any shop front and press E to apply | `vypexe` |
| Run three errands | Maize beacons around town, each somebody asking a favor | `henrz05`, `khanaw001` |
| Answer a fire call | Take the fire truck to a burning car and put it out | `mbrizzio`, `VamanR06` |

### Games

| Thing | How | By |
| --- | --- | --- |
| Win a bout at Fight Night | The ring at midfield in the Big House, at night | `Kayshiab` |
| Chase off five night creatures | Raccoons, coyotes and a bear against your paintball marker | `partypancake8` |
| Clear a wave at the Diag Shrine | Seven waves of guardians, a bat and a sword | `shmarvin` |
| Break up a fight on the Diag | Punch and parry until they think better of it | `aroraarnav` |
| Paint ten people | Tab draws your marker. The police do not find it funny | `sammy-koch` |
| Open a chest in Build Mode | Chests stand by benches all over town | `aplong` |
| Make three shots in a row | Any basketball court in town: F on the court | `wenbinbuilds` |
| Hit a home run | Home plate at Ray Fisher Stadium | `glenngriggs` |
| Kick a field goal at the Big House | From outside the north wall, or the kick spot | `glenngriggs` |
| Win at pickup cricket | Two overs and three wickets at Fuller Park | `glenngriggs` |
| Play a hole of golf | Any tee on the four courses in town | `glauer1859` |
| Land a fish from the Huron | The blue fish signs on the map | the original game |
| Land on the Parachute Darts target | A jump over Pioneer High: steer for the middle | `QINGPENGLAM` |
| Win at rock, paper, scissors | Stand right by somebody on the street and ask | `jingminm` |
| Earn a Campus Skill | Train at the IMSB, East Hall or Rick’s | `esaba12` |
| Visit the three tailgates | Pioneer, the golf course and Burns Park on Game Day | `AnirudhA776` |

### Trouble

| Thing | How | By |
| --- | --- | --- |
| Get away with a bank job | Hold E at the safe, then lose the police | `halhoff` |
| Outrun the police jets | Four stars in the helicopter brings them: stay clear for a minute | `NikhilRN18` |
| Total a car | Hit something hard enough and stand well back | `VamanR06` |

Also in the city, with nothing to tick off: American crows that come home at dusk (`jrrg-student`), characters you can shape (`glauer1859`), the idea of a store (`aadihuria`), sound captions and satellite maps (`aaljoudi`) and an arrow to the next checkpoint (`forestq24`).
