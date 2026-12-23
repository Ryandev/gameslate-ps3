import type { PluginAssetsModule } from '@gameslate/sdk/plugin';
import { desExtractor } from './demons-souls/tools/assets.js';

/* What the cog's extraction jobs build from the player's own discs: Demon's Souls' maps. */
const plugin: PluginAssetsModule = {
    id: 'ps3',
    extractors: new Map([['demons-souls', desExtractor]]),
};
export default plugin;
