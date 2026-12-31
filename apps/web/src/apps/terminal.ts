import { getFileSystem, normalizePath, parentPath, type VirtualEntry } from "./fs";
import { renderIcon } from "./icons";

type Session = {
  id: number;
  title: string;
  cwd: string;
  lines: string[];
  history: string[];
  panelHtml?: string;
  csvRows?: string[][];
  csvSort?: { column: number; ascending: boolean };
  logText?: string;
};
type TerminalOptions = { onOpenEditor: (path: string) => void; onOpenFiles: () => void; toast: (message: string) => void };
const COMMANDS = ["help", "ls", "cd", "pwd", "cat", "touch", "mkdir", "rm", "mv", "cp", "tree", "find", "clear", "neofetch", "history", "undo", "star", "unstar", "stat", "open", "json", "csv", "fx", "lnav", "yazi", "ncdu", "date", "cal", "say", "timer", "exit"];
let nextSession = 1;

export function parseCommandLine(line: string): string[] {
  const result: string[] = [];
  let token = "";
  let quote = "";
  let escaped = false;
  for (const char of line.trim()) {
    if (escaped) { token += char; escaped = false; continue; }
    if (char === "\\" && quote) { escaped = true; continue; }
    if (quote) { if (char === quote) quote = ""; else token += char; continue; }
    if (char === "'" || char === '"') { quote = char; continue; }
    if (/\s/.test(char)) { if (token) { result.push(token); token = ""; } continue; }
    token += char;
  }
  if (escaped || quote) throw new Error("Unclosed quote or escape in command.");
  if (token) result.push(token);
  return result;
}
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"' && quoted && text[i + 1] === '"') { cell += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(item => item.some(value => value.length));
}
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length];
}
export function suggestCommand(input: string): string | null {
  const candidate = input.toLowerCase();
  const best = COMMANDS.map(command => ({ command, score: distance(candidate, command) })).sort((a, b) => a.score - b.score)[0];
  return best && best.score > 0 && best.score <= Math.max(1, Math.floor(candidate.length / 3)) ? best.command : null;
}
function escape(value: string): string {
  return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}
function bytes(size: number): string {
  if (size < 1024) return size + " B";
  if (size < 1024 * 1024) return (size / 1024).toFixed(1) + " KB";
  return (size / 1024 / 1024).toFixed(1) + " MB";
}
function output(lines: string[]): string {
  return lines.map(line => '<div class="term-line">' + escape(line) + "</div>").join("");
}
function jsonTree(value: unknown, key = "root", depth = 0): string {
  const label = escape(key);
  if (value === null || typeof value !== "object") return '<div class="ct-json-leaf"><b>' + label + "</b><span>" + escape(String(value)) + "</span></div>";
  const entries = Array.isArray(value) ? value.map((item, index) => [String(index), item] as const) : Object.entries(value as Record<string, unknown>);
  return '<details class="ct-json-node" ' + (depth < 1 ? "open" : "") + "><summary>" + label + " <small>" + entries.length + (Array.isArray(value) ? " items" : " keys") + "</small></summary><div>" + entries.map(([childKey, child]) => jsonTree(child, childKey, depth + 1)).join("") + "</div></details>";
}
function csvTable(rows: string[][], sort: { column: number; ascending: boolean } = { column: -1, ascending: true }): string {
  if (!rows.length) return '<p class="ct-muted">No rows.</p>';
  const headers = rows[0];
  const body = rows.slice(1);
  if (sort.column >= 0) body.sort((a, b) => (a[sort.column] ?? "").localeCompare(b[sort.column] ?? "", undefined, { numeric: true }) * (sort.ascending ? 1 : -1));
  return '<div class="ct-table-wrap"><table class="ct-table"><thead><tr>' + headers.map((head, index) => '<th><button data-csv-sort="' + index + '">' + escape(head || "Column " + (index + 1)) + (sort.column === index ? (sort.ascending ? " ↑" : " ↓") : "") + "</button></th>").join("") + "</tr></thead><tbody>" + body.slice(0, 200).map(row => "<tr>" + headers.map((_, index) => "<td>" + escape(row[index] ?? "") + "</td>").join("") + "</tr>").join("") + "</tbody></table></div>";
}
function shell(): string {
  return '<div class="ct-app"><header class="ct-head"><div class="ct-brand">' + renderIcon("terminal", 17) + '<b>Crimson Terminal</b><small>WEBOS SHELL</small></div><span class="ct-spacer"></span><button data-term-action="help">' + renderIcon("help-circle", 15) + " Help</button><button data-term-action=\"files\">" + renderIcon("folder-open", 15) + " Files</button><button data-term-action=\"new\">" + renderIcon("plus", 15) + " New session</button></header><nav class=\"ct-tabs\" data-term-tabs></nav><div class=\"ct-output\" data-term-output></div><div class=\"ct-preview hidden\" data-term-preview></div><div class=\"ct-timer hidden\" data-term-timer><span>FOCUS TIMER</span><b data-term-timer-label>0s</b><div><i data-term-timer-bar></i></div><button data-term-timer-toggle>Pause</button></div><form class=\"ct-prompt\" data-term-form><span class=\"ct-prompt-user\">user@crimson</span><span class=\"ct-prompt-path\" data-term-path>~/Documents</span><span class=\"ct-prompt-dollar\">$</span><input data-term-input spellcheck=\"false\" autocomplete=\"off\" autocapitalize=\"off\" placeholder=\"type help to explore\"><button type=\"submit\" aria-label=\"Run command\">" + renderIcon("arrow-up-right", 17) + "</button></form><footer class=\"ct-status\"><span>LOCAL VIRTUAL FILESYSTEM</span><span data-term-hint>Ready</span><span>UTF-8</span></footer></div>";
}
export function terminalMarkup(): string { return shell(); }

