export type CustomWallpaper = { id: string; name: string; type: "image" | "video"; mime: string; createdAt: number; blob: Blob };
type WallpaperRecord = Omit<CustomWallpaper, "blob">;

const DATABASE = "crimson-os-wallpapers";
const STORE = "wallpapers";
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const ACCEPTED = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "video/mp4", "video/webm"]);

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open wallpaper storage."));
  });
}

export async function saveCustomWallpaper(file: File): Promise<WallpaperRecord> {
  if (!ACCEPTED.has(file.type)) throw new Error("Choose a PNG, JPG, WEBP, GIF, MP4 or WEBM file.");
  if (file.size > MAX_FILE_SIZE) throw new Error("Wallpaper files must be 50 MB or smaller.");
  const record: CustomWallpaper = {
    id: "custom-" + crypto.randomUUID(),
    name: file.name,
    type: file.type.startsWith("video/") ? "video" : "image",
    mime: file.type,
    createdAt: Date.now(),
    blob: file
  };
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not save wallpaper."));
  });
  db.close();
  return { id: record.id, name: record.name, type: record.type, mime: record.mime, createdAt: record.createdAt };
}

export async function listCustomWallpapers(): Promise<CustomWallpaper[]> {
  const db = await openDatabase();
  const records = await new Promise<CustomWallpaper[]>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as CustomWallpaper[]);
    request.onerror = () => reject(request.error ?? new Error("Could not read wallpapers."));
  });
  db.close();
  return records.sort((a, b) => a.createdAt - b.createdAt);
}

export async function deleteCustomWallpaper(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not delete wallpaper."));
  });
  db.close();
}
