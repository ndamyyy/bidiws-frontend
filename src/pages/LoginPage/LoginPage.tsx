// ============================================================
// BIDIWS — LoginPage
// Fichier : src/pages/LoginPage/LoginPage.tsx
// ============================================================

import { useRef, useState } from "react";
import { useNavigate }     from "react-router-dom";
import axios                from "axios";
import { useAuth }         from "../../hooks/useAuth";
import { Input }          from "../../components/ui/Input/Input";
import type { ApiError } from "../../types";
import "./LoginPage.css";

// ─────────────────────────────────────────
// ICÔNES
// ─────────────────────────────────────────

const IconTruck = ({ color }: { color: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="1" y="3" width="15" height="13"/>
    <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
    <circle cx="5.5" cy="18.5" r="2.5"/>
    <circle cx="18.5" cy="18.5" r="2.5"/>
  </svg>
);

const IconBolt = ({ color }: { color: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
  </svg>
);

const IconMapPin = ({ color }: { color: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
    <circle cx="12" cy="10" r="3"/>
  </svg>
);

const IconBarChart = ({ color }: { color: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="20" x2="12" y2="10"/>
    <line x1="18" y1="20" x2="18" y2="4"/>
    <line x1="6" y1="20" x2="6" y2="16"/>
  </svg>
);

const IconEye = ({ color }: { color: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
    <circle cx="12" cy="12" r="3"/>
  </svg>
);

const IconEyeOff = ({ color }: { color: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
    <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/>
    <line x1="1" y1="1" x2="23" y2="23"/>
  </svg>
);

// ─────────────────────────────────────────
// COMPOSANT
// ─────────────────────────────────────────

export default function LoginPage() {
  const { login, isLoading, sessionExpiree } = useAuth();
  const navigate = useNavigate();

  const [email,           setEmail]           = useState<string>("");
  const [motDePasse,      setMotDePasse]      = useState<string>("");
  const [error,           setError]           = useState<string>("");
  const [showMotDePasse,  setShowMotDePasse]  = useState<boolean>(false);

  const emailInputRef = useRef<HTMLInputElement>(null);

  // ── Soumission ──
  const handleSubmit = async (): Promise<void> => {
    setError("");

    if (!email.trim()) {
      setError("Veuillez saisir votre adresse email.");
      return;
    }
    if (!motDePasse.trim()) {
      setError("Veuillez saisir votre mot de passe.");
      return;
    }

    try {
      await login({ email: email.trim(), motDePasse });
    } catch (err) {
      // Le backend distingue plusieurs cas (401 mauvais identifiants,
      // 423 compte verrouillé, etc.) avec un message précis à chaque
      // fois — on l'affiche tel quel plutôt qu'un message générique
      // qui ferait croire à un mauvais mot de passe dans tous les cas.
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      setError(backendMessage ?? "Email ou mot de passe incorrect. Vérifiez vos identifiants.");
    }
  };

  return (
    <div className="login">

      {/* ── Orbes décoratifs ── */}
      <div className="login__orb login__orb--1" />
      <div className="login__orb login__orb--2" />

      {/* ══════════════════════════════
          PANNEAU GAUCHE — Branding
      ══════════════════════════════ */}
      <div className="login__left">

        {/* Logo */}
        <div className="login__brand">
          <div className="login__brand-logo">
            <div className="login__brand-icon">
              <IconTruck color="#4caf50" />
            </div>
            <span className="login__brand-name">
              BIDI<span>WS</span>
            </span>
          </div>
          <div className="login__brand-tagline">
            L'Étoile du Suivi Urbain
          </div>
        </div>

        {/* Headline */}
        <h1 className="login__headline">
          La collecte des déchets,<br />
          <span>enfin visible</span><br />
          en temps réel.
        </h1>

        <p className="login__description">
          BIDIWS connecte gardiens, chauffeurs, syndics et mairies
          pour éliminer l'incertitude sur le passage du camion
          et réduire le temps des bacs sur la voie publique.
        </p>

        {/* Features */}
        <div className="login__features">
          {[
            { icon: <IconBolt color="#39FF8C" />, text: <><strong>Notification instantanée</strong> dès que le camion est passé</> },
            { icon: <IconMapPin color="#39FF8C" />, text: <><strong>Suivi GPS temps réel</strong> du camion sur votre secteur</> },
            { icon: <IconBarChart color="#39FF8C" />, text: <><strong>Dashboard complet</strong> pour les gestionnaires et mairies</> },
          ].map((f, i) => (
            <div key={i} className="login__feature">
              <div className="login__feature-icon">
                {f.icon}
              </div>
              <span className="login__feature-text">{f.text}</span>
            </div>
          ))}
        </div>

      </div>

      {/* ══════════════════════════════
          PANNEAU DROIT — Formulaire
      ══════════════════════════════ */}
      <div className="login__right">
        <div className="login__card">

          <h2 className="login__card-title">Connexion</h2>
          <p className="login__card-subtitle">
            Accédez à l'espace associé à votre compte
          </p>

          {/* ── Champs ── */}
          <div className="login__fields">
            <Input
              ref={emailInputRef}
              label="Email"
              type="email"
              placeholder="votre@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
            />
            <Input
              label="Mot de passe"
              type={showMotDePasse ? "text" : "password"}
              placeholder="••••••••"
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              trailingIcon={
                <button
                  type="button"
                  className="ui-field__trailing-btn"
                  onClick={() => setShowMotDePasse((v) => !v)}
                  title={showMotDePasse ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  aria-label={showMotDePasse ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                >
                  {showMotDePasse ? <IconEyeOff color="#6b84a3" /> : <IconEye color="#6b84a3" />}
                </button>
              }
            />
          </div>

          {/* ── Session expirée (remplacée par l'erreur de saisie) ── */}
          {sessionExpiree && !error && (
            <div className="login__info" role="status">
              Votre session a expiré. Reconnectez-vous pour continuer.
            </div>
          )}

          {/* ── Erreur ── */}
          {error && <div className="login__error" role="alert">{error}</div>}

          {/* ── Submit ── */}
          <button
            className="login__submit"
            onClick={handleSubmit}
            disabled={isLoading}
          >
            {isLoading
              ? <span className="login__spinner" />
              : <>Accéder à mon espace</>
            }
          </button>

          {/* ── Lien inscription ── */}
          <button
            type="button"
            className="login__admin-link"
            onClick={() => navigate("/register")}
          >
            Pas encore de compte ? Créer un compte
          </button>

          {/* ── Lien admin ── */}
          <button
            type="button"
            className="login__admin-link"
            onClick={() => navigate("/admin/login")}
          >
            Connexion administrateur
          </button>

          {/* ── Footer ── */}
          <div className="login__footer">
            BIDIWS v1.0 — Plateforme intelligente de suivi des collectes
          </div>

        </div>
      </div>

    </div>
  );
}
