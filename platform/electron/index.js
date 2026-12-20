// Desktop adapter: everything goes through the preload IPC bridge.
const native = (channel, payload) => window.kuraNative.invoke(channel, payload);

export const platform = {
  name: 'desktop',

  db: {
    all: (sql, params = []) => native('db:all', { sql, params }),
    get: (sql, params = []) => native('db:get', { sql, params }),
    run: (sql, params = []) => native('db:run', { sql, params }),
    tx: (stmts) => native('db:tx', { stmts }),
  },

  secure: {
    set: (key, value) => native('secure:set', { key, value }),
    get: (key) => native('secure:get', { key }),
    remove: (key) => native('secure:set', { key, value: null }),
  },

  device: {
    info: () => native('device:info', {}),
  },

  photos: {
    // dataBase64 without the data: prefix
    save: (dataBase64, ext) => native('photo:save', { dataBase64, ext }),
    remove: (filename) => native('photo:delete', { filename }),
    url: (filename) => `kura-photo://${encodeURIComponent(filename)}`,
  },

  files: {
    pickText: (filters) => native('file:pickText', { filters }),
    saveText: (defaultName, text, filters) => native('file:saveText', { defaultName, text, filters }),
    saveBinary: (defaultName, dataBase64, filters) => native('file:saveBinary', { defaultName, dataBase64, filters }),
    // spreadsheet import/export (xlsx native, csv as text)
    importTable: () => native('table:import', {}),
    exportXlsx: (defaultName, aoa) => native('table:exportXlsx', { defaultName, aoa }),
    canXlsx: true,
  },

  sync: {
    writeSnapshot: (manifest, data, oplog, photoNames, password) =>
      native('sync:writeSnapshot', { manifest, data, oplog, photoNames, password }),
    readSnapshot: (password) => native('sync:readSnapshot', { password }),
  },

  shell: {
    open: (url) => native('shell:open', { url }),
  },

  lan: {
    start: (payload) => native('lan:start', payload),
    stop: () => native('lan:stop', {}),
    status: () => native('lan:status', {}),
    clearReceived: () => native('lan:clearReceived', {}),
    // onProgress is a function: it cannot cross the IPC bridge
    connect: ({ onProgress, ...payload }) => native('lan:connect', payload),
  },

  cloud: {
    pickFolder: () => native('cloud:pickFolder', {}),
    scan: (folder) => native('cloud:scan', { folder }),
    publish: (payload) => native('cloud:publish', payload),
  },

  qr: {
    make: (text) => native('qr:make', { text }),
  },

  net: {
    // JSON-oriented fetch, allowlisted hosts only (see desktop/main.js)
    fetch: (url, opts = {}) => native('net:fetch', { url, ...opts }),
  },

  images: {
    cacheGet: (url) => native('imgcache:get', { url }),
    cachePut: (url, b64) => native('imgcache:put', { url, b64 }),
  },

  app: {
    onBack: () => {}, // hardware back button: Android only
    minimize: () => {},
  },
};
