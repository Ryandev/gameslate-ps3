import type { PluginModule } from '@gameslate/sdk/plugin';
import { desPack } from './demons-souls/pack.js';
import { desSource } from './demons-souls/source.js';

const plugin: PluginModule = { id: 'ps3', packs: [desPack], sources: [desSource] };
export default plugin;
