// Kura platform resolver.
// The core imports ONLY this module. Platform differences live in the adapters.
import * as electronAdapter from './electron/index.js';
import * as capacitorAdapter from './capacitor/index.js';

const isCapacitor = typeof window !== 'undefined' && !!window.Capacitor;
const impl = isCapacitor ? capacitorAdapter : electronAdapter;

export const platform = impl.platform;
