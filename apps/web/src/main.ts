import { strToU8, unzipSync, zipSync } from "fflate";
import "./styles.css";

type AppId = "files" | "editor" | "archive" | "image" | "media" | "terminal" | "settings" | "wallpapers" | "about";
type WindowState = { id: string; app: AppId; title: string; x: number; y: number; width: number; height: number; z: number; minimized: boolean };
type VirtualFile = { name: string; content: string; type: "text" | "folder"; updated: number };
const STORAGE_KEY = "crimson-os-v1";
function icon(name: string, size = 18): string { const paths: Record<string,string> = {folder:'<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 9h18"/>',file:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',archive:'<path d="M3 4h18v4H3zM5 8v12h14V8M10 12h4"/>',image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',media:'<path d="m9 18 12-6-12-6z"/><circle cx="12" cy="12" r="10"/>',terminal:'<path d="m4 17 6-6-6-6M12 19h8"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l1.5-1.1-1.5-2.6-1.8.6a7 7 0 0 0-2-1.1L14.8 4h-3l-.3 2.6a7 7 0 0 0-2 1.1l-1.8-.6-1.5 2.6 1.5 1.1a7 7 0 0 0 0 2.4l-1.5 1.1 1.5 2.6 1.8-.6a7 7 0 0 0 2 1.1l.3 2.6h3l.3-2.6a7 7 0 0 0 2-1.1l1.8.6 1.5-2.6-1.5-1.1A7 7 0 0 0 19 12z"/>',wallpapers:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',sliders:'<path d="M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3M2 14h4m4-6h4m4 8h4"/>',lock:'<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',monitor:'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/>',check:'<path d="m5 12 4 4L19 6"/>',x:'<path d="m18 6-12 12M6 6l12 12"/>',chevron:'<path d="m9 18 6-6-6-6"/>'}; return '<svg class="lucide" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]||paths.file)+'</svg>'; }

const wallpaperCatalog = [
{id:"crimson-horizon",name:"Crimson Horizon",category:"Desktop",description:"A layered red horizon fading into a deep night sky.",file:"crimson-horizon.svg",thumb:"crimson-horizon-thumb.svg"},
{id:"obsidian-bloom",name:"Obsidian Bloom",category:"Desktop",description:"Sculpted petals and soft light on volcanic black.",file:"obsidian-bloom.svg",thumb:"obsidian-bloom-thumb.svg"},
{id:"signal-drift",name:"Signal Drift",category:"Desktop",description:"A luminous signal moving through a dark field.",file:"signal-drift.svg",thumb:"signal-drift-thumb.svg"},
{id:"glass-cathedral",name:"Glass Cathedral",category:"Lock Screen",description:"Translucent architecture with crimson edges.",file:"glass-cathedral.svg",thumb:"glass-cathedral-thumb.svg"},
{id:"lunar-circuit",name:"Lunar Circuit",category:"Lock Screen",description:"A quiet lunar surface traced with orbital lines.",file:"lunar-circuit.svg",thumb:"lunar-circuit-thumb.svg"},
{id:"velvet-dunes",name:"Velvet Dunes",category:"Desktop",description:"Flowing sculptural dunes in warm burgundy and ash.",file:"velvet-dunes.svg",thumb:"velvet-dunes-thumb.svg"}
] as const;
const wallpaperAsset=(file:string)=>import.meta.env.BASE_URL+"assets/wallpapers/"+file;
let wallpaperCategory="All";
let wallpaperTarget:"desktop"|"lock"|"both"="desktop";
let selectedWallpaper="crimson-horizon";
let lockWallpaper="glass-cathedral";
const appInfo: Record<AppId, { title: string; icon: string }> = {
  files: { title: "File Manager", icon: icon("folder") },
  editor: { title: "Text Editor", icon: icon("file") },
  archive: { title: "Archive Manager", icon: icon("archive") },
  image: { title: "Image Viewer", icon: icon("image") },
  media: { title: "Media", icon: icon("media") },
  terminal: { title: "Terminal", icon: icon("terminal") },
  settings: { title: "Settings", icon: icon("settings") },
  wallpapers: { title: "Wallpapers", icon: icon("wallpapers") },
  about: { title: "About Crimson OS", icon: "◈" }
};
const defaultFiles: VirtualFile[] = [
  { name: "Welcome.txt", content: "Welcome to Crimson OS.\n\nYour browser-based desktop is ready. Open Settings to personalize your workspace.\n\nThis virtual file system is stored in this browser.", type: "text", updated: Date.now() },
  { name: "Ideas.txt", content: "Things to build in Crimson OS:\n- A complete browser with a real proxy transport\n- Search with configurable providers\n- Shared desktop and Windows app foundations", type: "text", updated: Date.now() }
];
let files: VirtualFile[] = loadState().files;
let windows: WindowState[] = [];
let zCounter = 10;
let activeWindow: string | null = null;
let accent = loadState().accent;
let wallpaper = loadState().wallpaper;
lockWallpaper = loadState().lockWallpaper;
if (!wallpaperCatalog.some(item=>item.id===wallpaper)) wallpaper="crimson-horizon";
if (!wallpaperCatalog.some(item=>item.id===lockWallpaper)) lockWallpaper="glass-cathedral";
selectedWallpaper=wallpaper;
let editorName = "Untitled.txt";
let editorContent = "";
let mediaUrl = "";
let imageUrl = "";
let terminalHistory: string[] = [];

