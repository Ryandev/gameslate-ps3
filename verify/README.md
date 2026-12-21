# Verify routes

`gameslate-plugin verify verify/<route>.json` runs the game to a known moment and checks what a
local GameSlate daemon reports (and the emulator's own memory reads) against the file. The
`verify-gameslate-plugin` skill (`.claude/skills/`) is the how-to; this folder holds what its
routes need. Screenshots a run writes here (`*.png`) are game-derived and git-ignored.

| File | What it is | Run with |
|---|---|---|
| `<route>.json` | A route: the emulator command, steps to the moment (`press`, `waitFor` a peeked value), then `expect` (phase, location, counters, ranges). Machine paths are `${NAME}`s, never written in: `tools/verify-specs.test.ts` parses every spec with them set and fails when one runs without them, or names a variable `.env.local.example` doesn't list. | `gameslate-plugin verify verify/<route>.json` |
| `<route>.steps` | A boot recipe for an attract run: timed presses from power-on, one per line (`# comments`), written before the run and followed blind. Screenshots are read after the run, to correct the recipe for the next one, never to choose a press during it. | `gameslate drive attract <rom> <frames> --steps-file verify/<route>.steps` |
| `<route>.pokes` | Planned writes for "poke and watch" (N64 under BizHawk): `<frame>:<u8\|u16\|u32\|f32>@0x80…=<value>[:hold]`, a poke a line, `#` comments, the rest of a line its reason. The screen then shows whether an address is what the pack says. Poked snapshots are filed apart and marked; they are never the game's own state. | `gameslate drive tas … --poke-file verify/<route>.pokes` (`drive attract` takes it too) |
| `demons-souls-load.steps` | Demon's Souls' boot recipe on the gaming PC: power-on through the auto-save notice, the intro, the title's Load Game, the server and offline notices, to the first profile. The save goes into the headless RPCS3 profile first (`gs-game save-import <folder>`, never the player's `dev_hdd0`). | `gs-game headless "Demon"`, then `gs-game recipe "Demon" verify/demons-souls-load.steps` on the PC |
| `demons-souls-*.seq` | Demon's Souls' evidence runs: the same boot, then planned presses (`press <buttons>`, `key <X key> <seconds>` for the left stick on W A S D, `wait <s>`), `snap <name>` (a screenshot and the guest's memory at once) and `bracket <name> <guest hex> <bytes>` (one range read just before and just after a screenshot, for a value that moves faster than a snap: stamina). Written before each run, followed blind. `demons-souls-area.seq` loads a save and snaps through the load; `demons-souls-archstone.seq` touches the archstone at a world's start and returns to the Nexus. `demons-souls-archstone-in.seq` goes on from the Nexus back into the world through its archstone; `demons-souls-stamina-empty.seq` swings until the bar is spent. `demons-souls-worn.seq` walks the inventory's tabs, uses a quick item, takes the helmet off and moves the first hand's weapon to the left; `demons-souls-slots.seq` fills the second hands from their lists and unequips the chest, gauntlets, leggings, arrows and bolts. | `tools/ps3-headless/ds-start.sh`, then `tools/ps3-headless/ds-seq.sh <run> <file>`, or `ds-run.sh <run> <save folder> <file>` for the import, boot, run, stop and the leads read from each snap, all copied to `~/.cache/gameslate-dev/ds/` on the PC (the scripts say how). `ds-place.mjs` moves a decrypted save to a warp from DemonSave-PS3's table (kept in the scratchpad) |
| `retroarch-pad.cfg` | Appended to RetroArch's config (`--appendconfig "${RETROARCH_PAD_CONFIG}"`): buttons arrive over UDP and the game keeps running unfocused, so no window needs the keyboard. | named in a route's emulator command |

Set the variables in `.env.local` and export them before a run:
`set -a && . ./.env.local && set +a`. The driving commands are the core's (`gameslate drive`,
`docs/emulator-driving.md` (in the core repo)); a PS1 game replays a TAS in BizHawk where
TASVideos has a movie for it (pokes and presses too), and has attract runs (no pokes or presses)
where it hasn't.
