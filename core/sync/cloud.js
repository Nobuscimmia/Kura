// Cloud-folder sync (v1.1, Pro). Kura never talks to any cloud API: the user
// points it at a folder their own client keeps in sync (Drive/Dropbox/
// OneDrive/Syncthing) - or a USB stick. Each device appends its own
// oplog_<deviceid>.json; photos are deduplicated by UUID filename.
import { platform } from '../../platform/index.js';
import { SyncLog, Photos, Meta, deviceId } from '../db/dao.js';
import { applyOps } from './merge.js';

export const getCloudFolder = () => Meta.get('cloud_folder');
export const setCloudFolder = (folder) => Meta.set('cloud_folder', folder);

export async function cloudSync() {
  const folder = await getCloudFolder();
  if (!folder) return { noFolder: true };
  const me = await deviceId();

  // pull: merge every other device's oplog
  const scan = await platform.cloud.scan(folder);
  let applied = 0;
  for (const { file, text } of scan.oplogs) {
    if (file === `oplog_${me}.json`) continue;
    try { applied += await applyOps(JSON.parse(text)); }
    catch (e) { console.warn('[kura cloud] bad oplog', file, e); }
  }

  // push: own oplog + photo exchange (both directions, main-side copy)
  const pub = await platform.cloud.publish({
    folder,
    deviceId: me,
    oplogText: JSON.stringify(await SyncLog.all()),
    photoNames: await Photos.allFilenames(),
  });
  if (pub.locked) return { locked: true };
  return { ok: true, applied, pushed: pub.pushed, pulled: pub.pulled };
}
