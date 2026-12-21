# Demon's Souls

From the maintainer's brief for gameslate-ps3#1 (2026-12-14): the phase and the place at least,
then soul level, souls and HP as the evidence backs, and everything not confirmed on the game's
screen shipped as not tracked.

- **DES-01** The app says whether the game is at its title (its menus and the profile list
  included) or in play (the maintainer, 2026-12-14). Loading screens, cutscenes and the in-game
  menu read as play: no run has found what tells them apart (README, Limitations).
- **DES-02** The app names where the player is: the Nexus, the Tutorial, or the world the HUD
  names (Boletarian Palace, Stonefang Tunnel, Tower of Latria, Shrine of Storms, Valley of
  Defilement) for each of its areas a run has confirmed, and an area not tracked yet for a word no
  run has confirmed (the maintainer asked for the world and its area, 2026-12-14; the game's HUD
  names only the world, so that is what the app names).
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
- **DES-06** The Inventory shows the rings and key items the player carries, as
  the inventory screen's tabs list them; an item carried that the pack doesn't name is left out,
  never shown as another (the brief of 2026-12-21: "equipment and inventory the player holds").
- **DES-07** The Inventory and the AI name the rings worn, as the equipment screen and the Status
  screen's "Rings" show them; a worn ring the pack can't name is named to the AI by its id, never
  dropped
  (the brief of 2026-12-21; `.claude/rules/fail-loud.md`, "The game's own value").
