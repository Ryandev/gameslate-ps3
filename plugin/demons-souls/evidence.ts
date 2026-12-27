/*
 * Which of the values the Demon's Souls decoder reads ship as tracked. A group ships only once
 * the README's Verification names its evidence on the PS3's route (memory-offsets.md, PS3:
 * shared saves first): the value matching the game's own screen in three snapshots from at least
 * two saves, one of them a change the game made itself. Until then `desState` leaves the group's
 * fields out of the state (unknown, never 0), and the README's "Untracked" table says what run
 * would lift it. The phase and the place aren't a group: a state has to name them, so the pack
 * ships once its runs confirm them. Turn a group on by adding it to `DES_TRACKED` in the change
 * that records its evidence.
 *
 * `story` is the exception, shipped without that evidence (2026-12-27). Seen set, in five logs of one save, just past the
 * palace's first demon: the Nexus reached, the archstones open, the main gate raised, and Ostrava's state after part 1. Not one was
 * seen to change. Every other mark rests on the disc's own scripts: which flag they set, and what by their own names it means
 * (scripts.test.ts, with DES_SCRIPTS set). The flags are read as those of `demons` and `ways` are, whose place was proved on
 * screen, so what is unproved is a flag's meaning, not where it lies. The README's rows and Caveats say untested in play, and stay
 * so until a run sees a gate raised or somebody freed; so does Missions' line in `support.json`.
 */

export const DES_EVIDENCE_GROUPS = [
    /* souls held (PGD +0x78): the HUD's count, bottom right */
    'souls',
    /* HP now and its maximum (PGD +0x0C, +0x10): the Status screen's "HP n/m", the HUD's red bar */
    'hp',
    /* MP now and its maximum (PGD +0x18, +0x1C): the Status screen's "MP n/m" */
    'mp',
    /* stamina now and its maximum (PGD +0x28, +0x2C): the Status screen shows the maximum, the HUD's
     * green bar the value now against it */
    'stamina',
    /* the eight stats and the soul level they make (PGD +0x38): the Status screen and the profile list */
    'stats',
    /* the rings and key items carried (the inventory's count at PGD +0x1FC, its records through the pointer at +0x204): the
     * inventory screen */
    'inventory',
    /* the two rings worn (PGD +0x1D4, +0x1D8): the equipment screen and the Status screen's "Rings" */
    'equipment',
    /* the weapons, ammunition, armour, consumables and upgrade materials carried, and how many of
     * the counted ones, from the same records as `inventory`: the inventory screen's tabs */
    'gear',
    /* the weapons and ammunition in hand and the armour worn (PGD +0x1A8 to +0x1CC): the
     * equipment screen; only with `gear`, whose records tell what's carried */
    'worn',
    /* the demons beaten: each one's event flag (addresses.ts, DEMON_FLAG), set by the game's own
     * scripts at its death; the Nexus archstone lists a world's places as its demons fall. With them, by flags of the
     * same block and of the banks after it, whose fight has begun (fights.ts) and which worlds were visited (reach.ts) */
    'demons',
    /* each world's tendency, as the game has it in use: the archstones on the pause menu's World Tendency page */
    'world-tendency',
    /* the character's own: the figure in the middle of that page */
    'character-tendency',
    /* where the player stands and faces: a walk on the screen against the read */
    'position',
    /* a cutscene playing (its player's slots) or a world loading (no character, no cutscene player), told
     * from play: the screen's scene and its NOW LOADING. While off, both read as play */
    'scenes',
    /* the treasures taken in the world in play: each one's event flag (treasures.ts), set as the
     * player examines what it lies on */
    'treasures',
    /* the doors opened, fog gates passed and levers pulled in the world in play: the event flags its own
     * scripts open them by on a load (ways.ts) */
    'ways',
    /* the people and enemies in play, where they stand: the world's list of characters against who the screen
     * shows beside the player, and one struck down gone from it */
    'characters',
    /* how far the story and the people's errands have got (story-marks.ts): event flags of the same block, and of the
     * banks of the worlds the player isn't in */
    'story',
] as const;

export type DesEvidenceGroup = (typeof DES_EVIDENCE_GROUPS)[number];

export const DES_TRACKED: ReadonlySet<DesEvidenceGroup> = new Set<DesEvidenceGroup>([
    'souls',
    'hp',
    'mp',
    'stamina',
    'stats',
    'inventory',
    'equipment',
    'gear',
    'worn',
    'demons',
    'world-tendency',
    'position',
    'scenes',
    'treasures',
    'ways',
    'characters',
    'story',
]);

/** Every group on: for decoder tests, and for the evidence runs that will lift them. */
export const DES_ALL_GROUPS: ReadonlySet<DesEvidenceGroup> = new Set(DES_EVIDENCE_GROUPS);
