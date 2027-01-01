import "./styles.css";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Bell, FileText, Folder, Globe, Maximize2, Minus, Monitor, Search, Settings2, SlidersHorizontal, TerminalSquare, Wifi, X } from "lucide-react";
import { SquaresFour } from "@phosphor-icons/react";
import { WorkspaceState } from "./workspace-state";
import { showLockScreen } from "./lock-screen";
import { animateWindowOpen, bindWindowInteractions } from "./window-manager";
import { listCustomWallpapers, saveCustomWallpaper } from "./wallpaper-store";
import { fileManagerMarkup, mountFileManager } from "../apps/files";
import { textEditorMarkup, mountTextEditor } from "../apps/editor";
import { terminalMarkup, mountTerminal } from "../apps/terminal";
import { getFileSystem } from "../apps/fs";

type AppId = "files" | "editor" | "browser" | "terminal" | "settings" | "about" | "image" | "media";
type Win = { id: AppId; node: HTMLElement; minimized: boolean; workspace: number };
const iconRenderers: Record<string,(size:number)=>string> = {
folder:size=>renderToStaticMarkup(createElement(Folder,{size,strokeWidth:1.7,"aria-hidden":true})),
"file-text":size=>renderToStaticMarkup(createElement(FileText,{size,strokeWidth:1.7,"aria-hidden":true})),
globe:size=>renderToStaticMarkup(createElement(Globe,{size,strokeWidth:1.7,"aria-hidden":true})),
terminal:size=>renderToStaticMarkup(createElement(TerminalSquare,{size,strokeWidth:1.7,"aria-hidden":true})),
settings:size=>renderToStaticMarkup(createElement(Settings2,{size,strokeWidth:1.7,"aria-hidden":true})),
monitor:size=>renderToStaticMarkup(createElement(Monitor,{size,strokeWidth:1.7,"aria-hidden":true})),
bell:size=>renderToStaticMarkup(createElement(Bell,{size,strokeWidth:1.7,"aria-hidden":true})),
sliders:size=>renderToStaticMarkup(createElement(SlidersHorizontal,{size,strokeWidth:1.7,"aria-hidden":true})),
search:size=>renderToStaticMarkup(createElement(Search,{size,strokeWidth:1.7,"aria-hidden":true})),
x:size=>renderToStaticMarkup(createElement(X,{size,strokeWidth:1.7,"aria-hidden":true})),
minus:size=>renderToStaticMarkup(createElement(Minus,{size,strokeWidth:1.7,"aria-hidden":true})),
maximize:size=>renderToStaticMarkup(createElement(Maximize2,{size,strokeWidth:1.7,"aria-hidden":true})),
wifi:size=>renderToStaticMarkup(createElement(Wifi,{size,strokeWidth:1.7,"aria-hidden":true})),
grid:size=>renderToStaticMarkup(createElement(SquaresFour,{size,weight:"regular","aria-hidden":true}))
};
function icon(name:string,size=18){return iconRenderers[name]?.(size)||iconRenderers.monitor(size);}
function escapeHtml(value:string){return value.replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]||char));}
const apps = [{id:"files",name:"Files",glyph:"folder",desc:"Browse your virtual filesystem"},{id:"editor",name:"Text Editor",glyph:"file-text",desc:"Write and edit local documents"},{id:"browser",name:"Browser",glyph:"globe",desc:"Web browsing · next milestone"},{id:"terminal",name:"Terminal",glyph:"terminal",desc:"Virtual shell and file commands"},{id:"image",name:"Image Viewer",glyph:"image",desc:"View local images"},{id:"media",name:"Media Player",glyph:"monitor",desc:"Play local audio and video"},{id:"settings",name:"Settings",glyph:"settings",desc:"Personalize Crimson"},{id:"about",name:"About",glyph:"monitor",desc:"System information"}] as const;
const wallpapers: {id:string;name:string;type?:"image"|"video"}[] = [{id:"crimson-horizon",name:"Crimson Horizon"},{id:"obsidian-bloom",name:"Obsidian Bloom"},{id:"signal-drift",name:"Signal Drift"},{id:"glass-cathedral",name:"Glass Cathedral"},{id:"lunar-circuit",name:"Lunar Circuit"},{id:"velvet-dunes",name:"Velvet Dunes"}];
const customWallpaperUrls = new Map<string,string>();
const customWallpaperTypes = new Map<string,"image"|"video">();
const assetUrls = new Map<string,string>();
type Prefs={wallpaper:string;accent:string;brightness:number};
const defaults:Prefs={wallpaper:"obsidian-bloom",accent:"#d52b4b",brightness:82};
function readPrefs():Prefs{try{const p=JSON.parse(localStorage.getItem("crimson-os-foundation-v1")||"{}");return {...defaults,...p};}catch{return {...defaults};}}
let prefs=readPrefs();
const root=document.querySelector<HTMLDivElement>("#app");if(!root)throw new Error("Missing #app mount point.");
root.innerHTML='<main class="desktop" id="desktop"><header class="topbar"><div class="brand-group"><button class="brand" data-action="launcher"><span class="brand-mark">C</span> CRIMSON <b>OS</b></button><span class="focused-app" id="focused-app">Desktop</span></div><nav class="workspace-switcher" aria-label="Workspaces"><button class="workspace-pill active" data-workspace="1" aria-label="Workspace 1" aria-pressed="true">1</button><button class="workspace-pill" data-workspace="2" aria-label="Workspace 2" aria-pressed="false">2</button><button class="workspace-pill" data-workspace="3" aria-label="Workspace 3" aria-pressed="false">3</button></nav><div class="top-right"><span class="online">● SYSTEM READY</span><button class="top-btn" data-action="notifications" aria-label="Notifications">'+icon("bell")+'</button><span class="clock"><b id="clock-time">--:--</b><small id="clock-date">---</small></span><button class="top-btn" data-action="controls" aria-label="Quick settings">'+icon("sliders")+'</button></div></header><section class="shortcuts">'+apps.slice(0,4).map(a=>'<button class="shortcut" data-open="'+a.id+'"><span>'+icon(a.glyph,23)+'</span>'+a.name+'</button>').join("")+'</section><section class="window-layer" id="windows"></section><section class="launcher hidden" id="launcher"><div class="launcher-head"><div><small>CRIMSON OS / APPLICATIONS</small><h2>Good to see you.</h2></div><button data-action="close-launcher">'+icon("x")+'</button></div><label class="search">'+icon("search")+'<input id="search-apps" placeholder="Search applications..."></label><div class="app-grid" id="app-grid"></div><footer>WEBOS FOUNDATION <span>LOCAL WORKSPACE</span></footer></section><section class="popover hidden" id="popover"></section><section class="notifications hidden" id="notifications"><h3>Notifications <button data-action="close-notifications">'+icon("x")+'</button></h3><div class="empty"><span>'+icon("bell",24)+'</span><b>All caught up</b><small>New system activity will appear here.</small></div></section><nav class="dock"><button class="dock-brand" data-action="launcher" data-tooltip="Applications" aria-label="Open applications">'+icon("grid",20)+'</button><i></i>'+apps.map(a=>'<button class="dock-app" data-open="'+a.id+'" data-tooltip="'+a.name+'" aria-label="'+a.name+'" title="'+a.name+'">'+icon(a.glyph,20)+'<b></b></button>').join("")+'</nav><input id="wallpaper-import" type="file" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm" hidden><div class="brightness-overlay" aria-hidden="true"></div><div class="toasts" id="toasts"></div></main>';
const desktop=document.querySelector<HTMLElement>("#desktop")!,layer=document.querySelector<HTMLElement>("#windows")!;
const wallpaperInput=document.querySelector<HTMLInputElement>("#wallpaper-import")!;
const BASE_PATH = location.pathname.startsWith("/Crimson-OS/") ? "/Crimson-OS/" : "/";
function asset(id:string){return BASE_PATH+"assets/wallpapers/"+id+".svg";}
function applyPrefs(){
 desktop.dataset.wallpaper=prefs.wallpaper;
 desktop.style.setProperty("--accent",prefs.accent);
 desktop.style.setProperty("--brightness",String(prefs.brightness/100));
 desktop.querySelector(".custom-wallpaper-video")?.remove();
 const customUrl=customWallpaperUrls.get(prefs.wallpaper);
 if(customUrl && customWallpaperTypes.get(prefs.wallpaper)==="video"){
  desktop.style.setProperty("--wallpaper","none");
  const video=document.createElement("video");
  video.className="custom-wallpaper-video";video.src=customUrl;video.autoplay=true;video.loop=true;video.muted=true;video.playsInline=true;
  desktop.prepend(video);void video.play().catch(()=>undefined);
 }else{
  const url=customUrl || (prefs.wallpaper==="obsidian-bloom"?"":asset(prefs.wallpaper));
  desktop.style.setProperty("--wallpaper",url ? "url('" + url + "')" : "none");
 }
 localStorage.setItem("crimson-os-foundation-v1",JSON.stringify(prefs));
}
applyPrefs();
function toast(s:string){const n=document.createElement("div");n.className="toast";n.textContent=s;document.querySelector("#toasts")!.append(n);setTimeout(()=>n.remove(),2200);}
let windows:Win[]=[],z=20,active:AppId|null=null,currentWorkspace=1;
const workspaceState = new WorkspaceState(document.querySelectorAll<HTMLButtonElement>(".workspace-pill"), (id, workspace) => { currentWorkspace=workspace; active=id as AppId|null; updateDock(); });
function content(id:AppId):string{
if(id==="settings")return '<div class="settings-app"><aside class="settings-sidebar"><div class="settings-brand"><span class="settings-brand-mark">'+icon("settings",17)+'</span><div><b>Settings</b><small>Crimson OS</small></div></div><div class="settings-kicker">PERSONALIZATION</div><nav><button class="settings-nav active" data-settings-tab="appearance">'+icon("sliders",16)+' Appearance</button><button class="settings-nav" data-settings-tab="wallpaper">'+icon("image",16)+' Wallpaper</button><button class="settings-nav" data-settings-tab="display">'+icon("monitor",16)+' Display</button><button class="settings-nav" data-settings-tab="system">'+icon("info",16)+' System</button></nav></aside><section class="settings-main"><div class="settings-panel" data-settings-panel="appearance"><small class="settings-eyebrow">PERSONALIZATION</small><h2>Appearance</h2><p class="muted">Tune the colour and character of your workspace.</p><div class="settings-section"><h3>Accent colour</h3><p class="muted">Choose the highlight used for active controls.</p><div class="settings-accent-list"><button class="settings-accent" data-accent="#d52b4b" style="--swatch:#d52b4b" aria-label="Crimson"></button><button class="settings-accent" data-accent="#a855f7" style="--swatch:#a855f7" aria-label="Violet"></button><button class="settings-accent" data-accent="#3b82f6" style="--swatch:#3b82f6" aria-label="Blue"></button><button class="settings-accent" data-accent="#0d9488" style="--swatch:#0d9488" aria-label="Teal"></button></div></div><div class="settings-note">'+icon("shield-check",15)+' Preferences are saved locally in this browser.</div></div><div class="settings-panel hidden" data-settings-panel="wallpaper"><small class="settings-eyebrow">DESKTOP BACKGROUND</small><h2>Wallpaper</h2><p class="muted">Choose a still image or motion background.</p><div class="settings-wallpaper-grid">'+wallpapers.map(w=>'<button class="settings-wallpaper '+(prefs.wallpaper===w.id?"selected":"")+'" data-wallpaper="'+w.id+'"><span class="settings-wallpaper-preview '+(w.type==="video"?"":"preview-"+w.id)+'">'+(w.type==="video"?'<video muted playsinline src="'+(customWallpaperUrls.get(w.id)||"")+'"></video>':(customWallpaperUrls.has(w.id)?'<img src="'+customWallpaperUrls.get(w.id)+'" alt="">':""))+'</span><b>'+escapeHtml(w.name)+'</b></button>').join("")+'</div><button class="settings-upload" data-action="upload-wallpaper">'+icon("upload",15)+' Upload wallpaper <small>PNG · JPG · GIF · MP4 · WEBM</small></button></div><div class="settings-panel hidden" data-settings-panel="display"><small class="settings-eyebrow">SCREEN & LIGHT</small><h2>Display</h2><p class="muted">Adjust how Crimson OS appears on this screen.</p><div class="settings-control-row"><div><b>Brightness</b><small>Adjust the overall desktop luminance.</small></div><strong>'+prefs.brightness+'%</strong></div><input class="settings-range" id="brightness" type="range" min="35" max="100" value="'+prefs.brightness+'"></div><div class="settings-panel hidden" data-settings-panel="system"><small class="settings-eyebrow">ABOUT THIS DEVICE</small><h2>System</h2><p class="muted">Crimson OS WebOS foundation.</p><div class="settings-info"><span>Operating system</span><b>Crimson OS</b><span>Version</span><b>3.0 WebOS</b><span>Storage</span><b>IndexedDB · local browser</b><span>Runtime</span><b>Browser-based desktop shell</b></div></div></section></div>';
if(id==="files")return fileManagerMarkup();
if(id==="editor")return textEditorMarkup();
if(id==="terminal")return terminalMarkup();
if(id==="image")return '<div class="native-viewer image-viewer"><div class="viewer-stage"><div class="viewer-empty">'+icon("image",36)+'<span>Choose an image from Files to view it here.</span></div><img data-viewer-image alt="Selected image" hidden></div><div class="viewer-controls"><span>IMAGE VIEWER</span><span>FIT TO WINDOW</span></div></div>';
 if(id==="media")return '<div class="native-viewer media-viewer"><div class="viewer-media-stage"><div class="viewer-empty">'+icon("monitor",36)+'<span>Choose audio or video from Files to play it here.</span></div><video data-viewer-video controls hidden></video><audio data-viewer-audio controls hidden></audio></div><div class="viewer-controls"><span>MEDIA PLAYER</span><span>LOCAL LIBRARY</span></div></div>';
 if(id==="browser")return '<div class="browser-next"><span>'+icon("globe",32)+'</span><small>CRIMSON BROWSER</small><h2>Browser is next.</h2><p>The browser will be a dedicated app with its own tabs, address bar, bookmarks and search. Proxy transport will only be enabled after it is implemented and tested.</p></div>';
return '<div class="about"><div>C</div><small>SYSTEM INFORMATION</small><h2>Crimson OS</h2><p>A browser-based desktop environment built for a new kind of workspace.</p><small>WEBOS FOUNDATION · LOCAL STORAGE</small></div>';
}
function updateDock(){
 document.querySelectorAll<HTMLElement>(".dock-app").forEach(n=>{const id=n.dataset.open;const matching=windows.filter(w=>w.id===id);n.classList.toggle("open",matching.length>0);n.classList.toggle("active",!!id&&active===id);});
 document.querySelectorAll<HTMLButtonElement>(".workspace-pill").forEach(button=>{const selected=Number(button.dataset.workspace)===currentWorkspace;button.classList.toggle("active",selected);button.setAttribute("aria-pressed",String(selected));});
 const focused=apps.find(app=>app.id===active);
 const label=document.querySelector<HTMLElement>("#focused-app");
 if(label)label.textContent=focused?.name||"Desktop";
}
function setWorkspace(workspace:number){
 currentWorkspace=workspace;
 active=workspaceState.switchTo(workspace,windows) as AppId|null;
 windows.forEach(w=>w.node.classList.toggle("focused",w.id===active));
 updateDock();
}
function focus(id:AppId){const w=windows.find(x=>x.id===id);if(!w)return;currentWorkspace=w.workspace;workspaceState.switchTo(currentWorkspace,windows);windows.forEach(x=>x.node.classList.remove("focused"));w.minimized=false;w.node.classList.remove("minimized");w.node.hidden=false;w.node.classList.add("focused");w.node.style.zIndex=String(++z);active=id;updateDock();}
function openApp(id:AppId,filePath?:string){if(id==="browser")toast("Browser is planned for a later milestone.");const old=windows.find(w=>w.id===id&&w.workspace===currentWorkspace);if(old){focus(id);if(filePath)void loadNativeAsset(old.node,id,filePath);return;}const a=apps.find(x=>x.id===id)!;const n=document.createElement("article");n.className="window focused";n.style.zIndex=String(++z);n.style.width=id==="settings"?"660px":"560px";n.style.height=id==="settings"?"570px":"430px";n.style.left=Math.max(12,(innerWidth-parseInt(n.style.width))/2)+"px";n.style.top=Math.max(70,(innerHeight-parseInt(n.style.height))/2-20)+"px";n.innerHTML='<header class="titlebar" data-drag><span>'+icon(a.glyph,16)+' '+a.name+'</span><div><button data-win="minimize" aria-label="Minimize">'+icon("minus",14)+'</button><button data-win="maximize" aria-label="Maximize">'+icon("maximize",13)+'</button><button data-win="close" class="close" aria-label="Close">'+icon("x",14)+'</button></div></header><div class="window-content">'+content(id)+'</div><div class="resize-handles" aria-hidden="true"><div class="resize-handle resize-n" data-resize-direction="n"></div><div class="resize-handle resize-s" data-resize-direction="s"></div><div class="resize-handle resize-e" data-resize-direction="e"></div><div class="resize-handle resize-w" data-resize-direction="w"></div><div class="resize-handle resize-ne" data-resize-direction="ne"></div><div class="resize-handle resize-nw" data-resize-direction="nw"></div><div class="resize-handle resize-se" data-resize-direction="se"></div><div class="resize-handle resize-sw" data-resize-direction="sw"></div></div>';n.dataset.workspace=String(currentWorkspace);layer.append(n);const record={id,node:n,minimized:false,workspace:currentWorkspace};windows.push(record);workspaceState.assign(record,currentWorkspace);active=id;bindWindow(n,id);mountBuiltInApp(n,id,filePath);animateWindowOpen(n);updateDock();}
async function loadNativeAsset(node:HTMLElement,id:AppId,path:string){try{const fs=getFileSystem();await fs.init();const entry=await fs.get(path);if(!entry||entry.kind!=="file")throw new Error("File not found.");const blob=await fs.readBlob(path);const key=node.dataset.assetKey||String(Date.now())+Math.random();const previous=assetUrls.get(key);if(previous)URL.revokeObjectURL(previous);const url=URL.createObjectURL(blob);node.dataset.assetKey=key;assetUrls.set(key,url);const empty=node.querySelector<HTMLElement>(".viewer-empty");if(empty)empty.hidden=true;if(id==="image"){const img=node.querySelector<HTMLImageElement>("[data-viewer-image]");if(img){img.src=url;img.hidden=false;}}else{const isVideo=entry.mimeType.startsWith("video/")||/\.(mp4|webm|mov|m4v)$/i.test(entry.name);const player=node.querySelector<HTMLVideoElement|HTMLAudioElement>(isVideo?"[data-viewer-video]":"[data-viewer-audio]");if(player){player.src=url;player.hidden=false;player.load();}}}catch(error){toast(error instanceof Error?error.message:"Could not open media file.");}}
function mountBuiltInApp(node:HTMLElement,id:AppId,filePath?:string){
 const body=node.querySelector<HTMLElement>(".window-content");if(!body)return;
 const openEditor=(path:string)=>{openApp("editor");window.dispatchEvent(new CustomEvent("crimson:open-file",{detail:{path}}));};
 if(id==="files")mountFileManager(body,{onOpenEditor:openEditor,onOpenImage:path=>openApp("image",path),onOpenMedia:path=>openApp("media",path),toast});
 if(id==="editor")mountTextEditor(body,{toast});
 if(id==="terminal")mountTerminal(body,{onOpenEditor:openEditor,onOpenFiles:()=>openApp("files"),toast});
  if((id==="image"||id==="media")&&filePath)void loadNativeAsset(node,id,filePath);
}
function bindWindow(n:HTMLElement,id:AppId){
 bindWindowInteractions(n,{
  onFocus:()=>focus(id),
  onClose:()=>{windows=windows.filter(w=>w.id!==id);const key=n.dataset.assetKey;if(key){const url=assetUrls.get(key);if(url)URL.revokeObjectURL(url);assetUrls.delete(key);}n.remove();const next=windows.filter(w=>w.workspace===currentWorkspace&&!w.minimized).sort((a,b)=>Number(b.node.style.zIndex)-Number(a.node.style.zIndex))[0];if(next)focus(next.id);else{active=null;updateDock();}},
  onMinimize:()=>{const w=windows.find(w=>w.id===id);if(w)w.minimized=true;const next=windows.filter(x=>x.workspace===currentWorkspace&&!x.minimized&&x.id!==id).sort((a,b)=>Number(b.node.style.zIndex)-Number(a.node.style.zIndex))[0];if(next)focus(next.id);else{active=null;updateDock();}},
  onMaximize:()=>updateDock()
 });
}
function renderApps(q=""){const grid=document.querySelector<HTMLElement>("#app-grid")!;grid.innerHTML=apps.filter(a=>(a.name+" "+a.desc).toLowerCase().includes(q.toLowerCase())).map(a=>'<button class="app-tile" data-open="'+a.id+'"><span>'+icon(a.glyph,21)+'</span><b>'+a.name+'</b><small>'+a.desc+'</small></button>').join("")||'<p class="none">No applications found.</p>';}
function hidePanels(){["launcher","popover","notifications"].forEach(id=>document.getElementById(id)!.classList.add("hidden"));}
function showLauncher(){renderApps();document.querySelector("#launcher")!.classList.remove("hidden");const input=document.querySelector<HTMLInputElement>("#search-apps")!;input.value="";input.focus();}
function controls(){const p=document.querySelector<HTMLElement>("#popover")!;p.innerHTML='<h3>Quick settings <button data-action="close-controls">'+icon("x")+'</button></h3><div class="quick"><button class="active">'+icon("wifi")+'<b>Wi-Fi</b><small>Connected</small></button><button>'+icon("monitor")+'<b>Focus</b><small>Enabled</small></button></div><label>Brightness <b>'+prefs.brightness+'%</b></label><input id="panel-brightness" type="range" min="35" max="100" value="'+prefs.brightness+'"><button class="open-settings" data-open="settings">'+icon("settings")+' Open Settings</button><button class="lock-action" data-action="lock">'+icon("monitor")+' Lock Crimson OS</button>';p.classList.remove("hidden");}
function clock(){const d=new Date();document.querySelector("#clock-time")!.textContent=d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});document.querySelector("#clock-date")!.textContent=d.toLocaleDateString([],{weekday:"short",month:"short",day:"numeric"});}clock();setInterval(clock,1000);
document.addEventListener("click",e=>{const t=(e.target as HTMLElement).closest<HTMLElement>("[data-action],[data-open],[data-wallpaper],[data-accent],[data-workspace],[data-settings-tab]");if(!t)return;if(t.dataset.workspace){setWorkspace(Number(t.dataset.workspace));return;}if(t.dataset.open){hidePanels();openApp(t.dataset.open as AppId);return;}if(t.dataset.wallpaper){prefs.wallpaper=t.dataset.wallpaper;applyPrefs();t.closest(".settings-main")?.querySelectorAll("[data-wallpaper]").forEach(el=>el.classList.toggle("selected",el===t));return;}if(t.dataset.accent){prefs.accent=t.dataset.accent;applyPrefs();return;}if(t.dataset.settingsTab){const win=t.closest(".window");win?.querySelectorAll("[data-settings-tab]").forEach(el=>el.classList.toggle("active",el===t));win?.querySelectorAll("[data-settings-panel]").forEach(el=>el.classList.toggle("hidden",el.getAttribute("data-settings-panel")!==t.dataset.settingsTab));return;}switch(t.dataset.action){case"launcher":showLauncher();break;case"close-launcher":hidePanels();break;case"controls":controls();break;case"close-controls":document.querySelector("#popover")!.classList.add("hidden");break;case"notifications":hidePanels();document.querySelector("#notifications")!.classList.remove("hidden");break;case"close-notifications":document.querySelector("#notifications")!.classList.add("hidden");break;case"lock":hidePanels();lockDesktop();break;case"upload-wallpaper":wallpaperInput.click();break;}});
document.querySelector<HTMLInputElement>("#search-apps")!.addEventListener("input",e=>renderApps((e.target as HTMLInputElement).value));
document.addEventListener("input",e=>{const t=e.target as HTMLInputElement;if(t.id==="brightness"||t.id==="panel-brightness"){const value=Number(t.value);desktop.style.setProperty("--brightness",String(value/100));const label=document.querySelector("#popover label b");if(label)label.textContent=value+"%";}});
document.addEventListener("change",e=>{const t=e.target as HTMLInputElement;if(t.id==="brightness"||t.id==="panel-brightness"){prefs.brightness=Number(t.value);localStorage.setItem("crimson-os-foundation-v1",JSON.stringify(prefs));}});
document.addEventListener("keydown",e=>{const target=e.target as HTMLElement;if(target.closest("textarea,select,[contenteditable=true]"))return;if(e.key==="Escape")hidePanels();if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();showLauncher();}if(e.key==="Enter"&&(e.target as HTMLElement).id==="terminal-input"){const input=e.target as HTMLInputElement;const out=document.querySelector<HTMLElement>("#terminal-output")!;const cmd=input.value.trim();input.value="";const result:Record<string,string>={help:"Available: help, date, version, whoami, clear",date:new Date().toString(),version:"Crimson OS WebOS foundation",whoami:"user@crimson"};if(cmd==="clear")out.innerHTML="";else{const line=document.createElement("p");line.textContent="$ "+cmd+"\\n"+(result[cmd]||"Command unavailable. Try help.");out.append(line);}}});
renderApps();

