import { baseName, getFileSystem, parentPath, type VirtualEntry } from "./fs";
import { renderIcon } from "./icons";

export type FilesOptions = { onOpenEditor: (path: string) => void; toast: (message: string) => void };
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
  if (size < 1024 * 1024) return (size / 1024).toFixed(1) + " KB";
  return (size / (1024 * 1024)).toFixed(1) + " MB";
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
function pathLabel(path: string): string {
  return path === "/" ? "Home" : path.split("/").filter(Boolean).join("  /  ");
}
function shell(): string {
  return '<div class="fs-app"><aside class="fs-sidebar"><div class="fs-side-label">PLACES</div>' +
    '<button data-fs-view="home" class="fs-side-link active">' + renderIcon("home", 16) + ' Home</button>' +
    '<button data-fs-view="recent" class="fs-side-link">' + renderIcon("clock", 16) + ' Recent</button>' +
    '<button data-fs-view="starred" class="fs-side-link">' + renderIcon("star", 16) + ' Starred</button>' +
    '<div class="fs-side-label">LOCATIONS</div>' +
    ["/Desktop", "/Documents", "/Pictures", "/Downloads", "/Projects"].map(path => '<button data-fs-path="' + path + '" class="fs-side-link">' + renderIcon(path === "/Pictures" ? "image" : "folder", 16) + ' ' + baseName(path) + '</button>').join("") +
    '<div class="fs-storage"><span>LOCAL STORAGE</span><b>Private to this browser</b></div></aside>' +
    '<section class="fs-main"><div class="fs-tabs"><button data-fs-view="home" class="active">Home</button><button data-fs-view="recent">Recent</button><button data-fs-view="starred">Starred</button><span class="fs-tab-spacer"></span><span class="fs-local-badge">' + renderIcon("shield-check", 13) + ' LOCAL</span></div>' +
    '<div class="fs-toolbar"><button data-fs-action="up" title="Go up">' + renderIcon("arrow-up", 16) + '</button><div class="fs-breadcrumb">' + escape(pathLabel(currentPath)) + '</div><label class="fs-search">' + renderIcon("search", 15) + '<input data-fs-search placeholder="Search this folder"></label><button data-fs-action="new-folder">' + renderIcon("folder-plus", 16) + ' New folder</button><button data-fs-action="new-file">' + renderIcon("file-plus", 16) + ' New file</button><button class="fs-primary" data-fs-action="upload">' + renderIcon("upload", 16) + ' Upload</button><input data-fs-upload type="file" multiple hidden></div>' +
    '<div class="fs-content"><div class="fs-list-head"><span>Name</span><span>Type</span><span>Size</span><span>Modified</span></div><div class="fs-list" data-fs-list></div><div class="fs-empty hidden" data-fs-empty><span>' + renderIcon("folder-open", 30) + '</span><b>This folder is empty</b><small>Upload something or create a new file.</small></div></div>' +
    '<footer class="fs-footer"><span data-fs-count>0 items</span><span>IndexedDB · local workspace</span></footer></section>' +
    '<div class="fs-context hidden" data-fs-context></div></div>';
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
    if (breadcrumb) breadcrumb.textContent = currentView === "home" ? pathLabel(currentPath) : currentView === "recent" ? "Recent files" : "Starred";
    root.querySelectorAll("[data-fs-view]").forEach(node => node.classList.toggle("active", (node as HTMLElement).dataset.fsView === currentView));
    root.querySelectorAll("[data-fs-path]").forEach(node => node.classList.toggle("active", (node as HTMLElement).dataset.fsPath === currentPath && currentView === "home"));
  };
  const openEntry = async (path: string) => {
    const entry = await fs.get(path);
    if (!entry) return;
    if (entry.kind === "folder") { currentPath = entry.path; currentView = "home"; selectedPath = null; await render(); }
    else if (entry.mimeType.startsWith("text/") || /\.(txt|md|mdx|json|csv|log|html|css|js|ts|tsx|jsx|xml|ya?ml|toml|ini|py|rs|c|cpp)$/i.test(entry.name)) options.onOpenEditor(entry.path);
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
      if (name === "up") { currentPath = parentPath(currentPath); currentView = "home"; await render(); }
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
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-fs-view],[data-fs-path],[data-fs-action],[data-fs-entry]");
    if (!target) return;
    if (target.dataset.fsView) { currentView = target.dataset.fsView as View; void render(); }
    else if (target.dataset.fsPath) { currentPath = target.dataset.fsPath; currentView = "home"; selectedPath = null; void render(); }
    else if (target.dataset.fsAction) void action(target.dataset.fsAction);
    else if (target.dataset.fsEntry) { selectedPath = target.dataset.fsEntry; void render(); }
  };
  const doubleClick = (event: Event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-fs-entry]");
    if (target?.dataset.fsEntry) void openEntry(target.dataset.fsEntry);
  };
  const contextMenu = (event: MouseEvent) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-fs-entry]");
    if (!target || !context) return;
    event.preventDefault();
    selectedPath = target.dataset.fsEntry ?? null;
    void render().then(() => {
      const path = selectedPath;
      if (!path) return;
      context.innerHTML = '<button data-fs-context-action="open">Open</button><button data-fs-context-action="star">Toggle star</button><button data-fs-context-action="history">Version history</button><button data-fs-context-action="rename">Rename</button><button data-fs-context-action="delete">Move to undo buffer</button>';
      context.classList.remove("hidden");
      context.style.left = Math.min(event.offsetX, root.clientWidth - 190) + "px";
      context.style.top = Math.min(event.offsetY, root.clientHeight - 170) + "px";
    });
  };
  const contextClick = async (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-fs-context-action]");
    if (!button || !selectedPath) return;
    const path = selectedPath;
    context?.classList.add("hidden");
    try {
      if (button.dataset.fsContextAction === "open") await openEntry(path);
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
    root.removeEventListener("dragover", dragOver);
    root.removeEventListener("dragleave", dragLeave);
    root.removeEventListener("drop", drop);
  };
}
