/*
 * Where Demon's Souls (BLES00932, version 01.00) keeps what the pack reads: 32-bit big-endian
 * guest addresses, read in RPCS3 through the core's PS3 platform. No decompilation exists, so
 * every address here began as a community lead (README, Builds) and counts only once the runs
 * the README's Verification names showed its value on the game's own screen
 * (.claude/rules/memory-offsets.md, PS3). Which values ship is evidence.ts's call.
 *
 * Two chains, both from the European build's own executable, and both re-read on every poll:
 *
 * - The player's game data (the "PGD"): a pointer at PGD_ROOT, then the word 8 bytes into what it
 *   points to. Lead: Soulbrandt's region table for BLES00932 (github.com/JonathanDC64/Soulbrandt,
 *   `port/regions/BLES00932.inc`, `kPgdRoot`). Its fields lie in the order the save file keeps
 *   them, 0x44 bytes earlier (jij3x/DemonSave-PS3's `layout.rs`, MIT).
 * - The current area: a word 0x3AD0 into the event-flag manager, found from the table of contents
 *   pointer at FLAGS_TOC (a word there, minus 0x8000, holds a pointer to the manager's pointer).
 *   Lead: Soulbrandt's `des_seamless_game.cpp` and `des_dev.cpp`.
 */

import type { DesBoss } from './manual-text.js';

/** The pointer whose target holds the player's game data at +8 (Soulbrandt's `kPgdRoot`). */
export const PGD_ROOT = 0x01b4f21c;
export const PGD_ROOT_OFFSET = 0x8;

/** The word holding the table-of-contents pointer the event-flag manager is reached from. */
export const FLAGS_TOC = 0x019ad72c;
/** The table-of-contents slot, back from that pointer, holding the manager's pointer. */
export const FLAGS_TOC_SLOT = -0x8000;
/** The current area's word in the event-flag manager. */
export const FLAGS_AREA = 0x3ad0;

/*
 * The event flags, at the start of the same manager: flag n is bit (n & 7) of byte (n >> 3),
 * 17,024 flags in FLAGS_BYTES (Soulbrandt's `des_seamless_game.cpp`, `kFlagCount` and
 * `kFlagBytes`). Flags 0-3199 and 8192-12287 belong to the world in play and are swapped on a load
 * into another world; the rest, the demons' among them, hold for the whole game.
 */
export const FLAGS_BYTES = 0x850;

/*
 * Every world's own flags 0 to 3199, a bank a world straight after the flags, in the order of the area words' top
 * byte from 1: where a load leaves the old world's and finds the new one's (Soulbrandt's `des_seamless_game.cpp`,
 * `kBank1`). The world in play's bank is as old as the load into it: its flags are the ones in play.
 */
export const WORLD_FLAGS = FLAGS_BYTES;
export const WORLD_FLAG_COUNT = 3200;
export const WORLD_FLAGS_STRIDE = WORLD_FLAG_COUNT / 8;
export const WORLD_FLAGS_BYTES = 8 * WORLD_FLAGS_STRIDE;

/*
 * The flag each demon's death sets, named by the game's own scripts on the disc: each block's area
 * script sets its demon's flag in the handler that clears the block, and the shared script's count
 * of demons beaten (`GetBossFlagCount`) reads these and the palace's last demon's (read on the
 * gaming PC, 2026-12-22; the ids only, no script text). The manual names fifteen (manual.ts leaves
 * the palace's last demon out), so those are the ones read. What the runs showed of each: README,
 * Verification (runs ccds1 to ccds3) and Caveats.
 */
export const DEMON_FLAG: Readonly<Record<DesBoss, number>> = {
    phalanx: 4096,
    'tower-knight': 4224,
    penetrator: 4360,
    'armor-spider': 6174,
    flamelurker: 6272,
    'dragon-god': 6400,
    'fools-idol': 5123,
    maneater: 5251,
    'old-monk': 5380,
    adjudicator: 4756,
    'old-hero': 4895,
    'storm-king': 4992,
    leechmonger: 5650,
    'dirty-colossus': 5770,
    'maiden-astraea': 5888,
};

/*
 * World and Character Tendency: the object 0x24 into the PGD root's target. Each value is a float from
 * -200 (black) to 200 (white), every other word (a second float a value, unnamed: 0 in every run).
 * Leads: Soulbrandt's `des_respec.cpp` (`kQwc`), the save's fields (DemonSave-PS3's `layout.rs`).
 */