function loadState(): { files: VirtualFile[]; accent: string; wallpaper: string; lockWallpaper: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { files: defaultFiles, accent: "#c8102e", wallpaper: "crimson-horizon", lockWallpaper: "glass-cathedral" };
    const parsed = JSON.parse(raw) as Partial<{ files: VirtualFile[]; accent: string; wallpaper: string; lockWallpaper: string }>;
    return {
      files: Array.isArray(parsed.files) ? parsed.files : defaultFiles,
      accent: typeof parsed.accent === "string" ? parsed.accent : "#c8102e",
      wallpaper: typeof parsed.wallpaper === "string" ? parsed.wallpaper : "crimson-horizon",
      lockWallpaper: typeof parsed.lockWallpaper === "string" ? parsed.lockWallpaper : "glass-cathedral"
    };
  } catch {
    return { files: defaultFiles, accent: "#c8102e", wallpaper: "crimson-horizon", lockWallpaper: "glass-cathedral" };
  }
}
function persist(): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ files, accent, wallpaper, lockWallpaper })); }
  catch { toast("Storage is full. Export or remove some files."); }
}
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}
function toast(message: string): void {
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = message;
  document.body.append(node);
  window.setTimeout(() => node.remove(), 2600);
}
function appButton(id: AppId): string {
  const info = appInfo[id];
  return '<button class="app-launch" data-app="' + id + '"><span class="app-icon">' + info.icon + '</span><span>' + info.title + '</span></button>';
}
function renderDesktop(): void {
  const root = document.querySelector<HTMLDivElement>("#app");
  if (!root) return;
  root.innerHTML = `
    <main class="desktop wallpaper-shell">
      <header class="topbar">
        <button class="brand" data-action="start"><span class="brand-mark">C</span> CRIMSON OS</button>
        <div class="topbar-right"><span class="system-status"><i></i> ONLINE</span><button class="top-icon" data-action="notifications" aria-label="Notifications">${icon("bell")}</button><span id="clock"></span><button class="top-icon" data-action="control-center" aria-label="Control center">${icon("sliders")}</button></div>
      </header>
      <section class="desktop-shortcuts">
        ${(["files", "editor", "archive", "image", "media", "terminal", "wallpapers"] as AppId[]).map(id => '<button class="shortcut" data-app="' + id + '"><span>' + appInfo[id].icon + '</span>' + appInfo[id].title + '</button>').join("")}
      </section>
      <section id="window-layer" class="window-layer"></section>
      <nav class="dock"><button class="dock-home" data-action="start">C</button>${(["files", "editor", "archive", "image", "media", "terminal", "wallpapers", "settings"] as AppId[]).map(id => '<button class="dock-app" data-app="' + id + '" title="' + appInfo[id].title + '">' + appInfo[id].icon + '</button>').join("")}<span class="dock-divider"></span><button class="dock-app" data-app="about" title="About">◈</button></nav>
      <section id="start-menu" class="start-menu hidden"><div class="start-heading"><div><small>WELCOME TO</small><h2>Crimson OS</h2></div><button data-action="close-start">×</button></div><div class="start-search">⌕ <span>Find apps and files</span></div><div class="start-label">PINNED</div><div class="start-grid">${(["files", "editor", "archive", "image", "media", "terminal", "wallpapers", "settings", "about"] as AppId[]).map(appButton).join("")}</div><div class="start-footer"><span>Crimson OS WebOS</span><button data-action="reset">Reset workspace</button></div></section>
    </main>`;
  applyAccent();
  updateClock();
  renderWindows();
  root.addEventListener("click", handleClick);
  applyDesktopWallpaper();
  window.setInterval(updateClock, 1000);
}

