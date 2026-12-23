// The fields of a decrypted Demon's Souls save that ds-edit.mjs changes: the offsets in USER.DAT (a stat has two copies,
// the base and the one with equipment). Offsets: jij3x/DemonSave-PS3's savefile/layout.rs (MIT).
const s32 = (...at) => ({ type: 's32', at });
const f32 = (...at) => ({ type: 'f32', at });
const u8 = (...at) => ({ type: 'u8', at });
const place = position => ({ type: 'f32', position });

export const FIELDS = {
    world: u8(0x4),
    block: u8(0x5),
    hp: s32(0x50),
    hpMax: s32(0x54),
    hpBase: s32(0x58),
    mp: s32(0x5c),
    mpMax: s32(0x60),
    mpBase: s32(0x64),
    stamina: s32(0x6c),
    staminaMax: s32(0x70),
    staminaBase: s32(0x74),
    vitality: s32(0x7c, 0x80),
    intelligence: s32(0x84, 0x88),
    endurance: s32(0x8c, 0x90),
    strength: s32(0x94, 0x98),
    dexterity: s32(0x9c, 0xa0),
    magic: s32(0xa4, 0xa8),
    faith: s32(0xac, 0xb0),
    luck: s32(0xb4, 0xb8),
    souls: s32(0xbc),
    levelsBought: s32(0xcc),
    phantom: u8(0xd3),
    /* the fifth quick item, the one the Apollo save has in hand: its id (its inventory record is its own field) */
    quick5: s32(0x2d0),
    /* world and character tendency, white above 0 and black below. A world has two floats: the one in use, then the
     * player's own, which a load into the Nexus copies over it (run des06: an edit of the first alone was gone) */
    tendencyCharacter: f32(0x1ebf0),
    tendencyPalace: f32(0x1ec00, 0x1ec04),
    tendencyShrine: f32(0x1ec08, 0x1ec0c),
    tendencyLatria: f32(0x1ec10, 0x1ec14),
    tendencyValley: f32(0x1ec18, 0x1ec1c),
    tendencyStonefang: f32(0x1ec20, 0x1ec24),
    x: place(0),
    y: place(4),
    z: place(8),
    facing: place(20),
};

/** Where the character's position starts: the table moves with what precedes it, and a half-word says how far. */
export const positionAt = b => 0x21ae3 + b.readUInt16BE(0x21ae1);
