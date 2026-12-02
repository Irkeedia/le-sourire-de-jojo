import type { APIRoute } from "astro";
import { contactSchema } from "@/lib/zod-contact";
import { jsonBodyTooLarge } from "@/lib/request-body";
import { isSmtpConfigured, sendContactNotification } from "@/lib/mail";
import { packLabel } from "@/lib/packs";
import {
  audienceLabel,
  creneauLabel,
  horizonLabel,
  relationLabel,
  zoneLabel,
} from "@/lib/contact-form-options";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (jsonBodyTooLarge(request)) {
    return new Response(JSON.stringify({ ok: false, error: "Message trop volumineux." }), {
      status: 413,
      headers: { "Content-Type": "application/json" },
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "Corps invalide." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) {
    const msg = parsed.error.flatten().fieldErrors;
    return new Response(JSON.stringify({ ok: false, errors: msg }), {
      status: 422,
      headers: { "Content-Type": "application/json" },
    });
  }

  const data = parsed.data;
  if (data.website && data.website.length > 0) {
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const {
    website: _h,
    emergency_protocol_acknowledged: _ack,
    medical_cert_date: medRaw,
    deglutition_risk_alert: alertPlain,
    ...rest
  } = data;

  const confirmedAt = new Date();
  const alertTrimmed = alertPlain?.trim() || undefined;
  // Rien n'est gardé en base : le message part seulement par e-mail à Céline.
  const notifyTo = import.meta.env.CONTACT_TO_EMAIL;
  // Jamais de « bien envoyé » si le message n'est arrivé nulle part.
  if (!notifyTo || !isSmtpConfigured()) {
    return new Response(
      JSON.stringify({ ok: false, error: "L’envoi en ligne n’est pas disponible. Appelez Céline au 06 66 30 96 22." }),
      { status: 503, headers: { "Content-Type": "application/json" } },
    );
  }
  try {
    await sendContactNotification({
      fromName: rest.name,
      fromEmail: rest.email || "",
      to: notifyTo,
      subject: `[Le Sourire de Jojo] ${rest.subject}`,
      text: [
        `Nom : ${rest.name}`,
        `E-mail : ${rest.email || "non renseigné"}`,
        rest.phone ? `Téléphone : ${rest.phone}` : null,
        "",
        `Capacité juridique (art. 1145 et s. C. civ.) : confirmée`,
        `Protocole d’urgence accepté : ${confirmedAt.toISOString()} (réception serveur)`,
        medRaw && medRaw.trim() !== ""
          ? `Certificat médical aptitudes loisirs (facultatif) : ${medRaw.trim()}`
          : null,
        alertTrimmed ? `Alertes déglutition / régime alimentaire : ${alertTrimmed}` : null,
        "",
        rest.audience ? `Public concerné : ${audienceLabel(rest.audience)}` : null,
        rest.relation ? `Vous contactez en tant que : ${relationLabel(rest.relation)}` : null,
        rest.zone ? `Zone géographique : ${zoneLabel(rest.zone)}` : null,
        rest.zone_detail ? `Précision lieu : ${rest.zone_detail}` : null,
        rest.creneau ? `Créneau souhaité : ${creneauLabel(rest.creneau)}` : null,
        rest.horizon ? `Délai / urgence : ${horizonLabel(rest.horizon)}` : null,
        rest.pack ? `Formule / pack : ${packLabel(rest.pack)}` : null,
        "",
        `— Message —`,
        rest.message,
      ]
        .filter(Boolean)
        .join("\n"),
    });
  } catch (e) {
    console.error("Mail:", e);
    return new Response(
      JSON.stringify({
        ok: false,
        error:
          "Impossible d’envoyer le message pour le moment. Réessayez plus tard ou appelez-nous.",
      }),
      { status: 502, headers: { "Content-Type": "application/json" } },
    );
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};