function applyDesktopWallpaper(): void { const item=wallpaperCatalog.find(entry=>entry.id===wallpaper); const node=document.querySelector<HTMLElement>(".desktop"); if(node&&item) node.style.setProperty("--desktop-wallpaper",'url("'+wallpaperAsset(item.file)+'")'); }
function renderWallpapers(): string {
 const visible=wallpaperCatalog.filter(item=>wallpaperCategory==="All"||item.category===wallpaperCategory);
 const selected=wallpaperCatalog.find(item=>item.id===selectedWallpaper)||wallpaperCatalog[0];
 const target=wallpaperTarget==="desktop"?"Desktop":wallpaperTarget==="lock"?"Lock screen":"Desktop + lock screen";
 return '<div class="wallpaper-app"><div class="wallpaper-app-head"><div><span class="eyebrow">PERSONALIZATION</span><h2>Wallpapers</h2><p>Set the atmosphere for your Crimson workspace.</p></div><span class="wallpaper-count">06 ORIGINAL DESIGNS</span></div><div class="wallpaper-tabs">'+["All","Desktop","Lock Screen"].map(v=>'<button class="'+(wallpaperCategory===v?"active":"")+'" data-wallpaper-category="'+v+'">'+v+'</button>').join("")+'</div><div class="wallpaper-layout"><div class="wallpaper-gallery">'+visible.map(item=>'<button class="wallpaper-card '+(selectedWallpaper===item.id?"selected":"")+'" data-wallpaper-preview="'+item.id+'"><span class="wallpaper-thumb-wrap"><img src="'+wallpaperAsset(item.thumb)+'" alt="'+item.name+' thumbnail" loading="lazy"/><span class="wallpaper-selected-mark">'+icon("check",14)+'</span></span><span class="wallpaper-card-meta"><b>'+item.name+'</b><small>'+item.category+'</small></span></button>').join("")+'</div><aside class="wallpaper-preview-panel"><div class="preview-label">PREVIEW</div><div class="wallpaper-large-preview"><img src="'+wallpaperAsset(selected.file)+'" alt="'+selected.name+' full-size wallpaper"/><div class="preview-clock">09:41<small>WEDNESDAY · DEC 30</small></div></div><h3>'+selected.name+'</h3><p>'+selected.description+'</p><div class="wallpaper-target-label">APPLY TO</div><div class="wallpaper-targets"><button class="'+(wallpaperTarget==="desktop"?"active":"")+'" data-wallpaper-target="desktop">'+icon("monitor",15)+' Desktop</button><button class="'+(wallpaperTarget==="lock"?"active":"")+'" data-wallpaper-target="lock">'+icon("lock",15)+' Lock screen</button><button class="'+(wallpaperTarget==="both"?"active":"")+'" data-wallpaper-target="both">Both</button></div><button class="wallpaper-apply" data-action="apply-wallpaper">Set '+target+'</button><div class="wallpaper-current">CURRENT DESKTOP<br/><b>'+(wallpaperCatalog.find(i=>i.id===wallpaper)?.name||"Crimson Horizon")+'</b><br/>LOCK SCREEN<br/><b>'+(wallpaperCatalog.find(i=>i.id===lockWallpaper)?.name||"Glass Cathedral")+'</b></div></aside></div></div>';
}