export const TENDENCY_OFFSET = 0x24;
export const TENDENCY = {
    character: 0x08,
    /* the tendency in use, for areas 1 to 7 in turn (area 1 the Nexus): what the pause menu's World
     * Tendency page draws. The player's own copy is at +0x48, copied over this one by a load into the
     * Nexus, so a change made in a world shows here only then, as on the page */
    worlds: 0x10,
} as const;
export const TENDENCY_STRIDE = 8;
export const TENDENCY_AREAS = 7;
export const TENDENCY_BYTES = TENDENCY.worlds + TENDENCY_AREAS * TENDENCY_STRIDE;

/*
 * The player's character in the world: from CHARACTER_ROOT (Soulbrandt's `kChrMan`) by these offsets, each
 * read through the pointer before it: the character, its movement, its transform.
 */
export const CHARACTER_ROOT = 0x01b3d960;
export const CHARACTER_PATH = [0x1bc, 0x20, 0x10] as const;
/** In the transform: the turn about the vertical in radians, then x, y (up) and z, floats. */
export const TRANSFORM = { yaw: 0x04, x: 0x10, y: 0x14, z: 0x18 } as const;
export const TRANSFORM_BYTES = 0x1c;

/*
 * Everyone else in the world loaded: the manager CHARACTER_ROOT points at has a list of them, every part's of
 * the world, in the order the map files place them, the player and any other players left out (Soulbrandt's
 * `des_dev.cpp`; runs desb01 to desb05 matched it to the map files and to the screen).
 */
export const CHARACTER_LIST = 0x0c;
export const CHARACTER_COUNT = 0x14;
/** Past any world's by far: a count above it means the list is wrong. */
export const CHARACTERS_MOST = 2000;
/** In a character: whether it's in play (IN_PLAY) or only listed, as those of ground not loaded, the dead of an
 * earlier visit and people who aren't there are; its movement, whose transform is the player's shape; its side
 * (TEAM); the part whose map file places it, counted from 0; its row in the game's character table (`npcparam.param`), 0 for
 * one made as a player is; its entity id in the map files; its health now and at most. */
export const CHARACTER = { inPlay: 0x08, movement: CHARACTER_PATH[1], part: 0x54, param: 0x5c, team: 0x6c, entity: 0x320, hp: 0x3c4, hpMax: 0x3c8 } as const;
export const CHARACTER_BYTES = CHARACTER.hpMax + 4;
export const MOVEMENT_TRANSFORM = CHARACTER_PATH[2];
export const IN_PLAY = 2;
/** The health of a thing placed as an enemy: what fires a trap's bolts (run desb04). No creature a run has listed has so little. */
export const THING_HP = 1;
/** The side that attacks the player: hollows, soldiers, demons, black phantoms. */
export const TEAM_ENEMY = 6;

/*
 * The cutscene player (Soulbrandt's `kRemoMan`, in its European table): four slots, each a pointer to the
 * cutscene it plays, 0 for none.
 */
export const CUTSCENE_ROOT = 0x01b3a50c;
export const CUTSCENE_SLOTS = [0x28, 0x40, 0x58, 0x70] as const;
export const CUTSCENE_BYTES = 0x74;

/*
 * The block the player stands in, an area word like FLAGS_AREA's, which keeps the block the world was loaded
 * at when the player walks on into the next one (run des13). AREA_NONE while the game loads. Reached as FLAGS_AREA is: a
 * pointer to the table of contents, a slot back from it, the object (Soulbrandt's `des_seamless_game.cpp`, `kSmArea`).
 */
export const BLOCK_TOC = 0x019ad9ec;
export const BLOCK_TOC_SLOT = -0x7f08;
export const BLOCK_AREA = 0x2a8;

/** The area word outside a world: the title, its menus and the profile list. */
export const AREA_NONE = 0xffffffff;

/** Offsets into the player's game data, read in one block of PGD_BYTES. */
export const PGD = {
    /* each of HP, MP and stamina is three s32: now, the maximum in effect, the body's maximum
     * (the save's own order); the runs only saw the last two equal (body form, no rings). A word
     * sits between MP's and stamina's (0x24, 0 in every snapshot): ds6's swing took 0x28, not
     * 0x24, from 99999 to 99984 */
    hp: 0x0c,
    hpMax: 0x10,
    mp: 0x18,
    mpMax: 0x1c,
    stamina: 0x28,
    staminaMax: 0x2c,
    /* eight (base, with equipment) pairs of s32: Vitality, Intelligence, Endurance, Strength,
     * Dexterity, Magic, Faith, Luck, as the Status screen lists them */
    stats: 0x38,
    souls: 0x78,
} as const;

