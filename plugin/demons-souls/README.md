# Demon's Souls

<!-- gameslate:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Demon's Souls](README.md) | `BLES00932.01.00` (shared saves) | 2D surfaces · multi-floor | pan/zoom, 2D rotate | player (heading+room), enemies (dots), NPCs (tokens) | exits, items, objectives, POIs, auto-hide, notes | items (partial)+gear+game icons; missions (main+side) | ref (8), chips |

**3 stars: 61%**

Map 14 of 28, Items 4 of 9, Missions 3 of 8, Manual 7 of 14, Chat 2 of 3

Not in this game: 3D tilt (The maps are flat pictures from above, with a level for each floor); Floor names as in the game (The game gives its floors no names); Whole map (The game's worlds are apart, with no map that joins them); Rivals and other players (The game's online play, with other players in your world, has closed)

<!-- gameslate:game-support:end -->

## Builds & Asset Extraction

The European disc, `BLES00932.01.00` (`TITLE_ID.APP_VER` from its `PARAM.SFO`), run in RPCS3
with no update installed (the core refuses a game with one: RPCS3 would run the update's
executable). Its pin:
the `EBOOT.BIN`'s sha1 `f30a2b1ccfb22d5762e83c3cc62ea1333951db46`, from `gameslate drive sha1` on the gaming PC, 2026-12-14. Other regions (the US `BLUS30443`, the
Japanese and Asian discs) and later versions are refused.

Decomp search (2026-12-14): no decompilation of Demon's Souls on GitHub (searched "Demon's
Souls decomp", "demonssouls decompilation", BLES00932, BLUS30443); the nearest projects are
JonathanDC64/Soulbrandt, a native port built on the game's executables, and save editors. The
addresses are leads from them, each confirmed on the game's own screen (Verification):

