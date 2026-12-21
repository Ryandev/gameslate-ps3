/*
 * Which of the values the Demon's Souls decoder reads ship as tracked. A group ships only once
 * the README's Verification names its evidence on the PS3's route (memory-offsets.md, PS3:
 * shared saves first): the value matching the game's own screen in three snapshots from at least
 * two saves, one of them a change the game made itself. Until then `desState` leaves the group's
 * fields out of the state (unknown, never 0), and the README's "Untracked" table says what run
 * would lift it. The phase and the place aren't a group: a state has to name them, so the pack
 * ships once its runs confirm them. Turn a group on by adding it to `DES_TRACKED` in the change
 * that records its evidence.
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
] as const;

export type DesEvidenceGroup = (typeof DES_EVIDENCE_GROUPS)[number];

export const DES_TRACKED: ReadonlySet<DesEvidenceGroup> = new Set<DesEvidenceGroup>(['souls', 'hp', 'stamina', 'inventory', 'equipment']);

/** Every group on: for decoder tests, and for the evidence runs that will lift them. */
export const DES_ALL_GROUPS: ReadonlySet<DesEvidenceGroup> = new Set(DES_EVIDENCE_GROUPS);
