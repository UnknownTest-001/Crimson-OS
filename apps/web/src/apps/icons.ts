import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ArrowUp, ArrowUpRight, AudioLines, Clock3, Code2, Download, FileCode2, FileJson, FilePlus2,
  FileText, Folder, FolderOpen, FolderPlus, History, Home, Image, Info, Search, Save, NotebookPen, Film, Cpu, Compass, PlayCircle, SlidersHorizontal, Settings,
  ShieldCheck, Star, StarOff, TerminalSquare, Trash2, Upload, Video, X, Plus, HelpCircle,
  ChevronRight, Copy, Pencil, File, HardDrive, MoreHorizontal, Check, CircleHelp, CalendarDays
} from "lucide-react";

const icons = {
  "arrow-up": ArrowUp, "arrow-up-right": ArrowUpRight, audio: AudioLines, clock: Clock3, code: Code2,
  download: Download, "file-code": FileCode2, "file-json": FileJson, "file-plus": FilePlus2,
  "file-text": FileText, folder: Folder, "folder-open": FolderOpen, "folder-plus": FolderPlus,
  history: History, home: Home, image: Image, info: Info, search: Search, save: Save,
  "shield-check": ShieldCheck, star: Star, "star-filled": Star, "star-off": StarOff,
  terminal: TerminalSquare, trash: Trash2, upload: Upload, video: Video, x: X, plus: Plus,
  "help-circle": HelpCircle, "chevron-right": ChevronRight, copy: Copy, pencil: Pencil,
  file: File, drive: HardDrive, more: MoreHorizontal, check: Check, help: CircleHelp, calendar: CalendarDays,
  "notebook-pen": NotebookPen, film: Film, cpu: Cpu, compass: Compass, "play-circle": PlayCircle,
  "sliders-horizontal": SlidersHorizontal, settings: Settings
};
export function renderIcon(name: string, size = 18): string {
  const Icon = icons[name as keyof typeof icons] ?? File;
  return renderToStaticMarkup(createElement(Icon, { size, strokeWidth: 1.7, "aria-hidden": true }));
}
