// Carte de visite digitale : retournement, effet de relief, partage et QR code plein écran.
import "./visite";

document.documentElement.classList.remove("no-js");

const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const card = document.querySelector<HTMLButtonElement>("[data-card]");

if (card) {
  const setSide = (verso: boolean) => {
    card.classList.toggle("is-verso", verso);
    card.setAttribute("aria-pressed", String(verso));
  };
  let touched = false;
  card.addEventListener("click", () => {
    touched = true;
    setSide(!card.classList.contains("is-verso"));
  });
  // À l'ouverture : le logo d'abord, puis la carte se retourne sur les coordonnées.
  if (calm) setSide(true);
  else window.setTimeout(() => !touched && setSide(true), 1700);

  if (!calm && window.matchMedia("(hover: hover)").matches) {
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 12}deg`);
      card.style.setProperty("--rx", `${(0.5 - (e.clientY - r.top) / r.height) * 10}deg`);
    });
    card.addEventListener("pointerleave", () => {
      card.style.removeProperty("--rx");
      card.style.removeProperty("--ry");
    });
  }
}

const status = document.querySelector<HTMLElement>("[data-card-status]");
let statusTimer = 0;
const say = (text: string) => {
  if (!status) return;
  status.textContent = text;
  status.classList.add("is-in");
  window.clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => status.classList.remove("is-in"), 3200);
};

document.querySelector<HTMLButtonElement>("[data-card-share]")?.addEventListener("click", async (e) => {
  const { url = location.href, title = document.title, text = "" } = (e.currentTarget as HTMLElement).dataset;
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    say("Lien copié : il ne reste qu’à le coller.");
  } catch {
    say(url);
  }
});

const dialog = document.querySelector<HTMLDialogElement>("[data-card-qr]");
document.querySelector("[data-card-qr-open]")?.addEventListener("click", () => dialog?.showModal());
dialog?.addEventListener("click", (e) => {
  if (e.target === dialog || (e.target as Element).closest("[data-card-qr-close]")) dialog.close();
});