- The player's game data, `[[0x01B4F21C] + 8]`: Soulbrandt's European region table
  (`port/regions/BLES00932.inc`, `kPgdRoot`); its fields lie in the save file's order, 0x44
  earlier (jij3x/DemonSave-PS3's `layout.rs`, MIT).
- The area loaded, 0x3AD0 into the event-flag manager reached from the word at 0x019AD72C:
  Soulbrandt's `des_seamless_game.cpp`. Its top byte is the world and the next the world's block,
  as the save file keeps them (DemonSave-PS3's `layout.rs`). Only the words a run read while the
  HUD named the place name one (Verification). The area runs moved a save with that layout and
  DemonSave-PS3's `warps.json` (its positions from Wulf2k/DeS-SaveEdit, no licence): read on the PC
  only, never committed.
- The part of a world the player stands in, 0x2A8 into the object reached from the word at 0x019AD9EC (the same file's
  `kSmArea`), an area word too: it changes as the player walks from one part into the next, where the area
  loaded stays (des13, des14). While it's unset, or of another world (a load), the part last read stands, or the area loaded.
- What the player carries, in the same game data: the equipment's item ids in the save's order
  0xE4 earlier (`layout.rs`'s `EQUIP`, the two rings at +0x1D4 and +0x1D8), and the inventory as
  an object of its own (its count at +0x1FC, its room at +0x200, a pointer to its records at
  +0x204), whose 32-byte records keep the save's `INV` layout (a category word, the item's id,
  how many). Found by scanning run ds23's snapshots for the Apollo save's worn ids and its first
  records (Verification). The same order puts the four hands at +0x1A8 to +0x1B4 (left 1, right
  1, left 2, right 2), the arrows and bolts at +0x1B8 and +0x1BC and the armour at +0x1C0 to
  +0x1CC (helmet, chest, gauntlets, leggings). The ids and names are DemonSave-PS3's
  `data/rings.json`, `goods.json`, `weapons.json` and `armors.json` (it credits Wulf2k/DeS-SaveEdit
  and the Demon's Souls wiki): ids and names only, of which the runs' screens showed only the
  Verification names (Caveats). In the table, a weapon's id is its base's times 100, its upgrade
  path's slot times 10 and its level (20203: Long Sword+3, as ds23 showed; 20211: Quality Long
  Sword+1, the table's), and which path takes
  which slot differs per weapon, so the names are the table's, never built from the id
  (`gear.ts` says what it leaves out). An empty hand holds the Bare Fists' id (100300) and an
  empty armour slot a bare head's, chest's, hands' or legs' (101700, 201700, 301500, 401500), as
  each slot read once unequipped (ds30 to ds33).
- The demons beaten: the event flags at the start of the same manager, flag n at bit (n & 7) of
  byte (n >> 3), 0x850 bytes (Soulbrandt's `des_seamless_game.cpp`, `kFlagBytes`). Which flag
  each demon's death sets is the game's own: each block's area script on the disc sets its
  demon's flag in the handler that clears the block, and the shared script's count of demons
  beaten reads the same sixteen (read on the gaming PC, 2026-12-22; the flag numbers only, in
  `addresses.ts`, no script text). The manual names fifteen of them, so those are read.
- A demon's fight begun: event flags in the same manager, by the numbers the parts' scripts set (`fights.ts`; `scripts.test.ts` checks them with `DES_SCRIPTS` set). Numbers 0 to 3,199 are the world in play's own; every world's are
  in banks of 0x190 bytes, one a world, straight after the flags at 0x850 (Soulbrandt's `des_seamless_game.cpp`, `kBank1`; dslv03, dslv04). At the opening scene: Tower Knight, Penetrator, Flamelurker, Fool's Idol, Old Monk, Old Hero, Storm King,
  Leechmonger, Maiden Astraea. With the long health bar: Armor Spider, Dirty Colossus, Adjudicator. At the fog: Phalanx, Maneater, Dragon God.
- The worlds been to: flags 8,084 to 8,088, one a world, which every part's script of that world sets as it loads (`reach.ts`; ccds1 went to Stonefang Tunnel and has its flag and the palace's, ccds2 in the Tutorial none).
- The treasures taken: event flags in the same manager, each numbered as the thing the treasure lies on is in the part's `.msb`
  (10,240 up in each world; the Tutorial's from 14,000).
- The archstones: the objects `o0301` (where the player arrives) and `o0300` (where a demon fell, numbered 1975 up by part) in the part's `.msb`. Each part's script
  draws the second once its demon's flag is set and hides it before (`scripts.test.ts`, with `DES_SCRIPTS` set).
- The ways through: event flags in the same manager, 0 to 1,727 in each world (the Tutorial's two among the treasures'). The numbers are the
  disc's own scripts': on a load, each part's script stands a door open, or takes a fog gate away, by its flag, and play sets that flag as the
  player opens it. A demon's fog goes by the demon's flag. The doors, fog, levers and some lifts are the part's `.msb` objects by number, the ladders' ends and the
  other lifts its regions (`ways.ts`, numbers only; `scripts.test.ts` runs the scripts' loads on every flag with `DES_SCRIPTS` set, and `tools/assets.test.ts`
  finds each on the disc with `DES_MAP` set).
- Where the player stands: `[[[[0x01B3D960] + 0x1BC] + 0x20] + 0x10]`, the turn about the vertical in
  radians at +4 and x, y (up) and z at +0x10 (Soulbrandt's `kChrMan` in its European table, and its
  notes on the character's movement).
- The people and enemies: the manager at `[0x01B3D960]` lists the world's characters, every part's in the order of their `.msb`
  files, the player left out: the list's address at +0x0C, its length at +0x14 (Soulbrandt's `des_dev.cpp`). In a character: +0x08 is 2
  while it's in play, +0x20 its movement (then as the player's), +0x54 the part whose file places it (from 0), +0x5C its row in the disc's `npcparam.param` (0 for one made as a player is), +0x6C its side (6 attacks the player, 8 is a friend, 9 one made
  angry, by the scripts' word: no run has turned one), +0x320 its entity id in the `.msb`, +0x3C4 its health now and +0x3C8 at most. Only the list, the movement and the health now
  are Soulbrandt's leads; the rest was found by laying the list beside the map files (Verification, desb01 to desb06). Which id is who
  (`people.ts`) is the map files' own, and the names of the rows they point at in `npcparam.param`; `characters.test.ts` checks the
  ids, not the names, with `DES_MAP` set.
- Which enemies are bosses: the characters the disc's scripts give the long bar at the foot of the screen (`SetBossGauge`), by their entity
  ids (`bosses.ts`, numbers only; `scripts.test.ts` checks them with `DES_SCRIPTS` set, `characters.test.ts` against the map files with `DES_MAP` set).
- What the next soul level costs: the game's own sum, not a table (`level-cost.ts`). The routine at 0x00227608 (a lead of Soulbrandt's,
  in its European table) was read in run dslv01's snapshot: it takes the eight stats' sum after the raise, and its four numbers are row 200 of the disc's `calccorrectgraph.param`.
- A cutscene: the four slots at +0x28, +0x40, +0x58 and +0x70 into `[0x01B3A50C]` (Soulbrandt's
  `kRemoMan`, European table).
- Tendency (the character's is Untracked): the object at `[[0x01B4F21C] + 0x24]` (Soulbrandt's `des_respec.cpp`, `kQwc`). The
  same file names the game's own table (`qwcjudge.param`) and the bands its levels take from it, checked
  on the player's disc on 2026-12-23.

Soulbrandt is MIT (its own code only) and DemonSave-PS3 MIT: addresses, a save layout and
DemonSave-PS3's item ids with their names are used (`items.ts`, `gear.ts`, named in
`THIRD_PARTY_NOTICES.md`); no code is ported.

**The maps** come from the player's own disc, an unpacked game folder (`PS3_GAME/USRDIR/map`), by the cog's
build: for each part the walkable floor the game's own characters find their way by (`<part>/<part>.nvmbnd`,
a mesh a piece), the file that places the pieces, and the treasures (`mapstudio/<part>.msb`), and what the game bumps the
player into (`<part>/<part>.hkxfilebnd`), which tells a wall from a drop. `tools/files.ts` is
our own reader of the first three layouts (BND3, NVM, MSB); the layout facts are from SoulsFormats' and
soulstruct's descriptions of them (both GPL-3.0: facts only, no code), checked on all twenty
parts. `tools/havok.ts` is our own reader of the fourth's meshes (Havok 5.5): where a mesh keeps its corners and triangles was worked out from the
disc's own files, which name their classes, and what each is solid to is from soulstruct's table (facts only). A part whose collision file is missing or can't be read still gets its map,
its edges all plain lines; the cog's list says so for a file that is missing or isn't one.
The build of all twenty takes 24 to 30 seconds on the dev machine (`gameslate extract-assets`, several parts at once, 2026-12-24), 10 to 14 of them without the collision, and
18 MB, 2 of them the lines'.

**The painted maps** are made in the same build, after every outline, from the same folder's level models (`<part>/*.flver`) and its world's textures (`<world>/*.tpf`), each as unpacked on the
disc. `tools/pieces.ts` and `tools/level-textures.ts` read the two layouts (FLVER, TPF: facts as for the demons' pictures below, no code); `tools/painted.ts` draws.
Outlines and pictures of all twenty take three to five minutes on two builders on a busy dev machine (2026-12-25, `gameslate extract-assets`; under a minute of it the outlines'), 1.3 GB of memory at most, and the 64 pictures 5 MB. A folder without
the models or the textures still gets its outlines, and the cog's list says so.

**Ref's pictures and its list of enemies** come from the same disc's `chr`, `menu` and `param` folders, each with a build of its own in the cog (Limitations):

- **The demons** (`chr/<model>/<model>.chrbnd`): a still of each one's own model, in the textures of its own archive, stood in a natural pose
  where it is modelled with its arms out, turned and cut to show who it is. `tools/flver.ts` and `tools/textures.ts` are our own readers of the two
  layouts (FLVER, TPF), from the same two projects' descriptions as the maps' (facts only, no code); `tools/still.ts` draws.
  Which model is whose is the disc's word: the one each part's map file places under a demon's number, named in the game's character table (`ref-pictures.ts`).
- **The people** (`menu/<nn>.tpf`): cut from the loading screens that introduce them by name. The two smiths share a screen, whose caption names both:
  Boldwin is the white-bearded one, as the model the Nexus places is.
- **The list of enemies** isn't a picture but comes with them: from two of the `param` folder's tables, `gameparam/npcparam.param` (each kind's health, souls and resistances) and
  `gameparam/speffectparam.param` (what the level of the part it's in makes of its health). The layouts are the disc's own, in its `paramdef` files. `enemies.ts` has the row numbers of each
  kind and the parts that place them, numbers only, held to the disc's map files by `enemies.test.ts` with `DES_MAP` and `DES_PARAM` set.
- They took 29 seconds (the demons) and 8 (the people) on the dev machine through `gameslate extract-assets` (2026-12-24): in the
  sandbox, 2 to 9 seconds a demon, 2 for Ref's people and 1 for the Map's faces.

## Map

A map for each of the twenty parts of the Nexus, the Tutorial and the five worlds, drawn from above, north as the
game's own axes have it (z up the page), the player's arrow on it where they stand and as they face. The HUD
names only the world, so a part has a number, in the game's order: "Boletarian Palace, part 2".

- **Floors** (`tools/floors.ts`): the ground is cut into levels at the heights where that lifts most ground off other ground, six at
  most. The app picks the
  level the player's height is in; the buttons show the others. A ramp or stair changes level part of the way up.
- **Drawing** (`tools/maps.ts`): a level's ground is grey, lighter where it is higher; the levels below are
  drawn under it, darker the further down; the ground above lies under both, in one light grey, so it never
  hides where the player walks. The level's own edges are bright, the others' quiet.
- **Shaded by height:** the app shades the ground by its height relative to the player: theirs is always the same mid grey, higher ground is
  lighter and lower ground darker, and the map shifts as they climb. The levels below show as part of it; the ground
  above a level is only a thin outline, seen where no ground is drawn under it. Where ground lies over ground on one level, the one nearest the player's height shows. The build
  hands over the walkable floor's own triangles, and their open sides (`heightsOf` in `tools/maps.ts`); the grey stops changing 30 metres away. A device that can't shade
  shows the drawing above instead. Maps built before this must be rebuilt from the cog.
- **Other floors' lines** are the ordinary line's ink at a low `stroke-opacity`, so they stay faint in the app's Hybrid view too. That needs sdk 0.48.0: an older
  one would draw them as bright as the floor shown.
- **Painted:** each level also has a picture in the game's own textures and light, seen from straight above in the same frame, for the app's Render view. What stands two metres over the ground right there is cut away, so a roof
  goes and a bridge stays. The levels below show darker, with a shadow at the foot of a fall; the ground is lighter than in the game, most where the game is darkest. Past the ground's edge there is a dark
  metre, the foot of the wall, and then nothing. Doors, crates, lifts, statues and other objects aren't in it: they are kept in another folder. A stair, a bridge or a lift that is an object is a
  dark slate patch, and so is the sea: a tenth of a level at worst (the foot of the stairs in Boletarian Palace's part 4), and the rope bridges of the Valley of Defilement's part 1. A wall that isn't there is a dark gap, as any wall is.
  The Map opens on it, as it does for any game with pictures; Outline and Hybrid are a tap away. All twenty parts' maps and pictures took just over two minutes to build on a laptop (2026-12-27) and are
  about 5 MB of the 23 MB the whole build comes to.
- **Edges:** where the ground near the player's height ends is a light line, and it moves with them as they climb: it tells the walk they are on from the
  others. A device that can't shade has every edge of the level so. What the ground ends at is drawn (`tools/collision.ts`, `linesOf` in `tools/maps.ts`):
  - **a wall** is a double line, as on a floor plan;
  - **a drop** has ticks pointing out over it, as a map draws a cliff: a fall of five metres or more, with nothing in the way. Five metres is our choice, not the game's
    number: how far a fall kills wasn't found for this game;
  - **a plain line** is one the map can't tell, or that is neither: a ledge lower than that, a way on over ground the game's characters don't use, an edge on a bridge or a platform that is an
    object, one at the end of the part's own files, or a drop under a metre wide. Caveats says how many there are.
- **It shows the walkable floor:** a table, a pillar or a wall is a gap in it, and the floor ends about half a
  metre short of a wall.
- **Ground under what is pinned (DES-61):** the walkable floor leaves out ledges and corners a player can stand on. Where a treasure, a lever or a person lies past it, the solid ground on the way there, from the part's collision file, is
  drawn too (`tools/spot-ground.ts`). Fifteen treasures and people still stand on something that is an object or none of the ground.
- **A wall that isn't there** (three, all in the Shrine of Storms) is drawn as the wall the player sees, with no pin and no word of it. It stays a wall on the map once it is broken. The floor
  behind it is drawn, as every other's is.
- **Treasures:** a pin on each thing the disc places to be taken, on the level it lies on, labelled "Treasure" and no more: what
  one holds isn't said. One the player has taken is marked "Collected", read live, in the world the player is in.
- **Archstones:** a pin on the one the player arrives at, in the first parts of Boletarian Palace, the Shrine of Storms, the
  Valley of Defilement and Stonefang Tunnel (the disc places none in the Tower of Latria's), and one where a demon fell, on the map only once that demon is beaten.
  The Tutorial's and the one in Boletarian Palace's last part have none.
- **The Nexus's archstones (DES-66):** a pin on each of the five that lead to a world, where the disc places it, "Archstone to Stonefang Tunnel" and so on. The disc's script says which leads where: it stands the player at the stone's
  object as it sends them to that world. The palace's is named from the start, the other four once they are open, or that world was been to; before, each is a "?". While the next step is in a world, or is to go there, its stone is ringed, and its
  card opens the map of the world's first part. Needs sdk 0.49.0. The Tower of Latria's stands one level
  up, so the hall's level shows it too, "up the stairs". The sixth, which leads nowhere in the game, has no pin.
- **Ways through:** pins for doors, gates and drawbridges ("Doors" in the Map's options), fog gates ("Fog Gates"), levers and handles ("Levers"), and lifts and
  ladders ("Lifts & Ladders"), each of the four with its own switch. One the player has opened, passed or pulled is marked "Opened" or "Activated", read live, in the world the player is in; one a demon's
  death opens, from any world. Phalanx's fog has no pin until the main gate is up, as the game puts none there before.
  Lifts and ladders have no such mark: the game keeps none that lasts. A ladder between two levels has a pin at each end, "Ladder Down" and
  "Ladder Up"; a lift, one at each end. A label never says what is behind: a demon's fog reads "Fog Gate" as any other does.
- **People:** everyone the game has in play by name (merchants, the Maiden in Black, those the player freed), a dot where each stands,
  live, with their face where a loading screen shows it (twelve of them). Someone shows once the player has come within eight metres of them, on their floor, and from then on, in the Nexus too when they
  move there; the dead and the gone aren't in play, so they go. Nobody else is named, on the Map or to the AI. Only the part the player is in shows its people and enemies. "NPCs" in the Map's options hides them.
- **People to help:** a pin where each person of Missions' side quests waits ("People" in the Map's options), named once their row is, and off the map once they are free, gone or dead: Ostrava's is in one part of the palace at a
  time. The Monumental and the Maiden in Black have one in the Nexus only while the walkthrough's next step is to talk to them. The door, fog gate or lever the next step leads to is marked.
- **Enemies:** a dot for each living one within forty metres, live, with the way it faces, and "Enemy" for a name. "Enemies" in the
  Map's options hides them. Treasure pins are drawn over them.

## Vitals, Inventory, Missions & Reference

Read live: HP and its maximum (as the Status screen's "HP n/m" and the HUD's red bar), MP and its
maximum (its "MP n/m"), the eight stats and the soul level (as it lists them), how many more souls the next
level needs than are held (0 once there are enough) and what it costs in full (the level-up screen's "Souls Required"), stamina and
its maximum (the Status screen's "Stamina" and the HUD's green bar) and the souls held (the
HUD's count); what's carried, as the inventory screen's tabs list it: the consumables, the
upgrade materials and the ammunition with how many of each, the key items, the weapons
(shields, catalysts and talismans among them, each with its upgrade path and level, "Long
Sword+3"), the armour and the rings; and what's worn, a card a slot as the equipment screen has them: the four
hands and the ammunition readied (In Hand: "Long Sword+3", Right Hand 1), the armour (Armour Worn) and the two rings (Rings
Worn, and the Status screen's "Rings"); an empty slot has no card. Every grid draws only what's carried, and
nothing at the title: no item the player hasn't got is named. Stamina goes below 0 when an action is started on a little of it, and the app shows
that debt as the game holds it (the HUD draws it as an empty bar). Every value is shown as the game holds it, past what play allows too (a
hacked save's HP over its maximum, stats past 99; decided 2026-12-17). World Tendency lists each world from Pure Black to
Pure White, as the game's page of that name has it, all five from the start as there: a change made in a world shows on both only back in the Nexus. The page
shades each archstone and names no level; the five words are for the bands the game's own table sets its events by. Whether a cutscene plays is read too. The place is the Nexus, the Tutorial or the world the HUD names
(Boletarian Palace, Shrine of Storms, Tower of Latria, Valley of Defilement, Stonefang Tunnel),
with the number of the part the player stands in (Map),
and Menus at the title, its menus and the profile list. The AI is told the place, the souls, how far off the next level is, HP, what's in hand, the armour and the rings worn, and each world's tendency.
It is told how far the save has got too (`facts.ts`): the archstones open, the demons beaten, the people helped, lost or still to help, the step each open world is at, and the next step with the way to it, nothing in it that the app
holds back. It offers a question by where the save is (`chips.ts`): which world first, how to beat the demon just faced, which stat to raise, what to finish before the end.

Missions has the way through the game (`walkthrough.ts`): the Tutorial, Boletarian Palace's part 1, a chapter for each of the four other archstones, the palace's parts 2 to 4, and the end. Each world begins with the step to go there, on its archstone in the Nexus. Each step says where its way
starts and what to do, has its place on the Map, and ticks by what the game itself keeps: a demon beaten, a gate raised, a machine stopped. Past the palace's first demon the player picks the order: the list's is only the one we
suggest, Stonefang Tunnel first because many of its miners leave the player alone, and each step before which another archstone would do says so. In the Tower of Latria's part 1, the way up the tower to whoever brings the demon back comes before the church (DES-67; the flag of their death is the disc's own script's, untested in play). In its part 2 the two small towers whose chains hold up the heart come before the middle one (DES-69; the chains' flags are the disc's own script's, untested in play). No demon is named, nor anyone the player may not have met; the end's
chapter is held back until all five worlds are done.

Side Quests (`quests.ts`) has the eight people whose state the game keeps: Ostrava, Biorr, Yuria, Sage Freke, Saint Urbain, Graverobber Blige, Lord Rydell and Old King Doran, each with what they need, what they give, their steps and where they
wait. A row opens once the player has come near its person, or the game's own marks show their errand begun (Freke and Urbain also once their world's first demon is beaten, as in Ref), and reads failed once its person is dead, but not once they had been helped or freed. A key alone
opens no row: it would name somebody not met. How far each has got is read live, in whichever world the player is (`story-marks.ts`).

Ref is a manual, as the game's printed one would be, a page to a tab as in the other games (`manual.ts`, its text in `manual-text.ts`, `people-text.ts`, `ring-text.ts` and `demon-text.ts`):
Story, which is the backstory (the Old One and the fog) and the story so far (the opening from the start; the Nexus, and how you come to it, once you have; the palace and
each other world once its first demon is beaten), Characters (the Nexus's first residents from
the start; Blacksmith Ed, Sage Freke and Saint Urbain once their world's part opens, the last two also once met; the six people with a
Side Quest alone once they are met or it is begun), Controls (those of the PS3 pad three sources agree on), On screen (what each bar, eye and slot of the game's display tells, over a picture put together from the disc's own pieces), How to play (stamina, load, the eight stats, poison and plague, souls and bloodstains, body and soul form, the Nexus,
World and Character Tendency), Rings (what each ring you carry does), Enemies and Demons (each once its fight has begun, with how to beat it and the soul it leaves). Each demon beaten is read live from
the flag its death sets (untested past Phalanx: Caveats); the text is written for the PS3
original, not the 2020 remake. People are told without their fates, and no part tells the ending.
Each demon and six of the fourteen people have a picture (Builds), seen only once the entry is named.

Enemies, once built, lists them: sixteen demons, then the other kinds the disc's map files place, each with its health, its souls, what does nothing to it, where it is met and, for the
fifteen demons Ref tells of, a line on how to beat it. An enemy is named once the player has come within eight metres of one or hurt one this play, or has beaten the demon of a part it lives in; one of the
fifteen once its fight has begun, as in Demons, and from then on the Map calls it by its name. The rest are a count.

### Feature checks

| Feature | Where | State |
|---|---|---|
| Title or play | the status strip | read live |
| Where the player is | the location, all tabs | read live |
| HP | the Vitals strip, the Character counters | read live |
| Souls | the top row | read live |
| Souls to the next level, and its full cost | the level bar on the Map and beside HP on the Inventory ("209 to level 13", or "Ready for level 13" once enough are held), the Character counters ("Next level costs", the full price); the AI | worked out from the stats and souls read live, by the game's own sum |
| Stamina | the Character counters | read live |
| Rings carried | Inventory, the Rings grid (only the rings carried are drawn) | read live |
| Key items carried | Inventory, the Key Items grid (only those carried) | read live |
| Rings worn | Inventory, the Rings Worn cards; the AI | read live |
| Consumables, upgrade materials, ammunition carried, and how many | Inventory, the Consumables, Upgrade Materials and Ammunition grids (×N on each) | read live |
| Weapons and armour carried | Inventory, the Weapons and Armour grids | read live |
| Weapons in hand, ammunition readied, armour worn | Inventory, the In Hand and Armour Worn cards, by the slot; the AI | read live |
| Soul level, stats, MP | the top row (the soul level), the Vitals strip and the Character counters (MP), the Stats counters | read live |
| Cutscene, or a world loading | the AI | read live; a load only in part (Caveats) |
| Where the player stands and faces | the Map's arrow | read live |
| World Tendency, a line for each world | Inventory, World Tendency; the AI | read live |
| Archstones, a demon's once it's beaten | the Map's Archstones pins | placed from the disc; the demon's flag read live; untested but for Phalanx's (Caveats) |
| Treasures, and those taken | the Map's Treasures pins | read live; untested but for two (Caveats) |
| Doors, fog gates, levers, lifts and ladders, and those opened | the Map's Doors, Fog Gates, Levers and Lifts & Ladders pins | placed from the disc; opened read live; untested but for one gate and one fog (Caveats) |
| People met, where they stand | the Map, a dot each ("NPCs" in its options); the AI | read live; four seen (Caveats) |
| The way through the game, its next step and where that is | Missions; the Map, the next step's place marked | read live: a save past the first demon read right, the rest untested (Caveats) |
| How far the save has got, and a question that fits it | Chat | by the same reads as Missions: seen in the app on made states, not in play |
| The people to help, their steps, and where they wait | Missions, Side Quests; the Map's People pins | read live; untested (Caveats) |
| Enemies near, where they stand and face, the health each has left, a boss by its name once its fight has begun | the Map, a dot each ("Enemies" in its options); the AI, how to call them only | read live |
| The enemies: health, souls, where each is met, how to beat a demon | Ref, Enemies, with chips for the bosses and for each part reached, once built from the disc (cog) | from the disc's own tables; met, and a demon's fight begun, read live (untested but for Phalanx's: Caveats) |
| Maps of the twenty parts, with levels | Map, once built from the disc (cog) | checked against the screen in nine of them; the rest untested there (Caveats) |
| The manual: Story, Characters, Controls, On screen, How to play, Rings, Demons | Ref | written; past the opening, each part, and the people met in it open on a demon beaten (untested past Phalanx), a demon on its fight begun (untested but for Phalanx's: Caveats), a ring on being carried, read live |

## Caveats

What ships with a known gap, in a line or two each. [Limitations](#limitations) has the detail.

- **Some edges on the Map stay a plain line:** what the ground ends at there can't be told, or is neither a wall nor a drop, so a plain line isn't a promise that an edge is safe.
  How much of each area's edges stays plain, measured on the disc (2026-12-24, `readCollision` on all twenty parts):
  - **the Nexus** and **the Tutorial**: little, most of the Tutorial's in its part 1;
  - **Boletarian Palace**: little, in every part;
  - **Shrine of Storms**: about a fifth of parts 1 and 2, and more than a third of part 3, the most of any;
  - **Tower of Latria**: hardly any of parts 1 and 3, about a quarter of part 2;
  - **Valley of Defilement**: between a quarter and a third of every part;
  - **Stonefang Tunnel**: about a quarter of part 1, less of part 2 and little of part 3.

  A drop is marked from the disc's files alone (untested in play). Where a neighbouring part's ground could be compared, a few of the stretches marked have ground there after all. A railing, a crate or
  a gate isn't read, so an edge behind one can be marked a drop.
- **Loading screens read as loading only in part:** the app says loading while the game has no
  character in the world, about half a second of a warp; the rest of the
  screen, and the load of a save, read as play (or as a cutscene, when one follows). Until the game has set up the inventory, it shows as empty.
- **"Ready for level 13" can come early (untested in play):** the Maiden in Black sells no level before Phalanx is beaten, so with enough souls held the level bar is gone until then. She also wants the player to have spoken to
  the Monumental, which the bar doesn't wait for: until they have, it can say a level is ready that she won't sell yet. Missions' next step sends them there.
- **Every stat at 99:** there is no next level: the level bar reads "Level 712, top level", and "Next level costs" as not tracked (untested in play).
- **The in-game menu** reads as play: the app can't tell it apart yet.
- **Most maps (untested against the screen):** short walks were held against the game's screen in the Nexus, the three
  of the Tutorial, Boletarian Palace's part 1, Tower of Latria's part 3, Stonefang Tunnel's parts 1 and 3, the Valley of
  Defilement's part 1 and the Shrine of Storms' part 1.
  The other parts are built by the same code and only looked at as drawings.
- **The painted maps (untested in play):** made from the disc and looked at as pictures, every one, with each held to its outline's ground (`painted.test.ts` with `DES_MAP` set), but not beside the running game. Where many floors lie over one another (the Tower of
  Latria's cells), the outline is easier to read.
- **Some ground still hides other ground on one level** (the player's own always shows, where the device can shade by height): in the Valley of Defilement's part 1, scaffolds and huts over one
  another, a good deal of it; much less in the Shrine of Storms' part 2 and Stonefang
  Tunnel's part 2.
- **Shaded by height, the ground nearest the player's height wins,** the levels below included: for a player at a level's lowest
  ground, lower ground can show in place of that level's own higher ground over it (a fifth of a level at worst, in the Valley of
  Defilement's part 1; next to none from the level's middle height). Where the player stands always shows.
- **The Nexus's map** draws its hall and the galleries over it only.
- **Treasure pins (untested but for two):** each is where the disc places it, and marked by the number of what it lies on; runs have stood at
  one in the Valley of Defilement and one in the Tower of Latria and seen the game set each one's flag. A pin doesn't say when the way to it is shut. A treasure the disc places on nothing (some in the Tower of Latria), or parks on a
  dummy out of the world, or marks as not to be had, has no pin.
- **Archstone pins (untested but for one):** a run has stood at the one Phalanx leaves; the others are placed from the disc and shown by the
  game's own scripts' word (checked by `scripts.test.ts` with `DES_SCRIPTS` set).
- **Ways through (untested but for two):** a run has shown the main gate of Boletarian Palace's part 1 raised, and Phalanx's fog gone, with their flags set (desb02, des27). The rest are placed from
  the disc and marked by its own scripts' word, which `scripts.test.ts` runs with `DES_SCRIPTS` set. No run has opened one and watched its pin change.
- **Opened, but shut again:** the gate in Boletarian Palace's part 3 stands open, and reads so, until it shuts behind the player; then its lever opens it for good.
- **People met are forgotten when the game or GameSlate restarts:** the game keeps no list of them that a run has found, so each shows
  again once the player comes near.
- **Most people (untested):** runs saw the Maiden in Black, Stockpile Thomas, Blacksmith Boldwin, the Crestfallen Warrior and the Filthy Man where the game's list has them; the others' names are the disc's own tables' word, and no run has freed someone and seen them move.
- **At the seam of two parts,** the next part's people and enemies don't show until the player is in it, nor does someone met count a
  wall between: near is near.
- **Enemies' dots:** dragons and a few others of no side aren't shown, nor is what an enemy is, but for a boss's name. Each has a bar
  under its name, full until it's hurt, a boss too, so one still behind its fog may show one. The Fool's Idol and its copies have none, as a
  bar would tell the real one. A boss has its name only once the list of enemies is built (cog), and never the two demons Ref leaves out.
- **Enemies in Ref (untested in play):** the health is a first game's with the world tendency neutral; a whiter or blacker world changes it a little, and a second game a lot. Souls are the
  character table's. Black phantoms, which have more of both, aren't in the numbers. No run has watched a name open; which enemies the player has met is forgotten when the game or GameSlate restarts, but
  for the parts whose demon is beaten. One hurt within forty metres counts as met whoever hurt it, a dragon's fire too.
- **A demon's fight begun (untested but for Phalanx's):** the others' flags are the scripts' word alone, and no run has watched a name open. The Old Monk and the Old Hero are named from their scene, which plays before the
  player goes in. In someone else's world the flags may be that world's. The Fool's Idol stays "Enemy" on the Map, so the real one isn't given away. The game keeps it for the Tower Knight, Penetrator, Flamelurker, Adjudicator, Old Hero, Leechmonger and Maiden Astraea, and for the
  Dragon God once the first ballista has struck. For Phalanx, Armor Spider, Dirty Colossus, Fool's Idol, Maneater, Old Monk, Storm King and the Dragon God before that, it takes the flag back as the part loads again: the name stays through a
  death, and once the game or GameSlate restarts it waits for the fight again, or the demon beaten.
- **A treasure too heavy to carry** is marked collected once its remains are examined, though the game leaves it on the ground: that is
  when the game sets its flag.
- **Most item names (untested):** the item names come from a save editor's tables; the runs'
  screens showed only the Verification's few against their ids (for weapons: the Long Sword+3,
  Mail Breaker, Kite Shield, Broadsword, Short Spear and Soldier's Shield).
- **Items left in storage** (with Stockpile Thomas in the Nexus) aren't shown: the grids
  read what the player carries, not what's stored.
- **Missions (untested in play):** which step is next, the ticks and the side quests go by flags the disc's own scripts set or name (checked by `scripts.test.ts` with `DES_SCRIPTS` set). In one shared save, just past Phalanx, those read
  as they should: the Nexus reached, the main gate raised, the archstones open, Ostrava helped in part 1, nobody freed. No run has seen a later one set or helped anyone.
  - **Someone helped, then dead:** the game keeps one state a person, and death takes the place of the one before. What the scripts keep apart from it still counts (Ostrava's thanks in part 1, anybody's death where only the helped get to). For the rest, his
    parts 2 and 3 and Biorr's freeing, the app remembers what it saw while the save was played: started after the death, it shows Ostrava's steps for them open, and Biorr's row failed.
  - **Yuria killed in her tower:** the app can't tell, and her row and pin stay.
  - **A second game (never tried):** if the game clears the mark of having reached the Nexus and doesn't set it again, Next says to get through the Tutorial until any world is entered. If the Mausoleum Key is carried over, Ostrava's row reads
    done as soon as he is met, and he has no pins.
- **A side quest's last tick can come late:** Yuria's, and Freke's or Urbain's where the talk left no mark, waits until the player is back in the Nexus, where the game sets out who is there. Someone met but not yet helped is forgotten, their row and pin too, when the game or
  GameSlate restarts, until the player comes near again.
- **Demons beaten (untested):** the Ref manual opens each part and person, and a demon whose fight left no flag, on the flag the
  game's own scripts set at that demon's death, but a run has shown only Phalanx's beside the
  game's own screen; every other demon's flag is the scripts' word alone (checked against them by
  `scripts.test.ts` with `DES_SCRIPTS` set). Each run loaded one profile from power-on: loading a
  second profile could show the first one's demons, and the archstones they left, for a moment.

## Limitations

- **Not shown:** railings, crates, gates and bridges as walls or edges (they are objects, whose collision isn't read: an edge with only a railing on it can read as a drop); the doors of the Tower of Latria's seventy or so cells, most of which need a key, which would bury the rest (the doors between its corridors and stairs are pinned); a door that springs open on
  the player, a trapdoor, floor switches, collapsing bridges, a stair a jailer lets down and moving platforms, on purpose or as no place says where they stop; a ladder
  that is there in one world tendency only; whether the last demon's fog in Boletarian Palace's part 4 is gone (the app leaves that demon out); which key a door wants; the marks the game keeps on some of the floor
  (its doors, say): ground it closes off is drawn as floor; the demons' souls carried (no run found their
  tab); spells; what's in storage; the character's own tendency.
  Side Quests leaves out everyone whose errand leaves nothing the pack can read, or has none: Patches, Mephistopheles' killings, Yurt, Satsuki, Scirvir, Selen and Garl Vinland, Executioner Miralda, and the merchants, who can die but only
  sell. Rydell's row can't tell whether the world's tendency lets the player at his key.
  The On screen page's picture has no letters or numbers (they are in other files) and no game behind it. The Rings page tells of rings alone, and only those carried, not those in storage.
  Controls leaves out the directional buttons, Start and Select (no three sources named them
  alike); How to play leaves out online play (the PS3's servers are gone). Demons, and the list of enemies, leave out two
  whose names would give too much away.
- **Not shown:** on a painted map, the ground whose models or textures the folder lacks: the cog names the first model or texture file missing and how many more. Whether a file is whole isn't checked before the build.
- **Not shown:** pictures of the Crestfallen Warrior, Stockpile Thomas and the six people with a Side Quest alone in Ref, and the faces of the others on the Map: the first two wear a
  player's face, which the game shapes from numbers in files the build can't reach together, and no loading screen has them. Ostrava,
  Yuria, Patches, Scirvir, Selen Vinland and Old King Doran keep a plain dot, as their screens hide their faces. The lining of the Dragon God's mouth is
  missing from its picture (its texture is in another archive).
- **Not shown:** pictures of the enemies that aren't demons; how to beat the Vanguard (too few sources tell); the Old Monk's health, which is that of whoever is called to fight.
- **Not shown:** Ref's pictures and its enemies until they're built, by their own three builds in the cog: "chr folder" for the demons, "menu folder" for the people and the game's screen, "param folder" for the enemies' numbers. Build the maps
  first: the game's start builds them only while nothing of this game's is built, and it makes no pictures. Every folder's button
  reads "Rebuild maps" once anything is built: the map folder's drops the rest, so build the three again after it; the other three drop nothing.
- **Can be wrong:** a demon beaten past Phalanx: its flag is the one the game's scripts set at its
  death and count among the demons beaten, but no run has loaded a save that beat it (no shared
  save past Phalanx could be fetched; Verification, ccds1 to ccds3).
- **Can be wrong:** a worn ring, weapon or armour the pack can't name shows as its number, to the AI too; an item
  carried that the pack can't name is left out of the grids. In Hand doesn't say which of a hand's two is
  the one in use. A loading screen reads as play but for a part
  of it (Caveats), and so does the in-game menu; the place is set as soon as a save starts loading. Where the player is on ground a map doesn't draw, the arrow is still on
  it, at its lowest level or beside the drawing. An area word
  no part has reads as "an area not tracked yet". The disc's edition isn't checked when the maps are built: another
  region's files would be drawn as they are. HP's maximum is the one in effect: lower in soul form.
- **Not supported:** maps and pictures from a disc kept as one file (an `.iso` or `.pkg`): the builds read an unpacked folder alone; the US, Japanese and Asian discs, a game with an update installed, the
  PS5 remake.

## Verification

- **Saves on the gaming PC (2026-12-14, `BLES00932.01.00`), `verification: shared_save`: one
  save shared online and the maintainer's own (below), not two shared saves.** No
  TAS exists for the game and RPCS3 can't replay input; the runs load saves in RPCS3's headless
  profile (its own `dev_hdd0`, never the player's), through planned presses written before each
  run and followed blind (`verify/demons-souls-*`, screens read after; `verify/README.md`). The emulator ran the
  pinned disc: every run started the Steam shortcut's command, whose `EBOOT.BIN` is the one
  `gameslate drive sha1` read for the pin (checked again after the runs, 2026-12-14 and 2026-12-15), and the
  core's launch log named `BLES00932.01.00` on every run. Each snapshot is the
  guest's memory, read by an ancestor of RPCS3 (a scratch probe, the way the core's wrapper
  reads it) beside a screenshot taken just before. Run ds7 also logged the pack's own states
  from a scratch daemon running an evidence build of this source with every group on.
  The saves stay in the scratchpad, never committed:
  - **Apollo** (shared online): bucanero's Apollo save database,
    https://bucanero.github.io/apollo-saves/PS3/BLUS30443/ (`00101458.zip`, sha1
    `a8f590fbd82db0c595a776c84e2c2e0adb7a89e2`; the same data as a 2013 upload on MediaFire,
    `BLUS30443DEMONSS005.rar`, sha1 `efdc9f333ed894f1bbb6a3989460079151ba2dcc`). A US save,
    edited (every stat 99, HP, MP and stamina 99999, 999999999 souls), in the Nexus. Its files
    were decrypted with the game's secure file id from DemonSave-PS3, and the folder renamed to
    the European title id (`BLES00932DEMONSS005`, the `PARAM.SFO`'s directory name to match),
    which the European disc loads. The profile's `1USER.DAT` as loaded: sha1
    `716e90ad0527575a59690a072b3688860f414d52`.
  - **The maintainer's own save**: the headless profile's copy of the player's save, a Soldier
    at soul level 6 at the Tutorial's start, `1USER.DAT` sha1
    `ae1c9f9e846e3f8d28d73725cba717a1cb91f6d8`. Not shared online: no second shared save could
    be fetched (the one other found sits behind a download page that refuses scripts).
- The runs (snapshot folders `~/.cache/gameslate-dev/ds/snaps/<run>-<moment>/` on the PC):
  - **ds1** (Apollo, `demons-souls-load.steps`): the profile list shows Benere, soul level 712, The
    Nexus; in play the HUD shows 999999999 souls and "The Nexus". Area `0x01000000`, souls
    999999999, HP 99999 of 99999.
  - **ds2, ds3** (own save): the title, its menu and the profile list (soul level 6, Tutorial)
    read area `0xFFFFFFFF`; from the save's loading notice on, area `0x08000000`, and the HUD reads
    "Tutorial" and 0 souls once the opening walk ends. The Status screen (ds3): HP 659/659, MP
    57/57, stamina 95, the eight stats 14, 9, 12, 12, 11, 8, 10, 10, soul level 6, souls 0; the
    memory the same.
  - **ds4** (own save, exploring the route, no planned sequence): walking from the Tutorial's
    start for about 41 s reaches the doors, where a hollow attacks and took HP 659 to 593 in
    memory. It planned ds5's presses; nothing shipped rests on it alone.
  - **ds5** (own save, `demons-souls-fight.seq`): 41 s of walking brought a hollow, whose hit
    took HP to 593 (Status: "HP 593/659"; memory 593 of 659), and another to 549 (Status
    "549/659"; memory 549). Locked on and swinging, the third swing killed it: the HUD's souls
    went 0 to 2, the Status screen read Souls 2, the memory 0 then 2.
  - **ds6** (Apollo, `demons-souls-status.seq`): the Status screen shows HP 99999/99999, MP 99999/99999, stamina 99999,
    every stat 99, soul level 712, 999999999 souls; the memory the same. A swing took stamina
    to 99984 in memory, which no screen shows as a number.
  - **ds7** (own save, ds5's presses again, the scratch daemon logging the pack's states):
    the state went `title` at Menus, then `in_stage` at `tutorial` with HP 659 of 659 and
    souls 0; the hollow's hits took HP to 637 (the Status screen: "HP 637/659"), then down to
    329 (Status: "329/659"), and the kill took souls 0 to 2 (Status: Souls 2). Snapshot memory
    and the logged states agree at each screen.
  - **ds8** (Apollo, `demons-souls-load.steps`, the scratch daemon): the state went `title` at
    Menus, then `in_stage` at `the-nexus` with 999999999 souls and HP 99999 of 99999, as the HUD
    and ds6's Status screen show.
- **Runs of 2026-12-15 (ds9 to ds22), the same profile, disc and probe** (the core's launch log,
  rewritten at each launch, named `BLES00932.01.00` after ds21b, the last run, and the disc's sha1 was read again then). No other save shared
  online could be fetched: GameFAQs' (a European 100% save), 360haven's and Nexus Mods' sit behind
  a Cloudflare check or a login, gameskeys.net's copy of the GameFAQs save is gone (its CDN answers
  403), and DemonSave-PS3's test saves are made up. So the worlds were reached by moving the
  Apollo save: `tools/ps3-headless/ds-place.mjs` sets its world and block bytes and its position
  to a warp from DemonSave-PS3's table (scratchpad only), and the game loads it there and names
  the world on its HUD. The edit chose where the game loaded, so a moved save shows which word
  goes with which world, not that the address follows the player: that rests on the unedited
  saves (ds1 to ds8) and on the game's own warps (ds16 out of a world, ds21 into one). The word
  read `0xFFFFFFFF` at the profile list and the place's word from the load on
  (`verify/demons-souls-area.seq`, `tools/ps3-headless/ds-run.sh`). The Apollo save's
  `1USER.DAT` is `716e90ad0527575a59690a072b3688860f414d52`; moved (`USER.DAT` the same way),
  its sha1 for each run:
  a20 `66fbe62ee6440394423d0b311b9de8e6b062640d`, a21 `fc38e7ce13668847c0acb4757f8ec17a4c8ee265`,
  a22 `4b10fab83757d305892243d3d5ad664edb04c13f`, a23 `b74937aa84e743d40ffe3bdec413d5c4cffe0a28`,
  b23 `2de147f84aa215cd9850b8a141c5b8d9bbb23a83`, a31 `921600e7baedb51f1b7b7886793fb2cb21819f63`,
  a32 `f74f6da7a28375939209a277a1d2339a5ae38144`, b32 `efa3e4b6ba0a6b91cefb6ad6d6623b9b545abc4d`,
  a33 `51409c8010c84718af1aa3a7f9e8439d1e557a81`, a40 `2e22d89b2e043ac9a6c7e9152cc2523f483b6987`,
  b40 `ee4932a99b35625b98d46f9c0f3b79b18d61c087`, a41 `01854128cf927d7798bab83702e3d0d7cf8ec96c`,
  a42 `8d17d0b6af91793095ffb07ce07c4faf072aa234`, a50 `d17aed24c57802dff2cea6ef19ca73f2734406b0`,
  a51 `5c886683b16d6171d4506cdcf6f9c680b0124a48`, a52 `4cf5bba2ec1014ddeaf64f37dfd6a8a696f384c8`,
  a60, ds16 and ds21 `e68e876d5f3735266a87c810d9d524833d49ded7`,
  a61 `55b1c0baa22f37e5675fd0b0f648eb8882f1e3dd`, b61 `6702974ff82e9cd3ab2ec3279c21744dd18b2638`,
  a62 `b5bef7fa0d7eb9edc09b181ed23e6a53ac47326d`, b62 `7be8e8027a3bd484f42073f17fb2fc538c8b2c11`.
  - **ds9** (Apollo, in the Nexus): the hooded statue the save stands before isn't an archstone:
    walking up to it and pressing Cross showed no prompt. Nothing shipped rests on it.
  - **ds11, ds20** (Apollo placed in each block, `demons-souls-area.seq`): the HUD named the world
    in every snap from the load on (5, 11, 21, 31 and 41 s after choosing the profile, then a few steps), with this word in memory: Boletarian Palace `0x02000000`,
    `0x02010000`, `0x02020000` (ds11-a20, a21, a22); Shrine of Storms `0x03010000`,
    `0x03020000`, `0x03030000` (a31, b32, a33); Tower of Latria `0x04000000`, `0x04010000` (b40, a41); Valley of
    Defilement `0x05000000`, `0x05010000`, `0x05020000` (a50, a51, a52); Stonefang Tunnel
    `0x06000000`, `0x06010000` (a60, b61); Boletarian Palace's fourth block `0x02030000` (b23).
    Six blocks didn't load from their start: at Boletarian Palace's fourth the game started the
    Tutorial instead (the death screen, "Tutorial" on the HUD and its word in memory; a23), and at five
    the title went to Create Profile, as if there were no save (a32, a40, a42, a61, a62; a32, a40
    and a42 again in ds15). ds20 placed them at the block's other warp: four loaded (b23, b32,
    b40, b61); the Dragon God's started the Tutorial (b62), and the Old Monk's, the third block's
    only warp, wasn't tried again.
  - **ds16** (Apollo placed at Stonefang Tunnel's start, `demons-souls-archstone.seq`): a change
    the game made: touching the archstone and confirming the return to the Nexus, and the word went from
    `0x06000000` (HUD: Stonefang Tunnel) to `0x01000000` (HUD: The Nexus) within 3 s, where it
    stayed.
  - **ds21, ds21b** (the same save, `demons-souls-archstone-in.seq`): ds16's way out, then back in
    by the game's own warp. In ds21 the presses at the Nexus archstone, 35 s after arriving, did
    nothing (no prompt; nothing shipped rests on it). ds21b waited 20 s more and stepped towards
    it: the archstone's world list offered Stonefang Tunnel, the warp was confirmed, the word read
    `0x01000000` (HUD: The Nexus) 3 s later as the screen faded, then `0x06000000` (HUD: Stonefang
    Tunnel) from 10 s on, standing at the world's archstone.
  - **ds12, ds18** (own save): stamina runs that stopped RPCS3 for each snap; ds12 stopped only
    its launcher, so the screen moved on before the memory was read, and in ds18 neither
    gamescope nor RPCS3 could take a screenshot of a stopped game. Nothing shipped rests on them.
  - **ds17**: Create Profile lists each class's stats, but the player's game data holds nothing
    while it shows (every stat 0), so it can't back the stats.
  - **ds19** (own save, Tutorial, `demons-souls-stamina.seq`): stamina against the HUD's green
    bar. Each `bracket` read the game data (at `0x301e8020`, where this run's first snap's chain
    led) just before and just after a screenshot, 0.6 s apart. The full bar at rest (171 px from
    its start for 95 of 95) set the scale, 1.8 px a point, so it isn't counted as a match. Through
    a swing, three swings, a roll and the recovery (the game's own changes), the bar gave 82, 79,
    67, 73 and 90 where the reads were 81, 79, 67, 73 and 89 before the shot and 95, 59, 85, 73
    and 95 after it: the screen showed the value read before it, each time. The Status screen
    showed the maximum, Stamina 95, in ds3 and 99999 in ds6, where the bar was full at
    99999 of 99999 in memory.
  - **ds22** (own save, Tutorial, `demons-souls-stamina-empty.seq`): six swings back to back,
    then swings on what was left, bracketed as in ds19 (the chain led to `0x301e8020` again).
    Stamina went below 0: the reads before the shots were -5, 17, 6 and -5, after them 9, -3,
    -14 and 14, and the bar was empty, 29 px (16), 9 px (5) and empty: the value read before,
    with a debt drawn as an empty bar. So stamina is shown as the game holds it, debt and all.
- Shipped from these: the phase and the place (every run: the title's area in ds1 to ds22, the
  Nexus in ds1, ds6, ds8 and ds16, the Tutorial in ds2 to ds7, ds11-own, ds11-a23 and ds19, a
  world's blocks in ds11 and ds20; through the pack itself in ds7 and ds8; the game moved them
  itself from the title into play, from Stonefang Tunnel to the Nexus in ds16 and ds21b, and
  back into Stonefang Tunnel in ds21b),
  **stamina** (ds19's and ds22's bar, ds3's and ds6's Status screen; the swings and the roll in
  ds19, the debt in ds22), **HP** (ds3, ds5, ds6, ds7: 659/659, 637/659, 593/659, 549/659, 329/659, 99999/99999;
  the hits in ds5 and ds7) and **souls** (ds1, ds3, ds5, ds6, ds7: 0, 2, 999999999; the kill in ds5 and ds7).
- **Runs of 2026-12-21 (ds23 to ds29), the same profile and probe, both saves as above** (sha1s
  `716e90ad…` Apollo, `ae1c9f9e…` own, re-read on the PC before the runs). The shortcut's
  `EBOOT.BIN` read `f30a2b1ccfb22d5762e83c3cc62ea1333951db46` again, the pin. The recipes are
  `verify/demons-souls-equip.seq` (ds23), `demons-souls-carried.seq` (ds26, ds27) and
  `demons-souls-items-scroll.seq` (ds28) and `demons-souls-materials-scroll.seq` (ds29); ds24 and ds25 ran an earlier copy of the carried recipe
  that left out the profile's press, stayed at the profile list, and back nothing.
  - **ds23** (Apollo): the equipment screen showed the Kite Shield in the left hand and the two
    rings; the memory's equipment ids were the save's (Kite Shield, Long Sword+3, Bare Fists, Mail
    Breaker, …; rings 113 and 100) and its inventory 37 records from +0x204's pointer, the save's
    37 in its order. A change the game made: the left hand's list took the Long Sword+3 (the
    left-hand slot then showed it), and the memory's left-hand id went from the Kite Shield's
    to the Long Sword+3's in the same snapshot. The Status and inventory screens' ring lines gave
    the Cling Ring's effect and the Ring of Great Strength's (soul-form HP and equip load), with
    113 and 100 worn in memory.
  - **ds26** (Apollo): the inventory's Key Items tab listed the Augite of Souls alone and its Rings
    tab the Ring of Great Strength and the Cling Ring; the records held goods 99 as the one key
    item and rings 100 and 113. Changes the game made: the quick item used (Square) took the
    HUD's Royal Lotus from 99 to 98 and its record's count from 99 to 98; the equipment screen's
    Unequip on the second ring slot (holding the Ring of Great Strength) emptied it, the Status
    screen's ring lines then gave the Cling Ring's effect and an empty slot (Equip Burden's limit
    192.0 → 128.0),
    and the second ring's word read 0xFFFFFFFF from that snapshot on.
  - **ds27** (own save, Tutorial): the Key Items tab listed the Augite of Souls alone, the Rings
    tab nothing, the equipment screen's ring slots and the Status screen's "Rings" were empty
    ("-----" twice); the records: 12, the save's, the one key item goods 99, no ring; both ring
    words 0xFFFFFFFF. The quick item used took the HUD's Crescent Moon Grass from 10 to 9 and its
    record's count with it.
  - **ds28** (Apollo): the inventory's first tab scrolled to its end: the grasses, spices,
    stones and soldiers' and heroes' souls, then the list wrapped to its top. No demons' soul is
    in it, though the records hold two (goods 31 and 15). Nothing shipped rests on it alone.
  - **ds29** (Apollo): the second tab holds four ores and nothing else (the list didn't move
    past them). The demons' souls' tab wasn't found: they ship untracked (Untracked).
- Shipped from these (2026-12-21): **the rings and key items carried** (the inventory's Rings
  and Key Items tabs in ds26 and ds27 against the records; the records followed the game's
  own changes in ds26 and ds27) and **the rings worn** (ds23's and ds26's Status and equipment
  screens, ds27's empty slots; the Unequip in ds26).
- **Runs of 2026-12-21 (ds30, ds31), the same profile and probe**, recipe
  `verify/demons-souls-worn.seq`, written before the runs and followed blind; `ds-run.sh` read the
  equipment block (+0x1A8, 18 words), the inventory's head and its first 64 records from every
  snapshot. ds30 loaded the own save (`ae1c9f9e…`), ds31 the Apollo save (`716e90ad…`), both
  re-read on the PC before the runs.
  - **ds30** (own save, Tutorial): the inventory's weapons tab listed the Broadsword, the Short
    Spear and the Soldier's Shield, its ammunition tab Bolt ×20, its armour tab the Plate Helmet,
    Coat of Plate, Plate Gauntlets and Plate Leggings, its first tab Crescent Moon Grass and
    Soldier's Lotus; the records held ids 20100, 70000, 150800, 170000 (×20), 100600 to 400600,
    1000 and 1023, and the Bare Fists (100300), which no tab lists. The equipment screen named the
    left hand's first slot the Soldier's Shield (+0x1A8: 150800), its second No Equipment (+0x1B0:
    100300), the right hand's the Broadsword (+0x1AC: 20100) and the Short Spear (+0x1B4: 70000),
    the helmet the Plate Helmet (+0x1C0: 100600); +0x1BC held the Bolt. Changes the game made:
    the quick item took Crescent Moon Grass's record from 10 to 9; Unequip on
    the helmet put 101700 (the bare head) in its slot and the screen said No Equipment (a Bare Head
    record appeared in the inventory, which no tab lists); the left hand's list took the
    Broadsword, which left the right hand (+0x1A8: 20100, +0x1AC: 100300; the screen: Left Hand,
    Broadsword).
  - **ds31** (Apollo, the Nexus): the weapons tab listed the Long Sword+3, the Mail Breaker and the
    Kite Shield, the ammunition tab Arrow ×573, the armour tab the Fluted Helmet, Armor, Gauntlets
    and Leggings; the slots read 150200 (Kite Shield), 20203 (Long Sword+3), 100300 (No Equipment),
    10200 (Mail Breaker), 160000 (Arrow), 100700 to 400700, each as the equipment screen named it.
    Changes the game made: the quick item took Royal Lotus from 99 to 98; the helmet unequipped
    read 101700 and No Equipment; the left hand took the Long Sword+3 from the right (+0x1A8:
    20203, +0x1AC: 100300; the screen: Left Hand, Long Sword+3).
  - The first tab's names, from ds28's scroll (Apollo) and ds30: Crescent, Half, Late, Full and New
    Moon Grass, Royal Lotus, Soldier's Lotus, Fresh and Old Spice, Ed's Grindstone, the Stone of
    Ephemeral Eyes, the Blue and White Eye Stones, the Nexial Binding, the Shard of Archstone,
    Turpentine, Firebomb, the Unknown Soldier's and Hero's Souls and the Renowned Soldier's Soul,
    each against its record; the second tab's (ds26): the Shard of Hardstone, Shard of
    Sharpstone, Large Sharpstone Shard and Pure Faintstone. Every other name is untested
    (Caveats).
- **Runs of 2026-12-21 (ds32, ds33), the same profile and probe**, recipe
  `verify/demons-souls-slots.seq`, written before the runs and followed blind, the same reads.
  ds32 loaded the own save, ds33 the Apollo save; the EBOOT (`f30a2b1c…`, the pinned build) and
  both saves' sha1s were re-read on the PC that night. Each slot's name at the equipment screen's
  foot, before and after a press, matched its id in the same snapshot:
  - Left hand 2 took the first hand's weapon from its list: No Equipment (100300) → Broadsword
    (20100) in ds32, → Long Sword+3 (20203) in ds33.
  - Right hand 2 took the shield: Short Spear (70000) → Soldier's Shield (150800) in ds32, Mail
    Breaker (10200) → Kite Shield (150200) in ds33.
  - The chest, gauntlets and leggings unequipped: Coat of Plate, Plate Gauntlets and Plate
    Leggings (ds32), Fluted Armor, Gauntlets and Leggings (ds33) → No Equipment, with 201700,
    301500 and 401500 in the slots.
  - The ammunition unequipped: Bolt (170000) → empty (0xFFFFFFFF) in ds32, Arrow (160000) →
    empty in ds33; the other ammunition slot was empty in each save and stayed so.
- Shipped from these (2026-12-21): **the weapons, ammunition, armour, consumables and materials
  carried, with their counts** (ds30's and ds31's tabs, ds26's and ds28's; the quick items used in
  ds30 and ds31) and **what's in hand and worn** (ds30 to ds33's equipment screens: every hand,
  ammunition and armour slot changed by the game in both saves).
- The soul level is the eight stats' sum less 80: 86 → 6 and 792 → 712 on two saves of two
  classes (Soldier, Knight), as the profile list and Status screen show.
- **Runs of 2026-12-22 (ccds1 to ccds3), the same profile and probe**, the demons' flags: each
  snapshot's event flags (the manager's first 0x850 bytes) read beside its screenshot. The
  sequences (`verify/demons-souls-demons.seq`, demons-souls-archstone-in.seq's way to the Nexus
  archstone, then its list; `verify/demons-souls-own-load.seq`, a load) were written before the runs and
  followed blind; snapshots `~/.cache/gameslate-dev/ds/snaps/ccds<n>-<moment>/` on the PC (the
  screenshots and flag dumps kept, the memory deleted).
  - **ccds1** (the Apollo save placed at Stonefang Tunnel's start, `e68e876d…`, as ds16): back in
    the Nexus (HUD: The Nexus, area `0x01000000`), the archstone's list of worlds listed
    Stonefang Tunnel alone. The worlds past the palace open only once Phalanx is dead, and of the
    sixteen demons' flags only Phalanx's (4096) was set; the scripts' count of demons beaten read
    one (its first flags of two counts set, none of the next).
  - **ccds2** (the own save, `ae1c9f9e…`): the Tutorial (HUD: Tutorial, area `0x08000000`), no
    demon's flag set and no count.
  - **ccds3** (ccds1's save with Armor Spider's flag, 6174, set by an edit: the event flags sit at
    0x1F57A in `USER.DAT` and `1USER.DAT`, the edit one bit at 0x1F87D, sha1s after it
    `108360ce…` and `1359bd35…`): the game, loading it, counted two demons beaten (it set the
    counts' second flags itself) and set the flag after Armor Spider's (6175), as no unedited save
    did. The archstone's list still named Stonefang Tunnel alone, so its other destinations wait
    on more than the demon's flag: the screen didn't show the edit.
- Shipped from these (2026-12-22): **the demons beaten**, on the rule for reads the game's own code
  names (`.claude/rules/memory-offsets.md`, "ship untested with a caveat"): the scripts name each
  flag, the runs read Phalanx's against the opened worlds and the game's own count following the
  flags, and every demon past Phalanx is marked untested (Caveats). The label stays `shared_save`.
- **Runs of 2026-12-23 (des01 to des12), the same profile**: the reads of `verify/demons-souls.trace`
  logged ten times a second (`~/.cache/gameslate-dev/ds/traces/<run>.jsonl` on the PC) beside timed
  screenshots (`shots/<run>/`), every sequence written before its run and followed blind. The saves
  are the maintainer's own (`ae1c9f9e…`) and copies of the Apollo save edited with
  `tools/ps3-headless/ds-edit.mjs`, which changes the fields named below in `USER.DAT` and `1USER.DAT` at the
  offsets `ds-save-fields.mjs` lists (`layout.rs`'s). Before each edit the Apollo copy's `USER.DAT` was
  `89ab311b1702e4e5e846078c945a95ecc92a02bf` and its `1USER.DAT` `716e90ad0527575a59690a072b3688860f414d52`; after it, as each run says.
  - **des01** (the own save, `verify/demons-souls-scenes.seq`): a cutscene slot was set from the load until the
    opening scene was skipped, and none after. The screenshots show the scene while it was set and the
    HUD in play once it wasn't. Then a walk each way: the place moved with each, and the turn matched the
    way walked.
  - **des06** (`2d948c07…` and `8e0b8f4b…` after an edit setting every stat to 20, HP, MP, stamina and souls lower, a quick
    item and tendencies; `verify/demons-souls-level.seq` as it stood then): the
    walk from the Nexus's statue to the lower hall and off to the side, read and drawn on the disc's own
    walkable floor (scratchpad only), lies on it all the way, its height falling at the ledge as on
    screen. With z up and x to the right the picture isn't mirrored: facing -z, left on the stick went to +x.
  - **des08** (`9528d695…` and `c9cd5c1f…` after an edit setting the eight stats each to a different number,
    MP low, a Fresh Spice as the quick item and a tendency for the character and each world,
    `verify/demons-souls-level.seq`): the Status screen lists the eight stats and the soul level as read, each stat
    its own. The spice raised MP, and the Status screen shows the new "MP n/m". At the Maiden in Black one
    level was bought in Vitality: her screen shows it one higher with the souls it cost gone, and the
    read changed the same way, HP's and MP's maximums with it. The World Tendency page draws the worlds set white
    lit, those set black dark and the one at 0 plain, as read.
  - **des09** (`c796ff6c…` and `a175501a…` after an edit setting the stats as in des08, little HP, a tendency, the Nexial Binding as the
    quick item and the place, Boletarian Palace; `verify/demons-souls-tendency.seq` as it stood then): the
    Nexial Binding's warp to the Nexus. While the screen says NOW LOADING the character's and the
    cutscene player's pointers were 0 for about half a second, the area word still the palace's; then
    the Nexus's character was there, NOW LOADING still up.
  - **des11** (`657934c4…` and `e09435a8…` after an edit setting the stats as in des08, little HP, a tendency and the Nexial
    Binding as the quick item, in Boletarian Palace; `verify/demons-souls-tendency.seq`): from the start the
    player walked left into the wall by a cart, and the read stopped at the octagon's west edge as the disc's
    walkable floor draws it. The warp read as in des09, and in both the area word changed in the same
    sample as the new character appeared. Nobody died, so no tendency changed. Three ranges of
    memory read twice a second through both loads: the word at 0x01AD6DA4 was above 0 in each of the
    eight reads under NOW LOADING and 0 in each of the eight in play, a lead for the whole
    screen, not read by the pack: no run has watched it through play or a menu.
  - **des12** (des11's save; `verify/demons-souls-warp.seq`, the reads 30 times a second, a pointer of 0 told apart from a
    page not there): the same warp. For about half a second, the screenshot over it showing NOW LOADING, the cutscene
    player's root was 0, and the character's word or its root was 0. No page was missing at any time in the run, so
    the pack reads a load there and doesn't fail. The character's place came with the new area.
  - **des02**, **des03**, **des05** and **des10** are no evidence: they loaded a save placed for the 2026-12-15 runs
    (`66fbe62e…`), which the title offered no Load Game for. **des04** (an edit that didn't
    take, a talk with nobody there) and **des07** (stopped before it loaded) none either.
- **The maps (2026-12-23), des13 to des17 and des20:** the Apollo save (`89ab311b…` and `716e90ad…` before) with only its world and part
  changed (`tools/ps3-headless/ds-edit.mjs`), loaded and walked ahead, left, back and right
  (`verify/demons-souls-walks.seq`), the place read ten times a second and a screenshot after each walk. The track was then laid on the
  map built from the disc: the height read is the drawn floor's, mostly to a tenth or so of a metre (half a metre on some steps and beside Stonefang's altar; in the
  Nexus's shallow sunken floor, which the walkable floor passes straight over, three quarters), the way faced is the way walked, and what
  the screen shows round the player is what the map draws there.
  - **des13** (`ed70ae58…`, `53f1a26a…`), Tower of Latria's part 3: a hall, and a stair rising to the left as the passage bends. The HUD says Tower of
    Latria under `0x04020000`. Walking on into part 2 with no load, the block word changed at the seam and the area word didn't.
  - **des14** (`3bff8fe6…`, `2d63ff20…`), Stonefang Tunnel's part 3: a carved altar in the middle of the way is the gap in
    the floor. The HUD says Stonefang Tunnel under `0x06020000`. The same change at the seam with part 2.
  - **des15** (`eb3bb1ad…`, `b8271930…`), the Tutorial's part 2: a straight corridor to a doorway narrower than it. The HUD says Tutorial under `0x08010000`.
  - **des16** (`95902316…`, `3ba98f63…`), the Tutorial's part 3: a rock passage widening to steps, recesses on its right. The HUD says Tutorial under `0x08020000`.
  - **des17** (`218bbef3…`, `e16742af…`; its place edited too, which the game passed over for the part's own start), the Valley of
    Defilement's part 1: a plank platform by a rock wall. Walking off the end the map draws for it, the player fell and died. The HUD says Valley of
    Defilement under `0x05000000`.
  - **des20** (`27fc5091…`, `51d23118…`), the Shrine of Storms' part 1: open ground, then boulders where the drawing ends. The HUD says Shrine of Storms under `0x03010000`.
  - The Tutorial's part 1 on des01's walk (a walled lane, a shut door at its end), Boletarian Palace's part 1 on des11's (the
    octagon's west edge) and the Nexus on des06's and des08's hold too.
  - The app itself (the core's daemon and web app, a copy, on the dev machine) found the disc's folder where the manifest names it, built all twenty, and drew
    the arrow on the level of the place it was given.
- **The ways through (2026-12-24, no run made for it):** every event flag desb02 and des27 logged has flag 0 of the palace's own, the main gate's, and Phalanx's set. desb02's screen
  shows that gate raised from the causeway, and des27's, from inside the hall, the way out of it open to the outside with no fog in it. In des27 the player also walks through the place of the hall's other fog. The same save has 10, 50, 240, 241 and 242 set (two doors
  and three fog gates it was past), none of them on a screen. The scripts' loads, run on every mix of each way's flags, leave each open exactly when its pin says so.
  The pins were looked at in the app at phone and iPad size on maps built from the disc, the palace's with desb02's flags.
- **The treasures (2026-12-23), des18 and des19** (`verify/demons-souls-treasure-valley.seq`, every event flag read ten times a second):
  the walk from the Valley of Defilement part 1's start to the nearest pin, two saves with only the world and part edited.
  - **des18** (Apollo, `6a5f5863…` and `ab15a00a…` after the edit): the game offers to search the remains at the pin. On Cross one flag was set, the number the disc
    gives those remains (not their item lot's, another number). The save carries too much, so the game refused the item, which
    stayed on the ground.
  - **des19** (the own save, its `1USER.DAT` `ae1c9f9e…` before the edit and `85e84d33…` after): the same flag, and no other, was set as the item was taken: the screen names it, and
    the inventory count went up by one. The prompt was gone after. The area word stayed at none all through this run, so the pack itself would
    have read it as the title: this save has never been past the Tutorial but by the edit, and did the same in des22 (`45f993bb…`), which the game started in the Shrine of
    Storms' part 1 and which took nothing. In every other run, the same save unedited (des01) among them, the word was the world's as the character appeared.
  - **des22**, **des23** and **des24** are no evidence: walks in the Shrine of Storms that reached no treasure.
  - **des26** (Apollo, `ed70ae58…` and `53f1a26a…` after the edit, Tower of Latria's part 3; `verify/demons-souls-treasure-latria.seq`): another
    world, and remains that hold two item lots. The game offered to examine them at the pin, and on Cross set the one number the disc gives them, in
    that world's own flags. The save carries too much, so the items stayed on the ground and weren't seen to be two.
  - Not from a run made for it: the Apollo save finished the Tutorial, and of the numbers the Tutorial's three parts give their treasures, every
    one is set in it.
- **des27 (2026-12-23)** (Apollo, `a2f1b052…` and `ebac8561…` after an edit of the world and part; `verify/demons-souls-stone-back.seq`): from the start of Boletarian
  Palace's part 2 straight back into part 1, to the archstone Phalanx left. It stands on the screen, and the game offers to touch it, where the pin is.
- **des28 (2026-12-23)** (the own save, unedited, in the Tutorial; `verify/demons-souls-tendency-page.seq`): the World Tendency page names all five worlds before any is
  open, their stones plain, and every value reads 0. (**des25**, the recipe before it, is no evidence: its presses only skipped the save's opening scene.)
- **desb01 (2026-12-23)** (the Apollo save, `89ab311b…` and `716e90ad…`; `verify/demons-souls-people.seq`): the Nexus. The list has its 18 characters in the order of
  its `.msb`, each with its entity id. Eight are in play, and those a finished save has lost aren't. The Maiden had left where the file places her: she was read
  a metre from the player as the screen showed her there, with the offer to talk. (The hooded figure under the arch is a statue.)
- **desb02 (2026-12-23)** (Apollo, `8e5158dd…` and `66fbe62e…` after an edit of the world and part; `verify/demons-souls-enemies.seq`): the palace's part 1. 334 listed, the
  four parts' one after another, 54 in play. Three hollows were read coming to the player and stood beside them on the screen; each fell with its health read 0.
- **desb03, desb05 (2026-12-23)** (the own save, `eb5720b0…` after an edit of the world and part; `verify/demons-souls-people-early.seq`): the Nexus on the first
  arrival. Thomas by his bags, Boldwin at the anvil behind and the Crestfallen Warrior on the steps sat on the screen in the order and at the distances
  read. Neither the Maiden nor anyone the player frees was in play or on the screen. (desb03's presses only skipped the opening scene.)
- **desb04 (2026-12-23)** (Apollo, `689af811…` and `2a7e8371…` after an edit of the world and part; `verify/demons-souls-people-tunnel.seq`): Stonefang's part 1. Two "enemies" of
  one health at most stand in the air over the smithy: the part's script fires fire from them, so nothing of one health at most is shown. The Filthy Man and Ed are in play; the player got near neither.
- **desb06 (2026-12-23)** (the Apollo save, unedited; `verify/demons-souls-people-struck.seq`): one blow landed on the Crestfallen Warrior. His line that he won't take
  it was on the screen, his health was read lower and his place a step nearer; Boldwin sat at his anvil beside the player, where he was read. It took too little to turn
  him: his side stayed a friend's, and the World Tendency page as it was. A run after it (desb07) landed none.
- **mlive01 (2026-12-23)** (Apollo, `689af811…` and `2a7e8371…` after an edit of the world and part; `verify/demons-souls-people-met.seq`): the released
  0.2.14 in the app itself, on a daemon of its own, its Map pictured at phone and iPad size beside the game's screen. Stonefang's part 1, from the archstone up the stair: the
  arrow stayed on the stair and the landing the map draws. The Filthy Man wasn't named or shown until the player had come up to him, then was drawn ahead and to
  the right, as he sat on the screen; one enemy, drawn ahead and to the left, was a small glowing creature seen there. A camera four metres behind the player, facing as
  they did, puts both places read where the two stood on the screen (its distance and angle of view are guessed). The enemy ran off and its dot went with it. Nobody else was named. The blows hit nothing, so no dot was seen to go at a death.
- **des21 (2026-12-23)** (the Apollo save, `6cfa7c3f…` and `81dc23b3…` after an edit setting every tendency to 0, the Nexial Binding as the quick item and the
  place, the Valley of Defilement in body form; `verify/demons-souls-death.seq`): a death, then the warp to the Nexus.
  - HP's maximum fell as the player came back in soul form, and the Status screen shows the maximum read, there and in the Nexus.
  - The death lowered the player's own copy of the Valley's tendency at once. The World Tendency page didn't change in the Valley; in the Nexus the copy
    in use had it too, and the page drew the Valley's stone darker, the others as before.
  - On all three loads the new world's event flags came in the same sample as its character (as in des18 and des19).
- **dslv01 (2026-12-24)** (the Apollo save, `186919fb…` and `e2118849…` after an edit setting the eight stats to 10 each, HP, MP and stamina to a new character's
  and 60,000 souls; `verify/demons-souls-level-costs.seq`): 23 levels bought from the Maiden in Black, one at a time, the screen's "Souls Required" and "Souls" pictured before each.
  Every one of the 24 costs, levels 1 to 24, is the sum's, and the souls held fell by it each time. des08's two, past level 100, are the sum's too.
- **dslv02 (2026-12-24)** (a save placed in Boletarian Palace's part 1, `1USER.DAT` `66fbe62e…`; `verify/demons-souls-enemies.seq` up to its first snapshot): the palace's whole list against its four map files, in their order. The word at
  +0x5C is the character table's row the files give, for each that has one. Of those, every one's full health is that row's, times the rate of the level its row names, times one
  factor for the whole world, a little under one (the save's palace is white), the three bosses' and both dragons' too; for the black phantoms, twice that. Health left equals full but for the few already dead. desb06 saw health left fall at a blow.
- **dslv03, dslv04 (2026-12-24)** (two copies of the Apollo save set to Boletarian Palace's part 2, the second `83baf44e…` and `69488f91…`; `verify/demons-souls-flags.seq`, its flags four times a second): flag 110, Phalanx's fog passed,
  which the game itself had set in that save, stands in the palace's bank and among the flags in play once in the palace; the Nexus's bank holds the 28 flags that were in play in the save, made in the Nexus. They were meant to stand at the
  Tower Knight's fog, but the game took the part's own start (as des17), so neither met it: they say nothing of its flag.
- Shipped from these (2026-12-23): **MP** (des08's spice; ds3's and ds6's Status screens), **the eight stats
  and the soul level** (des08's level bought; ds3, ds6), **where the player stands and faces** (des01, des06,
  des08, des11) and **cutscenes** (des01) and, in part, **loads** (des09, des11, des12; Caveats).
- **Shading by height (2026-12-23, no run made for it):** looked at in the app at phone and iPad size, on maps built from the disc: Boletarian Palace's part 1 and the
  Nexus with positions, people and enemies recorded in desb02 and desb01; Stonefang Tunnel's and the Tower of Latria's part 1 from places picked on their
  ground, not recorded ones. The Valley of Defilement's part 2, the largest, ran at 60 frames a second on a laptop's own graphics.
- **Ref's pictures (2026-12-24, no run made for it):** built from the disc, each looked at beside its name, and in the app at phone and iPad size on hand-made saves with
  no demon beaten, Phalanx alone and all fifteen. Each demon's model is held to the disc's map files, and all the pictures to its other two folders, by
  `tools/pictures.test.ts` with `DES_MAP`, `DES_CHR` and `DES_MENU` set.
- **The list of enemies (2026-12-24, no run made for it):** the health it gives, a row's by its level's rate, is the printed guide's for the demons it was compared on (Phalanx, Tower Knight, Penetrator, Armor
  Spider, Flamelurker, Dragon God, Fool's Idol, Maneater, Storm King; one is a point off, the Tower Knight's) and for three others (the Red Eye Knight of the palace, the Reaper, the Storm Beast), whose souls match too; in dslv02 it is what the game held, less the
  tendency's part. The game holding a kind by its table row is dslv02's.
- Unit tests: `source.test.ts` (the decoder on hand-made memory), `pack.test.ts`, and `tools/*.test.ts` (the maps and pictures, on a hand-made disc: `fixtures/fake-disc.ts`, `fixtures/fake-chr.ts`).

- **Missions' flags (2026-12-27, no run made for it):** the flag logs of desb01, desb02, desb04, dslv04 and mlive01, all of the Apollo save just past Phalanx, hold the Nexus's 30 and 8030, the palace's main gate's 0, and one flag alone of each person's run of states:
  Ostrava's 16005 (in hiding in part 2, which the scripts bring only after his thanks in part 1: whoever played that save had helped him), Biorr's 16060 (in his cell), Old King Doran's 16280 (on guard). The Nexus's flags of who isn't there are set for Freke, Yuria, Urbain, Biorr and Ostrava, as they should be in a save that has freed nobody.
  dslv04 read the same from the palace, in the Nexus's own bank. That save's next step is Stonefang Tunnel's.

### Untracked

`plugin/demons-souls/evidence.ts` lists these groups; `DES_TRACKED` turns one on once its
evidence is recorded here, in the same change. Until then the state leaves the group's fields
out. The route: the value on the game's screen in three snapshots from at least two saves, one
of them a change the game made itself (`.claude/rules/memory-offsets.md`, PS3).

| Group | Fields left out | Why | What would lift it |
|---|---|---|---|
| `character-tendency` | `characterTendency` | Matched the World Tendency page for a value set by an edit (des08); never changed by the game (desb06 and desb07 tried a fight in the Nexus; too few blows landed) | A run where the game changes it, then the page |
| (not a group) | the demons' souls carried | The records hold the Apollo save's two, 99 of each (an edited count; ds23 to ds31), but none of the inventory's seven tabs lists them (the first two scrolled to their ends in ds28 and ds29; the other five in ds26, ds30 and ds31); the own save has none | A save holding a demons' soul the game got itself, its inventory read |
