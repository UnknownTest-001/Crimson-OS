export type LockScreenOptions = {
  container: HTMLElement;
  wallpaperUrl?: string;
  onUnlock?: () => void;
};

export function showLockScreen({ container, wallpaperUrl, onUnlock }: LockScreenOptions): () => void {
  container.querySelector("#lock-screen")?.remove();
  const overlay = document.createElement("section");
  overlay.id = "lock-screen";
  overlay.className = "lock-screen";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Crimson OS locked");
  if (wallpaperUrl) {
    overlay.style.backgroundImage = `linear-gradient(180deg,rgba(5,4,7,.25),rgba(5,4,7,.7)),url("${wallpaperUrl}")`;
  }

  overlay.innerHTML = `
    <div class="lock-topline"><span class="lock-brand-mark">C</span> CRIMSON OS <span>WEBOS 3.0</span></div>
    <div class="lock-center">
      <div class="lock-time" id="lock-time">--:--</div>
      <div class="lock-date" id="lock-date">---</div>
      <div class="lock-profile">
        <span class="lock-avatar" aria-hidden="true">C</span>
        <b>Welcome back</b>
        <small>Local profile</small>
      </div>
      <button class="unlock-button" type="button" data-unlock>Unlock workspace <span aria-hidden="true">→</span></button>
      <small class="lock-hint">Click anywhere or press Enter</small>
    </div>
    <div class="lock-bottom">Your workspace is safely locked</div>`;

  const time = overlay.querySelector<HTMLElement>("#lock-time")!;
  const date = overlay.querySelector<HTMLElement>("#lock-date")!;
  const updateClock = () => {
    const now = new Date();
    time.textContent = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
    date.textContent = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(now);
  };
  updateClock();
  const interval = window.setInterval(updateClock, 1000);
  let unlocking = false;
  const unlock = () => {
    if (unlocking) return;
    unlocking = true;
    overlay.classList.add("unlocking");
    window.clearInterval(interval);
    window.setTimeout(() => {
      overlay.remove();
      onUnlock?.();
    }, 460);
  };
  const keydown = (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      unlock();
    }
  };
  overlay.addEventListener("click", unlock);
  overlay.addEventListener("keydown", keydown);
  document.addEventListener("keydown", keydown);
  container.append(overlay);
  overlay.querySelector<HTMLButtonElement>("[data-unlock]")?.focus();

  return () => {
    window.clearInterval(interval);
    document.removeEventListener("keydown", keydown);
    overlay.remove();
  };
}