export const PGD_BYTES = 0x80;
export const STAT_STRIDE = 8;

/*
 * What the player carries, further into the same game data. The equipment lies in the save file's
 * order 0xE4 earlier (DemonSave-PS3's `layout.rs`, `EQUIP` from 0x28C); the inventory is an object
 * of its own here, whose records point elsewhere, in the save's record layout (`INV`, 32 bytes:
 * a category word, the item's id, how many). Found in run ds23's snapshots, where the Apollo
 * save's 37 records and its worn items sat at these offsets (README, Verification).
 */
/*
 * Each slot below was named on the equipment screen (the cursor's slot is named at its foot) with
 * its id read in the same snapshot, in both saves, and changed by the game on a press (runs ds30
 * to ds33, README, Verification): the own save's ids first, then the Apollo save's.
 */
export const EQUIP = {
    /* the four hands, in the save's order (the screen draws left 1, left 2, right 1, right 2); an
     * empty hand holds EMPTY_HAND.
     * left 1: Soldier's Shield 150800 / Kite Shield 150200; took the Broadsword in ds30, the Long
     * Sword+3 in ds31, emptied in ds32 */
    leftHand1: 0x1a8,
    /* right 1: Broadsword 20100 / Long Sword+3 20203; emptied when the left hand took them (ds30, ds31) */
    rightHand1: 0x1ac,
    /* left 2: empty / empty; took the Broadsword in ds32 */
    leftHand2: 0x1b0,
    /* right 2: Short Spear 70000 / Mail Breaker 10200; took the Soldier's Shield in ds32 */
    rightHand2: 0x1b4,
    /* the arrows and bolts readied, NO_ITEM for none. arrows: none / Arrow 160000, unequipped in
     * ds33; bolts: Bolt 170000 / none, unequipped in ds32 */
    arrows: 0x1b8,
    bolts: 0x1bc,
    /* the armour worn; an empty slot holds its BARE_ARMOUR id. The Plate set 100600 to 400600 /
     * the Fluted set 100700 to 400700; the helmet unequipped in ds30 and ds31, the chest, gauntlets
     * and leggings in ds32 and ds33 */
    helmet: 0x1c0,
    chest: 0x1c4,
    gauntlets: 0x1c8,
    leggings: 0x1cc,
    /* the item ids worn in the two ring slots, NO_ITEM for an empty one */
    ring1: 0x1d4,
    ring2: 0x1d8,
} as const;

/** The weapon slots, hands then ammunition, and the armour slots, as EQUIP names them. */
export const WEAPON_SLOTS = ['leftHand1', 'rightHand1', 'leftHand2', 'rightHand2', 'arrows', 'bolts'] as const;
export const ARMOUR_SLOTS = ['helmet', 'chest', 'gauntlets', 'leggings'] as const;
/** What an empty hand holds: the Bare Fists' id, which the equipment screen shows as no equipment. */
export const EMPTY_HAND = 100300;
/** What an empty armour slot holds: the bare head's, chest's, hands' and legs' ids, as each slot
 * read once unequipped (101700 in ds30 and ds31, the other three in ds32 and ds33). */
export const BARE_ARMOUR: ReadonlySet<number> = new Set([101700, 201700, 301500, 401500]);

/** How many inventory records are in use (u32). */
export const INVENTORY_COUNT = 0x1fc;
/** How many records the inventory has room for (u32; 2048 in every run). */
export const INVENTORY_CAPACITY = 0x200;
/** The pointer to the inventory's first record. */
export const INVENTORY_RECORDS = 0x204;
export const INVENTORY_RECORD = 0x20;
/** A record or a slot no item uses. */
export const NO_ITEM = 0xffffffff;
/** The category words: what kind of item a record holds. */
export const CATEGORY = { weapon: 0, armour: 0x10000000, ring: 0x20000000, goods: 0x40000000 } as const;

/* Where the game's executable starts in the guest: nothing a chain reads points below it (its
 * heap sits in user memory from 0x30000000). */
export const GUEST_MIN = 0x10000;
