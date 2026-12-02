// Bandeau des cookies : affiché seulement si aucun choix n'est enregistré, réouvrable depuis le pied de page.
import { COOKIE_CHOICE, parseChoice, type CookieChoice } from "@/lib/cookie-choice";

const banner = document.querySelector<HTMLElement>("[data-cookies-banner]");
const dialog = document.querySelector<HTMLDialogElement>("[data-cookies-dialog]");
const root = document.documentElement;

const currentChoice = (): CookieChoice | null => {
  const raw = document.cookie.split("; ").find((c) => c.startsWith(`${COOKIE_CHOICE}=`));
  return parseChoice(raw && decodeURIComponent(raw.slice(COOKIE_CHOICE.length + 1)));
};

const showBanner = () => {
  if (!banner || currentChoice()) return;
  banner.hidden = false;
  root.classList.add("cookies-open");
  requestAnimationFrame(() => requestAnimationFrame(() => banner.classList.add("is-in")));
};
const hideBanner = () => {
  if (!banner) return;
  banner.classList.remove("is-in");
  root.classList.remove("cookies-open");
  window.setTimeout(() => {
    if (!banner.classList.contains("is-in")) banner.hidden = true;
  }, 400);
};

const setStatus = (text: string) => document.querySelectorAll("[data-cookies-status]").forEach((el) => (el.textContent = text));
const refreshState = () => {
  const choice = currentChoice();
  document.querySelectorAll("[data-cookies-state]").forEach((el) => {
    el.textContent = choice === "oui" ? "Vous avez accepté" : choice === "non" ? "Vous avez refusé" : "À vous de choisir";
  });
};

const buttons = document.querySelectorAll<HTMLButtonElement>("[data-cookies-choice]");
buttons.forEach((button) =>
  button.addEventListener("click", async () => {
    setStatus("");
    buttons.forEach((b) => (b.disabled = true));
    let ok = false;
    try {
      const res = await fetch("/api/cookies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ choix: button.dataset.cookiesChoice }),
      });
      ok = res.ok;
    } catch {
      /* hors ligne : message ci-dessous */
    }
    buttons.forEach((b) => (b.disabled = false));
    if (!ok) {
      setStatus("Votre choix n’a pas pu être enregistré. Réessayez dans un instant.");
      return;
    }
    refreshState();
    hideBanner();
    if (dialog?.open) dialog.close();
  }),
);

document.querySelectorAll<HTMLElement>("[data-cookies-open]").forEach((el) =>
  el.addEventListener("click", (e) => {
    if (!dialog?.showModal) return; // navigateur ancien : le lien mène aux mentions légales
    e.preventDefault();
    setStatus("");
    refreshState();
    dialog.showModal();
  }),
);
dialog?.querySelector("[data-cookies-close]")?.addEventListener("click", () => dialog.close());
dialog?.addEventListener("click", (e) => {
  if (e.target === dialog) dialog.close();
});
dialog?.querySelector("a")?.addEventListener("click", () => dialog.close());

window.setTimeout(showBanner, 900);
// Retour arrière du navigateur : la page gardée en mémoire relit le choix.
window.addEventListener("pageshow", (e) => {
  if (e.persisted && currentChoice()) hideBanner();
});
