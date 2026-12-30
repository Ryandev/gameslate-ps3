# Demon's Souls

From the maintainer's brief for gameslate-ps3#1 (2026-12-14): the phase and the place at least,
then soul level, souls and HP as the evidence backs, and everything not confirmed on the game's
screen shipped as not tracked.

- **DES-01** The app says whether the game is at its title (its menus and the profile list
  included) or in play (the maintainer, 2026-12-14). The in-game menu reads as play: no run has
  found what tells it apart (README, Limitations); a cutscene and a load are DES-15's.
- **DES-02** The app names where the player is: the Nexus, or which part of the Tutorial or of the
  world the HUD names (Boletarian Palace, Stonefang Tunnel, Tower of Latria, Shrine of Storms, Valley
  of Defilement), "Boletarian Palace, part 2", for each part a run has confirmed under that
  name, and an area not tracked yet for a word no run has confirmed. The part is the one the player stands in,
  also after they walk on into it (the maintainer asked for the world and its
  area, 2026-12-14; the HUD names only the world, so a part has a number, in the game's order).
- **DES-03** A value no run has confirmed on the game's screen shows as not tracked, never as 0
  or missing (the maintainer, 2026-12-14).
- **DES-04** What ships with a known gap says so in a short Caveats section of the game's README,
  a line or two each, before Limitations and pointing to it, and what no screen has shown is
  marked "(untested)" (the maintainer's decision of 2026-12-16, the core's `memory-offsets.md`;
  the design audit of 2026-12-16).
- **DES-05** A value the game holds is shown as it holds it, past what play allows too: a hacked
  save's souls, HP over its maximum or below 0, stamina past its debt, stats past 99 and the soul
  level they sum to. No range check on them blanks the state (the maintainer's decision of
  2026-12-17, `.claude/rules/fail-loud.md`, "The game's own value").
- **DES-06** The Inventory shows the rings and key items the player carries, and no other, as
  the inventory screen's tabs list them (the lead's brief of 2026-12-23: "it must never list what the player doesn't
  have"); an item carried that the pack doesn't name is left out,
  never shown as another (the brief of 2026-12-21: "equipment and inventory the player holds").
- **DES-07** The Inventory and the AI name the rings worn, as the equipment screen and the Status
  screen's "Rings" show them; a worn ring the pack can't name is shown, and named to the AI, by its id, never
  dropped
  (the brief of 2026-12-21; `.claude/rules/fail-loud.md`, "The game's own value").
- **DES-08** The Inventory shows the weapons, shields, catalysts and talismans, the ammunition, the
  armour, the consumables and the upgrade materials the player carries, by the names the
  inventory screen's tabs give them (a weapon with its upgrade path and level, "Long Sword+3"),
  and how many of each consumable, material and ammunition; a grid draws only what's carried, and
  nothing at the title; the empty hand and a bare armour slot are no item; an item the pack
  doesn't name is left out, never shown as another (the brief of 2026-12-21: "name the weapons,
  shields and catalysts, the armour and the consumables").
- **DES-09** The Inventory (In Hand, Armour Worn) and the AI name what's in the four hands, the
  ammunition readied and the armour worn, each under its slot, as the equipment screen names them: a weapon
  once, with its level. An empty hand or
  armour slot is nothing worn and has no card, and a state that doesn't say what's worn draws none either, never every
  weapon there is (the maintainer's picture of 2026-12-23). A worn item the pack can't name is shown, and named to the AI, by its id,
  never dropped (the brief of 2026-12-21; `.claude/rules/fail-loud.md`, "The game's own value").
- **DES-10** The Ref page reads like the game's manual (the maintainer, 2026-12-21: "think of [the
  Ref page] a little like the manuals that used to come with some games"): Backstory, The Story So
  Far, Characters, Controls, How to Play, Rings and Demons, in our own words from guides to the PS3 original that
  agree three ways (`gameslate-plugin overlap` and a sentence-by-sentence read against the
  sources and the game's own text before each commit; not a test), every person and demon with a Where line and a one-line summary, and no text
  drawn before its gate naming a demon or person it gates.
- **DES-11** The Story So Far tells the opening (the fog) from the start; the Nexus, and that the Tutorial ends in a death that
  leads there, only once the save has been to it, as no step of Missions says before; and each later
  part (the palace, Stonefang Tunnel, Tower of Latria, Shrine of Storms, Valley of Defilement) once
  the first demon of its world is beaten (DES-14). Where no demon beaten is read (the title, or
  the read left out), each later part waits for its Reveal: a "?" at "What's left, not what it
  is", left out at "Only what I've found".
- **DES-12** Characters names the Nexus's first residents from the start, and each person met
  later once the part they are first met in opens, or, of those with a Side Quest alone, once they are met or it is begun; Demons names each demon only once its fight has begun (DES-44);
  no entry shown names a person or demon not reached yet, at any step of a playthrough, whichever
  world the player takes on after the palace (the story parts are titled by their worlds' names,
  which the HUD and the opening name openly).
- **DES-13** Controls and How to Play are drawn from the start and name only the PS3 controls three sources
  agree on (the sticks, the face buttons, R1, R2, L1, L2, R3); the directional buttons, Start and
  Select are left out (README, Limitations).
- **DES-14** The app knows which demons the save has beaten (the lead's brief of 2026-12-22: "a
  demon beaten read"), each from the event flag the game's own scripts set at that demon's death,
  read live from the game's memory, so the Ref manual opens each part, person and demon as the
  player beats them. A flag no screen has shown with its demon (every demon past Phalanx) is
  marked "(untested)" in the README's Caveats (DES-04).
- **DES-15** The app reads, and the AI is told of, a cutscene and a world loading (from the moment the game drops the character
  until the next one is there: README, Caveats), apart from play (the lead's brief of
  2026-12-23: "telling cutscenes and loading apart from play"). A page not mapped yet is never taken
  for a load.
- **DES-16** The app knows where the player stands and which way they face, live, in the game's own
  units, for the map's arrow (the same brief: "the player's place and facing"); none while a world loads.
- **DES-17** The app shows each world's tendency, from Pure Black to Pure White, as the game's own World Tendency page has it
  (the lead's brief of 2026-12-23: "a counter or a status line per world"), wherever the player is, and a change made in a
  world only once the page has it. All five from the start, for the Inventory and the AI: the game's page names them
  all from the Tutorial on (run des28), so it gives nothing away (decided by the lead, 2026-12-23; until 0.2.12 the palace's
  alone until Phalanx was beaten). Nothing at the title. The character's own is read but
  not shown until a run has shown the game changing it.
- **DES-18** The app builds a map of each of the twenty parts on the player's PC from their own disc's files, when
  they press the cog's build; nothing of the disc is in the repo or the plugin (the lead's brief of 2026-12-23:
  "maps for all 20 blocks, built on the player's PC from their own disc through the cog"). A file missing or
  not laid out as expected is said, never drawn as an empty map.
- **DES-19** Ground over other ground is split into floors with a button each, so a walk over a hall never hides it (the
  maintainer, 2026-12-23: "can we have floors?"); the README names the parts where some still overlaps.
- **DES-20** A floor's ground is grey, lighter where it is higher; the floors below it are still drawn, darker, and
  those above lie under it (the maintainer: "keep lower floors visible, but maybe darker/softer").
- **DES-21** The Map shows the player where they stand, on the floor they stand on, facing as they face (the same brief).
- **DES-22** The Nexus's map, and its frame, hold only its hall and the galleries over it (the brief's spoiler rule).
- **DES-23** Each part's map pins what lies there to be taken, on the floor it lies on, where the disc places it
  (the lead's brief of 2026-12-23: "treasures first, as a plain "Treasure" with nothing said about what one holds").
  A treasure the game keeps off the part isn't pinned. No pin says what it holds.
- **DES-24** A treasure the player has taken is marked so, from the event flag the game sets as its remains are examined. Most of
  those flags are the world in play's alone, so the state says another world's treasures, and all of them while there is no
  character in the world, are unknown, never "not taken".

- **DES-25** The maps pin the worlds' archstones: the one the player arrives at, where the disc places one, and the one a beaten demon leaves, which is not on
  the map, nor told to the AI, until that demon is beaten (the lead's brief of 2026-12-23: "so no pin gives away a boss").
- **DES-26** The Inventory shows each value once: the soul level and the souls head the page, and Character has HP, MP
  and stamina (the lead's brief of 2026-12-23: "once is enough"). The eight stats show their numbers whenever a save is loaded.
- **DES-27** The Map shows the people of the world where they stand, live: merchants, the Maiden in Black, those freed (the
  lead's brief of 2026-12-23: "shown only once met or reached, gone when dead if the game records it"). Met is come near, once,
  since the save was loaded; nobody not met is named, on the Map or to the AI, nor shown as an enemy. (The Ref page's people follow DES-12.)
- **DES-28** The Map shows the living enemies near the player where they stand, live, apart from the pins and with a switch of their
  own, under one plain word but for a boss whose fight has begun (DES-45) (the same brief: "their own category that can be switched off, never crowding out the treasure pins"). One struck down is gone from it,
  a demon beaten too. While a world loads, neither people nor enemies are said to be there or not.
- **DES-29** Every map hands the app its ground with its heights, so the ground is shaded relative to the player (the core's MAP-65 to
  MAP-92): their height a mid grey, higher lighter, lower darker. A level's heights hold its own ground and that of the levels below; the
  ground above stays out of them and is an outline, seen only where no ground is drawn under it, so it never covers the player. A device
  that can't shade shows DES-20's drawing, with a thin quiet rim round it. (the maintainer, 2026-12-23, of the same on Sonic Adventure's maps: "massively cleaner")
- **DES-30** Ref shows a picture of each demon beside its name, a still of the demon's own model in a natural pose, all about one
  size (the maintainer, 2026-12-24: no graphics for "the characters, enemies"; the lead's brief: "one row per entry with a picture beside it"). It shows only once
  the entry names the demon, so once its fight has begun (DES-44). The two demons Ref doesn't name have none.
- **DES-31** Ref's people have a picture, cut from the loading screen that introduces them, seen only where the entry is
  named; the README names those the game has no such picture of. On the Map, the dot of a person met wears their face where a loading screen shows it.
- **DES-32** The maps pin the ways through each part, where the disc places them, on the floor each is on: doors, gates and drawbridges, fog gates, levers and handles,
  lifts and ladders, in four groups the player can switch off apart (the lead's brief, 2026-12-24: "Doors, fog gates, lifts, ladders and levers as pins"). A ladder between two levels has a pin at each end that says
  which way it goes; one within a level, one pin. What springs on the player (a door in an ambush, a trapdoor) has none.
- **DES-33** A way the player has opened, passed or pulled is marked so exactly when the game has it open, from the event flag the disc's own scripts go by. Another world's, and all of them while
  a world loads and at the title, are unknown, never open or shut, but for one a demon's death opens: the game keeps that for every world. One the game hasn't put there yet has no pin. One the game keeps no lasting flag for, or none is proved, says nothing of its state
  (the same brief: "A wrong "opened" is worse than none").
- **DES-34** A way's label says what the player sees there and never what is behind it: a demon's fog gate reads as every other (the same brief: "must not name what is behind it before the player has reached it").
- **DES-35** Where the ground near the player's height ends, the shaded map has a light line (the core's MAP-69), and none where ground goes on or at the ends of the ground above
  the level (the same brief: "Walls or edges on the Outline, if the collision or walking data gives them cleanly"; kept on before and after pictures at phone size).
- **DES-36** What the ground ends at reads from its lines, on the shaded map and the flat one, by shape and not by colour alone: a wall is a double line, a drop of five metres or more has ticks out over
  it, and an edge that can't be told stays a plain line. A part whose collision file is missing or can't be read still has its map, with plain lines (the lead's brief, 2026-12-24: "nobody can tell a wall from a
  deadly drop", "a wrong answer is worse than none: an edge you can't tell stays the plain light line").
- **DES-37** A wall that isn't there is drawn as the wall the player sees, and nothing on the map says otherwise (the same brief: "an illusory wall or a shut secret way reads as the wall the player sees").
- **DES-38** The level bar (DES-48) says how many more souls the next level needs than the player holds, and the Inventory, with HP, what that level costs in full, as the
  game's own level-up screen asks; the AI is told both (the maintainer, 2026-12-24, asked of every game "how far off the next level is"). With either unread, nothing says how far off it is. Once every stat is at its most there is no next level, and no cost.
- **DES-39** Each living enemy the Map shows has the health it has left and its full health, as the game holds them (the maintainer, 2026-12-24, asked of every game "health bars on enemies and bosses"). A boss, one the disc's own
  scripts give the long bar at the foot of the screen, is marked as one while it is hurt: one waiting behind its fog, at its scene or after a death, isn't, or the app would put its bar up early. The Fool's Idol
  and its copies have neither health nor mark: a bar under the one the player has hurt would say which is real.
- **DES-40** Ref lists each kind of enemy and demon the disc's map files place, the demons first, with its health, its souls and what does nothing to it (poison, plague, bleeding), read
  from the player's own disc when they build it, a demon with the picture its Ref page has. Where a kind has several, a range is shown, its black phantoms left out. Health is a first game's
  with the world tendency neutral, and the list says so. The palace's last demon and the Nexus's are not in it, as in Ref (DES-10). (The maintainer, 2026-12-24, asked for an enemy list
  that can be filtered by bosses and area: DES-47.)
- **DES-41** Each says where it is met, a line a world with its parts, as the disc's map files have it, checked against them.
- **DES-42** An enemy is named once the player has come near one or hurt one since the save was loaded, or has beaten the demon of a part it lives in; a demon Ref tells of once its fight has begun,
  as there (DES-44). The Vanguard, which Ref leaves out and the opening puts in the player's way, is named as an enemy is. Until then it is only counted.
- **DES-43** Each of the fifteen demons has a line on how to beat it, in our own words, held by three sources, that names no enemy, person or place.
- **DES-44** From the start of its fight a demon is named, with how to beat it, in Ref's Demons and in the list of enemies alike, and stays so after a death (the lead's brief of 2026-12-24, on the maintainer's
  "more detail on the enemies, how to beat": by then the game has shown the demon, or let the player in to it). The app goes by the event flags the disc's own scripts set at the opening scene, at the long health bar, or at the fog. For the
  demons whose flag the game keeps it also holds after a restart; the README names them, and the ones where it doesn't. Beaten stays its own mark.
- **DES-45** On the Map and to the AI a boss is called by its name from the start of its fight, as the game's own bar calls it, and "Enemy" before; the Vanguard once met; the two demons Ref leaves out, never. The Fool's Idol
  stays "Enemy" like its copies, and none is marked a boss: finding the real one is the fight.
- **DES-46** The app knows which parts of the worlds the player has reached: the first part of a world from the flag the game keeps of having been there, a later one once the demon of the part before it is beaten,
  and the Tutorial's later parts while there or once any world has been reached. The list of enemies offers
  its areas by it (DES-47; gameslate#458).
- **DES-47** The list of enemies has chips to narrow it: the bosses, and the part an enemy is met in, opening on the part the player is in. A part not yet reached (DES-46) isn't offered below the "Everything" spoiler setting, and an enemy
  not yet met stays unnamed under any chip (gameslate#458).
- **DES-48** The Map, and the Inventory beside HP, have the app's level bar: the souls still to find for the next soul level ("209 to level 13"), "Ready for level 13" once the player holds enough, and the
  top level once every stat is at its most (gameslate#471; until then the app read a level ready to buy as the top one, and the bar was left out). The bar takes the place of the Inventory's "Souls to next level" count, which said the same number twice.
  Before Phalanx is beaten the Maiden in Black sells no level, so with enough held the bar is gone until then rather than say one is ready.
- **DES-50** Each part's map can be seen as the game draws it: every level painted from straight above from the level's own models, textures and light on the player's disc, in the outline's own frame,
  so every pin and the arrow stay where they are (the maintainer, 2026-12-25, of the trial pictures: finish them for every part). The outline and its shading stay, and the app's map view picks between them. Each picture is
  an asset of its own, after every outline, and a disc without the models still gets its outlines, the cog saying so; one that lacks some of them is told which. Nothing of a picture is in the repo or the plugin.
- **DES-51** What stands more than two metres over the ground right there is cut away (a roof, an arch, the floor above), so what the player walks on is seen.
- **DES-52** A picture shows no place its outline doesn't: only the outline's ground and a metre past its edge, dark, the foot of a wall; no level above; a wall that isn't there is a gap like any
  wall's (DES-37); and ground the disc has no model of is a dark tint, never a hole (the lead's brief, 2026-12-25: "a picture shows no place the outline doesn't").
- **DES-53** A picture reads on a phone: a part's ground is raised to one lightness on the whole, most where the game leaves it darkest, the levels below are darker, the foot of a fall has a shadow, and no line
  is painted in (the same brief: "Light enough to read on a phone; no lines painted in").
- **DES-54** Lines drawn over the picture (the app's Hybrid) tell the floor shown from the others: another floor's edges are the ordinary line's ink at a low stroke opacity, which Hybrid keeps, not a
  dimmer colour, which it replaces; the floor shown has its edge at full strength. The Outline looks as it did (the lead, 2026-12-25: other floors came out in Hybrid as clear white lines).
- **DES-55** The app knows how far the story and the people's errands have got, whichever world the player is in, from the event flags the disc's own scripts set, and goes on knowing it through a load; at the title it knows nothing
  (the lead's brief, 2026-12-27: "a tick for each step from something the save or memory holds").
- **DES-56** Missions has the way through the game, a chapter an archstone, and says the next step: each is ticked by a demon beaten or a way opened, in whatever order the player did them. A step whose own mark is missing is ticked by
  whatever can only come after it, so none waits for ever; none goes by a thing carried, which can be lost.
- **DES-57** Past the palace's first demon the order is the player's: every step before which another archstone would do says so, and the first of them says which world we suggest to begin with and why (a suggestion: nothing on the disc or in a source calls one the easiest) (the same brief: "nothing may say
  'next' as if it were the only way"). From then on every world's chapter is listed, with the step the player is at in it to read, whichever Next leads to.
- **DES-58** Each step's first sentence says where its way starts, and it has a place on the Map, marked while it is next. No title or text names a demon, or anyone but the Nexus's Monumental and Maiden in Black, whose pictures their steps show;
  the end's chapter keeps its title and its step back until all five worlds are done, below the "Everything" spoiler setting.
- **DES-59** Side Quests has the people to help, only where the game keeps their state: what each needs, gives and is waiting for, done or failed as that state says. A row, and its person's name, opens once the player has come near
  them or their errand is begun; Freke's and Urbain's also once their world's first demon is beaten, in Ref alike. A key held never opens a row by itself, and somebody helped stays so once dead, as far as the scripts keep it or the app saw it while the save was played.
- **DES-60** Someone to help has a pin where the disc places them, named no sooner than their row, and none once they are free, gone or dead; one who waits in several places has one at a time.
- **DES-61** What is pinned where the walkable floor stops short of it has its ground drawn, in the outline and the picture alike, wherever the disc has solid ground there: the way on foot from the spot to that floor, a few metres wide, or the
  spot's own when there is no way. It moves no level, leads through no wall that isn't there (DES-37), and makes up nothing where the disc has none (the lead's brief, 2026-12-27: "treasure seen floating over nothing reads as a mistake").
- **DES-62** The chat is told how far the save has got: which archstones are open, the demons beaten, the people helped, lost and still to help, the step each open world is at, the next step and the way to it. The app drops a line that names something not
  seen before it is sent: none of these does, but for a sentence of the way that says to bring an item not held yet, which is a line of its own; it says so while the end isn't open; it says nothing of the story at the title, and all of it fits what the app sends (the lead's brief, 2026-12-27: "the chat's questions and facts: where the
  player is, what is beaten, what is open").
- **DES-63** The chat offers questions by the save: which world first once the archstones open, how to beat the demon of this part once its fight has begun and until it is won, which stat to raise once levels are sold, what to finish once every
  world is done. None names a demon or a person, and each asks for an answer that names none not met.
- **DES-64** Ref is laid out as the other games' manuals are (core #540), a page each: Story, Characters, Controls, On screen, How to play, Rings, Enemies, Demons. A ring is listed once it is carried, with what it does; somebody to help once they are met or their
  errand is begun; a demon's page says how to beat it, as the list of enemies does, and the soul it leaves. No page's name gives a count of what is still to find, and nobody's fate is told
  (the lead's brief, 2026-12-27: "The manual ('Ref'): Castlevania's layout and sub-tabs").
- **DES-65** Ref's On screen page shows the game's own display, built from the disc's menu pictures with each piece where the disc's layout file puts it, and says what each bar, eye and slot tells. It names no demon, and nothing
  of the picture is committed.
- **DES-66** The Nexus's map pins the archstone to each world where the disc places it, named for the world the disc's script sends the player to from it: the palace's from the start, each other once they are open or its world was been to, a "?"
  before. While the next step is in a world, or is to go there, that world's stone is marked, and no other; each world's first step is to go to it, and its "Show on map" is the stone. The hall's level shows all five, the one up the stairs too (a judge's finding, 2026-12-27: "The Nexus map
  marks no way to Next and no archstone"). How a demon's fight turns is told on that demon's page, not by the step that leads to it.
- **DES-67** In the Tower of Latria's part 1, Next sends the player up the tower to whoever brings the demon back before it sends them to the church, and marks the tower's top on the Map, not the church's fog, until they are dead by the disc's own
  script. The mark there is on the Map only while it is next, and names nobody (the walkthroughs' audit, 2026-12-27: Next marked the fog of a fight that can't be won yet).
- **DES-68** The pictures and the list of enemies ask for their files by kind (every `.chrbnd` in each folder of `chr`, every `.tpf` in `menu`, every `.param` in `param/gameparam`), in place of thirty names,
  and the plugin's code opens only those they are made from; GameSlate itself checks each file for changes. (the maintainer, 2026-12-29, on the permissions page: "maybe it would also be easier if the plugin just asked for all .wad files instead of doom.wad explicitly";
  the disc's `chr` holds 134 folders, under the core's 256)
- **DES-69** In part 2 of the Tower of Latria, Next sends the player to the top of each small tower before the middle one, whose stairs a great heart blocks until both its chains are gone. Each step ticks by the flag the disc's own script sets as the four
  chanting there die, whichever goes first, and its mark is on the Map only while it is next (the steps' sweep, 2026-12-30: Next marked the fog of a fight that can't be reached yet).
