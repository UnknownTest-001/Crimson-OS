export type WindowActions = {
  onFocus: () => void;
  onClose: () => void;
  onMinimize: () => void;
  onMaximize: () => void;
};

const MIN_WIDTH = 340;
const MIN_HEIGHT = 250;

function layerBounds(node: HTMLElement) {
  const rect = node.parentElement?.getBoundingClientRect();
  return { width: rect?.width ?? innerWidth, height: rect?.height ?? innerHeight, left: rect?.left ?? 0, top: rect?.top ?? 0 };
}

function bindResize(handle: HTMLElement, node: HTMLElement, direction: string): void {
  handle.addEventListener("pointerdown", event => {
    event.stopPropagation();
    event.preventDefault();
    if (node.classList.contains("maximized")) return;
    node.dataset.snap = "";
    node.classList.remove("snapped");
    const bounds = layerBounds(node);
    const startX = event.clientX, startY = event.clientY;
    const startLeft = node.offsetLeft, startTop = node.offsetTop;
    const startWidth = node.offsetWidth, startHeight = node.offsetHeight;
    handle.setPointerCapture(event.pointerId);
    const move = (next: PointerEvent) => {
      const dx = next.clientX - startX, dy = next.clientY - startY;
      let left = startLeft, top = startTop;
      let width = startWidth, height = startHeight;
      if (direction.includes("e")) width += dx;
      if (direction.includes("s")) height += dy;
      if (direction.includes("w")) { width -= dx; left += dx; }
      if (direction.includes("n")) { height -= dy; top += dy; }
      if (width < MIN_WIDTH) { if (direction.includes("w")) left -= MIN_WIDTH - width; width = MIN_WIDTH; }
      if (height < MIN_HEIGHT) { if (direction.includes("n")) top -= MIN_HEIGHT - height; height = MIN_HEIGHT; }
      left = Math.max(0, Math.min(left, bounds.width - MIN_WIDTH));
      top = Math.max(0, Math.min(top, bounds.height - MIN_HEIGHT));
      width = Math.max(MIN_WIDTH, Math.min(width, bounds.width - left));
      height = Math.max(MIN_HEIGHT, Math.min(height, bounds.height - top));
      node.style.left = left + "px"; node.style.top = top + "px";
      node.style.width = width + "px"; node.style.height = height + "px";
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  });
}

export function snapWindowToHalf(node: HTMLElement, side: "left" | "right"): void {
  node.classList.remove("minimized", "maximized");
  node.classList.add("snapped", "focused");
  node.dataset.snap = side;
  node.style.left = side === "left" ? "0px" : "50%";
  node.style.top = "0px";
  node.style.width = "50%";
  node.style.height = "100%";
}

export function bindWindowInteractions(node: HTMLElement, actions: WindowActions): void {
  node.addEventListener("pointerdown", actions.onFocus);
  const bar = node.querySelector<HTMLElement>("[data-drag]");
  bar?.addEventListener("pointerdown", event => {
    if ((event.target as HTMLElement).closest("button")) return;
    event.preventDefault(); actions.onFocus();
    const bounds = layerBounds(node);
    if (node.dataset.snap) {
      node.dataset.snap = ""; node.classList.remove("snapped");
      node.style.width = "560px"; node.style.height = "430px";
      node.style.left = Math.max(0, event.clientX - bounds.left - 150) + "px";
      node.style.top = Math.max(0, event.clientY - bounds.top - 18) + "px";
    }
    const startX = event.clientX, startY = event.clientY;
    const originX = node.offsetLeft, originY = node.offsetTop;
    let pointerX = event.clientX;
    bar.setPointerCapture(event.pointerId);
    const move = (next: PointerEvent) => {
      pointerX = next.clientX;
      node.style.left = Math.max(0, Math.min(bounds.width - node.offsetWidth, originX + next.clientX - startX)) + "px";
      node.style.top = Math.max(0, Math.min(bounds.height - node.offsetHeight, originY + next.clientY - startY)) + "px";
    };
    const end = () => {
      bar.removeEventListener("pointermove", move);
      bar.removeEventListener("pointerup", end);
      bar.removeEventListener("pointercancel", end);
      if (pointerX <= bounds.left + 18) snapWindowToHalf(node, "left");
      else if (pointerX >= bounds.left + bounds.width - 18) snapWindowToHalf(node, "right");
    };
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerup", end);
    bar.addEventListener("pointercancel", end);
  });
  const handles = node.querySelectorAll<HTMLElement>("[data-resize-direction]");
  handles.forEach(handle => bindResize(handle, node, handle.dataset.resizeDirection ?? "se"));
  const legacy = node.querySelector<HTMLElement>(".resize");
  if (!handles.length && legacy) bindResize(legacy, node, "se");
  node.addEventListener("click", event => {
    const button = (event.target as HTMLElement).closest<HTMLElement>("[data-win]");
    if (!button) return;
    const action = button.dataset.win;
    if (action === "close") {
      node.classList.add("is-closing");
      window.setTimeout(actions.onClose, 190);
    } else if (action === "minimize") {
      node.classList.add("is-minimizing");
      window.setTimeout(() => { node.classList.remove("is-minimizing"); node.classList.add("minimized"); actions.onMinimize(); }, 150);
    } else if (action === "maximize") {
      if (node.dataset.snap) { node.dataset.snap = ""; node.classList.remove("snapped"); }
      node.classList.toggle("maximized"); actions.onMaximize();
    }
  });
}

export function animateWindowOpen(node: HTMLElement): void {
  node.classList.add("is-opening");
  requestAnimationFrame(() => requestAnimationFrame(() => node.classList.remove("is-opening")));
}
