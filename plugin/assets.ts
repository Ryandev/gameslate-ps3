import type { PluginAssetsModule } from '@gameslate/sdk/plugin';

/* What the cog's extraction jobs build from the player's own files: nothing yet (Demon's Souls'
 * README, Map). */
const assets: PluginAssetsModule = { id: 'ps3', extractors: new Map() };
export default assets;
