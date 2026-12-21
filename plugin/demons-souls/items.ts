/*! Derived from jij3x/DemonSave-PS3 (MIT, Copyright (c) 2026 jij3x): its item ids and names */
/*
 * Committed as ids and names only ("ids commit", "item names are fine": data-licensing.md), not
 * because the source is MIT; nothing else from these files (no values) is used.
 * The items the pack names, by the id the game keeps in an inventory record (addresses.ts): ids
 * and names only, facts like an address (.claude/rules/data-licensing.md: ids commit, item names
 * are fine). The ids and names are jij3x/DemonSave-PS3's `data/rings.json` and `data/goods.json` (the key items, type 12/3)
 * (MIT; it credits Wulf2k/DeS-SaveEdit and the Demon's Souls wiki), whole; the few a run's
 * screen showed against their ids are named in the README's Verification, the rest untested. Ring 122 is left out: the table names it nothing.
 */

/** [the game's id, the catalogue id, the name] */
export type DesItem = readonly [number, string, string];

export const DES_RINGS: readonly DesItem[] = [
    [100, 'ring-of-great-strength', 'Ring of Great Strength'],
    [101, 'ring-of-herculean-strength', 'Ring of Herculean Strength'],
    [102, 'clever-rats-ring', "Clever Rat's Ring"],
    [103, 'dull-rats-ring', "Dull Rat's Ring"],
    [104, 'eternal-warriors-ring', "Eternal Warrior's Ring"],
    [105, 'fragrant-ring', 'Fragrant Ring'],
    [106, 'regenerators-ring', "Regenerator's Ring"],
    [107, 'ring-of-flame-resistance', 'Ring of Flame Resistance'],
    [108, 'ring-of-poison-resistance', 'Ring of Poison Resistance'],
    [109, 'ring-of-magical-sharpness', 'Ring of Magical Sharpness'],
    [110, 'ring-of-magical-dullness', 'Ring of Magical Dullness'],
    [111, 'ring-of-magical-nature', 'Ring of Magical Nature'],
    [112, 'ring-of-sincere-prayer', 'Ring of Sincere Prayer'],
    [113, 'cling-ring', 'Cling Ring'],
    [114, 'friends-ring', "Friend's Ring"],
    [115, 'foes-ring', "Foe's Ring"],
    [116, 'thiefs-ring', "Thief's Ring"],
    [117, 'graverobbers-ring', "Graverobber's Ring"],
    [118, 'cats-ring', "Cat's Ring"],
    [119, 'ring-of-the-accursed', 'Ring of the Accursed'],
    [120, 'ring-of-avarice', 'Ring of Avarice'],
    [121, 'ronins-ring', "Ronin's Ring"],
    [123, 'masters-ring', "Master's Ring"],
    [124, 'ring-of-devout-prayer', 'Ring of Devout Prayer'],
    [125, 'ring-of-gash-resistance', 'Ring of Gash Resistance'],
    [126, 'ring-of-disease-resistance', 'Ring of Disease Resistance'],
];
export const DES_KEYS: readonly DesItem[] = [
    [8, 'iron-ring-of-keys', 'Iron Ring of Keys'],
    [9, 'copper-key', 'Copper Key'],
    [10, 'prison-of-hope-1f-key', 'Prison of Hope, 1F Key'],
    [11, 'prison-of-hope-2f-key', 'Prison of Hope, 2F Key'],
    [12, 'prison-of-hope-3f-key', 'Prison of Hope, 3F Key'],
    [13, 'prison-of-hope-4f-key', 'Prison of Hope, 4F Key'],
    [14, 'prison-of-hope-wardens-key', "Prison of Hope, Warden's Key"],
    [35, 'mausoleum-key', 'Mausoleum Key'],
    [36, 'bloody-iron-key', 'Bloody Iron Key'],
    [39, 'prison-of-hope-1f-cell-key', 'Prison of Hope, 1F Cell Key'],
    [40, 'prison-of-hope-2f-w-cell-key', 'Prison of Hope, 2F W. Cell Key'],
    [41, 'prison-of-hope-3f-cell-key', 'Prison of Hope, 3F Cell Key'],
    [42, 'prison-of-hope-4f-cell-key', 'Prison of Hope, 4F Cell Key'],
    [43, 'prison-of-hope-2f-e-cell-key', 'Prison of Hope, 2F E. Cell Key'],
    [44, 'prison-of-hope-special-key', 'Prison of Hope, Special Key'],
    [99, 'augite-of-souls', 'Augite of Souls'],
];
