export type EntryKind = "folder" | "file";
export type EntryContent = string | Blob;
export type VirtualEntry = {
  path: string;
  name: string;
  kind: EntryKind;
  mimeType: string;
  content?: EntryContent;
  size: number;
  createdAt: number;
  updatedAt: number;
  starred?: boolean;
};
export type FileVersion = { id?: number; path: string; content: string; updatedAt: number };
type UndoRecord = { id?: number; at: number; paths: string[]; before: VirtualEntry[] };

const DB_NAME = "crimson-os-filesystem";
const DB_VERSION = 1;
const FALLBACK_KEY = "crimson-os-vfs-v1";
const FALLBACK_HISTORY_KEY = "crimson-os-vfs-history-v1";
const MAX_FILE_SIZE = 100 * 1024 * 1024;

export function normalizePath(input: string, cwd = "/"): string {
  const source = input.trim().replace(/\\/g, "/");
  const parts = (source.startsWith("/") ? source : (cwd.replace(/\\/g, "/").replace(/\/$/, "") + "/" + source))
    .split("/");
  const clean: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") clean.pop();
    else clean.push(part);
  }
  return "/" + clean.join("/");
}
export function parentPath(path: string): string {
  const normalized = normalizePath(path);
  const index = normalized.lastIndexOf("/");
  return index <= 0 ? "/" : normalized.slice(0, index);
}
export function baseName(path: string): string {
  const normalized = normalizePath(path);
  return normalized === "/" ? "/" : normalized.slice(normalized.lastIndexOf("/") + 1);
}
export function isTextPath(path: string, mimeType = ""): boolean {
  return mimeType.startsWith("text/") || /\.(txt|md|mdx|json|csv|tsv|log|html|css|js|ts|tsx|jsx|xml|ya?ml|toml|ini|sh|py|rs|c|cpp)$/i.test(path);
}
function cloneEntry(entry: VirtualEntry): VirtualEntry {
  return { ...entry };
}
function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
  });
}
function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB transaction failed."));
    transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB transaction aborted."));
  });
}
function defaultEntries(): VirtualEntry[] {
  const now = Date.now();
  const folder = (path: string): VirtualEntry => ({ path, name: baseName(path), kind: "folder", mimeType: "inode/directory", size: 0, createdAt: now, updatedAt: now });
  const text = (path: string, content: string): VirtualEntry => ({ path, name: baseName(path), kind: "file", mimeType: "text/plain", content, size: new Blob([content]).size, createdAt: now, updatedAt: now });
  return [
    folder("/"), folder("/Desktop"), folder("/Documents"), folder("/Pictures"), folder("/Downloads"), folder("/Projects"),
    text("/Documents/Welcome.txt", "Welcome to Crimson OS.\n\nThis is your local workspace. Files you create here are shared by Files, Text Editor and Terminal.\n\nStart in /Documents and make it yours."),
    text("/Documents/Ideas.md", "# Crimson OS ideas\n\n- Keep the desktop fast and calm.\n- Make every built-in app share the same files.\n- Build the Browser as a separate milestone.\n"),
    text("/Desktop/Readme.txt", "Your desktop files live here.\n\nDrag files into Files or use the Upload button to add documents and media.")
  ];
}

