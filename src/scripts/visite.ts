// Compte la page ouverte, une seule fois, au premier vrai geste du visiteur (souris, doigt, molette, clavier).
// Les robots ouvrent la page sans la toucher. Aucun cookie ; la page et la provenance viennent du serveur.
const { visitePage: page, visiteSource: source } = document.body.dataset;

// navigator.webdriver : navigateur piloté par un programme.
if (page && source && !navigator.webdriver) {
  const gestures = ["pointerdown", "pointermove", "touchstart", "wheel", "keydown"];
  const onGesture = (e: Event) => {
    if (!e.isTrusted) return;
    gestures.forEach((g) => removeEventListener(g, onGesture, true));
    void fetch("/api/visite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ page, source }),
      keepalive: true,
    }).catch(() => {});
  };
  gestures.forEach((g) => addEventListener(g, onGesture, { capture: true, passive: true }));
}
