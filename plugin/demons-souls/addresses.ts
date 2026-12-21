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

/** The pointer whose target holds the player's game data at +8 (Soulbrandt's `kPgdRoot`). */
export const PGD_ROOT = 0x01b4f21c;
export const PGD_ROOT_OFFSET = 0x8;

/** The word holding the table-of-contents pointer the event-flag manager is reached from. */
export const FLAGS_TOC = 0x019ad72c;
/** The table-of-contents slot, back from that pointer, holding the manager's pointer. */
export const FLAGS_TOC_SLOT = -0x8000;
/** The current area's word in the event-flag manager. */
export const FLAGS_AREA = 0x3ad0;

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
export const EQUIP = {
    /* the item ids worn in the two ring slots, NO_ITEM for an empty one */
    ring1: 0x1d4,
    ring2: 0x1d8,
} as const;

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
