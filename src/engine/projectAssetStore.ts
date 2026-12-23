import type { ImportedGlbAsset } from '../lib/types';

const DB_NAME = 'omini-ai-project-assets';
const DB_VERSION = 1;
const STORE_NAME = 'glb-assets';
const MAX_STORED_BYTES = 250 * 1024 * 1024;

interface StoredGlbRecord {
  id: string;
  asset: Omit<ImportedGlbAsset, 'url'>;
  blob: Blob;
  storedAt: number;
}

function openAssetDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open project asset storage.'));
    request.onblocked = () => reject(new Error('Project asset storage is blocked by another browser tab.'));
  });
}

export async function storeGlbAsset(asset: ImportedGlbAsset, file: Blob): Promise<void> {
  if (!file.size || file.size > MAX_STORED_BYTES) {
    throw new Error('GLB file is empty or exceeds the 250 MB local storage limit.');
  }
  const header = new DataView(await file.slice(0, 12).arrayBuffer());
  if (header.byteLength < 12 || header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== file.size) {
    throw new Error('Only structurally valid GLB 2.0 files can be saved in the project asset library.');
  }
  const record: StoredGlbRecord = {
    id: asset.id,
    asset: {
      id: asset.id,
      name: asset.name.slice(0, 180),
      scale: asset.scale,
      position: [...asset.position] as [number, number, number],
      ...(asset.source ? { source: asset.source } : {}),
    },
    blob: file,
    storedAt: Date.now(),
  };
  const db = await openAssetDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Could not save imported asset.'));
      tx.onabort = () => reject(tx.error ?? new Error('Asset save was cancelled.'));
    });
  } finally {
    db.close();
  }
}

export async function listStoredGlbAssets(): Promise<Array<{ asset: Omit<ImportedGlbAsset, 'url'>; blob: Blob }>> {
  const db = await openAssetDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).getAll();
      request.onsuccess = () => {
        const records = (request.result as StoredGlbRecord[])
          .filter((record) => record?.blob instanceof Blob && record.blob.size > 0 && record.blob.size <= MAX_STORED_BYTES)
          .sort((a, b) => a.storedAt - b.storedAt);
        resolve(records.map(({ asset, blob }) => ({ asset, blob })));
      };
      request.onerror = () => reject(request.error ?? new Error('Could not read stored assets.'));
    });
  } finally {
    db.close();
  }
}

export async function deleteStoredGlbAsset(id: string): Promise<void> {
  const db = await openAssetDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Could not remove stored asset.'));
      tx.onabort = () => reject(tx.error ?? new Error('Asset removal was cancelled.'));
    });
  } finally {
    db.close();
  }
}
