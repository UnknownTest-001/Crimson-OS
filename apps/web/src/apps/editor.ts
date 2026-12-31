import { baseName, getFileSystem, parentPath } from "./fs";
import { renderIcon } from "./icons";

type DocumentTab = { path: string; name: string; content: string; savedContent: string };
export type EditorOptions = { toast: (message: string) => void };
let tabs: DocumentTab[] = [];
let activePath = "";

function escape(value: string): string {
  return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}
function activeTab(): DocumentTab | undefined { return tabs.find(tab => tab.path === activePath); }
function renderTabs(): string {
  return tabs.map(tab => '<button class="editor-tab ' + (tab.path === activePath ? "active" : "") + '" data-editor-tab="' + escape(tab.path) + '">' +
    renderIcon("file-text", 14) + '<span>' + escape(tab.name) + '</span>' + (tab.content !== tab.savedContent ? '<i>●</i>' : "") +
    '<span class="editor-tab-close" data-editor-close="' + escape(tab.path) + '">×</span></button>').join("");
}
function shell(): string {
  return '<div class="te-app"><header class="te-top"><div class="te-filemark">' + renderIcon("file-code", 18) + '</div><div><b>Text Editor</b><small>Markdown · Plain text · Code</small></div><span class="te-spacer"></span><button data-editor-action="new">' + renderIcon("plus", 15) + ' New tab</button><button data-editor-action="history">' + renderIcon("history", 15) + ' History</button><button class="te-save" data-editor-action="save">' + renderIcon("save", 15) + ' Save <kbd>Ctrl S</kbd></button></header>' +
    '<nav class="te-tabs" data-editor-tabs></nav><div class="te-toolbar"><span data-editor-path>/Documents/Untitled.md</span><span class="te-spacer"></span><button data-editor-action="download">' + renderIcon("download", 14) + ' Download to PC</button><button data-editor-action="find">' + renderIcon("search", 14) + ' Find / Replace</button></div>' +
    '<div class="te-workspace"><div class="te-gutter" data-editor-gutter>1</div><textarea class="te-body" data-editor-body spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Start writing something..."></textarea></div>' +
    '<footer class="te-status"><span data-editor-status>Ready</span><span data-editor-count>0 words · 0 characters</span><span>UTF-8</span><span>LOCAL DOCUMENT</span></footer><div class="te-find hidden" data-editor-find><input data-editor-query placeholder="Find text"><input data-editor-replace placeholder="Replace with"><button data-editor-action="replace">Replace all</button><button data-editor-action="close-find">×</button></div></div>';
}
export function textEditorMarkup(): string { return shell(); }

