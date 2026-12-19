import { z } from "zod";
import { PACK_IDS } from "@/lib/packs";
import {
  AUDIENCE_IDS,
  CRENEAU_IDS,
  HORIZON_IDS,
  RELATION_IDS,
  ZONE_IDS,
} from "@/lib/contact-form-options";

export const contactSchema = z
  .object({
    name: z.string().trim().min(2, "Le nom est requis.").max(120),
    email: z.string().trim().email("Adresse e-mail invalide.").max(254).optional().or(z.literal("")),
    phone: z
      .string()
      .trim()
      .max(40)
      .optional()
      .or(z.literal("")),
    subject: z.string().trim().min(2, "Le sujet est requis.").max(200),
    message: z.string().trim().min(3, "Dites-nous en quelques mots ce dont vous avez besoin.").max(8000),
    pack: z.union([z.literal(""), z.enum(PACK_IDS)]).optional(),
    website: z.string().optional(),
    /** « convalescence » (donnée de santé) n'est plus proposé : une page restée ouverte est ramenée au choix neutre. */
    audience: z.preprocess(
      (v) => (v === "convalescence" ? "aide_temporaire" : v),
      z.union([z.literal(""), z.enum(AUDIENCE_IDS)]).optional(),
    ),
    relation: z.union([z.literal(""), z.enum(RELATION_IDS)]).optional(),
    zone: z.union([z.literal(""), z.enum(ZONE_IDS)]).optional(),
    zone_detail: z.string().trim().max(160).optional().or(z.literal("")),
    creneau: z.union([z.literal(""), z.enum(CRENEAU_IDS)]).optional(),
    horizon: z.union([z.literal(""), z.enum(HORIZON_IDS)]).optional(),
    /** Article 1145 et s. C. civ. — capacité à contracter ou représentation légale. */
    legal_capacity_status: z.literal(true, {
      errorMap: () => ({
        message:
          "Vous devez confirmer disposer de votre pleine capacité juridique ou agir en qualité de représentant légal habilité.",
      }),
    }),
    /** Acceptation du protocole d’urgence (art. 223-6 C. pén. — secours en priorité). */
    emergency_protocol_acknowledged: z.literal(true, {
      errorMap: () => ({
        message: "Vous devez accepter le protocole d’urgence (appel des secours en priorité).",
      }),
    }),
    /**
     * Accord pour l'envoi des informations à Céline par e-mail (Gmail, Google), demandé à chaque formulaire
     * (avis de l'avocate du 04/12/2026). Aucune donnée de santé n'est demandée ici.
     */
    data_consent: z.literal(true, {
      errorMap: () => ({ message: "Cochez la case pour accepter l’envoi de ces informations à Céline." }),
    }),
  })
  .superRefine((data, ctx) => {
    if (!data.email?.trim() && !data.phone?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Indiquez un téléphone ou un e-mail pour qu’on puisse vous répondre.",
        path: ["phone"],
      });
    }
    if (data.phone?.trim() && data.phone.replace(/\D/g, "").length < 9) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Numéro de téléphone incomplet.", path: ["phone"] });
    }
  });

export type ContactInput = z.infer<typeof contactSchema>;