export class VirtualFileSystem {
  private db: IDBDatabase | null = null;
  private fallback: VirtualEntry[] = [];
  private fallbackHistory: UndoRecord[] = [];
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;
    if (typeof indexedDB !== "undefined") {
      try {
        this.db = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open(DB_NAME, DB_VERSION);
          request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains("entries")) db.createObjectStore("entries", { keyPath: "path" });
            if (!db.objectStoreNames.contains("versions")) db.createObjectStore("versions", { keyPath: "id", autoIncrement: true });
            if (!db.objectStoreNames.contains("history")) db.createObjectStore("history", { keyPath: "id", autoIncrement: true });
          };
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error ?? new Error("Could not open local file storage."));
        });
      } catch {
        this.db = null;
      }
    }
    if (this.db) {
      const entries = await this.readAll();
      if (entries.length === 0) await this.writeAll(defaultEntries());
    } else {
      try {
        const raw = localStorage.getItem(FALLBACK_KEY);
        this.fallback = raw ? JSON.parse(raw) as VirtualEntry[] : defaultEntries();
        const history = localStorage.getItem(FALLBACK_HISTORY_KEY);
        this.fallbackHistory = history ? JSON.parse(history) as UndoRecord[] : [];
        if (!raw) this.saveFallback();
      } catch {
        this.fallback = defaultEntries();
        this.fallbackHistory = [];
        this.saveFallback();
      }
    }
    this.initialized = true;
  }

  private async readAll(): Promise<VirtualEntry[]> {
    if (!this.db) return this.fallback.map(cloneEntry);
    const tx = this.db.transaction("entries", "readonly");
    return (await requestResult(tx.objectStore("entries").getAll())) as VirtualEntry[];
  }
  private async writeAll(entries: VirtualEntry[]): Promise<void> {
    if (!this.db) {
      this.fallback = entries.map(cloneEntry);
      this.saveFallback();
      return;
    }
    const tx = this.db.transaction("entries", "readwrite");
    const store = tx.objectStore("entries");
    store.clear();
    entries.forEach(entry => store.put(entry));
    await transactionDone(tx);
  }
  private saveFallback(): void {
    try {
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(this.fallback.filter(entry => typeof entry.content === "string" || entry.content === undefined)));
      localStorage.setItem(FALLBACK_HISTORY_KEY, JSON.stringify(this.fallbackHistory.slice(-30)));
    } catch {
      throw new Error("Browser storage is full. Download or remove some files before continuing.");
    }
  }
  private async recordUndo(paths: string[], before: VirtualEntry[]): Promise<void> {
    const record: UndoRecord = { at: Date.now(), paths: [...new Set(paths)], before: before.map(cloneEntry) };
    if (!this.db) {
      this.fallbackHistory.push(record);
      this.saveFallback();
      return;
    }
    const tx = this.db.transaction("history", "readwrite");
    const store = tx.objectStore("history");
    store.add(record);
    await transactionDone(tx);
    const all = await this.getHistory();
    if (all.length > 30) {
      const trim = this.db.transaction("history", "readwrite");
      all.slice(0, all.length - 30).forEach(item => { if (item.id !== undefined) trim.objectStore("history").delete(item.id); });
      await transactionDone(trim);
    }
  }
  private async getHistory(): Promise<UndoRecord[]> {
    if (!this.db) return [...this.fallbackHistory];
    const tx = this.db.transaction("history", "readonly");
    return await requestResult(tx.objectStore("history").getAll()) as UndoRecord[];
  }
  private async pushVersion(path: string, content: string): Promise<void> {
    if (!this.db) return;
    const tx = this.db.transaction("versions", "readwrite");
    tx.objectStore("versions").add({ path, content, updatedAt: Date.now() } satisfies FileVersion);
    await transactionDone(tx);
  }
  async list(path = "/"): Promise<VirtualEntry[]> {
    await this.init();
    const dir = normalizePath(path);
    const entries = await this.readAll();
    return entries.filter(entry => entry.path !== dir && parentPath(entry.path) === dir)
      .sort((a, b) => Number(b.kind === "folder") - Number(a.kind === "folder") || a.name.localeCompare(b.name));
  }
  async all(): Promise<VirtualEntry[]> {
    await this.init();
    return (await this.readAll()).sort((a, b) => a.path.localeCompare(b.path));
  }
  async get(path: string, cwd = "/"): Promise<VirtualEntry | undefined> {
    await this.init();
    const normalized = normalizePath(path, cwd);
    return (await this.readAll()).find(entry => entry.path === normalized);
  }
  async readText(path: string, cwd = "/"): Promise<string> {
    const entry = await this.get(path, cwd);
    if (!entry || entry.kind !== "file") throw new Error("File not found: " + normalizePath(path, cwd));
    if (typeof entry.content === "string") return entry.content;
    if (entry.content instanceof Blob) return entry.content.text();
    throw new Error("This file does not contain readable text.");
  }
  async readBlob(path: string, cwd = "/"): Promise<Blob> {
    const entry = await this.get(path, cwd);
    if (!entry || entry.kind !== "file") throw new Error("File not found: " + normalizePath(path, cwd));
    if (entry.content instanceof Blob) return entry.content;
    return new Blob([entry.content ?? ""], { type: entry.mimeType || "text/plain" });
  }
  async createFolder(parent: string, name: string): Promise<VirtualEntry> {
    await this.init();
    const folderName = name.trim();
    if (!folderName || /[\\/]/.test(folderName) || folderName === "." || folderName === "..") throw new Error("Enter a valid folder name.");
    const parentEntry = await this.get(parent);
    if (!parentEntry || parentEntry.kind !== "folder") throw new Error("Parent folder does not exist.");
    const path = normalizePath(parentEntry.path + "/" + folderName);
    const entries = await this.readAll();
    if (entries.some(entry => entry.path === path)) throw new Error("An item with that name already exists.");
    const created: VirtualEntry = { path, name: folderName, kind: "folder", mimeType: "inode/directory", size: 0, createdAt: Date.now(), updatedAt: Date.now() };
    await this.writeAll([...entries, created]);
    await this.recordUndo([path], []);
    return created;
  }
  async createTextFile(parent: string, name: string, content = ""): Promise<VirtualEntry> {
    await this.init();
    const fileName = name.trim();
    if (!fileName || /[\\/]/.test(fileName) || fileName === "." || fileName === "..") throw new Error("Enter a valid file name.");
    const parentEntry = await this.get(parent);
    if (!parentEntry || parentEntry.kind !== "folder") throw new Error("Parent folder does not exist.");
    const path = normalizePath(parentEntry.path + "/" + fileName);
    const entries = await this.readAll();
    if (entries.some(entry => entry.path === path)) throw new Error("An item with that name already exists.");
    const now = Date.now();
    const created: VirtualEntry = { path, name: fileName, kind: "file", mimeType: isTextPath(fileName) ? "text/plain" : "application/octet-stream", content, size: new Blob([content]).size, createdAt: now, updatedAt: now };
    await this.writeAll([...entries, created]);
    await this.recordUndo([path], []);
    return created;
  }
  async writeText(path: string, content: string): Promise<VirtualEntry> {
    await this.init();
    const normalized = normalizePath(path);
    const entries = await this.readAll();
    const current = entries.find(entry => entry.path === normalized);
    if (current?.kind === "folder") throw new Error("Cannot write text into a folder.");
    const parent = entries.find(entry => entry.path === parentPath(normalized));
    if (!parent || parent.kind !== "folder") throw new Error("Parent folder does not exist.");
    if (current && typeof current.content === "string" && current.content !== content) await this.pushVersion(normalized, current.content);
    const now = Date.now();
    const next: VirtualEntry = current
      ? { ...current, content, size: new Blob([content]).size, mimeType: "text/plain", updatedAt: now }
      : { path: normalized, name: baseName(normalized), kind: "file", content, size: new Blob([content]).size, mimeType: "text/plain", createdAt: now, updatedAt: now };
    await this.writeAll([...entries.filter(entry => entry.path !== normalized), next]);
    await this.recordUndo([normalized], current ? [current] : []);
    return next;
  }
  async importFile(parent: string, file: File): Promise<VirtualEntry> {
    await this.init();
    if (file.size > MAX_FILE_SIZE) throw new Error("Files must be 100 MB or smaller.");
    const folder = await this.get(parent);
    if (!folder || folder.kind !== "folder") throw new Error("Destination folder does not exist.");
    const path = normalizePath(folder.path + "/" + file.name);
    const entries = await this.readAll();
    if (entries.some(entry => entry.path === path)) throw new Error("An item with that name already exists. Rename it first.");
    const now = Date.now();
    const text = isTextPath(file.name, file.type);
    if (!this.db && (!text || file.size > 2_000_000)) throw new Error("This browser only supports small text uploads without IndexedDB. Enable site storage to upload binary files.");
    const entry: VirtualEntry = {
      path, name: file.name, kind: "file", mimeType: file.type || (text ? "text/plain" : "application/octet-stream"),
      content: text && file.size <= 2_000_000 ? await file.text() : file,
      size: file.size, createdAt: now, updatedAt: now
    };
    await this.writeAll([...entries, entry]);
    await this.recordUndo([path], []);
    return entry;
  }
  async rename(path: string, nextName: string): Promise<void> {
    await this.init();
    const normalized = normalizePath(path);
    const name = nextName.trim();
    if (normalized === "/" || !name || /[\\/]/.test(name) || name === "." || name === "..") throw new Error("Enter a valid new name.");
    const entries = await this.readAll();
    const current = entries.find(entry => entry.path === normalized);
    if (!current) throw new Error("Item not found.");
    const nextRoot = normalizePath(parentPath(normalized) + "/" + name);
    if (entries.some(entry => entry.path === nextRoot)) throw new Error("An item with that name already exists.");
    const affected = entries.filter(entry => entry.path === normalized || entry.path.startsWith(normalized + "/"));
    const replacements = affected.map(entry => {
      const nextPath = nextRoot + entry.path.slice(normalized.length);
      return { ...entry, path: nextPath, name: baseName(nextPath), updatedAt: Date.now() };
    });
    await this.writeAll([...entries.filter(entry => !affected.includes(entry)), ...replacements]);
    await this.recordUndo([...affected.map(entry => entry.path), ...replacements.map(entry => entry.path)], affected);
  }
  async remove(path: string): Promise<number> {
    await this.init();
    const normalized = normalizePath(path);
    if (normalized === "/") throw new Error("The root folder cannot be deleted.");
    const entries = await this.readAll();
    const affected = entries.filter(entry => entry.path === normalized || entry.path.startsWith(normalized + "/"));
    if (!affected.length) throw new Error("Item not found.");
    await this.writeAll(entries.filter(entry => !affected.includes(entry)));
    await this.recordUndo(affected.map(entry => entry.path), affected);
    return affected.length;
  }
  async move(path: string, destination: string, newName?: string): Promise<string> {
    await this.init();
    const normalized = normalizePath(path);
    const targetFolder = normalizePath(destination);
    if (targetFolder === normalized || targetFolder.startsWith(normalized + "/")) throw new Error("A folder cannot be moved into itself.");
    const entries = await this.readAll();
    const item = entries.find(entry => entry.path === normalized);
    const folder = entries.find(entry => entry.path === targetFolder);
    if (!item || !folder || folder.kind !== "folder") throw new Error("Source or destination folder not found.");
    const nextRoot = normalizePath(targetFolder + "/" + (newName?.trim() || item.name));
    if (entries.some(entry => entry.path === nextRoot)) throw new Error("An item with that name already exists.");
    const affected = entries.filter(entry => entry.path === normalized || entry.path.startsWith(normalized + "/"));
    const replacements = affected.map(entry => {
      const nextPath = nextRoot + entry.path.slice(normalized.length);
      return { ...entry, path: nextPath, name: baseName(nextPath), updatedAt: Date.now() };
    });
    await this.writeAll([...entries.filter(entry => !affected.includes(entry)), ...replacements]);
    await this.recordUndo([...affected.map(entry => entry.path), ...replacements.map(entry => entry.path)], affected);
    return nextRoot;
  }
  async copy(path: string, destination: string): Promise<string> {
    await this.init();
    const normalized = normalizePath(path);
    const target = normalizePath(destination);
    const entries = await this.readAll();
    const item = entries.find(entry => entry.path === normalized);
    const folder = entries.find(entry => entry.path === target);
    if (!item || !folder || folder.kind !== "folder") throw new Error("Source or destination folder not found.");
    const copyRoot = normalizePath(target + "/" + item.name + " copy");
    if (entries.some(entry => entry.path === copyRoot)) throw new Error("The copy already exists.");
    const affected = entries.filter(entry => entry.path === normalized || entry.path.startsWith(normalized + "/"));
    const copies = affected.map(entry => ({ ...entry, path: copyRoot + entry.path.slice(normalized.length), name: baseName(copyRoot + entry.path.slice(normalized.length)), createdAt: Date.now(), updatedAt: Date.now() }));
    await this.writeAll([...entries, ...copies]);
    await this.recordUndo(copies.map(entry => entry.path), []);
    return copyRoot;
  }
  async toggleStar(path: string): Promise<boolean> {
    await this.init();
    const normalized = normalizePath(path);
    const entries = await this.readAll();
    const current = entries.find(entry => entry.path === normalized);
    if (!current) throw new Error("Item not found.");
    const next = { ...current, starred: !current.starred, updatedAt: Date.now() };
    await this.writeAll(entries.map(entry => entry.path === normalized ? next : entry));
    return Boolean(next.starred);
  }
  async recent(limit = 30): Promise<VirtualEntry[]> {
    await this.init();
    return (await this.readAll()).filter(entry => entry.kind === "file").sort((a, b) => b.updatedAt - a.updatedAt).slice(0, limit);
  }
  async starred(): Promise<VirtualEntry[]> {
    await this.init();
    return (await this.readAll()).filter(entry => entry.starred).sort((a, b) => a.name.localeCompare(b.name));
  }
  async versions(path: string): Promise<FileVersion[]> {
    await this.init();
    if (!this.db) return [];
    const tx = this.db.transaction("versions", "readonly");
    return (await requestResult(tx.objectStore("versions").getAll()) as FileVersion[]).filter(version => version.path === normalizePath(path)).sort((a, b) => b.updatedAt - a.updatedAt);
  }
  async restoreVersion(id: number): Promise<void> {
    await this.init();
    if (!this.db) throw new Error("Version history requires IndexedDB in this browser.");
    const tx = this.db.transaction("versions", "readonly");
    const version = (await requestResult(tx.objectStore("versions").get(id))) as FileVersion | undefined;
    if (!version) throw new Error("Version not found.");
    await this.writeText(version.path, version.content);
  }
  async undo(): Promise<boolean> {
    await this.init();
    const history = await this.getHistory();
    const record = history[history.length - 1];
    if (!record) return false;
    const entries = await this.readAll();
    const restored = entries.filter(entry => !record.paths.includes(entry.path));
    await this.writeAll([...restored, ...record.before]);
    if (this.db && record.id !== undefined) {
      const tx = this.db.transaction("history", "readwrite");
      tx.objectStore("history").delete(record.id);
      await transactionDone(tx);
    } else {
      this.fallbackHistory.pop();
      this.saveFallback();
    }
    return true;
  }
}
let instance: VirtualFileSystem | null = null;
export function getFileSystem(): VirtualFileSystem {
  instance ??= new VirtualFileSystem();
  return instance;
}
