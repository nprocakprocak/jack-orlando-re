// Page chrome: ZIP drop zone, tool toggles, and the dialogs.
//
// The file input stays #zip so zip.ts can keep listening for change.
// This module only opens that input and forwards a dropped archive.
// Keyboard shortcuts live in index.html as #keys and stay visible in their dialog.

export function bindPlayUi(): void {
  bindDropZone();
  bindToolToggles();
  bindModal("how-to-play-btn", "how-to-play-modal");
  bindModal("shortcuts-btn", "shortcuts-modal");
  // JO_GAME_DIR only exists for the local dev server, not a hosted build.
  if (!import.meta.env.PROD) {
    const howDev = document.getElementById("how-to-play-dev");
    if (howDev) howDev.hidden = false;
  }
}

function bindToolToggles(): void {
  const buttons = [...document.querySelectorAll(".tool-toggle")].filter(
    (el): el is HTMLButtonElement => el instanceof HTMLButtonElement,
  );
  for (const button of buttons) {
    button.addEventListener("click", () => {
      const wasPressed = button.getAttribute("aria-pressed") === "true";
      for (const other of buttons) {
        other.setAttribute("aria-pressed", "false");
      }
      if (!wasPressed) button.setAttribute("aria-pressed", "true");
    });
  }
}

function bindDropZone(): void {
  const zone = document.getElementById("drop-zone");
  const input = document.getElementById("zip");
  if (!(zone instanceof HTMLElement) || !(input instanceof HTMLInputElement)) return;

  const openPicker = (): void => {
    input.click();
  };

  zone.addEventListener("click", () => {
    openPicker();
  });
  zone.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    openPicker();
  });

  for (const type of ["dragenter", "dragover"] as const) {
    zone.addEventListener(type, (event) => {
      event.preventDefault();
      zone.classList.add("dragover");
    });
  }

  for (const type of ["dragleave", "drop"] as const) {
    zone.addEventListener(type, (event) => {
      event.preventDefault();
      zone.classList.remove("dragover");
    });
  }

  zone.addEventListener("drop", (event) => {
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    assignZipFile(input, file);
  });
}

function assignZipFile(input: HTMLInputElement, file: File): void {
  if (!file.name.toLowerCase().endsWith(".zip")) return;
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function bindModal(openBtnId: string, backdropId: string): void {
  const backdrop = document.getElementById(backdropId);
  const openBtn = document.getElementById(openBtnId);
  if (!(backdrop instanceof HTMLElement) || !(openBtn instanceof HTMLElement)) return;

  const open = (): void => {
    backdrop.classList.add("open");
    backdrop.setAttribute("aria-hidden", "false");
  };

  const close = (): void => {
    backdrop.classList.remove("open");
    backdrop.setAttribute("aria-hidden", "true");
  };

  openBtn.addEventListener("click", open);
  backdrop.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", close);
  });
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && backdrop.classList.contains("open")) close();
  });
}
