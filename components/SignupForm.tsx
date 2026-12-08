import { submitApplication } from "@/app/devenir-ambassadeur/actions";
import { SOCIALS } from "@/lib/socials";
import PhotoInput from "@/components/PhotoInput";

/** Demande de collaboration : se présenter et donner envie à la marque. */
export default function SignupForm(props: { token?: string; parrain?: string; name?: string; instagram?: string }) {
  const [first, ...rest] = (props.name ?? "").split(" ");
  return (
    <form action={submitApplication} className="stack">
      <input type="hidden" name="token" value={props.token ?? ""} />
      <input type="hidden" name="parrain" value={props.parrain ?? ""} />

      <h2>Qui es-tu ?</h2>
      <div className="grid2">
        <label className="field">Prénom<input name="first_name" required defaultValue={first || undefined} autoComplete="given-name" /></label>
        <label className="field">Nom<input name="last_name" required defaultValue={rest.join(" ") || undefined} autoComplete="family-name" /></label>
      </div>
      <PhotoInput label="Une photo de toi (facultatif, mais ça aide !)" />
      <label className="field">Date de naissance<input name="birth_date" type="date" required autoComplete="bday" /></label>
      <label className="field">
        E-mail
        <input name="email" type="email" required autoComplete="email" />
        <span className="tiny muted">Pour te répondre et, si on travaille ensemble, te connecter à l'app.</span>
      </label>
      <label className="field">Téléphone (facultatif)<input name="phone" type="tel" autoComplete="tel" /></label>

      <h2 style={{ marginTop: 10 }}>Tes réseaux</h2>
      <p className="muted small">Remplis seulement ceux que tu veux partager (au moins un).</p>
      {SOCIALS.map((s) => (
        <label key={s.key} className="field">
          {s.label}
          <input name={`social_${s.key}`} placeholder={s.placeholder} defaultValue={s.key === "instagram" ? props.instagram : undefined} />
        </label>
      ))}

      <h2 style={{ marginTop: 10 }}>Donne-nous envie de travailler avec toi</h2>
      <label className="field">
        Présente-toi
        <textarea name="presentation" required rows={5} placeholder="Ton sport, ta salle, ton univers, pourquoi 8BRNS…" />
      </label>
      <label className="field">
        Palmarès sportif (facultatif)
        <textarea name="palmares" rows={4} placeholder="Compétitions CrossFit, HYROX, ATHX, classements, records…" />
      </label>
      <label className="field">
        Proposition de projet (facultatif)
        <textarea name="project" rows={4} placeholder="Une idée de contenu, un événement à représenter, une collab…" />
      </label>

      <label className="row small"><input type="checkbox" name="consent" required /> J'accepte que 8BRNS utilise ces informations pour étudier ma candidature.</label>
      <button className="btn block">Envoyer ma candidature</button>
    </form>
  );
}
