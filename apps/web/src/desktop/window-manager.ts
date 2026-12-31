export type WindowActions = {
  onFocus: () => void;
  onClose: () => void;
  onMinimize: () => void;
  onMaximize: () => void;
};

export function snapWindowToHalf(node: HTMLElement, side: "left" | "right"): void {
  node.classList.remove("minimized");
  node.classList.add("snapped", "focused");
  node.dataset.snap = side;
  node.style.left = side === "left" ? "8px" : "calc(50% + 2px)";
  node.style.top = "8px";
  node.style.width = "calc(50% - 14px)";
  node.style.height = "calc(100% - 16px)";
}

export function bindWindowInteractions(node: HTMLElement, actions: WindowActions): void {
  node.addEventListener("pointerdown", actions.onFocus);

  const bar = node.querySelector<HTMLElement>("[data-drag]");
  bar?.addEventListener("pointerdown", (event) => {
    if ((event.target as HTMLElement).closest("button")) return;
    event.preventDefault();
    actions.onFocus();

    if (node.dataset.snap) {
      node.dataset.snap = "";
      node.classList.remove("snapped");
      node.style.width = "560px";
      node.style.height = "430px";
      node.style.left = Math.max(8, event.clientX - 150) + "px";
      node.style.top = Math.max(68, event.clientY - 18) + "px";
    }

    const startX = event.clientX;
    const startY = event.clientY;
    const originX = node.offsetLeft;
    const originY = node.offsetTop;
    let pointerX = event.clientX;
    bar.setPointerCapture(event.pointerId);

    const move = (next: PointerEvent) => {
      pointerX = next.clientX;
      node.style.left = Math.max(0, Math.min(innerWidth - node.offsetWidth, originX + next.clientX - startX)) + "px";
      node.style.top = Math.max(55, Math.min(innerHeight - 80, originY + next.clientY - startY)) + "px";
    };
    const end = () => {
      bar.removeEventListener("pointermove", move);
      bar.removeEventListener("pointerup", end);
      bar.removeEventListener("pointercancel", end);
      if (pointerX <= 18) snapWindowToHalf(node, "left");
      else if (pointerX >= innerWidth - 18) snapWindowToHalf(node, "right");
    };
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerup", end);
    bar.addEventListener("pointercancel", end);
  });

  const resize = node.querySelector<HTMLElement>(".resize");
  resize?.addEventListener("pointerdown", (event) => {
    event.stopPropagation();
    event.preventDefault();
    if (node.dataset.snap) {
      node.dataset.snap = "";
      node.classList.remove("snapped");
    }
    const startX = event.clientX;
    const startY = event.clientY;
    const width = node.offsetWidth;
    const height = node.offsetHeight;
    resize.setPointerCapture(event.pointerId);
    const move = (next: PointerEvent) => {
      node.style.width = Math.max(340, Math.min(innerWidth - node.offsetLeft, width + next.clientX - startX)) + "px";
      node.style.height = Math.max(260, Math.min(innerHeight - node.offsetTop - 70, height + next.clientY - startY)) + "px";
    };
    const end = () => {
      resize.removeEventListener("pointermove", move);
      resize.removeEventListener("pointerup", end);
      resize.removeEventListener("pointercancel", end);
    };
    resize.addEventListener("pointermove", move);
    resize.addEventListener("pointerup", end);
    resize.addEventListener("pointercancel", end);
  });

  node.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>("[data-win]");
    if (!button) return;
    const action = button.dataset.win;
    if (action === "close") {
      node.classList.add("is-closing");
      window.setTimeout(actions.onClose, 190);
    } else if (action === "minimize") {
      node.classList.add("minimized");
      actions.onMinimize();
    } else if (action === "maximize") {
      if (node.dataset.snap) {
        node.dataset.snap = "";
        node.classList.remove("snapped");
      }
      node.classList.toggle("maximized");
      actions.onMaximize();
    }
  });
}

export function animateWindowOpen(node: HTMLElement): void {
  node.classList.add("is-opening");
  requestAnimationFrame(() => requestAnimationFrame(() => node.classList.remove("is-opening")));
}
