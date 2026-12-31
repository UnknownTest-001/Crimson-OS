import "./styles.css";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Bell, Folder, Globe, Maximize2, Minus, Monitor, Search, Settings2, SlidersHorizontal, TerminalSquare, Wifi, X } from "lucide-react";
import { SquaresFour } from "@phosphor-icons/react";
import { WorkspaceState } from "./workspace-state";
import { showLockScreen } from "./lock-screen";
import { animateWindowOpen, bindWindowInteractions } from "./window-manager";
import { listCustomWallpapers, saveCustomWallpaper } from "./wallpaper-store";

type AppId = "files" | "browser" | "terminal" | "settings" | "about";
type Win = { id: AppId; node: HTMLElement; minimized: boolean; workspace: number };
const iconRenderers: Record<string,(size:number)=>string> = {
folder:size=>renderToStaticMarkup(createElement(Folder,{size,strokeWidth:1.7,"aria-hidden":true})),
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
const apps = [{id:"files",name:"Files",glyph:"folder",desc:"Your workspace"},{id:"browser",name:"Browser",glyph:"globe",desc:"Web browsing"},{id:"terminal",name:"Terminal",glyph:"terminal",desc:"System console"},{id:"settings",name:"Settings",glyph:"settings",desc:"Personalize Crimson"},{id:"about",name:"About",glyph:"monitor",desc:"System information"}] as const;
const wallpapers: {id:string;name:string;type?:"image"|"video"}[] = [{id:"crimson-horizon",name:"Crimson Horizon"},{id:"obsidian-bloom",name:"Obsidian Bloom"},{id:"signal-drift",name:"Signal Drift"},{id:"glass-cathedral",name:"Glass Cathedral"},{id:"lunar-circuit",name:"Lunar Circuit"},{id:"velvet-dunes",name:"Velvet Dunes"}];
const customWallpaperUrls = new Map<string,string>();
const customWallpaperTypes = new Map<string,"image"|"video">();
type Prefs={wallpaper:string;accent:string;brightness:number};
const defaults:Prefs={wallpaper:"obsidian-bloom",accent:"#d52b4b",brightness:82};
function readPrefs():Prefs{try{const p=JSON.parse(localStorage.getItem("crimson-os-foundation-v1")||"{}");return {...defaults,...p};}catch{return {...defaults};}}
let prefs=readPrefs();
const root=document.querySelector<HTMLDivElement>("#app");if(!root)throw new Error("Missing #app mount point.");
root.innerHTML='<main class="desktop" id="desktop"><header class="topbar"><div class="brand-group"><button class="brand" data-action="launcher"><span class="brand-mark">C</span> CRIMSON <b>OS</b></button><span class="focused-app" id="focused-app">Desktop</span></div><nav class="workspace-switcher" aria-label="Workspaces"><button class="workspace-pill active" data-workspace="1" aria-label="Workspace 1" aria-pressed="true">1</button><button class="workspace-pill" data-workspace="2" aria-label="Workspace 2" aria-pressed="false">2</button><button class="workspace-pill" data-workspace="3" aria-label="Workspace 3" aria-pressed="false">3</button></nav><div class="top-right"><span class="online">● SYSTEM READY</span><button class="top-btn" data-action="notifications" aria-label="Notifications">'+icon("bell")+'</button><span class="clock"><b id="clock-time">--:--</b><small id="clock-date">---</small></span><button class="top-btn" data-action="controls" aria-label="Quick settings">'+icon("sliders")+'</button></div></header><section class="shortcuts">'+apps.slice(0,4).map(a=>'<button class="shortcut" data-open="'+a.id+'"><span>'+icon(a.glyph,23)+'</span>'+a.name+'</button>').join("")+'</section><section class="window-layer" id="windows"></section><section class="launcher hidden" id="launcher"><div class="launcher-head"><div><small>CRIMSON OS / APPLICATIONS</small><h2>Good to see you.</h2></div><button data-action="close-launcher">'+icon("x")+'</button></div><label class="search">'+icon("search")+'<input id="search-apps" placeholder="Search applications..."></label><div class="app-grid" id="app-grid"></div><footer>WEBOS FOUNDATION <span>LOCAL WORKSPACE</span></footer></section><section class="popover hidden" id="popover"></section><section class="notifications hidden" id="notifications"><h3>Notifications <button data-action="close-notifications">'+icon("x")+'</button></h3><div class="empty"><span>'+icon("bell",24)+'</span><b>All caught up</b><small>New system activity will appear here.</small></div></section><nav class="dock"><button class="dock-brand" data-action="launcher" data-tooltip="Applications" aria-label="Open applications">'+icon("grid",20)+'</button><i></i>'+apps.map(a=>'<button class="dock-app" data-open="'+a.id+'" data-tooltip="'+a.name+'" aria-label="'+a.name+'" title="'+a.name+'">'+icon(a.glyph,20)+'<b></b></button>').join("")+'</nav><input id="wallpaper-import" type="file" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm" hidden><div class="toasts" id="toasts"></div></main>';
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
const workspaceState = new WorkspaceState(document.querySelectorAll<HTMLButtonElement>(".workspace-pill"), id => { active=id as AppId|null; updateDock(); });
function content(id:AppId):string{
if(id==="settings")return '<div class="heading"><small>PERSONALIZATION</small><h2>Make it yours.</h2><p>Your desktop, your atmosphere.</p></div><h3>Desktop wallpaper</h3><div class="wallpapers">'+wallpapers.map(w=>'<button class="wallpaper '+(prefs.wallpaper===w.id?"selected":"")+'" data-wallpaper="'+w.id+'">'+(w.type==="video"?'<video muted playsinline src="'+(customWallpaperUrls.get(w.id)||"")+'"></video>':'<img src="'+(customWallpaperUrls.get(w.id)||asset(w.id))+'">')+'<span>'+w.name+'</span></button>').join("")+'</div><button class="wallpaper-upload" data-action="upload-wallpaper">'+icon("monitor",15)+' Upload wallpaper <small>PNG · JPG · GIF · MP4 · WEBM</small></button><h3>Accent color</h3><div class="accents"><button data-accent="#d52b4b" style="background:#d52b4b"></button><button data-accent="#a855f7" style="background:#a855f7"></button><button data-accent="#3b82f6" style="background:#3b82f6"></button><button data-accent="#0d9488" style="background:#0d9488"></button></div><label class="brightness">Display brightness <input id="brightness" type="range" min="35" max="100" value="'+prefs.brightness+'"></label><small class="note">Preferences are saved locally in this browser.</small>';
if(id==="files")return '<div class="heading"><small>WORKSPACE</small><h2>File Manager</h2><p>Your local workspace is ready.</p></div><div class="file-row">'+icon("folder")+' <b>Home</b><small>2 sample files</small></div><div class="file-row">'+icon("monitor")+' <b>Welcome.txt</b><small>Sample document</small></div><div class="file-row">'+icon("monitor")+' <b>Ideas.txt</b><small>Sample document</small></div><small class="note">Persistent file operations arrive in the applications milestone.</small>';
if(id==="terminal")return '<div class="terminal"><div class="terminal-bar">● ● ● <span>crimson — preview console</span></div><p>CRIMSON OS · SAFE PREVIEW CONSOLE</p><p>Available commands: help, date, version, whoami, clear</p><label>user@crimson:~$ <input id="terminal-input" autocomplete="off"></label><div id="terminal-output"></div></div>';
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
 active=workspaceState.switchTo(workspace,windows);
 windows.forEach(w=>w.node.classList.toggle("focused",w.id===active));
 updateDock();
}
function focus(id:AppId){const w=windows.find(x=>x.id===id);if(!w)return;currentWorkspace=w.workspace;workspaceState.switchTo(currentWorkspace,windows);windows.forEach(x=>x.node.classList.remove("focused"));w.minimized=false;w.node.classList.remove("minimized");w.node.hidden=false;w.node.classList.add("focused");w.node.style.zIndex=String(++z);active=id;updateDock();}
function openApp(id:AppId){if(id==="browser")toast("Browser is planned for a later milestone.");const old=windows.find(w=>w.id===id);if(old){focus(id);return;}const a=apps.find(x=>x.id===id)!;const n=document.createElement("article");n.className="window focused";n.style.zIndex=String(++z);n.style.width=id==="settings"?"660px":"560px";n.style.height=id==="settings"?"570px":"430px";n.style.left=Math.max(12,(innerWidth-parseInt(n.style.width))/2)+"px";n.style.top=Math.max(70,(innerHeight-parseInt(n.style.height))/2-20)+"px";n.innerHTML='<header class="titlebar" data-drag><span>'+icon(a.glyph,16)+' '+a.name+'</span><div><button data-win="minimize" aria-label="Minimize">'+icon("minus",14)+'</button><button data-win="maximize" aria-label="Maximize">'+icon("maximize",13)+'</button><button data-win="close" class="close" aria-label="Close">'+icon("x",14)+'</button></div></header><div class="window-content">'+content(id)+'</div><div class="resize"></div>';n.dataset.workspace=String(currentWorkspace);layer.append(n);const record={id,node:n,minimized:false,workspace:currentWorkspace};windows.push(record);workspaceState.assign(record,currentWorkspace);active=id;bindWindow(n,id);animateWindowOpen(n);updateDock();}
function bindWindow(n:HTMLElement,id:AppId){n.addEventListener("pointerdown",()=>focus(id));const bar=n.querySelector<HTMLElement>("[data-drag]")!;bar.addEventListener("pointerdown",e=>{if((e.target as HTMLElement).closest("button"))return;const sx=e.clientX,sy=e.clientY,l=n.offsetLeft,t=n.offsetTop;bar.setPointerCapture(e.pointerId);const move=(v:PointerEvent)=>{n.style.left=Math.max(0,Math.min(innerWidth-n.offsetWidth,l+v.clientX-sx))+"px";n.style.top=Math.max(55,Math.min(innerHeight-80,t+v.clientY-sy))+"px";};const end=()=>{bar.removeEventListener("pointermove",move);bar.removeEventListener("pointerup",end);};bar.addEventListener("pointermove",move);bar.addEventListener("pointerup",end);});n.querySelector<HTMLElement>(".resize")!.addEventListener("pointerdown",e=>{e.stopPropagation();const g=e.currentTarget as HTMLElement,sx=e.clientX,sy=e.clientY,w=n.offsetWidth,h=n.offsetHeight;g.setPointerCapture(e.pointerId);const move=(v:PointerEvent)=>{n.style.width=Math.max(340,Math.min(innerWidth-n.offsetLeft,w+v.clientX-sx))+"px";n.style.height=Math.max(260,Math.min(innerHeight-n.offsetTop-70,h+v.clientY-sy))+"px";};const end=()=>{g.removeEventListener("pointermove",move);g.removeEventListener("pointerup",end);};g.addEventListener("pointermove",move);g.addEventListener("pointerup",end);});n.addEventListener("click",e=>{const b=(e.target as HTMLElement).closest<HTMLElement>("[data-win]");if(!b)return;const action=b.dataset.win;if(action==="close"){windows=windows.filter(w=>w.id!==id);n.remove();const next=windows.filter(w=>w.workspace===currentWorkspace&&!w.minimized).at(-1);if(next)focus(next.id);else{active=null;updateDock();}}if(action==="minimize"){const w=windows.find(w=>w.id===id)!;w.minimized=true;n.classList.add("minimized");const next=windows.filter(x=>x.workspace===currentWorkspace&&!x.minimized&&x.id!==id).at(-1);if(next)focus(next.id);else{active=null;updateDock();}}if(action==="maximize")n.classList.toggle("maximized");updateDock();});}
function renderApps(q=""){const grid=document.querySelector<HTMLElement>("#app-grid")!;grid.innerHTML=apps.filter(a=>(a.name+" "+a.desc).toLowerCase().includes(q.toLowerCase())).map(a=>'<button class="app-tile" data-open="'+a.id+'"><span>'+icon(a.glyph,21)+'</span><b>'+a.name+'</b><small>'+a.desc+'</small></button>').join("")||'<p class="none">No applications found.</p>';}
function hidePanels(){["launcher","popover","notifications"].forEach(id=>document.getElementById(id)!.classList.add("hidden"));}
function showLauncher(){renderApps();document.querySelector("#launcher")!.classList.remove("hidden");const input=document.querySelector<HTMLInputElement>("#search-apps")!;input.value="";input.focus();}
function controls(){const p=document.querySelector<HTMLElement>("#popover")!;p.innerHTML='<h3>Quick settings <button data-action="close-controls">'+icon("x")+'</button></h3><div class="quick"><button class="active">'+icon("wifi")+'<b>Wi-Fi</b><small>Connected</small></button><button>'+icon("monitor")+'<b>Focus</b><small>Enabled</small></button></div><label>Brightness <b>'+prefs.brightness+'%</b></label><input id="panel-brightness" type="range" min="35" max="100" value="'+prefs.brightness+'"><button class="open-settings" data-open="settings">'+icon("settings")+' Open Settings</button><button class="lock-action" data-action="lock">'+icon("monitor")+' Lock Crimson OS</button>';p.classList.remove("hidden");}
function clock(){const d=new Date();document.querySelector("#clock-time")!.textContent=d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});document.querySelector("#clock-date")!.textContent=d.toLocaleDateString([],{weekday:"short",month:"short",day:"numeric"});}clock();setInterval(clock,1000);
document.addEventListener("click",e=>{const t=(e.target as HTMLElement).closest<HTMLElement>("[data-action],[data-open],[data-wallpaper],[data-accent],[data-workspace]");if(!t)return;if(t.dataset.workspace){setWorkspace(Number(t.dataset.workspace));return;}if(t.dataset.open){hidePanels();openApp(t.dataset.open as AppId);return;}if(t.dataset.wallpaper){prefs.wallpaper=t.dataset.wallpaper;applyPrefs();const w=t.closest(".window");if(w){const body=w.querySelector(".window-content")!;body.innerHTML=content("settings");}return;}if(t.dataset.accent){prefs.accent=t.dataset.accent;applyPrefs();return;}switch(t.dataset.action){case"launcher":showLauncher();break;case"close-launcher":hidePanels();break;case"controls":controls();break;case"close-controls":document.querySelector("#popover")!.classList.add("hidden");break;case"notifications":hidePanels();document.querySelector("#notifications")!.classList.remove("hidden");break;case"close-notifications":document.querySelector("#notifications")!.classList.add("hidden");break;case"lock":hidePanels();lockDesktop();break;case"upload-wallpaper":wallpaperInput.click();break;}});
document.querySelector<HTMLInputElement>("#search-apps")!.addEventListener("input",e=>renderApps((e.target as HTMLInputElement).value));
document.addEventListener("input",e=>{const t=e.target as HTMLInputElement;if(t.id==="brightness"||t.id==="panel-brightness"){prefs.brightness=Number(t.value);applyPrefs();const b=document.querySelector("#popover label b");if(b)b.textContent=prefs.brightness+"%";}});
document.addEventListener("keydown",e=>{if(e.key==="Escape")hidePanels();if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();showLauncher();}if(e.key==="Enter"&&(e.target as HTMLElement).id==="terminal-input"){const input=e.target as HTMLInputElement;const out=document.querySelector<HTMLElement>("#terminal-output")!;const cmd=input.value.trim();input.value="";const result:Record<string,string>={help:"Available: help, date, version, whoami, clear",date:new Date().toString(),version:"Crimson OS WebOS foundation",whoami:"user@crimson"};if(cmd==="clear")out.innerHTML="";else{const line=document.createElement("p");line.textContent="$ "+cmd+"\\n"+(result[cmd]||"Command unavailable. Try help.");out.append(line);}}});
renderApps();

workspaceState.bindShortcuts(()=>windows);
function lockDesktop(){showLockScreen({container:desktop,wallpaperUrl:customWallpaperUrls.get(prefs.wallpaper)||asset("glass-cathedral")});}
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

window.addEventListener("resize",()=>windows.forEach(w=>{w.node.style.left=Math.max(0,Math.min(innerWidth-w.node.offsetWidth,w.node.offsetLeft))+"px";w.node.style.top=Math.max(55,Math.min(innerHeight-90,w.node.offsetTop))+"px";}));
