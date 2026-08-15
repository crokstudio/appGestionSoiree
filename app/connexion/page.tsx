"use client";

import { ArrowLeft, CheckCircle2, Mail, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { authClient } from "../../lib/auth-client";

export default function ConnectionPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const token = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("join");
  const callbackURL = token ? `/?join=${encodeURIComponent(token)}` : "/";

  async function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const result = await authClient.signIn.magicLink({ email, callbackURL, newUserCallbackURL: callbackURL });
    setLoading(false);
    if (result.error) {
      setError(result.error.message || "Impossible d’envoyer le lien pour le moment.");
      return;
    }
    setSent(true);
  }

  async function connectGoogle() {
    setLoading(true);
    setError("");
    const result = await authClient.signIn.social({ provider: "google", callbackURL });
    if (result?.error) {
      setError(result.error.message || "Connexion Google indisponible.");
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-visual">
        <Link href="/" className="auth-back"><ArrowLeft size={18} /> Retour</Link>
        <div className="auth-brand"><span className="brand-mark">b</span><strong>Bande</strong></div>
        <div><span className="live-pill"><i /> TOUTE LA BANDE</span><h1>Moins de messages.<br />Plus de soirées.</h1><p>L’organisation, le chat et les comptes au même endroit — puis tout disparaît quand c’est fini.</p></div>
      </section>
      <section className="auth-form-wrap">
        <div className="auth-form-card">
          {sent ? <div className="auth-success"><span><CheckCircle2 size={28} /></span><h2>Regarde tes e-mails</h2><p>Un lien de connexion vient d’être envoyé à <strong>{email}</strong>. Il est valable 10 minutes.</p><button className="button button-soft full-button" onClick={() => setSent(false)}>Utiliser une autre adresse</button></div> : <>
            <p className="mini-eyebrow purple">BIENVENUE</p><h2>Connecte-toi à Bande</h2><p className="auth-intro">Un compte suffit pour rejoindre toutes tes soirées.</p>
            <button className="google-button" onClick={connectGoogle} disabled={loading}><span>G</span> Continuer avec Google</button>
            <div className="auth-divider"><span>ou par e-mail</span></div>
            <form onSubmit={sendLink}><label className="field"><span>Adresse e-mail</span><div className="input-with-icon"><Mail size={18} /><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="toi@exemple.com" required autoComplete="email" /></div></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="button button-purple full-button" type="submit" disabled={loading}>{loading ? "Un instant…" : "Recevoir un lien magique"}</button></form>
            <p className="auth-legal"><ShieldCheck size={14} /> Pas de mot de passe à retenir. Le lien est unique et expire rapidement.</p>
          </>}
        </div>
      </section>
    </main>
  );
}
