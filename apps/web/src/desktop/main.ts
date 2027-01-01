import "./styles.css";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ArrowUpRight, AudioLines, Bell, Compass, Cpu, Film, FileText, Folder, FolderOpen, Globe, Image as ImageIcon, Info, Maximize2, Minus, Monitor, NotebookPen, Pause, PlayCircle, Plus, Repeat, Search, Settings2, ShieldCheck, SlidersHorizontal, TerminalSquare, Upload, Volume2, Wifi, X } from "lucide-react";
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
"folder-open":size=>renderToStaticMarkup(createElement(FolderOpen,{size,strokeWidth:1.7,"aria-hidden":true})),
"notebook-pen":size=>renderToStaticMarkup(createElement(NotebookPen,{size,strokeWidth:1.7,"aria-hidden":true})),
image:size=>renderToStaticMarkup(createElement(ImageIcon,{size,strokeWidth:1.7,"aria-hidden":true})),
film:size=>renderToStaticMarkup(createElement(Film,{size,strokeWidth:1.7,"aria-hidden":true})),
"play-circle":size=>renderToStaticMarkup(createElement(PlayCircle,{size,strokeWidth:1.7,"aria-hidden":true})),
info:size=>renderToStaticMarkup(createElement(Info,{size,strokeWidth:1.7,"aria-hidden":true})),
cpu:size=>renderToStaticMarkup(createElement(Cpu,{size,strokeWidth:1.7,"aria-hidden":true})),
compass:size=>renderToStaticMarkup(createElement(Compass,{size,strokeWidth:1.7,"aria-hidden":true})),
"arrow-up-right":size=>renderToStaticMarkup(createElement(ArrowUpRight,{size,strokeWidth:1.7,"aria-hidden":true})),
upload:size=>renderToStaticMarkup(createElement(Upload,{size,strokeWidth:1.7,"aria-hidden":true})),
"shield-check":size=>renderToStaticMarkup(createElement(ShieldCheck,{size,strokeWidth:1.7,"aria-hidden":true})),
plus:size=>renderToStaticMarkup(createElement(Plus,{size,strokeWidth:1.7,"aria-hidden":true})),
pause:size=>renderToStaticMarkup(createElement(Pause,{size,strokeWidth:1.7,"aria-hidden":true})),
repeat:size=>renderToStaticMarkup(createElement(Repeat,{size,strokeWidth:1.7,"aria-hidden":true})),
volume:size=>renderToStaticMarkup(createElement(Volume2,{size,strokeWidth:1.7,"aria-hidden":true})),
"audio-lines":size=>renderToStaticMarkup(createElement(AudioLines,{size,strokeWidth:1.7,"aria-hidden":true})),
grid:size=>renderToStaticMarkup(createElement(SquaresFour,{size,weight:"regular","aria-hidden":true}))
};
function icon(name:string,size=18){return iconRenderers[name]?.(size)||iconRenderers.info(size);}
function escapeHtml(value:string){return value.replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]||char));}
const apps = [{id:"files",name:"Files",glyph:"folder-open",desc:"Browse your virtual filesystem"},{id:"editor",name:"Text Editor",glyph:"notebook-pen",desc:"Write and edit local documents"},{id:"browser",name:"Browser",glyph:"globe",desc:"Web browsing · next milestone"},{id:"terminal",name:"Terminal",glyph:"terminal",desc:"Virtual shell and file commands"},{id:"image",name:"Image Viewer",glyph:"image",desc:"View local images"},{id:"media",name:"Media Player",glyph:"film",desc:"Play local audio and video"},{id:"settings",name:"Settings",glyph:"settings",desc:"Personalize Crimson"},{id:"about",name:"About",glyph:"info",desc:"System information"}] as const;
const wallpapers: {id:string;name:string;type?:"image"|"video"}[] = [{id:"crimson-horizon",name:"Crimson Horizon"},{id:"obsidian-bloom",name:"Obsidian Bloom"},{id:"signal-drift",name:"Signal Drift"},{id:"glass-cathedral",name:"Glass Cathedral"},{id:"lunar-circuit",name:"Lunar Circuit"},{id:"velvet-dunes",name:"Velvet Dunes"}];
const customWallpaperUrls = new Map<string,string>();
const customWallpaperTypes = new Map<string,"image"|"video">();
const assetUrls = new Map<string,string>();
type Prefs={wallpaper:string;accent:string;brightness:number;reduceTransparency:boolean};
const defaults:Prefs={wallpaper:"obsidian-bloom",accent:"#d52b4b",brightness:82,reduceTransparency:false};
function readPrefs():Prefs{try{const p=JSON.parse(localStorage.getItem("crimson-os-foundation-v1")||"{}");return {...defaults,...p};}catch{return {...defaults};}}
let prefs=readPrefs();
const root=document.querySelector<HTMLDivElement>("#app");if(!root)throw new Error("Missing #app mount point.");
root.innerHTML='<main class="desktop" id="desktop"><header class="topbar"><div class="brand-group"><button class="brand" data-action="launcher"><span class="brand-mark">C</span> CRIMSON <b>OS</b></button><span class="focused-app" id="focused-app">Desktop</span></div><nav class="workspace-switcher" aria-label="Workspaces"><button class="workspace-pill active" data-workspace="1" aria-label="Workspace 1" aria-pressed="true">1</button><button class="workspace-pill" data-workspace="2" aria-label="Workspace 2" aria-pressed="false">2</button><button class="workspace-pill" data-workspace="3" aria-label="Workspace 3" aria-pressed="false">3</button></nav><div class="top-right"><span class="online">● SYSTEM READY</span><button class="top-btn" data-action="notifications" aria-label="Notifications">'+icon("bell")+'</button><span class="clock"><b id="clock-time">--:--</b><small id="clock-date">---</small></span><button class="top-btn" data-action="controls" aria-label="Quick settings">'+icon("sliders")+'</button></div></header><section class="shortcuts">'+apps.slice(0,4).map(a=>'<button class="shortcut" data-open="'+a.id+'"><span>'+icon(a.glyph,22)+'</span>'+a.name+'</button>').join("")+'</section><section class="window-layer" id="windows"></section><section class="launcher hidden" id="launcher"><div class="launcher-head"><div><small>CRIMSON OS / APPLICATIONS</small><h2>Good to see you.</h2></div><button data-action="close-launcher">'+icon("x")+'</button></div><label class="search">'+icon("search")+'<input id="search-apps" placeholder="Search applications..."></label><div class="app-grid" id="app-grid"></div><footer>WEBOS FOUNDATION <span>LOCAL WORKSPACE</span></footer></section><section class="popover hidden" id="popover"></section><section class="notifications hidden" id="notifications"><h3>Notifications <button data-action="close-notifications">'+icon("x")+'</button></h3><div class="empty"><span>'+icon("bell",24)+'</span><b>All caught up</b><small>New system activity will appear here.</small></div></section><nav class="dock"><button class="dock-brand" data-action="launcher" data-tooltip="Applications" aria-label="Open applications">'+icon("grid",20)+'</button><i></i>'+apps.map(a=>'<button class="dock-app" data-open="'+a.id+'" data-tooltip="'+a.name+'" aria-label="'+a.name+'" title="'+a.name+'">'+icon(a.glyph,20)+'<b></b></button>').join("")+'</nav><input id="wallpaper-import" type="file" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm" hidden><div class="brightness-overlay" aria-hidden="true"></div><div class="toasts" id="toasts"></div></main>';
const desktop=document.querySelector<HTMLElement>("#desktop")!,layer=document.querySelector<HTMLElement>("#windows")!;
const wallpaperInput=document.querySelector<HTMLInputElement>("#wallpaper-import")!;
const BASE_PATH = location.pathname.startsWith("/Crimson-OS/") ? "/Crimson-OS/" : "/";
function asset(id:string){return BASE_PATH+"assets/wallpapers/"+id+".svg";}
function applyPrefs(){
 desktop.dataset.wallpaper=prefs.wallpaper;
 desktop.style.setProperty("--accent",prefs.accent);
 desktop.style.setProperty("--brightness",String(prefs.brightness/100));
 desktop.style.setProperty("--app-panel-bg",prefs.reduceTransparency?"rgba(15,12,14,.97)":"rgba(15,12,14,.76)");
 desktop.style.setProperty("--app-blur",prefs.reduceTransparency?"0px":"22px");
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
function aboutMarkup():string{
 return '<div class="about-app"><section class="about-hero"><div class="about-emblem">'+icon("cpu",34)+'</div><div><small class="about-eyebrow">SYSTEM PROFILE</small><h2>Crimson OS</h2><p>WebOS v0.2 · Crimson desktop environment</p><div class="about-actions"><button data-action="about-settings">'+icon("settings",15)+' Settings</button><a href="https://github.com/UnknownTest-001/Crimson-OS" target="_blank" rel="noreferrer">'+icon("arrow-up-right",15)+' GitHub repository</a></div></div></section><section class="about-specs"><div class="about-specs-heading"><div><small>DEVICE OVERVIEW</small><h3>Runtime specifications</h3></div><span class="about-live"><i></i> LIVE</span></div><div class="about-spec-grid"><div><small>HOST ARCHITECTURE</small><b data-about="architecture">Detecting…</b></div><div><small>BROWSER ENGINE</small><b data-about="engine">Detecting…</b></div><div><small>WEBGPU</small><b data-about="webgpu">Checking…</b></div><div><small>WEBGL 2</small><b data-about="webgl2">Checking…</b></div><div><small>VIRTUAL STORAGE</small><b data-about="storage">Calculating…</b></div><div><small>SCREEN RESOLUTION</small><b data-about="resolution">—</b></div></div></section><footer class="about-footer">Crimson OS WebOS v0.2 <span>Browser-hosted · Local-first</span></footer></div>';
}
function viewerMarkup(kind:"image"|"media"):string{
 const image=kind==="image",label=image?"Image Viewer":"Media Player";
 const controls=image
 ? '<button data-viewer-action="zoom-out" aria-label="Zoom out">'+icon("minus",15)+'</button><button data-viewer-action="zoom-reset" aria-label="Reset zoom">100%</button><button data-viewer-action="zoom-in" aria-label="Zoom in">'+icon("plus",15)+'</button><button data-viewer-action="fit" class="viewer-fit">'+icon("maximize",15)+' Fit</button>'
 : '<button data-viewer-action="play" class="viewer-play" aria-label="Play or pause">'+icon("play-circle",17)+'</button><span class="viewer-time" data-media-time>00:00 / 00:00</span><input class="viewer-progress" data-media-progress type="range" min="0" max="1000" value="0" aria-label="Playback position"><label class="viewer-volume">'+icon("volume",15)+'<input data-media-volume type="range" min="0" max="1" step="0.01" value="1" aria-label="Volume"></label><button data-viewer-action="loop" class="viewer-loop" aria-pressed="false">'+icon("repeat",15)+' Loop</button>';
 return '<div class="native-viewer '+(image?"image-viewer":"media-viewer")+'"><header class="viewer-filebar"><div class="viewer-file-icon">'+icon(image?"image":"film",16)+'</div><div class="viewer-file-meta"><b data-viewer-name>'+label+'</b><small data-viewer-meta>Workspace media · no file selected</small></div><span class="viewer-file-state">LOCAL</span></header><div class="'+(image?"viewer-stage":"viewer-media-stage")+'"><div class="viewer-empty" data-viewer-empty>'+icon(image?"image":"film",34)+'<b>No media selected</b><span>Open a file from your Crimson workspace or this PC.</span><div class="viewer-empty-actions"><button data-viewer-action="open-workspace">'+icon("folder-open",15)+' Open from workspace</button><button class="viewer-primary" data-viewer-action="open-pc">'+icon("upload",15)+' Open from PC</button></div></div>'+(image?'<img class="viewer-image" data-viewer-image alt="Selected image" hidden>':'<div class="viewer-media-frame"><div class="audio-artwork">'+icon("audio-lines",34)+'<b>Audio playback</b><small>Crimson Media Player</small></div><video data-viewer-video playsinline hidden></video><audio data-viewer-audio hidden></audio></div>')+'</div><footer class="viewer-controls">'+(image?'<span class="viewer-control-label">VIEW CONTROLS</span>':'')+controls+'</footer><input type="file" data-viewer-upload accept="'+(image?"image/*":"audio/*,video/*")+'" hidden></div>';
}
function formatRuntimeBytes(bytes:number):string{
 if(!Number.isFinite(bytes)||bytes<=0)return "0 KB";
 if(bytes<1024*1024)return (bytes/1024).toFixed(1)+" KB";
 return (bytes/1024/1024).toFixed(2)+" MB";
}
function content(id:AppId):string{
if(id==="settings")return '<div class="settings-app"><aside class="settings-sidebar"><div class="settings-brand"><span class="settings-brand-mark">'+icon("settings",17)+'</span><div><b>Settings</b><small>Crimson OS</small></div></div><div class="settings-kicker">PERSONALIZATION</div><nav><button class="settings-nav active" data-settings-tab="appearance">'+icon("sliders",16)+' Appearance</button><button class="settings-nav" data-settings-tab="wallpaper">'+icon("image",16)+' Wallpaper</button><button class="settings-nav" data-settings-tab="display">'+icon("monitor",16)+' Display</button><button class="settings-nav" data-settings-tab="system">'+icon("info",16)+' System</button></nav></aside><section class="settings-main"><div class="settings-panel" data-settings-panel="appearance"><small class="settings-eyebrow">PERSONALIZATION</small><h2>Appearance</h2><p class="muted">Tune the colour and character of your workspace.</p><div class="settings-section"><h3>Accent colour</h3><p class="muted">Choose the highlight used for active controls.</p><div class="settings-accent-list"><button class="settings-accent" data-accent="#d52b4b" style="--swatch:#d52b4b" aria-label="Crimson"></button><button class="settings-accent" data-accent="#a855f7" style="--swatch:#a855f7" aria-label="Violet"></button><button class="settings-accent" data-accent="#3b82f6" style="--swatch:#3b82f6" aria-label="Blue"></button><button class="settings-accent" data-accent="#0d9488" style="--swatch:#0d9488" aria-label="Teal"></button></div></div><div class="settings-toggle-row"><div><b>Reduce transparency</b><small>Use more opaque surfaces inside app windows.</small></div><label class="settings-switch"><input type="checkbox" id="reduce-transparency" '+(prefs.reduceTransparency?'checked':'')+'><span></span></label></div><div class="settings-note">'+icon("shield-check",15)+' Preferences are saved locally in this browser.</div></div><div class="settings-panel hidden" data-settings-panel="wallpaper"><small class="settings-eyebrow">DESKTOP BACKGROUND</small><h2>Wallpaper</h2><p class="muted">Choose a still image or motion background.</p><div class="settings-wallpaper-grid">'+wallpapers.map(w=>'<button class="settings-wallpaper '+(prefs.wallpaper===w.id?"selected":"")+'" data-wallpaper="'+w.id+'"><span class="settings-wallpaper-preview '+(w.type==="video"?"":"preview-"+w.id)+'">'+(w.type==="video"?'<video muted playsinline src="'+(customWallpaperUrls.get(w.id)||"")+'"></video>':(customWallpaperUrls.has(w.id)?'<img src="'+customWallpaperUrls.get(w.id)+'" alt="">':""))+'</span><b>'+escapeHtml(w.name)+'</b></button>').join("")+'</div><button class="settings-upload" data-action="upload-wallpaper">'+icon("upload",15)+' Upload wallpaper <small>PNG · JPG · GIF · MP4 · WEBM</small></button></div><div class="settings-panel hidden" data-settings-panel="display"><small class="settings-eyebrow">SCREEN & LIGHT</small><h2>Display</h2><p class="muted">Adjust how Crimson OS appears on this screen.</p><div class="settings-control-row"><div><b>Brightness</b><small>Adjust the overall desktop luminance.</small></div><strong>'+prefs.brightness+'%</strong></div><input class="settings-range" id="brightness" type="range" min="35" max="100" value="'+prefs.brightness+'"></div><div class="settings-panel hidden" data-settings-panel="system"><small class="settings-eyebrow">ABOUT THIS DEVICE</small><h2>System</h2><p class="muted">Crimson OS WebOS foundation.</p><div class="settings-info"><span>Operating system</span><b>Crimson OS</b><span>Version</span><b>3.0 WebOS</b><span>Storage</span><b>IndexedDB · local browser</b><span>Runtime</span><b>Browser-based desktop shell</b></div></div></section></div>';
if(id==="files")return fileManagerMarkup();
if(id==="editor")return textEditorMarkup();
if(id==="terminal")return terminalMarkup();
if(id==="image"||id==="media")return viewerMarkup(id);
 if(id==="browser")return '<div class="browser-next"><span>'+icon("globe",32)+'</span><small>CRIMSON BROWSER</small><h2>Browser is next.</h2><p>The browser will be a dedicated app with its own tabs, address bar, bookmarks and search. Proxy transport will only be enabled after it is implemented and tested.</p></div>';
return aboutMarkup();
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
function openApp(id:AppId,filePath?:string){if(id==="browser")toast("Browser is planned for a later milestone.");const old=windows.find(w=>w.id===id&&w.workspace===currentWorkspace);if(old){focus(id);if(filePath)void loadNativeAsset(old.node,id,filePath);return;}const a=apps.find(x=>x.id===id)!;const n=document.createElement("article");n.className="window focused";n.style.zIndex=String(++z);const dimensions:Record<AppId,{width:number;height:number}>={files:{width:900,height:600},settings:{width:900,height:600},editor:{width:900,height:600},about:{width:900,height:600},terminal:{width:800,height:520},image:{width:800,height:520},media:{width:800,height:520},browser:{width:900,height:600}};const size=dimensions[id];const width=Math.min(size.width,Math.floor(innerWidth*.92));const height=Math.min(size.height,Math.floor(innerHeight*.82));n.style.width=width+"px";n.style.height=height+"px";n.style.left=Math.max(0,(innerWidth-width)/2)+"px";n.style.top=Math.max(68,(innerHeight-height)/2-12)+"px";n.innerHTML='<header class="titlebar" data-drag><span>'+icon(a.glyph,16)+' '+a.name+'</span><div><button data-win="minimize" aria-label="Minimize">'+icon("minus",14)+'</button><button data-win="maximize" aria-label="Maximize">'+icon("maximize",13)+'</button><button data-win="close" class="close" aria-label="Close">'+icon("x",14)+'</button></div></header><div class="window-content">'+content(id)+'</div><div class="resize-handles" aria-hidden="true"><div class="resize-handle resize-n" data-resize-direction="n"></div><div class="resize-handle resize-s" data-resize-direction="s"></div><div class="resize-handle resize-e" data-resize-direction="e"></div><div class="resize-handle resize-w" data-resize-direction="w"></div><div class="resize-handle resize-ne" data-resize-direction="ne"></div><div class="resize-handle resize-nw" data-resize-direction="nw"></div><div class="resize-handle resize-se" data-resize-direction="se"></div><div class="resize-handle resize-sw" data-resize-direction="sw"></div></div>';n.dataset.workspace=String(currentWorkspace);layer.append(n);const record={id,node:n,minimized:false,workspace:currentWorkspace};windows.push(record);workspaceState.assign(record,currentWorkspace);active=id;bindWindow(n,id);mountBuiltInApp(n,id,filePath);animateWindowOpen(n);updateDock();}
async function loadNativeAsset(node:HTMLElement,id:AppId,path:string){
 try{
  const fs=getFileSystem();await fs.init();const entry=await fs.get(path);if(!entry||entry.kind!=="file")throw new Error("File not found.");
  const blob=await fs.readBlob(path);const key=node.dataset.assetKey||String(Date.now())+Math.random();const previous=assetUrls.get(key);if(previous)URL.revokeObjectURL(previous);
  const url=URL.createObjectURL(blob);node.dataset.assetKey=key;assetUrls.set(key,url);
  const empty=node.querySelector<HTMLElement>("[data-viewer-empty]");if(empty)empty.hidden=true;
  const name=node.querySelector<HTMLElement>("[data-viewer-name]");if(name)name.textContent=entry.name;
  const meta=node.querySelector<HTMLElement>("[data-viewer-meta]");if(meta)meta.textContent=entry.mimeType+" · "+formatRuntimeBytes(entry.size);
  if(id==="image"){
   const img=node.querySelector<HTMLImageElement>("[data-viewer-image]");if(img){img.src=url;img.hidden=false;img.style.transform="scale(1)";img.dataset.zoom="1";}
   const reset=node.querySelector<HTMLElement>('[data-viewer-action="zoom-reset"]');if(reset)reset.textContent="100%";
  }else{
   const isVideo=entry.mimeType.startsWith("video/")||/\.(mp4|webm|mov|m4v)$/i.test(entry.name);
   const player=node.querySelector<HTMLVideoElement|HTMLAudioElement>(isVideo?"[data-viewer-video]":"[data-viewer-audio]");
   if(player){player.src=url;player.hidden=false;player.load();player.loop=false;}
   const play=node.querySelector<HTMLElement>('[data-viewer-action="play"]');if(play)play.innerHTML=icon("play-circle",17);
   const frame=node.querySelector<HTMLElement>(".viewer-media-frame");if(frame)frame.classList.toggle("audio-only",!isVideo);
  }
 }catch(error){toast(error instanceof Error?error.message:"Could not open media file.");}
}
function mountBuiltInApp(node:HTMLElement,id:AppId,filePath?:string){
 const body=node.querySelector<HTMLElement>(".window-content");if(!body)return;
 const openEditor=(path:string)=>{openApp("editor");window.dispatchEvent(new CustomEvent("crimson:open-file",{detail:{path}}));};
 if(id==="files")mountFileManager(body,{onOpenEditor:openEditor,onOpenImage:path=>openApp("image",path),onOpenMedia:path=>openApp("media",path),toast});
 if(id==="editor")mountTextEditor(body,{toast});
 if(id==="terminal")mountTerminal(body,{onOpenEditor:openEditor,onOpenFiles:()=>openApp("files"),toast});
 if(id==="about")mountAbout(body);
 if(id==="image"||id==="media")mountViewer(node,id);
 if((id==="image"||id==="media")&&filePath)void loadNativeAsset(node,id,filePath);
}
function mountAbout(root:HTMLElement){
 const set=(key:string,value:string)=>{const target=root.querySelector<HTMLElement>('[data-about="'+key+'"]');if(target)target.textContent=value;};
 const ua=navigator.userAgent;
 const platform=(navigator as Navigator & {userAgentData?:{platform?:string}}).userAgentData?.platform||navigator.platform||"Unknown";
 const engine=/Edg\//.test(ua)?"Blink · Edge":/Chrome\//.test(ua)?"Blink · Chromium":/Firefox\//.test(ua)?"Gecko · Firefox":/Safari\//.test(ua)?"WebKit · Safari":"Browser engine";
 set("architecture",platform+" · "+(navigator.hardwareConcurrency||"—")+" logical cores");
 set("engine",engine);
 set("webgpu","gpu" in navigator?"Available":"Unavailable");
 const canvas=document.createElement("canvas");const gl=canvas.getContext("webgl2");set("webgl2",gl?"Available":"Unavailable");gl?.getExtension("WEBGL_lose_context")?.loseContext();
 set("resolution",screen.width+" × "+screen.height+" · DPR "+(devicePixelRatio||1));
 void getFileSystem().all().then(entries=>set("storage",formatRuntimeBytes(entries.reduce((sum,entry)=>sum+entry.size,0)))).catch(()=>set("storage","Unavailable"));
}
function mountViewer(node:HTMLElement,id:"image"|"media"){
 const root=node.querySelector<HTMLElement>(".window-content");if(!root)return;
 const upload=root.querySelector<HTMLInputElement>("[data-viewer-upload]");
 const loadPc=async(file:File)=>{
  try{const fs=getFileSystem();const folder=id==="image"?"/Pictures":"/Downloads";const entry=await fs.importFile(folder,file);await loadNativeAsset(node,id,entry.path);}
  catch(error){toast(error instanceof Error?error.message:"Could not import this file.");}
 };
 upload?.addEventListener("change",()=>{const file=upload.files?.[0];if(file)void loadPc(file);upload.value="";});
 let zoom=1;
 root.addEventListener("click",event=>{
  const button=(event.target as HTMLElement).closest<HTMLButtonElement>("[data-viewer-action]");if(!button)return;
  const action=button.dataset.viewerAction;
  if(action==="open-workspace"){openApp("files");return;}
  if(action==="open-pc"){upload?.click();return;}
  if(id==="image"){
   const img=root.querySelector<HTMLImageElement>("[data-viewer-image]");if(!img||img.hidden)return;
   if(action==="zoom-in")zoom=Math.min(zoom+0.2,4);
   if(action==="zoom-out")zoom=Math.max(zoom-0.2,.2);
   if(action==="zoom-reset"||action==="fit")zoom=1;
   img.style.transform="scale("+zoom+")";const reset=root.querySelector<HTMLElement>('[data-viewer-action="zoom-reset"]');if(reset)reset.textContent=Math.round(zoom*100)+"%";
  }else{
   const player=node.querySelector<HTMLVideoElement|HTMLAudioElement>("[data-viewer-video]:not([hidden]),[data-viewer-audio]:not([hidden])");
   if(!player)return;
   if(action==="play"){if(player.paused)void player.play().catch(()=>toast("Playback could not start."));else player.pause();}
   if(action==="loop"){player.loop=!player.loop;button.setAttribute("aria-pressed",String(player.loop));button.classList.toggle("active",player.loop);}
  }
 });
 if(id==="media"){
  const sync=()=>{
   const player=node.querySelector<HTMLVideoElement|HTMLAudioElement>("[data-viewer-video]:not([hidden]),[data-viewer-audio]:not([hidden])");
   if(!player)return;
   const progress=root.querySelector<HTMLInputElement>("[data-media-progress]");if(progress&&Number.isFinite(player.duration)&&player.duration>0)progress.value=String(Math.round(player.currentTime/player.duration*1000));
   const fmt=(v:number)=>{if(!Number.isFinite(v))return "00:00";const m=Math.floor(v/60),s=Math.floor(v%60);return String(m).padStart(2,"0")+":"+String(s).padStart(2,"0");};
   const time=root.querySelector<HTMLElement>("[data-media-time]");if(time)time.textContent=fmt(player.currentTime)+" / "+fmt(player.duration);
   const play=root.querySelector<HTMLElement>('[data-viewer-action="play"]');if(play)play.innerHTML=icon(player.paused?"play-circle":"pause",17);
  };
  ["timeupdate","durationchange","loadedmetadata","play","pause","ended"].forEach(name=>{
   root.querySelectorAll<HTMLMediaElement>("video,audio").forEach(player=>player.addEventListener(name,sync));
  });
  const progress=root.querySelector<HTMLInputElement>("[data-media-progress]");progress?.addEventListener("input",()=>{const player=node.querySelector<HTMLVideoElement|HTMLAudioElement>("[data-viewer-video]:not([hidden]),[data-viewer-audio]:not([hidden])");if(player&&Number.isFinite(player.duration))player.currentTime=Number(progress.value)/1000*player.duration;});
  const volume=root.querySelector<HTMLInputElement>("[data-media-volume]");volume?.addEventListener("input",()=>{const player=node.querySelector<HTMLVideoElement|HTMLAudioElement>("[data-viewer-video]:not([hidden]),[data-viewer-audio]:not([hidden])");if(player)player.volume=Number(volume.value);});
 }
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
document.addEventListener("click",e=>{const t=(e.target as HTMLElement).closest<HTMLElement>("[data-action],[data-open],[data-wallpaper],[data-accent],[data-workspace],[data-settings-tab]");if(!t)return;if(t.dataset.workspace){setWorkspace(Number(t.dataset.workspace));return;}if(t.dataset.open){hidePanels();openApp(t.dataset.open as AppId);return;}if(t.dataset.wallpaper){prefs.wallpaper=t.dataset.wallpaper;applyPrefs();t.closest(".settings-main")?.querySelectorAll("[data-wallpaper]").forEach(el=>el.classList.toggle("selected",el===t));return;}if(t.dataset.accent){prefs.accent=t.dataset.accent;applyPrefs();return;}if(t.dataset.settingsTab){const win=t.closest(".window");win?.querySelectorAll("[data-settings-tab]").forEach(el=>el.classList.toggle("active",el===t));win?.querySelectorAll("[data-settings-panel]").forEach(el=>el.classList.toggle("hidden",el.getAttribute("data-settings-panel")!==t.dataset.settingsTab));return;}switch(t.dataset.action){case"launcher":showLauncher();break;case"close-launcher":hidePanels();break;case"controls":controls();break;case"close-controls":document.querySelector("#popover")!.classList.add("hidden");break;case"notifications":hidePanels();document.querySelector("#notifications")!.classList.remove("hidden");break;case"close-notifications":document.querySelector("#notifications")!.classList.add("hidden");break;case"lock":hidePanels();lockDesktop();break;case"about-settings":openApp("settings");break;case"upload-wallpaper":wallpaperInput.click();break;}});
document.querySelector<HTMLInputElement>("#search-apps")!.addEventListener("input",e=>renderApps((e.target as HTMLInputElement).value));
document.addEventListener("input",e=>{const t=e.target as HTMLInputElement;if(t.id==="brightness"||t.id==="panel-brightness"){const value=Number(t.value);desktop.style.setProperty("--brightness",String(value/100));const label=document.querySelector("#popover label b");if(label)label.textContent=value+"%";}});
document.addEventListener("change",e=>{const t=e.target as HTMLInputElement;if(t.id==="brightness"||t.id==="panel-brightness"){prefs.brightness=Number(t.value);localStorage.setItem("crimson-os-foundation-v1",JSON.stringify(prefs));}if(t.id==="reduce-transparency"){prefs.reduceTransparency=t.checked;applyPrefs();}});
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
