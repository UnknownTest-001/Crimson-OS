# 🔴 Crimson OS

**A modern operating system experience built for the web and beyond.**

Crimson OS is an ambitious operating system project focused on bringing a full desktop computing experience to the browser. Built with TypeScript and modern web technologies, it aims to provide a customizable desktop environment with functional applications, system services, file management, browsing and more.

The long-term vision is to evolve Crimson OS from a WebOS into a native Windows desktop application and eventually a standalone operating system.

---

## 🚀 Vision

Crimson OS is designed to be more than a desktop-themed website. The goal is to create a functional and extensible operating system environment with its own application ecosystem and shared system architecture.

The project follows three major development goals:

- **Crimson WebOS:** A fully functional browser-based desktop environment.
- **Crimson Desktop:** A Windows executable powered by the shared Crimson OS architecture.
- **Crimson Native:** A future standalone operating system built on a dedicated native foundation.

Development is currently focused on Crimson WebOS and Crimson Desktop.

## ✨ Planned Features

- Complete desktop environment
- Customizable desktop and wallpapers
- Multi-window management
- Application dock and system interface
- Persistent settings and user data
- Integrated file management
- Built-in browser and search functionality
- Extensible application architecture
- Shared components between WebOS and desktop
- Future native system integration

## 🧰 Built-in Applications

Crimson OS is planned to include seven core system applications:

| Application | Purpose |
|---|---|
| Text Editor | Create and edit text files |
| Archive Manager | Manage compressed archives |
| File Manager | Browse and organize files |
| Image Viewer | View supported image formats |
| Media | Access and play supported media |
| Terminal | Interact with system services and commands |
| Settings | Configure and manage Crimson OS |

## 🌐 Crimson Ecosystem

Crimson OS will also serve as the foundation for a wider collection of applications and services.

| Project | Description |
|---|---|
| CrimLive | Livestreaming platform |
| CrimWiki | Encyclopedia |
| CrimTok | Short-form video platform |
| Crimify | Music streaming platform |
| CrimBlox | Gaming platform |
| CrimBlox Studio | Game creation environment |
| CrimCord | Communication platform |
| CrimAI | AI-powered platform |
| CrimSearch | Search engine |
| Crimson Code | Development environment |
| Crimson Cloud | Cloud platform |

These projects are part of the broader Crimson ecosystem and are planned to integrate with Crimson OS.

## 🏗️ Technology

The project is being designed around a modular architecture.

| Technology | Intended Role |
|---|---|
| TypeScript | Application and system logic |
| HTML / CSS | User interface |
| Node.js | Backend services |
| Rust | Native desktop integration |
| Tauri 2 | Windows desktop application |
| WebAssembly | Portable compiled components |
| IndexedDB | Browser-side persistent storage |
| SQLite | Desktop structured storage |

## 📁 Architecture

Crimson OS uses a modular monorepo structure to keep the desktop environment, backend and shared packages organized.

```text
Crimson-OS/
├── apps/
│   ├── web/
│   ├── server/
│   └── desktop/
├── packages/
│   ├── core/
│   ├── ui/
│   ├── browser/
│   ├── search/
│   ├── filesystem/
│   ├── settings/
│   └── shared/
├── services/
│   ├── proxy/
│   └── search/
├── assets/
├── tests/
├── docs/
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

## 🛠️ Development Status

<sub>Crimson OS is actively being developed. Features listed in this README represent the project's direction and may not yet be implemented.</sub>

| Component | Status |
|---|---|
| Project foundation | Initial workspace committed |
| WebOS desktop | Initial shell implemented |
| Window manager | Basic move, resize, minimize, close and focus |
| Application system | Initial built-in app surfaces |
| File management | Local text-file workspace |
| Archive Manager | ZIP import and export for text files |
| Text Editor | Editing, saving and downloading text |
| Image Viewer | Local image preview |
| Media | Local audio/video playback |
| Terminal | Safe built-in informational commands |
| Settings | Accent, wallpaper and workspace export/reset |
| Browser proxy | Not implemented yet |
| Search engine | Not implemented yet |
| Windows desktop build | Not implemented yet |
| Standalone OS | Long-term vision |

## 🌐 Live WebOS Preview

The WebOS has a GitHub Pages preview workflow and a separate Cloudflare Pages production build:

- https://unknowntest-001.github.io/Crimson-OS/

The GitHub Pages preview uses the `/Crimson-OS/` base path. Cloudflare Pages uses the dedicated `build:cloudflare` script and serves from the domain root. The current WebOS is a frontend-only build; server-backed proxy and search services are not included yet.

## 💻 Getting Started

### Requirements

- Node.js 20 or newer
- pnpm 10 or newer

### Run the WebOS

```bash
pnpm install
pnpm dev
```

### Build the WebOS

```bash
pnpm build
```

### Build for Cloudflare Pages

Cloudflare Pages should be connected to this GitHub repository with these settings:

| Setting | Value |
|---|---|
| Production branch | `main` |
| Root directory | `/` (repository root) |
| Build command | `corepack enable && corepack prepare pnpm@10.0.0 --activate && pnpm install --no-frozen-lockfile && pnpm --filter @crimson/web build:cloudflare` |
| Build output directory | `apps/web/dist` |
| Environment variable | `NODE_VERSION=22` |

The Cloudflare build uses Vite's `cloudflare` mode so assets resolve from `/` on the Pages domain. The regular build remains configured for the GitHub Pages project URL.

The static production output is generated in `apps/web/dist`. Browser data is currently stored locally in the browser. The browser proxy, remote search service, account sync and Windows desktop packaging are separate upcoming implementation phases.

## 🤝 Contributing

Contributions, ideas, feedback and technical improvements are welcome as the project develops.

Please open an issue to discuss major changes before submitting significant contributions.

## 📜 License

The project's license will be established before public distribution.

---

**Crimson OS — Beyond the desktop.**

## Built-in apps and virtual filesystem

The built-in Files, Text Editor and Terminal apps share a browser-local virtual filesystem. IndexedDB stores file and folder records plus uploaded binary blobs; localStorage is used as a text-only fallback when IndexedDB is unavailable. Data stays in the current browser profile and is not synchronized to a server.

- **Files:** browse Home, Recent and Starred views; navigate Desktop, Documents, Pictures, Downloads and Projects; create folders and Markdown/text files; upload files; drag and drop uploads; double-click text files to edit; right-click items to star, rename, inspect saved versions or remove them.
- **Text Editor:** work in multiple document tabs, see live word/character counts, save with Ctrl+S, download to the PC, find/replace and restore previous saved versions.
- **Terminal:** run virtual filesystem commands including `ls`, `cd`, `pwd`, `cat`, `touch`, `mkdir`, `rm`, `mv`, `cp`, `tree`, `find`, `undo`, `neofetch`, `json`, `csv`, `ncdu`, `cal`, `say` and `timer`. Destructive `rm` operations require a second `rm --confirm` command. Ctrl+Z in the terminal also restores the most recent filesystem operation.

The terminal is a browser sandbox, not a native operating-system shell. It does not run arbitrary executables, use sudo, start a native HTTP server, or provide a real magic-wormhole peer-to-peer relay. Commands that would require those native services are intentionally not simulated as if they worked.

Run app tests with `pnpm --filter @crimson/web test`. Production checks remain `pnpm --filter @crimson/web build:cloudflare` and `pnpm --filter @crimson/web build`.
