/*
 * Who stands where: the named people the disc places in each world, by the world's number and the character's
 * entity id. The ids are the map files' own (each part's `mapstudio/*.msb`), and who each is comes from the
 * game's character table (`npcparam.param`, whose rows are named), told in the game's English names.
 * No places here: where they stand is read live (characters.ts).
 *
 * The black phantoms made after some of them are not them, and stay enemies.
 */

/** One person: the same wherever they turn up, so met once is met. */
export interface DesPersonHere {
    readonly id: string;
    readonly name: string;
}

export const DES_PEOPLE_NAMES = {
    maiden: 'The Maiden in Black',
    monumental: 'The Monumental',
    crestfallen: 'Crestfallen Warrior',
    boldwin: 'Blacksmith Boldwin',
    thomas: 'Stockpile Thomas',
    freke: 'Sage Freke',
    apprentice: "Freke's Apprentice",
    ostrava: 'Ostrava of Boletaria',
    biorr: 'Biorr of the Twin Fangs',
    yuria: 'Yuria, the Witch',
    yurt: 'Yurt, the Silent Chief',
    patches: 'Patches, the Hyena',
    urbain: 'Saint Urbain',
    'follower-1': 'Follower of God',
    'follower-2': 'Follower of God',
    'follower-3': 'Follower of God',
    mephistopheles: 'Mephistopheles',
    miralda: 'Executioner Miralda',
    doran: 'Old King Doran',
    'dregling-merchant': 'Dregling Merchant',
    satsuki: 'Satsuki',
    blige: 'Graverobber Blige',
    rydell: 'Lord Rydell',
    mistress: 'Once Royal Mistress',
    'filthy-woman': 'Filthy Woman',
    selen: 'Selen Vinland',
    garl: 'Garl Vinland',
    ed: 'Blacksmith Ed',
    'filthy-man': 'Filthy Man',
    scirvir: 'Scirvir, the Wanderer',
} as const;
export type PersonId = keyof typeof DES_PEOPLE_NAMES;

/** World number (an area word's top byte) → entity id → who. */
export const DES_PEOPLE_HERE: Readonly<Record<number, Readonly<Record<number, PersonId>>>> = {
    /* the Nexus */
    1: {
        611: 'crestfallen',
        613: 'monumental',
        615: 'maiden',
        617: 'freke',
        619: 'yurt',
        680: 'mephistopheles',
        681: 'apprentice',
        682: 'follower-1',
        683: 'follower-2',
        684: 'follower-3',
        687: 'thomas',
        688: 'ostrava',
        689: 'yuria',
        690: 'urbain',
        693: 'patches',
        694: 'boldwin',
        695: 'biorr',
    },
    /* Boletarian Palace */
    2: {
        620: 'ostrava',
        621: 'ostrava',
        622: 'biorr',
        623: 'dregling-merchant',
        624: 'ostrava',
        625: 'yuria',
        626: 'ostrava',
        627: 'biorr',
        628: 'miralda',
        679: 'dregling-merchant',
        691: 'dregling-merchant',
        697: 'doran',
        698: 'biorr',
    },
    /* the Shrine of Storms */
    3: { 633: 'blige', 635: 'urbain', 636: 'patches', 637: 'satsuki', 638: 'satsuki', 678: 'blige' },
    /* the Tower of Latria */
    4: { 640: 'freke', 641: 'mistress', 644: 'yurt', 646: 'rydell' },
    /* the Valley of Defilement */
    5: { 650: 'filthy-woman', 651: 'garl', 652: 'selen', 677: 'filthy-woman' },
    /* Stonefang Tunnel */
    6: { 660: 'ed', 661: 'scirvir', 662: 'patches', 663: 'filthy-man', 676: 'filthy-man' },
};

/** The person a character of this world is, or undefined for anyone else. */
export function personHere(world: number, entity: number): DesPersonHere | undefined {
    const id = DES_PEOPLE_HERE[world]?.[entity];
    return id === undefined ? undefined : { id, name: DES_PEOPLE_NAMES[id] };
}
