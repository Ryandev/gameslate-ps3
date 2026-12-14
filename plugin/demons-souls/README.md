---
gameId: demons-souls
title: "Demon's Souls"
builds:
  - id: BLES00932.01.00
    label: European disc, version 01.00, no update installed
    verification: shared_save
map:
  status: open
  assetSource: none
  geometry: none
  layers: none
  controls:
    panZoom: false
    rotate2d: false
    tilt3d: false
  player:
    position: false
    heading: false
    roomOrFloor: false
  actors:
    enemies: none
    npcs: none
    rivalsOrPlayers: none
  pins:
    exits: false
    collectiblesOrItems: false
    objectives: false
    pointsOfInterest: false
    autoHideCollected: false
    customNotes: false
    wayfinding: false
panels:
  vitals: [hp, hpMax, souls, soulLevel, mp, mpMax, stamina, staminaMax]
  inventory:
    items: none
    equipment: false
    counters: true
    icons: none
  missions:
    main: false
    side: false
    collectibles: false
  reference: []
  timelines: false
  ai:
    stateFacts: true
    chips: false
    curatedHints: false
    wayfindNudges: false
---

# Demon's Souls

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
- The current area, 0x3AD0 into the event-flag manager reached from the word at 0x019AD72C:
  Soulbrandt's `des_seamless_game.cpp`. Only the two words a run saw name a place; the other
  worlds' numbers are a lead (DemonSave-PS3's `warps.json`, which took them from
  Wulf2k/DeS-SaveEdit, no licence: never its warp positions), read as top byte the world and next
  the area.

Soulbrandt is MIT (its own code only) and DemonSave-PS3 MIT: only addresses and a save layout
are used, facts about the game, so no code notice is needed. There is no asset code: no icons or map are built from the disc.

## Map

No map yet (`status: open`): the pack names the Nexus and the Tutorial (the five worlds' areas
wait on a run in each), nothing draws them, and the player's position isn't read.

## Vitals, Inventory, Missions & Reference

Read live: HP and its maximum (as the Status screen's "HP n/m" and the HUD's red bar) and the
souls held (the HUD's count). Soul level, the eight stats, MP and stamina are declared but not
tracked yet (Untracked below). The place is the Nexus or the Tutorial, Menus at the title, its
menus and the profile list, and "an area not tracked yet" in the five worlds (Untracked below). The AI is told the place, the
souls and HP.

### Feature checks

| Feature | Where | State |
|---|---|---|
| Title or play | the status strip | read live |
| Where the player is | the location, all tabs | read live |
| HP | the Vitals strip, the Character counters | read live |
| Souls | the top row, the Character counters | read live |
| Soul level, stats, MP, stamina | the top row, the Character and Stats counters | not tracked yet |

## Limitations

- **Not tracked:** soul level and the stats, MP, and stamina (each matched the Status screen in
  both saves, but no run changed them): the Untracked table. The app shows them as not tracked
  rather than as 0.
- **Not shown:** a map and the player's position, the inventory and equipment, world and
  character tendency, the bosses beaten, missions and the reference guide.
- **Can be wrong:** loading screens, cutscenes and the in-game menu read as play: no run found
  what tells them apart; the place is set as soon as a save starts loading. Only the Nexus and
  the Tutorial have been seen in memory, so the five worlds read as "an area not tracked yet",
  as would a wrong area word. HP's maximum is the one in effect; the runs never showed soul form, where
  it differs from the body's.
- **Not supported:** the US, Japanese and Asian discs, a game with an update installed, the
  PS5 remake.

## Verification

- **Saves on the gaming PC (2026-12-14, `BLES00932.01.00`), `verification: shared_save`: one
  save shared online and the maintainer's own (below), not two shared saves.** No
  TAS exists for the game and RPCS3 can't replay input; the runs load saves in RPCS3's headless
  profile (its own `dev_hdd0`, never the player's), through planned presses written before each
  run and followed blind (`verify/demons-souls-*`, screens read after; `verify/README.md`). The emulator ran the
  pinned disc: every run started the Steam shortcut's command, whose `EBOOT.BIN` is the one
  `gameslate drive sha1` read for the pin (checked again 2026-12-14 after the runs), and the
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
- Shipped from these: the phase and the place (every run: the title's area in ds1 to ds8, the
  Nexus in ds1, ds6 and ds8, the Tutorial in ds2 to ds7; through the pack itself in ds7 and ds8; the game moved them itself from the title
  into play), **HP** (ds3, ds5, ds6, ds7: 659/659, 637/659, 593/659, 549/659, 329/659, 99999/99999;
  the hits in ds5 and ds7) and **souls** (ds1, ds3, ds5, ds6, ds7: 0, 2, 999999999; the kill in ds5 and ds7).
- The soul level is the eight stats' sum less 80: 86 → 6 and 792 → 712 on two saves of two
  classes (Soldier, Knight), as the profile list and Status screen show.
- Unit tests: `source.test.ts` (the decoder on hand-made memory), `pack.test.ts`.

### Untracked

`plugin/demons-souls/evidence.ts` lists these groups; `DES_TRACKED` turns one on once its
evidence is recorded here, in the same change. Until then the state leaves the group's fields
out. The route: the value on the game's screen in three snapshots from at least two saves, one
of them a change the game made itself (`.claude/rules/memory-offsets.md`, PS3).

| Group | Fields left out | Why | What would lift it |
|---|---|---|---|
| `stats` | the eight stats, `soulLevel` | Matched the Status screen and the profile list in both saves (ds3, ds6), never changed | A run that levels up at the Maiden in Black |
| `mp` | `mp`, `mpMax` | Matched the Status screen in both saves (57/57, 99999/99999), never changed | A save with a spell, and a run that casts it |
| `stamina` | `stamina`, `staminaMax` | The maximum matched the Status screen in both saves; the current value only shows as a bar (ds6's swing moved 0x28, the word read as now) | A check of the green bar's length against the value across swings |
| (the place) | the five worlds' areas, read as `elsewhere` | Only the Nexus's and the Tutorial's words were seen in memory | A save in each world, its area word read against the HUD's area name |