export function mountTerminal(root: HTMLElement, options: TerminalOptions): () => void {
  const fs = getFileSystem();
  let sessions: Session[] = [{ id: nextSession++, title: "zsh", cwd: "/Documents", lines: ["Crimson OS Terminal · browser virtual shell", "Type help to list available commands.", ""], history: [] }];
  let activeId = sessions[0].id;
  let historyIndex = 0;
  let timerInterval = 0;
  let timerRemaining = 0;
  let timerTotal = 0;
  let timerPaused = false;
  const outputNode = root.querySelector<HTMLElement>("[data-term-output]")!;
  const previewNode = root.querySelector<HTMLElement>("[data-term-preview]")!;
  const input = root.querySelector<HTMLInputElement>("[data-term-input]")!;
  const pathNode = root.querySelector<HTMLElement>("[data-term-path]")!;
  const hint = root.querySelector<HTMLElement>("[data-term-hint]")!;
  const timerNode = root.querySelector<HTMLElement>("[data-term-timer]")!;
  const current = () => sessions.find(session => session.id === activeId)!;
  const render = () => {
    const session = current();
    outputNode.innerHTML = output(session.lines) + (session.panelHtml ?? "");
    pathNode.textContent = session.cwd === "/" ? "~" : "~" + session.cwd;
    root.querySelector<HTMLElement>("[data-term-tabs]")!.innerHTML = sessions.map(item => '<button class="ct-tab ' + (item.id === activeId ? "active" : "") + '" data-term-tab="' + item.id + '">' + renderIcon("terminal", 13) + " " + escape(item.title) + (sessions.length > 1 ? '<i data-term-close="' + item.id + '">×</i>' : "") + "</button>").join("");
    outputNode.scrollTop = outputNode.scrollHeight;
  };
  const push = (line: string) => { current().lines.push(line); };
  const listPath = (path: string) => normalizePath(path, current().cwd);
  const walk = async (path: string): Promise<VirtualEntry[]> => {
    const result: VirtualEntry[] = [];
    for (const entry of await fs.list(path)) {
      result.push(entry);
      if (entry.kind === "folder") result.push(...await walk(entry.path));
    }
    return result;
  };
  const run = async (raw: string) => {
    const session = current();
    let args: string[];
    try { args = parseCommandLine(raw); } catch (error) { push(error instanceof Error ? error.message : "Invalid command."); render(); return; }
    const command = args.shift()?.toLowerCase();
    if (!command) return;
    session.history.push(raw);
    historyIndex = session.history.length;
    session.panelHtml = undefined;
    push("user@crimson:" + session.cwd + "$ " + raw);
    try {
      if (command === "help") {
        push("FILES: ls [path], cd [path], pwd, cat <file>, touch <file>, mkdir <dir>, rm --confirm <path>, mv <path> <folder>, cp <path> <folder>, tree [path], find <term>, stat <path>");
        push("WORKSPACE: open <file>, yazi (open Files), undo, star <path>, unstar <path>, history");
        push("DATA: json <file>, fx <file>, csv <file>, lnav <file>, ncdu");
        push("UTILITIES: date, cal, say <message>, timer <seconds>, neofetch, clear");
        push("Safety: rm always previews first; re-run with rm --confirm <path>. Ctrl+Z or undo restores the last file operation.");
      } else if (command === "pwd") push(session.cwd);
      else if (command === "date") push(new Date().toString());
      else if (command === "cal") {
        const now = new Date(); const first = new Date(now.getFullYear(), now.getMonth(), 1).getDay(); const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        push(now.toLocaleDateString([], { month: "long", year: "numeric" })); push("Su Mo Tu We Th Fr Sa");
        let row = "   ".repeat(first);
        for (let day = 1; day <= days; day++) { row += String(day).padStart(2, " ") + " "; if ((first + day) % 7 === 0 || day === days) { push(row.trimEnd()); row = ""; } }
      } else if (command === "clear") { session.lines = []; }
      else if (command === "neofetch") {
        const entries = await fs.all(); const count = entries.filter(item => item.kind === "file").length;
        push("   ██████╗  Crimson OS"); push("  ██╔════╝  WebOS 3.0"); push("  ██║       Browser virtual shell"); push("  ╚██████╗  Files: " + count); push("   ╚═════╝   Workspace: " + session.cwd);
        push("  Runtime    " + navigator.userAgent.split(" ").slice(-2).join(" "));
        push("  Viewport   " + window.innerWidth + " × " + window.innerHeight);
        push("  Language   " + navigator.language);
        push("  Storage    IndexedDB / localStorage");
      } else if (command === "ls") {
        const path = args[0] ? listPath(args[0]) : session.cwd;
        const target = await fs.get(path);
        if (!target || target.kind !== "folder") throw new Error("Directory not found: " + path);
        const items = await fs.list(path);
        if (!items.length) push("(empty)");
        else items.forEach(item => push((item.kind === "folder" ? "▸ " : "  ") + item.name + (item.kind === "folder" ? "/" : "  " + bytes(item.size))));
      } else if (command === "cd") {
        const path = args[0] ? listPath(args[0]) : "/";
        const target = await fs.get(path);
        if (!target || target.kind !== "folder") throw new Error("No such directory: " + path);
        session.cwd = target.path;
      } else if (command === "cat") {
        const path = listPath(args[0] ?? "");
        const entry = await fs.get(path);
        if (!entry || entry.kind !== "file") throw new Error("File not found: " + path);
        push(await fs.readText(path));
      } else if (command === "touch") {
        if (!args[0]) throw new Error("Usage: touch <file>");
        const path = listPath(args[0]);
        if (await fs.get(path)) throw new Error("Already exists: " + path);
        await fs.createTextFile(parentPath(path), path.split("/").pop() ?? "Untitled.txt");
        push("Created " + path);
      } else if (command === "mkdir") {
        if (!args[0]) throw new Error("Usage: mkdir <directory>");
        const path = listPath(args[0]);
        await fs.createFolder(parentPath(path), path.split("/").pop() ?? "New Folder");
        push("Created directory " + path);
      } else if (command === "rm") {
        const target = args[0] === "--confirm" ? args[1] : args[0];
        if (!target) throw new Error("Usage: rm <path> (then rm --confirm <path>)");
        const path = listPath(target);
        const entry = await fs.get(path);
        if (!entry) throw new Error("File not found: " + path);
        if (args[0] !== "--confirm") push("PREVIEW: remove " + path + (entry.kind === "folder" ? " and its contents" : "") + ". Re-run: rm --confirm " + path);
        else { const count = await fs.remove(path); push("Removed " + count + " item(s). Run undo to restore."); }
      } else if (command === "mv") {
        if (args.length < 2) throw new Error("Usage: mv <path> <destination-folder>");
        const source = listPath(args[0]); const destination = listPath(args[1]);
        push("PREVIEW: move " + source + " → " + destination);
        await fs.move(source, destination); push("Moved.");
      } else if (command === "cp") {
        if (args.length < 2) throw new Error("Usage: cp <path> <destination-folder>");
        const next = await fs.copy(listPath(args[0]), listPath(args[1])); push("Copied to " + next);
      } else if (command === "tree") {
        const start = listPath(args[0] ?? ".");
        const target = await fs.get(start);
        if (!target || target.kind !== "folder") throw new Error("Directory not found: " + start);
        for (const entry of await walk(start)) push(entry.path.slice(start.length + 1) + (entry.kind === "folder" ? "/" : ""));
      } else if (command === "find") {
        const query = args.join(" ").toLowerCase();
        const matches = (await fs.all()).filter(item => item.path.toLowerCase().includes(query));
        matches.slice(0, 80).forEach(item => push(item.path));
        if (!matches.length) push("No matching files.");
      } else if (command === "star" || command === "unstar") {
        const path = listPath(args[0] ?? "");
        const entry = await fs.get(path);
        if (!entry) throw new Error("Item not found: " + path);
        const isStarred = await fs.toggleStar(path);
        if ((command === "star" && !isStarred) || (command === "unstar" && isStarred)) await fs.toggleStar(path);
        push((command === "star" ? "Starred " : "Unstarred ") + path);
      } else if (command === "undo") push(await fs.undo() ? "Last file operation restored." : "Nothing to undo.");
      else if (command === "stat") {
        const entry = await fs.get(listPath(args[0] ?? ""));
        if (!entry) throw new Error("Item not found.");
        push("Name: " + entry.name); push("Path: " + entry.path); push("Type: " + entry.kind); push("Size: " + bytes(entry.size)); push("Modified: " + new Date(entry.updatedAt).toLocaleString());
      } else if (command === "open") {
        const path = listPath(args[0] ?? "");
        const entry = await fs.get(path);
        if (!entry || entry.kind !== "file") throw new Error("File not found.");
        options.onOpenEditor(path); push("Opened " + path + " in Text Editor.");
      } else if (command === "json" || command === "fx") {
        const text = await fs.readText(listPath(args[0] ?? ""));
        const parsed: unknown = JSON.parse(text);
        session.panelHtml = '<div class="ct-data-panel"><div class="ct-panel-title">JSON explorer · ' + escape(args[0] ?? "") + "</div>" + jsonTree(parsed) + "</div>";
        push("Opened interactive JSON tree.");
      } else if (command === "csv") {
        const text = await fs.readText(listPath(args[0] ?? ""));
        session.csvRows = parseCsvRows(text);
        session.csvSort = { column: -1, ascending: true };
        session.panelHtml = '<div class="ct-data-panel"><div class="ct-panel-title">CSV explorer · ' + session.csvRows.length + " rows × " + (session.csvRows[0]?.length ?? 0) + " columns · click a header to sort</div>" + csvTable(session.csvRows) + "</div>";
        push("Opened sortable CSV table.");
      } else if (command === "lnav") {
        const text = await fs.readText(listPath(args[0] ?? ""));
        session.logText = text;
        session.panelHtml = '<div class="ct-data-panel"><div class="ct-panel-title">Log explorer · ' + escape(args[0] ?? "") + '</div><input class="ct-log-filter" data-term-log-filter placeholder="Filter log lines"><pre class="ct-log-body" data-term-log-body>' + escape(text) + "</pre></div>";
        push("Opened searchable log view.");
      } else if (command === "ncdu") {
        const all = await fs.all();
        all.filter(item => item.kind === "file").sort((a, b) => b.size - a.size).slice(0, 15).forEach(item => push(bytes(item.size).padStart(9) + "  " + item.path));
      } else if (command === "yazi") {
        options.onOpenFiles(); push("Opened Files.");
      } else if (command === "say") {
        const message = args.join(" ");
        if (!message) throw new Error("Usage: say <message>");
        if ("speechSynthesis" in window) { window.speechSynthesis.cancel(); window.speechSynthesis.speak(new SpeechSynthesisUtterance(message)); push("Speaking: " + message); }
        else push(message);
      } else if (command === "timer") {
        const seconds = Number(args[0]);
        if (!Number.isFinite(seconds) || seconds < 1 || seconds > 86400) throw new Error("Usage: timer <seconds 1–86400>");
        timerTotal = Math.floor(seconds); timerRemaining = timerTotal; timerPaused = false;
        timerNode.classList.remove("hidden");
        const label = root.querySelector<HTMLElement>("[data-term-timer-label]");
        const bar = root.querySelector<HTMLElement>("[data-term-timer-bar]");
        if (label) label.textContent = timerRemaining + "s remaining";
        if (bar) bar.style.width = "100%";
        const toggle = root.querySelector<HTMLButtonElement>("[data-term-timer-toggle]");
        if (toggle) toggle.textContent = "Pause";
        window.clearInterval(timerInterval);
        timerInterval = window.setInterval(() => {
          if (!timerPaused) timerRemaining--;
          if (label) label.textContent = timerRemaining + "s remaining";
          if (bar) bar.style.width = Math.max(0, timerRemaining / timerTotal * 100) + "%";
          if (timerRemaining <= 0) { window.clearInterval(timerInterval); hint.textContent = "Timer complete"; options.toast("Terminal timer complete."); }
        }, 1000);
        push("Timer started for " + timerRemaining + " seconds.");
      } else if (command === "history") {
        session.history.forEach((item, index) => push(String(index + 1).padStart(2, " ") + "  " + item));
      } else if (command === "exit") {
        if (sessions.length > 1) { sessions = sessions.filter(item => item.id !== activeId); activeId = sessions[sessions.length - 1].id; render(); }
        else push("This is the only terminal session.");
      } else {
        const suggestion = suggestCommand(command);
        throw new Error("Command not found: " + command + (suggestion ? ". Did you mean " + suggestion + "?" : ". Type help."));
      }
    } catch (error) {
      push("error: " + (error instanceof Error ? error.message : "Command failed."));
    }
    render();
  };
  const submit = (event: Event) => {
    event.preventDefault();
    const command = input.value;
    input.value = "";
    void run(command);
  };
  const change = () => {
    const line = input.value.trim();
    const first = line.split(/\s+/)[0]?.toLowerCase();
    if (first === "rm" || first === "mv" || first === "cp") {
      previewNode.textContent = first === "rm" ? "Ghost preview: remove " + line.slice(3).trim() + " (requires --confirm)." : "Ghost preview: " + line;
      previewNode.classList.remove("hidden");
    } else previewNode.classList.add("hidden");
  };
  const keydown = (event: KeyboardEvent) => {
    if (event.key === "Tab") {
      event.preventDefault();
      const first = input.value.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
      const match = COMMANDS.find(command => command.startsWith(first));
      if (match) input.value = match + (input.value.includes(" ") ? input.value.slice(first.length) : " ");
    }
    if (event.key === "ArrowUp" && !input.value) { event.preventDefault(); const session = current(); historyIndex = Math.max(0, historyIndex - 1); input.value = session.history[historyIndex] ?? ""; }
    if (event.key === "ArrowDown" && !input.value) { event.preventDefault(); const session = current(); historyIndex = Math.min(session.history.length, historyIndex + 1); input.value = session.history[historyIndex] ?? ""; }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault(); void fs.undo().then(ok => { push(ok ? "Undo restored the previous filesystem state." : "Nothing to undo."); render(); }); }
  };
  const click = (event: Event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-term-tab],[data-term-close],[data-term-action],[data-csv-sort],[data-term-timer-toggle]");
    if (!target) return;
    if (target.dataset.csvSort !== undefined) {
      const session = current();
      const column = Number(target.dataset.csvSort);
      const ascending = session.csvSort?.column === column ? !session.csvSort.ascending : true;
      session.csvSort = { column, ascending };
      session.panelHtml = '<div class="ct-data-panel"><div class="ct-panel-title">CSV explorer · click a header to sort</div>' + csvTable(session.csvRows ?? [], session.csvSort) + "</div>";
      render();
    } else if (target.dataset.termTimerToggle !== undefined) {
      timerPaused = !timerPaused;
      target.textContent = timerPaused ? "Resume" : "Pause";
    } else if (target.dataset.termClose) {
      const id = Number(target.dataset.termClose);
      if (sessions.length > 1) { sessions = sessions.filter(item => item.id !== id); if (activeId === id) activeId = sessions[sessions.length - 1].id; render(); }
    } else if (target.dataset.termTab) { activeId = Number(target.dataset.termTab); render(); input.focus(); }
    else if (target.dataset.termAction === "new") { const id = nextSession++; sessions.push({ id, title: "zsh " + id, cwd: current().cwd, lines: ["New terminal session. Type help."], history: [] }); activeId = id; render(); input.focus(); }
    else if (target.dataset.termAction === "files") options.onOpenFiles();
    else if (target.dataset.termAction === "help") { void run("help"); input.focus(); }
  };
  const logFilter = (event: Event) => {
    const target = event.target as HTMLInputElement;
    if (!target.matches("[data-term-log-filter]")) return;
    const body = root.querySelector<HTMLElement>("[data-term-log-body]");
    const lines = (current().logText ?? "").split("\n").filter(line => !target.value || line.toLowerCase().includes(target.value.toLowerCase()));
    if (body) body.textContent = lines.join("\n");
  };
  root.querySelector("[data-term-form]")?.addEventListener("submit", submit);
  root.addEventListener("click", click);
  root.addEventListener("input", logFilter);
  input.addEventListener("input", change);
  input.addEventListener("keydown", keydown);
  void fs.init().then(render);
  return () => {
    root.querySelector("[data-term-form]")?.removeEventListener("submit", submit);
    root.removeEventListener("click", click);
    root.removeEventListener("input", logFilter);
    input.removeEventListener("input", change);
    input.removeEventListener("keydown", keydown);
    window.clearInterval(timerInterval);
  };
}