export function mountTextEditor(root: HTMLElement, options: EditorOptions): () => void {
  const fs = getFileSystem();
  let disposed = false;
  const body = root.querySelector<HTMLTextAreaElement>("[data-editor-body]");
  const tabsNode = root.querySelector<HTMLElement>("[data-editor-tabs]");
  const pathNode = root.querySelector<HTMLElement>("[data-editor-path]");
  const countNode = root.querySelector<HTMLElement>("[data-editor-count]");
  const gutter = root.querySelector<HTMLElement>("[data-editor-gutter]");
  const status = root.querySelector<HTMLElement>("[data-editor-status]");
  const ensureTab = (path: string, name: string, content: string) => {
    const existing = tabs.find(tab => tab.path === path);
    if (existing) { activePath = path; return existing; }
    const tab = { path, name, content, savedContent: content };
    tabs.push(tab); activePath = path; return tab;
  };
  const refresh = () => {
    const tab = activeTab();
    if (!tab || !body) return;
    body.value = tab.content;
    if (tabsNode) tabsNode.innerHTML = renderTabs();
    if (pathNode) pathNode.textContent = tab.path;
    if (status) status.textContent = tab.content === tab.savedContent ? "All changes saved" : "Unsaved changes";
    const words = tab.content.trim() ? tab.content.trim().split(/\s+/).length : 0;
    if (countNode) countNode.textContent = words + " words · " + tab.content.length + " characters";
    if (gutter) gutter.textContent = Array.from({ length: Math.max(1, tab.content.split("\n").length) }, (_, i) => String(i + 1)).join("\n");
  };
  const load = async (path: string) => {
    await fs.init();
    const entry = await fs.get(path);
    if (!entry || entry.kind !== "file") throw new Error("File not found: " + path);
    const content = await fs.readText(path);
    ensureTab(path, entry.name, content);
    refresh();
    body?.focus();
  };
  const save = async () => {
    const tab = activeTab();
    if (!tab) return;
    try {
      await fs.writeText(tab.path, tab.content);
      tab.savedContent = tab.content;
      refresh();
      options.toast("Saved " + tab.name + ".");
    } catch (error) { options.toast(error instanceof Error ? error.message : "Could not save file."); }
  };
  const download = () => {
    const tab = activeTab();
    if (!tab) return;
    const blob = new Blob([tab.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = tab.name; anchor.click();
    URL.revokeObjectURL(url);
  };
  const newTab = () => {
    const path = "/Documents/Untitled-" + (tabs.length + 1) + ".md";
    ensureTab(path, baseName(path), "");
    refresh();
    body?.focus();
  };
  const click = (event: Event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-editor-tab],[data-editor-close],[data-editor-action]");
    if (!target) return;
    if (target.dataset.editorClose) {
      const path = target.dataset.editorClose;
      const tab = tabs.find(item => item.path === path);
      if (tab?.content !== tab?.savedContent && !window.confirm("Discard unsaved changes to " + tab.name + "?")) return;
      tabs = tabs.filter(item => item.path !== path);
      if (activePath === path) activePath = tabs[tabs.length - 1]?.path ?? "";
      if (!tabs.length) newTab(); else refresh();
    } else if (target.dataset.editorTab) {
      activePath = target.dataset.editorTab; refresh();
    } else {
      const action = target.dataset.editorAction;
      if (action === "new") newTab();
      if (action === "save") void save();
      if (action === "download") download();
      if (action === "find") root.querySelector<HTMLElement>("[data-editor-find]")?.classList.remove("hidden");
      if (action === "close-find") root.querySelector<HTMLElement>("[data-editor-find]")?.classList.add("hidden");
      if (action === "replace") {
        const query = root.querySelector<HTMLInputElement>("[data-editor-query]")?.value ?? "";
        const replacement = root.querySelector<HTMLInputElement>("[data-editor-replace]")?.value ?? "";
        const tab = activeTab();
        if (tab && query) { tab.content = tab.content.split(query).join(replacement); refresh(); }
      }
      if (action === "history") void showHistory();
    }
  };
  const showHistory = async () => {
    const tab = activeTab();
    if (!tab) return;
    const versions = await fs.versions(tab.path);
    if (!versions.length) { options.toast("No saved versions yet. Save the document more than once to build history."); return; }
    const selected = window.prompt("Saved versions:\n" + versions.map((version, index) => (index + 1) + ". " + new Date(version.updatedAt).toLocaleString()).join("\n") + "\n\nEnter a number to restore:", "1");
    const index = Number(selected) - 1;
    if (selected && versions[index]?.id !== undefined) {
      if (!window.confirm("Restore this saved version? Current unsaved text stays in this editor tab.")) return;
      await fs.restoreVersion(versions[index].id!);
      await load(tab.path);
      options.toast("Version restored.");
    }
  };
  const input = () => {
    const tab = activeTab();
    if (!tab || !body) return;
    tab.content = body.value;
    refresh();
  };
  const keydown = (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") { event.preventDefault(); void save(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") { event.preventDefault(); root.querySelector<HTMLElement>("[data-editor-find]")?.classList.remove("hidden"); }
  };
  const openFile = (event: Event) => {
    const detail = (event as CustomEvent<{ path: string }>).detail;
    if (detail?.path) void load(detail.path).catch(error => options.toast(error instanceof Error ? error.message : "Could not open file."));
  };
  root.addEventListener("click", click);
  body?.addEventListener("input", input);
  root.addEventListener("keydown", keydown);
  window.addEventListener("crimson:open-file", openFile);
  void fs.init().then(() => { if (!tabs.length) newTab(); else refresh(); });
  return () => {
    disposed = true;
    root.removeEventListener("click", click);
    body?.removeEventListener("input", input);
    root.removeEventListener("keydown", keydown);
    window.removeEventListener("crimson:open-file", openFile);
    if (disposed) tabs = tabs.filter(tab => tab.content === tab.savedContent);
  };
}
