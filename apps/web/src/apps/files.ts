import { baseName, getFileSystem, parentPath, type VirtualEntry } from "./fs";
import { renderIcon } from "./icons";

export type FilesOptions = { onOpenEditor: (path: string) => void; onOpenImage: (path: string) => void; onOpenMedia: (path: string) => void; toast: (message: string) => void };
type View = "home" | "recent" | "starred";
let currentPath = "/Documents";
let currentView: View = "home";
let selectedPath: string | null = null;
let entries: VirtualEntry[] = [];

function escape(value: string): string {
  return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}
function formatSize(size: number): string {
  if (size < 1024) return size + " B";
  const units = ["KB", "MB", "GB"];
  let value = size / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
  return value.toFixed(value >= 100 ? 0 : 1) + " " + units[unit];
}
function fileGlyph(entry: VirtualEntry): string {
  if (entry.kind === "folder") return renderIcon("folder", 22);
  if (/image\//.test(entry.mimeType)) return renderIcon("image", 22);
  if (/video\//.test(entry.mimeType)) return renderIcon("video", 22);
  if (/audio\//.test(entry.mimeType)) return renderIcon("audio", 22);
  if (/pdf/.test(entry.mimeType)) return renderIcon("file-pdf", 22);
  if (/json/.test(entry.mimeType) || /\.json$/i.test(entry.name)) return renderIcon("file-json", 22);
  return renderIcon("file-text", 22);
}
function breadcrumbMarkup(path: string): string {
  const parts = path.split("/").filter(Boolean);
  let current = "";
  const crumbs = ["<button class='fs-crumb' data-fs-breadcrumb='/'>Home</button>"];
  for (const part of parts) { current += "/" + part; crumbs.push("<span class='fs-crumb-separator'>/</span><button class='fs-crumb' data-fs-breadcrumb='" + escape(current) + "'>" + escape(part) + "</button>"); }
  return crumbs.join("");
}
function shell(): string {
  return '<div class="fs-app"><aside class="fs-sidebar"><div class="fs-side-brand"><span class="fs-brand-mark">C</span><div><b>Crimson Files</b><small>LOCAL WORKSPACE</small></div></div>' +
    '<div class="fs-side-label">FAVOURITES</div>' +
    '<button data-fs-view="home" class="fs-side-link active">' + renderIcon("home", 16) + ' Home</button>' +
    '<button data-fs-path="/Desktop" class="fs-side-link">' + renderIcon("monitor", 16) + ' Desktop</button>' +
    '<button data-fs-path="/Documents" class="fs-side-link">' + renderIcon("folder", 16) + ' Documents</button>' +
    '<button data-fs-path="/Pictures" class="fs-side-link">' + renderIcon("image", 16) + ' Pictures</button>' +
    '<button data-fs-path="/Downloads" class="fs-side-link">' + renderIcon("download", 16) + ' Downloads</button>' +
    '<div class="fs-side-label">LIBRARY</div><button data-fs-view="recent" class="fs-side-link">' + renderIcon("clock", 16) + ' Recent</button>' +
    '<button data-fs-view="starred" class="fs-side-link">' + renderIcon("star", 16) + ' Starred</button>' +
    '<div class="fs-storage"><span>STORAGE</span><b>' + renderIcon("shield-check", 13) + ' Private to this browser</b></div></aside>' +
    '<section class="fs-main"><div class="fs-toolbar"><button class="fs-nav-button" data-fs-action="back" title="Back">' + renderIcon("arrow-left", 16) + '</button><button class="fs-nav-button" data-fs-action="forward" title="Forward" disabled>' + renderIcon("arrow-right", 16) + '</button><div class="fs-breadcrumb">' + breadcrumbMarkup(currentPath) + '</div>' +
    '<label class="fs-search">' + renderIcon("search", 15) + '<input data-fs-search placeholder="Search"></label><button data-fs-action="new-file">' + renderIcon("file-plus", 15) + ' New file</button><button data-fs-action="new-folder">' + renderIcon("folder-plus", 15) + ' New folder</button><button class="fs-primary" data-fs-action="upload">' + renderIcon("upload", 15) + ' Upload</button><input data-fs-upload type="file" multiple hidden></div>' +
    '<div class="fs-location-heading"><div><small>LOCATION</small><h2 data-fs-heading>Documents</h2></div><span class="fs-local-badge">' + renderIcon("shield-check", 13) + ' On this device</span></div>' +
    '<div class="fs-content"><div class="fs-list-head"><span>Name</span><span>Type</span><span>Size</span><span>Modified</span></div><div class="fs-list" data-fs-list></div><div class="fs-empty hidden" data-fs-empty><span>' + renderIcon("folder-open", 30) + '</span><b>This folder is empty</b><small>Upload something or create a new file.</small></div></div>' +
    '<footer class="fs-footer"><span data-fs-count>0 items</span><span>IndexedDB · local workspace</span></footer></section><div class="fs-context hidden" data-fs-context></div></div>';
}
export function fileManagerMarkup(): string { return shell(); }

export function mountFileManager(root: HTMLElement, options: FilesOptions): () => void {
  const fs = getFileSystem();
  let disposed = false;
  const listNode = root.querySelector<HTMLElement>("[data-fs-list]");
  const emptyNode = root.querySelector<HTMLElement>("[data-fs-empty]");
  const countNode = root.querySelector<HTMLElement>("[data-fs-count]");
  const breadcrumb = root.querySelector<HTMLElement>(".fs-breadcrumb");
  const context = root.querySelector<HTMLElement>("[data-fs-context]");
  const render = async () => {
    await fs.init();
    if (disposed || !listNode) return;
    if (currentView === "recent") entries = await fs.recent(60);
    else if (currentView === "starred") entries = await fs.starred();
    else entries = await fs.list(currentPath);
    const query = root.querySelector<HTMLInputElement>("[data-fs-search]")?.value.trim().toLowerCase() ?? "";
    const shown = entries.filter(entry => !query || entry.name.toLowerCase().includes(query));
    listNode.innerHTML = shown.map(entry => {
      const selected = selectedPath === entry.path;
      const type = entry.kind === "folder" ? "Folder" : entry.mimeType || "File";
      const modified = new Date(entry.updatedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
      return '<button class="fs-row ' + (selected ? "selected" : "") + '" data-fs-entry="' + escape(entry.path) + '" data-fs-kind="' + entry.kind + '">' +
        '<span class="fs-name-cell"><span class="fs-file-icon">' + fileGlyph(entry) + '</span><b>' + escape(entry.name) + '</b>' + (entry.starred ? '<i class="fs-star">' + renderIcon("star-filled", 13) + '</i>' : "") + '</span>' +
        '<span class="fs-type-cell">' + escape(type) + '</span><span class="fs-size-cell">' + (entry.kind === "folder" ? "—" : formatSize(entry.size)) + '</span><span class="fs-date-cell">' + modified + '</span></button>';
    }).join("");
    emptyNode?.classList.toggle("hidden", shown.length > 0);
    if (countNode) countNode.textContent = shown.length + (shown.length === 1 ? " item" : " items");
    if (breadcrumb) breadcrumb.innerHTML = currentView === "home" ? breadcrumbMarkup(currentPath) : currentView === "recent" ? "Recent files" : "Starred";
    const heading = root.querySelector<HTMLElement>("[data-fs-heading]");
    if (heading) heading.textContent = currentView === "recent" ? "Recent" : currentView === "starred" ? "Starred" : baseName(currentPath) || "Home";
    root.querySelectorAll("[data-fs-view]").forEach(node => node.classList.toggle("active", (node as HTMLElement).dataset.fsView === currentView));
    root.querySelectorAll("[data-fs-path]").forEach(node => node.classList.toggle("active", (node as HTMLElement).dataset.fsPath === currentPath && currentView === "home"));
  };
  const openEntry = async (path: string) => {
    const entry = await fs.get(path);
    if (!entry) return;
    if (entry.kind === "folder") { currentPath = entry.path; currentView = "home"; selectedPath = null; await render(); }
    else if (entry.mimeType.startsWith("text/") || /\.(txt|md|mdx|json|csv|log|html|css|js|ts|tsx|jsx|xml|ya?ml|toml|ini|py|rs|c|cpp)$/i.test(entry.name)) options.onOpenEditor(entry.path);
    else if (entry.mimeType.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp|svg|avif)$/i.test(entry.name)) options.onOpenImage(entry.path);
    else if (entry.mimeType.startsWith("audio/") || entry.mimeType.startsWith("video/") || /\.(mp3|wav|ogg|m4a|flac|mp4|webm|mov|m4v)$/i.test(entry.name)) options.onOpenMedia(entry.path);
    else {
      const blob = await fs.readBlob(entry.path);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = entry.name; anchor.click();
      URL.revokeObjectURL(url);
      options.toast("Downloaded " + entry.name + ".");
    }
  };
  const askName = (message: string, fallback: string): string | null => {
    const value = window.prompt(message, fallback);
    return value?.trim() || null;
  };
  const action = async (name: string) => {
    try {
      if (name === "back" || name === "up") { currentPath = parentPath(currentPath); currentView = "home"; selectedPath = null; await render(); }
      if (name === "new-folder") {
        const folderName = askName("New folder name", "New Folder");
        if (folderName) { await fs.createFolder(currentPath, folderName); currentView = "home"; await render(); options.toast("Folder created."); }
      }
      if (name === "new-file") {
        const fileName = askName("New text file name", "Untitled.md");
        if (fileName) { const entry = await fs.createTextFile(currentPath, fileName); currentView = "home"; await render(); options.onOpenEditor(entry.path); }
      }
      if (name === "upload") root.querySelector<HTMLInputElement>("[data-fs-upload]")?.click();
    } catch (error) { options.toast(error instanceof Error ? error.message : "File operation failed."); }
  };
  const click = (event: Event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-fs-view],[data-fs-path],[data-fs-action],[data-fs-entry],[data-fs-breadcrumb]");
    if (!target) return;
    if (target.dataset.fsView) { currentView = target.dataset.fsView as View; void render(); }
    else if (target.dataset.fsPath) { currentPath = target.dataset.fsPath; currentView = "home"; selectedPath = null; void render(); }
    else if (target.dataset.fsBreadcrumb) { currentPath = target.dataset.fsBreadcrumb; currentView = "home"; selectedPath = null; void render(); }
    else if (target.dataset.fsAction) void action(target.dataset.fsAction);
    else if (target.dataset.fsEntry) { selectedPath = target.dataset.fsEntry; void render(); }
  };
  const doubleClick = (event: Event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-fs-entry]");
    if (target?.dataset.fsEntry) void openEntry(target.dataset.fsEntry);
  };
  const contextMenu = (event: MouseEvent) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-fs-entry]");
    if (!context) return;
    if (!target) { context.classList.add("hidden"); return; }
    event.preventDefault();
    selectedPath = target.dataset.fsEntry ?? null;
    root.querySelectorAll("[data-fs-entry]").forEach(row => row.classList.toggle("selected", row === target));
    context.innerHTML = '<button data-fs-context-action="open">Open</button><button data-fs-context-action="rename">Rename</button><button data-fs-context-action="star">Star / Unstar</button><button data-fs-context-action="download">Download</button><button class="fs-context-danger" data-fs-context-action="delete">Delete</button>';
    context.classList.remove("hidden");
    const surface = root.querySelector<HTMLElement>(".fs-app") ?? root;
    const bounds = surface.getBoundingClientRect();
    requestAnimationFrame(() => {
      const width = context!.offsetWidth || 190;
      const height = context!.offsetHeight || 210;
      context!.style.left = Math.max(6, Math.min(event.clientX - bounds.left, bounds.width - width - 6)) + "px";
      context!.style.top = Math.max(6, Math.min(event.clientY - bounds.top, bounds.height - height - 6)) + "px";
    });
  };
  const contextClick = async (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-fs-context-action]");
    if (!button || !selectedPath) return;
    const path = selectedPath;
    context?.classList.add("hidden");
    try {
      if (button.dataset.fsContextAction === "open") await openEntry(path);
      if (button.dataset.fsContextAction === "download") { const entry = await fs.get(path); if (entry?.kind === "file") { const blob = await fs.readBlob(path); const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = entry.name; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); } }
      if (button.dataset.fsContextAction === "star") { const state = await fs.toggleStar(path); options.toast(state ? "Added to Starred." : "Removed from Starred."); }
      if (button.dataset.fsContextAction === "rename") { const name = askName("Rename item", baseName(path)); if (name) await fs.rename(path, name); }
      if (button.dataset.fsContextAction === "delete") { await fs.remove(path); options.toast("Removed. Use Terminal: undo to restore."); selectedPath = null; }
      if (button.dataset.fsContextAction === "history") {
        const versions = await fs.versions(path);
        if (!versions.length) options.toast("No saved versions yet. Save edits in Text Editor first.");
        else {
          const choices = versions.map(version => new Date(version.updatedAt).toLocaleString()).join("\n");
          const selected = window.prompt("Version history:\n" + choices + "\n\nEnter a version number (1 = newest):", "1");
          const index = Number(selected) - 1;
          if (selected && versions[index]?.id !== undefined) { await fs.restoreVersion(versions[index].id!); options.toast("Version restored."); }
        }
      }
      await render();
    } catch (error) { options.toast(error instanceof Error ? error.message : "File operation failed."); }
  };
  const upload = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    for (const file of files) {
      try { await fs.importFile(currentPath, file); }
      catch (error) { options.toast(error instanceof Error ? error.message : "Upload failed."); }
    }
    input.value = "";
    await render();
    if (files.length) options.toast("Imported " + files.length + " item(s).");
  };
  const search = () => { void render(); };
  root.addEventListener("click", click);
  root.addEventListener("dblclick", doubleClick);
  root.addEventListener("contextmenu", contextMenu);
  root.addEventListener("click", contextClick);
  const hideContext = (event: PointerEvent) => { if (!(event.target as HTMLElement).closest("[data-fs-context]")) context?.classList.add("hidden"); };
  root.addEventListener("pointerdown", hideContext);
  root.querySelector<HTMLInputElement>("[data-fs-search]")?.addEventListener("input", search);
  root.querySelector<HTMLInputElement>("[data-fs-upload]")?.addEventListener("change", upload);
  const dragOver = (event: DragEvent) => { event.preventDefault(); root.classList.add("drag-over"); };
  const dragLeave = () => root.classList.remove("drag-over");
  const drop = async (event: DragEvent) => {
    event.preventDefault(); root.classList.remove("drag-over");
    for (const file of Array.from(event.dataTransfer?.files ?? [])) {
      try { await fs.importFile(currentPath, file); } catch (error) { options.toast(error instanceof Error ? error.message : "Upload failed."); }
    }
    await render();
  };
  root.addEventListener("dragover", dragOver);
  root.addEventListener("dragleave", dragLeave);
  root.addEventListener("drop", drop);
  void render();
  return () => {
    disposed = true;
    root.removeEventListener("click", click);
    root.removeEventListener("dblclick", doubleClick);
    root.removeEventListener("contextmenu", contextMenu);
    root.removeEventListener("click", contextClick);
    root.removeEventListener("pointerdown", hideContext);
    root.removeEventListener("dragover", dragOver);
    root.removeEventListener("dragleave", dragLeave);
    root.removeEventListener("drop", drop);
  };
}