function applyAccent(): void {
  document.documentElement.style.setProperty("--accent", accent);
}
function updateClock(): void {
  const node = document.querySelector<HTMLElement>("#clock");
  if (node) node.textContent = new Intl.DateTimeFormat(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()).toUpperCase();
}
function openApp(app: AppId): void {
  const existing = windows.find(w => w.app === app);
  if (existing) { focusWindow(existing.id); return; }
  const id = app + "-" + Math.random().toString(36).slice(2, 8);
  const offset = windows.length * 28;
  windows.push({ id, app, title: appInfo[app].title, x: Math.max(24, 130 + offset), y: Math.max(64, 90 + offset), width: app === "files" ? 760 : app === "wallpapers" ? 900 : 640, height: app === "files" ? 500 : app === "wallpapers" ? 650 : 430, z: ++zCounter, minimized: false });
  activeWindow = id;
  renderWindows();
}
function focusWindow(id: string): void {
  const win = windows.find(w => w.id === id);
  if (!win) return;
  const wasMinimized = win.minimized;
  win.minimized = false;
  win.z = ++zCounter;
  activeWindow = id;
  if (wasMinimized) {
    renderWindows();
    return;
  }
  document.querySelectorAll<HTMLElement>(".window").forEach(node => {
    const focused = node.dataset.window === id;
    node.classList.toggle("focused", focused);
    const state = windows.find(item => item.id === node.dataset.window);
    if (state) node.style.zIndex = String(state.z);
  });
}
function closeWindow(id: string): void {
  const closing = windows.find(w => w.id === id);
  if (closing?.app === "image" && imageUrl) { URL.revokeObjectURL(imageUrl); imageUrl = ""; }
  if (closing?.app === "media" && mediaUrl) { URL.revokeObjectURL(mediaUrl); mediaUrl = ""; }
  windows = windows.filter(w => w.id !== id);
  if (activeWindow === id) activeWindow = windows.filter(w => !w.minimized).sort((a,b) => b.z-a.z)[0]?.id ?? null;
  renderWindows();
}
function renderWindows(): void {
  const layer = document.querySelector<HTMLElement>("#window-layer");
  if (!layer) return;
  layer.innerHTML = windows.filter(w => !w.minimized).map(w => `
    <article class="window ${activeWindow === w.id ? "focused" : ""}" data-window="${w.id}" style="left:${w.x}px;top:${w.y}px;width:${w.width}px;height:${w.height}px;z-index:${w.z}">
      <header class="window-titlebar" data-drag="${w.id}"><div class="window-title"><span>${appInfo[w.app].icon}</span>${w.title}</div><div class="window-controls"><button data-win-action="minimize" data-id="${w.id}" aria-label="Minimize">−</button><button data-win-action="close" data-id="${w.id}" aria-label="Close">×</button></div></header>
      <div class="window-content">${renderApp(w.app)}</div><div class="resize-handle" data-resize="${w.id}"></div>
    </article>`).join("");
  layer.querySelectorAll<HTMLElement>(".window").forEach(el => {
    el.addEventListener("pointerdown", () => focusWindow(el.dataset.window ?? ""));
  });
  layer.querySelectorAll<HTMLElement>("[data-drag]").forEach(el => {
    el.addEventListener("pointerdown", startDrag);
  });
  layer.querySelectorAll<HTMLElement>("[data-resize]").forEach(el => {
    el.addEventListener("pointerdown", startResize);
  });
  layer.querySelectorAll<HTMLButtonElement>("[data-win-action]").forEach(btn => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      const id = btn.dataset.id ?? "";
      if (btn.dataset.winAction === "close") closeWindow(id);
      if (btn.dataset.winAction === "minimize") {
        const win = windows.find(w => w.id === id);
        if (win) win.minimized = true;
        activeWindow = null;
        renderWindows();
      }
    });
  });
  bindAppActions(layer);
}
function renderApp(app: AppId): string {
  if (app === "files") return `<div class="app-toolbar"><strong>Home</strong><button data-action="new-file">＋ New file</button><button data-action="upload-file">↑ Import</button><input id="file-import" type="file" accept="text/*,.txt,.md,.json,.csv,.log,.html,.css,.js,.ts,.xml,.yaml,.yml" hidden /></div><div class="file-grid">${files.map((file,i) => `<button class="file-tile" data-file-index="${i}"><span>${file.type === "folder" ? "▰" : "▤"}</span><b>${escapeHtml(file.name)}</b><small>${file.type === "folder" ? "Folder" : "Text document"}</small></button>`).join("")}</div><p class="muted app-footnote">Local workspace · ${files.length} items</p>`;
  if (app === "editor") return `<div class="editor-toolbar"><input id="editor-name" value="${escapeHtml(editorName)}" aria-label="File name" /><button data-action="save-editor">Save to Files</button><button data-action="download-editor">Download</button></div><textarea id="editor-body" class="editor-body" spellcheck="false" placeholder="Start writing...">${escapeHtml(editorContent)}</textarea>`;
  if (app === "archive") return `<div class="app-toolbar"><strong>Archive Manager</strong><button data-action="make-archive">Create ZIP from text files</button><button data-action="open-archive">Open ZIP</button><input id="archive-import" type="file" accept=".zip,application/zip" hidden /></div><div class="empty-state"><span>▦</span><h3>Work with ZIP archives</h3><p>Create a ZIP from your saved text files or inspect and extract text files from an existing ZIP.</p></div>`;
  if (app === "image") return `<div class="app-toolbar"><strong>Image Viewer</strong><button data-action="open-image">Open image</button><input id="image-import" type="file" accept="image/*" hidden /></div><div id="image-stage" class="image-stage">${imageUrl ? '<img alt="Selected image" src="' + imageUrl + '" />' : '<div><span>▧</span><p>Choose an image to view it here.</p></div>'}</div>`;
  if (app === "media") return `<div class="media-view"><div class="media-art">♫</div><h2>Media Player</h2><p class="muted">Play a local audio or video file.</p><input id="media-import" type="file" accept="audio/*,video/*" /><video id="media-player" controls ${mediaUrl ? 'src="' + mediaUrl + '"' : ""}></video></div>`;
  if (app === "terminal") return `<div class="terminal"><div class="terminal-output">${terminalHistory.map(line => "<div>" + escapeHtml(line) + "</div>").join("")}<div>Crimson OS Terminal · built-in commands only</div></div><form id="terminal-form"><label>crimson@webos:~$ <input id="terminal-input" autocomplete="off" spellcheck="false" /></label></form></div>`;
  if (app === "wallpapers") return renderWallpapers();
  if (app === "settings") return `<div class="settings-page"><h2>Personalization</h2><p class="muted">Make this workspace yours.</p><label class="setting-row">Accent color <input id="accent-picker" type="color" value="${escapeHtml(accent)}" /></label><label class="setting-row">Wallpaper <select id="wallpaper-picker">${wallpaperCatalog.map(item => `<option value="${item.id}" ${wallpaper === item.id ? "selected" : ""}>${item.name}</option>`).join("")}</select></label><div class="settings-divider"></div><h3>Storage</h3><p class="muted">Your files and preferences are stored locally in this browser.</p><button data-action="export-data">Export workspace data</button><button class="danger-button" data-action="reset">Reset workspace</button></div>`;
  return `<div class="about-page"><div class="about-logo">C</div><h1>Crimson OS</h1><p>Version 0.1.0 · WebOS</p><p class="muted">A browser-based desktop environment built as the foundation for the Crimson OS platform.</p><div class="about-status"><span>●</span> Desktop shell running</div></div>`;
}
function bindAppActions(root: HTMLElement): void {
 root.querySelectorAll<HTMLButtonElement>("[data-wallpaper-category]").forEach(b=>b.addEventListener("click",()=>{wallpaperCategory=b.dataset.wallpaperCategory||"All";renderWindows();}));
 root.querySelectorAll<HTMLButtonElement>("[data-wallpaper-preview]").forEach(b=>b.addEventListener("click",()=>{selectedWallpaper=b.dataset.wallpaperPreview||wallpaper;renderWindows();}));
 root.querySelectorAll<HTMLButtonElement>("[data-wallpaper-target]").forEach(b=>b.addEventListener("click",()=>{wallpaperTarget=(b.dataset.wallpaperTarget||"desktop") as "desktop"|"lock"|"both";renderWindows();}));
  root.querySelectorAll<HTMLButtonElement>("[data-file-index]").forEach(btn => btn.addEventListener("click", () => {
    const file = files[Number(btn.dataset.fileIndex)];
    if (!file) return;
    if (file.type === "text") { editorName = file.name; editorContent = file.content; openApp("editor"); }
    else toast("Folder navigation is coming in the filesystem phase.");
  }));
  const accentPicker = root.querySelector<HTMLInputElement>("#accent-picker");
  accentPicker?.addEventListener("input", () => { accent = accentPicker.value; applyAccent(); persist(); });
  const wallpaperPicker = root.querySelector<HTMLSelectElement>("#wallpaper-picker");
  wallpaperPicker?.addEventListener("change", () => { wallpaper = wallpaperPicker.value; selectedWallpaper = wallpaper; persist(); applyDesktopWallpaper(); });
  const editorBody = root.querySelector<HTMLTextAreaElement>("#editor-body");
  const editorNameInput = root.querySelector<HTMLInputElement>("#editor-name");
  editorBody?.addEventListener("input", () => { editorContent = editorBody.value; });
  editorNameInput?.addEventListener("input", () => { editorName = editorNameInput.value; });
  const terminalForm = root.querySelector<HTMLFormElement>("#terminal-form");
  terminalForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = root.querySelector<HTMLInputElement>("#terminal-input");
    const command = input?.value.trim() ?? "";
    if (!command) return;
    const output: Record<string,string> = {
      help: "Commands: help, date, clear, ls, cat <filename>, version, whoami",
      date: new Date().toString(),
      version: "Crimson OS WebOS 0.1.0",
      whoami: "guest",
      ls: files.map(f => f.name).join("  ") || "(empty)"
    };
    if (command === "clear") terminalHistory = [];
    else if (command.startsWith("cat ")) {
      const name = command.slice(4);
      const file = files.find(f => f.name === name);
      terminalHistory.push("crimson@webos:~$ " + command, file?.content ?? "File not found.");
    } else terminalHistory.push("crimson@webos:~$ " + command, output[command] ?? "Command not found. Type help.");
    renderWindows();
  });
}
function runAction(action: string): void {
 if(action==="apply-wallpaper"){if(wallpaperTarget!=="lock")wallpaper=selectedWallpaper;if(wallpaperTarget!=="desktop")lockWallpaper=selectedWallpaper;persist();applyDesktopWallpaper();renderWindows();toast("Wallpaper applied.");return;}if(action==="control-center"){toggleSystemPanel("control");return;}if(action==="notifications"){toggleSystemPanel("notifications");return;}if(action==="lock-screen"){showLockScreen();return;}
 if(action==="apply-wallpaper"){if(wallpaperTarget!=="lock")wallpaper=selectedWallpaper;if(wallpaperTarget!=="desktop")lockWallpaper=selectedWallpaper;persist();applyDesktopWallpaper();renderWindows();toast("Wallpaper applied.");return;}
 if(action==="control-center"){toggleSystemPanel("control");return;}if(action==="notifications"){toggleSystemPanel("notifications");return;}if(action==="lock-screen"){showLockScreen();return;}
  if (action === "close-start") { document.querySelector("#start-menu")?.classList.add("hidden"); return; }
  if (action === "new-file") {
    const name = window.prompt("New file name", "New document.txt");
    if (!name?.trim()) return;
    files.push({ name: name.trim(), content: "", type: "text", updated: Date.now() }); persist(); renderWindows(); return;
  }
  if (action === "upload-file") { document.querySelector<HTMLInputElement>("#file-import")?.click(); return; }
  if (action === "save-editor") {
    const name = document.querySelector<HTMLInputElement>("#editor-name")?.value.trim() || "Untitled.txt";
    const content = document.querySelector<HTMLTextAreaElement>("#editor-body")?.value ?? "";
    editorName = name; editorContent = content;
    const existing = files.find(f => f.name === name);
    if (existing) { existing.content = content; existing.updated = Date.now(); }
    else files.push({ name, content, type: "text", updated: Date.now() });
    persist(); toast("Saved to File Manager."); return;
  }
  if (action === "download-editor") {
    const name = document.querySelector<HTMLInputElement>("#editor-name")?.value || "Untitled.txt";
    const content = document.querySelector<HTMLTextAreaElement>("#editor-body")?.value ?? "";
    download(new Blob([content], { type: "text/plain" }), name); return;
  }
  if (action === "make-archive") {
    const entries: Record<string, Uint8Array> = {};
    files.filter(f => f.type === "text").forEach(f => { entries[f.name] = strToU8(f.content); });
    const zipped = zipSync(entries);
    const archiveBuffer = zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength) as ArrayBuffer;
    download(new Blob([archiveBuffer], { type: "application/zip" }), "Crimson-Workspace.zip");
    toast("Workspace archive created."); return;
  }
  if (action === "open-archive") { document.querySelector<HTMLInputElement>("#archive-import")?.click(); return; }
  if (action === "open-image") { document.querySelector<HTMLInputElement>("#image-import")?.click(); return; }
  if (action === "export-data") { download(new Blob([JSON.stringify({ files, accent, wallpaper }, null, 2)], { type: "application/json" }), "crimson-workspace.json"); return; }
  if (action === "reset") {
    if (!window.confirm("Reset local Crimson OS workspace and preferences?")) return;
    localStorage.removeItem(STORAGE_KEY); window.location.reload(); return;
  }
}