workspaceState.bindShortcuts(()=>windows);
function lockDesktop(){showLockScreen({container:desktop});}
async function refreshCustomWallpapers(){
 try{
  const saved=await listCustomWallpapers();
  saved.forEach(item=>{
   if(customWallpaperUrls.has(item.id))return;
   customWallpaperUrls.set(item.id,URL.createObjectURL(item.blob));
   customWallpaperTypes.set(item.id,item.type);
   wallpapers.push({id:item.id,name:item.name,type:item.type});
  });
  if(saved.length)applyPrefs();
 }catch{toast("Custom wallpaper storage is unavailable in this browser.");}
}
void refreshCustomWallpapers();
wallpaperInput.addEventListener("change",async()=>{
 const file=wallpaperInput.files?.[0];if(!file)return;
 try{
  const metadata=await saveCustomWallpaper(file);
  const saved=(await listCustomWallpapers()).find(item=>item.id===metadata.id);
  if(!saved)throw new Error("Wallpaper was saved but could not be loaded.");
  customWallpaperUrls.set(saved.id,URL.createObjectURL(saved.blob));
  customWallpaperTypes.set(saved.id,saved.type);
  wallpapers.push({id:saved.id,name:saved.name,type:saved.type});
  prefs.wallpaper=saved.id;applyPrefs();
  const settingsWindow=windows.find(w=>w.id==="settings"&&w.workspace===currentWorkspace);
  if(settingsWindow){const body=settingsWindow.node.querySelector<HTMLElement>(".window-content");if(body)body.innerHTML=content("settings");}
  toast("Wallpaper added and applied.");
 }catch(error){toast(error instanceof Error?error.message:"Could not upload wallpaper.");}
 wallpaperInput.value="";
});
function showContextMenu(x:number,y:number,target:HTMLElement){
 document.querySelector(".desktop-context-menu")?.remove();
 const appButton=target.closest<HTMLElement>("[data-open]");
 const win=target.closest<HTMLElement>(".window");
 const appId=appButton?.dataset.open as AppId|undefined;
 const items=win?[
  ["context-minimize","Minimize window"],["context-close","Close window"],["context-personalize","Personalize desktop"]
 ]:appId?[
  ["context-open","Open "+(apps.find(a=>a.id===appId)?.name||"app")],["context-personalize","Personalize desktop"]
 ]:[
  ["context-launcher","Applications"],["context-personalize","Personalize desktop"],["context-next-workspace","Next workspace"],["context-lock","Lock Crimson OS"],["context-refresh","Refresh desktop"]
 ];
 const menu=document.createElement("div");menu.className="desktop-context-menu";
 menu.innerHTML=items.map(([action,label])=>'<button data-context-action="'+action+'">'+label+'</button>').join("");
 desktop.append(menu);
 const bounds=desktop.getBoundingClientRect();
 menu.style.left=Math.max(8,Math.min(x-bounds.left,bounds.width-menu.offsetWidth-8))+"px";
 menu.style.top=Math.max(8,Math.min(y-bounds.top,bounds.height-menu.offsetHeight-8))+"px";
 menu.addEventListener("click",event=>{
  const action=(event.target as HTMLElement).closest<HTMLButtonElement>("[data-context-action]")?.dataset.contextAction;
  if(!action)return;menu.remove();
  if(action==="context-open"&&appId)openApp(appId);
  if(action==="context-personalize")openApp("settings");
  if(action==="context-launcher")showLauncher();
  if(action==="context-next-workspace")setWorkspace(currentWorkspace%3+1);
  if(action==="context-lock")lockDesktop();
  if(action==="context-refresh"){applyPrefs();toast("Desktop refreshed.");}
  if(action==="context-minimize"&&win)win.querySelector<HTMLButtonElement>('[data-win="minimize"]')?.click();
  if(action==="context-close"&&win)win.querySelector<HTMLButtonElement>('[data-win="close"]')?.click();
 });
}
desktop.addEventListener("contextmenu",event=>{
 const target=event.target as HTMLElement;
 if(target.closest("input,textarea,select"))return;
 event.preventDefault();showContextMenu(event.clientX,event.clientY,target);
});
document.addEventListener("pointerdown",event=>{
 if(!(event.target as HTMLElement).closest(".desktop-context-menu"))document.querySelector(".desktop-context-menu")?.remove();
});
lockDesktop();

window.addEventListener("resize",()=>windows.forEach(w=>{const r=layer.getBoundingClientRect();w.node.style.left=Math.max(0,Math.min(r.width-w.node.offsetWidth,w.node.offsetLeft))+"px";w.node.style.top=Math.max(0,Math.min(r.height-w.node.offsetHeight,w.node.offsetTop))+"px";}));
