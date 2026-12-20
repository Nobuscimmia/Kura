// Kura - preload bridge. Whitelisted IPC only; no Node APIs leak to the renderer.
const { contextBridge, ipcRenderer } = require('electron');

const CHANNELS = new Set([
  'db:all', 'db:get', 'db:run', 'db:tx',
  'secure:set', 'secure:get',
  'device:info',
  'shell:open',
  'photo:save', 'photo:delete',
  'file:pickText', 'file:saveText', 'file:saveBinary',
  'table:import', 'table:exportXlsx',
  'imgcache:get', 'imgcache:put',
  'sync:writeSnapshot', 'sync:readSnapshot',
  'lan:start', 'lan:stop', 'lan:status', 'lan:clearReceived', 'lan:connect',
  'cloud:pickFolder', 'cloud:scan', 'cloud:publish',
  'qr:make',
  'net:fetch',
]);

contextBridge.exposeInMainWorld('kuraNative', {
  invoke(channel, payload) {
    if (!CHANNELS.has(channel)) return Promise.reject(new Error('channel not allowed: ' + channel));
    return ipcRenderer.invoke(channel, payload || {});
  },
});
