export type WorkspaceWindow = {
  id: string;
  node: HTMLElement;
  minimized: boolean;
  workspace: number;
};

export class WorkspaceState {
  private active = 1;

  constructor(
    private readonly pills: NodeListOf<HTMLButtonElement>,
    private readonly onActiveWindow: (id: string | null, workspace: number) => void
  ) {}

  get current(): number {
    return this.active;
  }

  switchTo(workspace: number, windows: WorkspaceWindow[]): string | null {
    if (!Number.isInteger(workspace) || workspace < 1 || workspace > 3) return null;
    this.active = workspace;
    windows.forEach((window) => {
      window.node.hidden = window.workspace !== workspace || window.minimized;
    });

    const visible = windows
      .filter((window) => window.workspace === workspace && !window.minimized)
      .sort((a, b) => Number(b.node.style.zIndex) - Number(a.node.style.zIndex));
    const activeId = visible[0]?.id ?? null;

    this.pills.forEach((pill) => {
      const selected = Number(pill.dataset.workspace) === workspace;
      pill.classList.toggle("active", selected);
      pill.setAttribute("aria-pressed", String(selected));
    });
    this.onActiveWindow(activeId, workspace);
    return activeId;
  }

  assign(window: WorkspaceWindow, workspace = this.active): void {
    window.workspace = workspace;
    window.node.dataset.workspace = String(workspace);
    window.node.hidden = workspace !== this.active || window.minimized;
  }

  bindShortcuts(getWindows: () => WorkspaceWindow[]): () => void {
    const handler = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (!["1", "2", "3"].includes(event.key)) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
      this.switchTo(Number(event.key), getWindows());
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }
}
