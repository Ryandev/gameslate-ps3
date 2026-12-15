// ds-place.mjs <save folder> <out folder> <warps.json> <warp name>: a copy of a decrypted Demon's Souls save
// with its character moved to the warp (world, block, position, heading), in USER.DAT and 1USER.DAT, the two
// files that hold the character. The game loads the save where those bytes say, and its HUD names the place.
// Offsets: jij3x/DemonSave-PS3's savefile/layout.rs (MIT). The warp table is DemonSave-PS3's data/warps.json
// (its positions from Wulf2k/DeS-SaveEdit, no licence): read from the scratchpad, never committed, and the
// placed saves stay there too.
import fs from 'node:fs';
import path from 'node:path';

const [src, out, warpsFile, name] = process.argv.slice(2);
if (!name) throw new Error('usage: ds-place.mjs <save folder> <out folder> <warps.json> <warp name>');
const warp = JSON.parse(fs.readFileSync(warpsFile, 'utf8')).warps.find(w => w.name === name);
if (!warp) throw new Error(`no warp named ${name}`);
for (const k of ['world', 'block']) {
    if (!Number.isInteger(warp[k]) || warp[k] < 0 || warp[k] > 255) throw new Error(`${name}: ${k} ${warp[k]} isn't a byte`);
}
for (const k of ['x', 'y', 'z', 'rot']) {
    if (!Number.isFinite(warp[k])) throw new Error(`${name}: ${k} ${warp[k]} isn't a number`);
}
fs.cpSync(src, out, { recursive: true, errorOnExist: true, force: false });
/* the character's name (UTF-16) starts here; an empty one is an unused file */
const NAME_AT = 0xd5;
let placed = 0;
for (const file of ['USER.DAT', '1USER.DAT']) {
    const at = path.join(out, file);
    const b = fs.readFileSync(at);
    if (b.readUInt16LE(NAME_AT) === 0) continue;
    b[4] = warp.world;
    b[5] = warp.block;
    /* the position table moves with what precedes it: a half-word says where */
    const p = 0x21ae3 + b.readUInt16BE(0x21ae1);
    b.writeFloatBE(warp.x, p);
    b.writeFloatBE(warp.y, p + 4);
    b.writeFloatBE(warp.z, p + 8);
    b.writeFloatBE(warp.rot, p + 20);
    fs.writeFileSync(at, b);
    placed++;
    console.log(`${file}: world ${warp.world}, block ${warp.block}`);
}
/* both files unused: the copy would load where it was, and the run look placed */
if (placed === 0) throw new Error(`${src}: no file holds a character`);