function toggleSystemPanel(kind:"control"|"notifications"):void{
 const id=kind==="control"?"control-center":"notifications-panel";document.querySelector("#control-center")?.remove();document.querySelector("#notifications-panel")?.remove();
 const panel=document.createElement("section");panel.id=id;panel.className="system-panel";
 if(kind==="control"){panel.innerHTML='<div class="system-panel-head"><div><span class="eyebrow">SYSTEM CONTROLS</span><h3>Control Center</h3></div><button data-panel-close>'+icon("x")+'</button></div><div class="control-tiles"><button class="control-tile enabled"><span>'+icon("monitor")+'</span><b>Display</b><small>Connected</small></button><button class="control-tile enabled"><span>⌁</span><b>Network</b><small>Connected</small></button><button class="control-tile"><span>'+icon("bell")+'</span><b>Do not disturb</b><small>Off</small></button><button class="control-tile"><span>◉</span><b>Power</b><small>Normal</small></button></div><div class="control-brightness"><label>Display brightness</label><input id="brightness" type="range" min="35" max="100" value="100"/></div><div class="control-actions"><button data-app="wallpapers">'+icon("image")+' Wallpapers</button><button data-action="lock-screen">'+icon("lock")+' Lock screen</button><button data-app="settings">'+icon("settings")+' Settings</button></div><div class="panel-foot">CRIMSON OS · WEBOS</div>';panel.querySelectorAll(".control-tile").forEach(t=>t.addEventListener("click",()=>t.classList.toggle("enabled")));panel.querySelector<HTMLInputElement>("#brightness")?.addEventListener("input",e=>document.documentElement.style.setProperty("--desktop-brightness",String(Number((e.target as HTMLInputElement).value)/100)));}
 else panel.innerHTML='<div class="system-panel-head"><div><span class="eyebrow">ACTIVITY</span><h3>Notifications</h3></div><button data-panel-close>'+icon("x")+'</button></div><div class="notification-empty"><span>'+icon("bell",28)+'</span><b>You are all caught up</b><small>System updates and app activity will appear here.</small></div><div class="panel-foot">CRIMSON OS · NOTIFICATION CENTER</div>';
 document.querySelector(".desktop")?.append(panel);panel.querySelector("[data-panel-close]")?.addEventListener("click",()=>panel.remove());
 panel.addEventListener("click",e=>{const t=(e.target as HTMLElement).closest<HTMLElement>("[data-app],[data-action]");if(!t)return;if(t.dataset.app){openApp(t.dataset.app as AppId);panel.remove();}if(t.dataset.action==="lock-screen"){showLockScreen();panel.remove();}});
}
function showLockScreen():void{document.querySelector("#control-center")?.remove();const item=wallpaperCatalog.find(w=>w.id===lockWallpaper)||wallpaperCatalog[0];const overlay=document.createElement("section");overlay.id="lock-screen";overlay.className="lock-screen";overlay.style.backgroundImage='linear-gradient(180deg,rgba(8,7,12,.12),rgba(8,7,12,.58)),url("'+wallpaperAsset(item.file)+'")';overlay.innerHTML='<div class="lock-topline">CRIMSON OS <span>WEBOS 3.0</span></div><div class="lock-center"><div class="lock-time">'+new Intl.DateTimeFormat(undefined,{hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date())+'</div><div class="lock-date">'+new Intl.DateTimeFormat(undefined,{weekday:"long",month:"long",day:"numeric"}).format(new Date())+'</div><div class="lock-profile"><span class="lock-avatar">C</span><b>Welcome back</b><small>Local profile</small></div><button data-unlock>Unlock workspace '+icon("chevron")+'</button></div><div class="lock-bottom">Your workspace is safely locked</div>';document.querySelector(".desktop")?.append(overlay);overlay.querySelector("[data-unlock]")?.addEventListener("click",()=>overlay.remove());}


function toggleSystemPanel(kind:"control"|"notifications"):void{
 const id=kind==="control"?"control-center":"notifications-panel";document.querySelector("#control-center")?.remove();document.querySelector("#notifications-panel")?.remove();
 const panel=document.createElement("section");panel.id=id;panel.className="system-panel";
 if(kind==="control"){panel.innerHTML='<div class="system-panel-head"><div><span class="eyebrow">SYSTEM CONTROLS</span><h3>Control Center</h3></div><button data-panel-close>'+icon("x")+'</button></div><div class="control-tiles"><button class="control-tile enabled"><span>'+icon("monitor")+'</span><b>Display</b><small>Connected</small></button><button class="control-tile enabled"><span>⌁</span><b>Network</b><small>Connected</small></button><button class="control-tile"><span>'+icon("bell")+'</span><b>Do not disturb</b><small>Off</small></button><button class="control-tile"><span>◉</span><b>Power</b><small>Normal</small></button></div><div class="control-brightness"><label>Display brightness</label><input id="brightness" type="range" min="35" max="100" value="100"/></div><div class="control-actions"><button data-app="wallpapers">'+icon("image")+' Wallpapers</button><button data-action="lock-screen">'+icon("lock")+' Lock screen</button><button data-app="settings">'+icon("settings")+' Settings</button></div><div class="panel-foot">CRIMSON OS · WEBOS</div>';panel.querySelectorAll(".control-tile").forEach(t=>t.addEventListener("click",()=>t.classList.toggle("enabled")));panel.querySelector<HTMLInputElement>("#brightness")?.addEventListener("input",e=>document.documentElement.style.setProperty("--desktop-brightness",String(Number((e.target as HTMLInputElement).value)/100)));}
 else panel.innerHTML='<div class="system-panel-head"><div><span class="eyebrow">ACTIVITY</span><h3>Notifications</h3></div><button data-panel-close>'+icon("x")+'</button></div><div class="notification-empty"><span>'+icon("bell",28)+'</span><b>You are all caught up</b><small>System updates and app activity will appear here.</small></div><div class="panel-foot">CRIMSON OS · NOTIFICATION CENTER</div>';
 document.querySelector(".desktop")?.append(panel);panel.querySelector("[data-panel-close]")?.addEventListener("click",()=>panel.remove());
 panel.addEventListener("click",e=>{const t=(e.target as HTMLElement).closest<HTMLElement>("[data-app],[data-action]");if(!t)return;if(t.dataset.app){openApp(t.dataset.app as AppId);panel.remove();}if(t.dataset.action==="lock-screen"){showLockScreen();panel.remove();}});
}
function showLockScreen():void{document.querySelector("#control-center")?.remove();const item=wallpaperCatalog.find(w=>w.id===lockWallpaper)||wallpaperCatalog[0];const overlay=document.createElement("section");overlay.id="lock-screen";overlay.className="lock-screen";overlay.style.backgroundImage='linear-gradient(180deg,rgba(8,7,12,.12),rgba(8,7,12,.58)),url("'+wallpaperAsset(item.file)+'")';overlay.innerHTML='<div class="lock-topline">CRIMSON OS <span>WEBOS 3.0</span></div><div class="lock-center"><div class="lock-time">'+new Intl.DateTimeFormat(undefined,{hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date())+'</div><div class="lock-date">'+new Intl.DateTimeFormat(undefined,{weekday:"long",month:"long",day:"numeric"}).format(new Date())+'</div><div class="lock-profile"><span class="lock-avatar">C</span><b>Welcome back</b><small>Local profile</small></div><button data-unlock>Unlock workspace '+icon("chevron")+'</button></div><div class="lock-bottom">Your workspace is safely locked</div>';document.querySelector(".desktop")?.append(overlay);overlay.querySelector("[data-unlock]")?.addEventListener("click",()=>overlay.remove());}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = name; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function startDrag(event: PointerEvent): void {
  if ((event.target as HTMLElement).closest("button")) return;
  event.preventDefault();
  const handle = event.currentTarget as HTMLElement;
  const id = handle.dataset.drag ?? "";
  const win = windows.find(w => w.id === id);
  if (!win) return;
  const startX = event.clientX, startY = event.clientY, originX = win.x, originY = win.y;
  handle.setPointerCapture(event.pointerId);
  const move = (e: PointerEvent) => {
    win.x = Math.max(0, originX + e.clientX - startX);
    win.y = Math.max(48, originY + e.clientY - startY);
    const node = document.querySelector<HTMLElement>('[data-window="' + id + '"]');
    if (node) { node.style.left = win.x + "px"; node.style.top = win.y + "px"; }
  };
  const stop = () => {
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", stop);
    handle.removeEventListener("pointercancel", stop);
  };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", stop);
  handle.addEventListener("pointercancel", stop);
}
function startResize(event: PointerEvent): void {
  event.stopPropagation();
  event.preventDefault();
  const handle = event.currentTarget as HTMLElement;
  const id = handle.dataset.resize ?? "";
  const win = windows.find(w => w.id === id);
  if (!win) return;
  const startX = event.clientX, startY = event.clientY, width = win.width, height = win.height;
  handle.setPointerCapture(event.pointerId);
  const move = (e: PointerEvent) => {
    win.width = Math.max(360, width + e.clientX - startX);
    win.height = Math.max(250, height + e.clientY - startY);
    const node = document.querySelector<HTMLElement>('[data-window="' + id + '"]');
    if (node) { node.style.width = win.width + "px"; node.style.height = win.height + "px"; }
  };
  const stop = () => {
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", stop);
    handle.removeEventListener("pointercancel", stop);
  };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", stop);
  handle.addEventListener("pointercancel", stop);
}
function handleClick(event: Event): void {
  const target = (event.target as HTMLElement).closest<HTMLElement>("[data-app], [data-action]");
  if (!target) return;
  if (target.dataset.app) {
    const app = target.dataset.app as AppId;
    if (app in appInfo) openApp(app);
    document.querySelector("#start-menu")?.classList.add("hidden");
  } else if (target.dataset.action === "start") document.querySelector("#start-menu")?.classList.toggle("hidden");
  else runAction(target.dataset.action ?? "");
}
function bindImports(): void {
  document.addEventListener("change", async (event) => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (input.id === "file-import") {
      const extension = file.name.toLowerCase().split(".").pop() ?? "";
      const textExtensions = new Set(["txt", "md", "json", "csv", "log", "html", "css", "js", "ts", "xml", "yaml", "yml"]);
      const textExtension = textExtensions.has(extension);
      if (!file.type.startsWith("text/") && !textExtension) { toast("File Manager currently imports text-based files only."); input.value = ""; return; }
      if (file.size > 2_000_000) { toast("Files must be 2 MB or smaller in this local workspace."); input.value = ""; return; }
      files.push({ name: file.name, content: await file.text(), type: "text", updated: Date.now() }); persist(); renderWindows(); toast("Imported " + file.name); input.value = "";
    } else if (input.id === "archive-import") {
      try {
        const archive = unzipSync(new Uint8Array(await file.arrayBuffer()));
        let count = 0;
        for (const [name, data] of Object.entries(archive)) {
          if (name.endsWith("/") || name.includes("..") || name.startsWith("/")) continue;
          if (data.byteLength > 2_000_000) continue;
          files.push({ name: name.split("/").pop() || name, content: new TextDecoder().decode(data), type: "text", updated: Date.now() }); count++;
        }
        persist(); renderWindows(); toast("Imported " + count + " archive entries.");
      } catch { toast("That ZIP file could not be opened."); }
      input.value = "";
    } else if (input.id === "image-import") {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      imageUrl = URL.createObjectURL(file);
      renderWindows();
      input.value = "";
    } else if (input.id === "media-import") {
      const player = document.querySelector<HTMLVideoElement>("#media-player");
      if (player) { if (mediaUrl) URL.revokeObjectURL(mediaUrl); mediaUrl = URL.createObjectURL(file); player.src = mediaUrl; void player.play().catch(() => undefined); }
      input.value = "";
    }
  });
}
function boot(): void {
  const root = document.querySelector<HTMLDivElement>("#app");
  if (!root) return;
  root.innerHTML = '<main class="boot-screen"><div class="boot-logo">C</div><div class="boot-wordmark">CRIMSON <span>OS</span></div><div class="boot-progress"><i></i></div><p>INITIALIZING WEBOS</p></main>';
  window.setTimeout(() => {
    renderDesktop();
    bindImports();
  }, 900);
}
boot();
