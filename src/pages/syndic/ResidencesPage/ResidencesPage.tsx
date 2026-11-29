// ============================================================
// BIDIWS — ResidencesPage (Syndic)
// Fichier : src/pages/syndic/ResidencesPage/ResidencesPage.tsx
// ============================================================

import { useState, type FormEvent }         from "react";
import { useQueries, useQueryClient }       from "@tanstack/react-query";
import axios                                from "axios";
import { useResidences }                    from "../../../hooks/useResidences";
import { useVilles }                        from "../../../hooks/useVilles";
import { useZones }                         from "../../../hooks/useZones";
import { useCalendrierCollecte, useTypesCollecte } from "../../../hooks/useCalendrierCollecte";
import { useConteneursByResidence }         from "../../../hooks/useConteneurs";
import { getGardiensByResidence, createResidence, type ResidenceGardien } from "../../../api/residences.api";
import { getArretsByResidence }             from "../../../api/arrets.api";
import { createCalendrier, desactiverCalendrier } from "../../../api/calendrier-collecte.api";
import { createConteneur, desactiverConteneur } from "../../../api/conteneurs.api";
import { LoadingSpinner }                   from "../../../components/ui/LoadingSpinner/LoadingSpinner";
import { StaggerContainer, StaggerItem }    from "../../../components/ui/StaggerContainer/StaggerContainer";
import { Modal }                            from "../../../components/ui/Modal/Modal";
import { Input }                            from "../../../components/ui/Input/Input";
import { Select }                           from "../../../components/ui/Select/Select";
import { useToast }                         from "../../../hooks/useToast";
import { extractErrorMessage }              from "../../../utils/extractErrorMessage";
import type { Residence, Arret, ApiError }  from "../../../types";
import { useConfirm } from "../../../hooks/useConfirm";
import { StatutBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import "./ResidencesPage.css";
import { formatHeure } from "../../../utils/dates";
import { EtatErreur } from "../../../components/ui/EtatErreur/EtatErreur";
import { reessayer } from "../../../utils/reessayer";

// ─────────────────────────────────────────
// JOURS DE LA SEMAINE (1=lundi...7=dimanche, ISO-8601 — voir la note
// sur CalendrierRequest dans calendrier-collecte.api.ts : convention
// jamais confirmée en conditions réelles à ce jour)
// ─────────────────────────────────────────

const JOURS_SEMAINE: { value: number; label: string }[] = [
  { value: 1, label: "Lundi" },
  { value: 2, label: "Mardi" },
  { value: 3, label: "Mercredi" },
  { value: 4, label: "Jeudi" },
  { value: 5, label: "Vendredi" },
  { value: 6, label: "Samedi" },
  { value: 7, label: "Dimanche" },
];

const JOUR_LABEL: Record<number, string> = Object.fromEntries(
  JOURS_SEMAINE.map(j => [j.value, j.label])
);

// ─────────────────────────────────────────
// ICÔNES
// ─────────────────────────────────────────

const IconHome = ({ color }: { color: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
    <polyline points="9 22 9 12 15 12 15 22"/>
  </svg>
);

const IconCheck = ({ color }: { color: string }) => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12"/>
  </svg>
);

const IconChevron = ({ color }: { color: string }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="6 9 12 15 18 9"/>
  </svg>
);

// ─────────────────────────────────────────
// SECTION DÉPLIABLE — CALENDRIER DE COLLECTE
// ─────────────────────────────────────────

const CalendrierSection = ({ residenceId }: { residenceId: number }) => {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [expanded, setExpanded] = useState<boolean>(false);

  // Chargé uniquement une fois la section dépliée — residenceId
  // devient undefined tant que expanded est false, ce qui désactive
  // la query (même mécanisme "enabled" que le hook utilise déjà).
  const requeteCalendrier = useCalendrierCollecte(expanded ? residenceId : undefined);
  const { data: calendrier, isLoading: isLoadingCalendrier } = requeteCalendrier;
  const requeteTypes = useTypesCollecte();
  const { data: typesCollecte, isLoading: isLoadingTypes } = requeteTypes;

  const [typeCollecteId, setTypeCollecteId] = useState<string>("");
  const [jourSemaine,    setJourSemaine]    = useState<string>("");
  const [heureEstimee,   setHeureEstimee]   = useState<string>("");
  const [error,          setError]          = useState<string>("");
  const [isSubmitting,   setIsSubmitting]   = useState<boolean>(false);
  const [pendingIds,     setPendingIds]     = useState<Set<number>>(new Set());

  const invalidate = () => queryClient.invalidateQueries({
    queryKey: ["calendriers-collecte", "residence", residenceId],
  });

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setError("");

    if (!typeCollecteId || !jourSemaine) {
      setError("Veuillez choisir un type de collecte et un jour.");
      return;
    }

    setIsSubmitting(true);
    try {
      await createCalendrier({
        residenceId,
        typeCollecteId: Number(typeCollecteId),
        jourSemaine: Number(jourSemaine),
        heureEstimee: heureEstimee || undefined,
      });
      toast.success("Passage ajouté au calendrier.");
      await invalidate();
      setTypeCollecteId("");
      setJourSemaine("");
      setHeureEstimee("");
    } catch (err) {
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      setError(backendMessage ?? "Erreur lors de l'ajout au calendrier.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmer = useConfirm();

  const handleDesactiver = async (id: number): Promise<void> => {
    const passage = calendrier?.find(c => c.id === id);
    const accord = await confirmer({
      titre: "Désactiver ce passage ?",
      message: `${passage?.typeCollecteLibelle}, ${JOUR_LABEL[passage?.jourSemaine ?? 0]} : il disparaîtra du calendrier. Pour le rétablir, il faudra l'ajouter de nouveau.`,
      libelleAction: "Désactiver",
    });
    if (!accord) return;
    setPendingIds(prev => new Set(prev).add(id));
    try {
      await desactiverCalendrier(id);
      toast.success("Passage désactivé.");
      await invalidate();
    } catch (err) {
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      console.error("BIDIWS — Erreur désactivation calendrier", backendMessage ?? err);
      toast.error(extractErrorMessage(err, "La désactivation du passage a échoué, réessayez."));
    } finally {
      setPendingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const entreesActives = (calendrier ?? []).filter(c => c.actif);

  return (
    <div className="residence-calendar" onClick={(e) => e.stopPropagation()}>
      <button
        className="residence-calendar__toggle"
        onClick={() => setExpanded(o => !o)}
        aria-expanded={expanded}
      >
        Calendrier de collecte
        <span className={`residence-calendar__chevron ${expanded ? "residence-calendar__chevron--open" : ""}`}>
          <IconChevron color="var(--text-secondary)" />
        </span>
      </button>

      {expanded && (
        <div className="residence-calendar__body">
          {isLoadingCalendrier && (
            <div className="residence-calendar__empty">Chargement…</div>
          )}
          {requeteCalendrier.isLoadingError && (
            <EtatErreur message="Impossible de charger le calendrier." onReessayer={() => reessayer(requeteCalendrier)} />
          )}
          {calendrier && entreesActives.length === 0 && (
            <div className="residence-calendar__empty">Aucun passage programmé.</div>
          )}
          {entreesActives.map(c => (
            <div key={c.id} className="residence-calendar__entry">
              <span className="residence-calendar__entry-jour">
                {JOUR_LABEL[c.jourSemaine] ?? `Jour ${c.jourSemaine}`}
              </span>
              <span className="residence-calendar__entry-type">{c.typeCollecteLibelle}</span>
              {c.heureEstimee && (
                <span className="residence-calendar__entry-heure">{formatHeure(c.heureEstimee)}</span>
              )}
              <button
                className="residence-calendar__entry-remove"
                onClick={() => handleDesactiver(c.id)}
                disabled={pendingIds.has(c.id)}
                title="Désactiver ce passage"
                aria-label={`Désactiver le passage ${c.typeCollecteLibelle}`}
              >
                {pendingIds.has(c.id) ? "…" : "Désactiver"}
              </button>
            </div>
          ))}

          <form className="residence-calendar__form" onSubmit={handleSubmit}>
            {error && <div className="residence-calendar__error">{error}</div>}
            {requeteTypes.isLoadingError && (
              <EtatErreur message="Impossible de charger les types de collecte." onReessayer={() => reessayer(requeteTypes)} />
            )}

            <Select
              aria-label="Type de collecte"
              placeholder="Type de collecte..."
              options={(typesCollecte ?? []).map(t => ({ value: String(t.id), label: t.libelle }))}
              value={typeCollecteId}
              onChange={(e) => setTypeCollecteId(e.target.value)}
              disabled={isLoadingTypes}
            />

            <Select
              aria-label="Jour de collecte"
              placeholder="Jour..."
              options={JOURS_SEMAINE.map(j => ({ value: String(j.value), label: j.label }))}
              value={jourSemaine}
              onChange={(e) => setJourSemaine(e.target.value)}
            />

            <Input
              type="time"
              aria-label="Heure estimée (optionnel)"
              value={heureEstimee}
              onChange={(e) => setHeureEstimee(e.target.value)}
            />

            <button className="residence-calendar__submit" type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Ajout..." : "Ajouter"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

// ─────────────────────────────────────────
// SECTION DÉPLIABLE — CONTENEURS
// ─────────────────────────────────────────

const ConteneursSection = ({ residenceId }: { residenceId: number }) => {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [expanded, setExpanded] = useState<boolean>(false);

  const requeteConteneurs = useConteneursByResidence(expanded ? residenceId : undefined);
  const { data: conteneurs, isLoading: isLoadingConteneurs } = requeteConteneurs;

  const [code,          setCode]          = useState<string>("");
  const [rfidTag,       setRfidTag]       = useState<string>("");
  const [error,         setError]         = useState<string>("");
  const [isSubmitting,  setIsSubmitting]  = useState<boolean>(false);
  const [pendingIds,    setPendingIds]    = useState<Set<number>>(new Set());

  const invalidate = () => queryClient.invalidateQueries({
    queryKey: ["conteneurs", "residence", residenceId],
  });

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setError("");

    if (!code.trim()) {
      setError("Veuillez saisir un code.");
      return;
    }

    setIsSubmitting(true);
    try {
      await createConteneur({
        code: code.trim(),
        residenceId,
        rfidTag: rfidTag.trim() || undefined,
      });
      toast.success("Conteneur ajouté.");
      await invalidate();
      setCode("");
      setRfidTag("");
    } catch (err) {
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      setError(backendMessage ?? "Erreur lors de l'ajout du conteneur.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmer = useConfirm();

  const handleDesactiver = async (id: number): Promise<void> => {
    const code = conteneurs?.find(c => c.id === id)?.code;
    const accord = await confirmer({
      titre: `Désactiver le conteneur ${code} ?`,
      message: "L'application ne permet pas de le réactiver, et son code restera réservé dans cette résidence.",
      libelleAction: "Désactiver",
    });
    if (!accord) return;
    setPendingIds(prev => new Set(prev).add(id));
    try {
      await desactiverConteneur(id);
      toast.success("Conteneur désactivé.");
      await invalidate();
    } catch (err) {
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      console.error("BIDIWS — Erreur désactivation conteneur", backendMessage ?? err);
      toast.error(extractErrorMessage(err, "La désactivation du conteneur a échoué, réessayez."));
    } finally {
      setPendingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const conteneursActifs = (conteneurs ?? []).filter(c => c.actif);

  return (
    <div className="residence-conteneurs" onClick={(e) => e.stopPropagation()}>
      <button
        className="residence-conteneurs__toggle"
        onClick={() => setExpanded(o => !o)}
        aria-expanded={expanded}
      >
        Conteneurs
        <span className={`residence-conteneurs__chevron ${expanded ? "residence-conteneurs__chevron--open" : ""}`}>
          <IconChevron color="var(--text-secondary)" />
        </span>
      </button>

      {expanded && (
        <div className="residence-conteneurs__body">
          {isLoadingConteneurs && (
            <div className="residence-conteneurs__empty">Chargement…</div>
          )}
          {requeteConteneurs.isLoadingError && (
            <EtatErreur message="Impossible de charger les conteneurs." onReessayer={() => reessayer(requeteConteneurs)} />
          )}
          {conteneurs && conteneursActifs.length === 0 && (
            <div className="residence-conteneurs__empty">Aucun conteneur enregistré.</div>
          )}
          {conteneursActifs.map(c => (
            <div key={c.id} className="residence-conteneurs__entry">
              <span className="residence-conteneurs__entry-code">{c.code}</span>
              {c.rfidTag && (
                <span className="residence-conteneurs__entry-rfid">{c.rfidTag}</span>
              )}
              <button
                className="residence-conteneurs__entry-remove"
                onClick={() => handleDesactiver(c.id)}
                disabled={pendingIds.has(c.id)}
                title="Désactiver ce conteneur"
                aria-label={`Désactiver le conteneur ${c.code}`}
              >
                {pendingIds.has(c.id) ? "…" : "Désactiver"}
              </button>
            </div>
          ))}

          <form className="residence-conteneurs__form" onSubmit={handleSubmit}>
            {error && <div className="residence-conteneurs__error">{error}</div>}

            <Input
              type="text"
              aria-label="Code du conteneur"
              placeholder="Code du conteneur"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />

            <Input
              type="text"
              aria-label="Tag RFID (optionnel)"
              placeholder="Tag RFID (optionnel)"
              value={rfidTag}
              onChange={(e) => setRfidTag(e.target.value)}
            />

            <button className="residence-conteneurs__submit" type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Ajout..." : "Ajouter"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

// ─────────────────────────────────────────
// CARTE RÉSIDENCE
// ─────────────────────────────────────────

const ResidenceCard = ({
  residence,
  gardien,
  arret,
}: {
  residence: Residence;
  gardien  : ResidenceGardien | undefined;
  arret    : Arret | undefined;
}) => {
  const initiales = gardien?.gardienPrenom && gardien?.gardienNom
    ? `${gardien.gardienPrenom[0]}${gardien.gardienNom[0]}`.toUpperCase()
    : "?";

  return (
    <div className="residence-card">
      <div className="residence-card__top">
        <div className="residence-card__icon">
          <IconHome color="#1b3a6b" />
        </div>
        <div className="residence-card__badges">
          {residence.zoneNom && (
            <span className="residence-card__secteur">{residence.zoneNom}</span>
          )}
          {arret && <StatutBadge statut={arret.statut} />}
        </div>
      </div>

      <div className="residence-card__name">{residence.nom}</div>
      <div className="residence-card__addr">
        {residence.adresse}, {residence.codePostal} {residence.villeNom}
      </div>

      <hr className="residence-card__divider" />

      {gardien && (
        <div className="residence-card__gardien">
          <div className="residence-card__avatar">{initiales}</div>
          <div>
            <div className="residence-card__gardien-name">
              {gardien.gardienPrenom} {gardien.gardienNom}
            </div>
          </div>
        </div>
      )}

      {arret?.heureCollecte && (
        <div className="residence-card__collecte">
          <IconCheck color="#4caf50" />
          Collecté à {formatHeure(arret.heureCollecte)}
        </div>
      )}

      <CalendrierSection residenceId={residence.id} />
      <ConteneursSection residenceId={residence.id} />
    </div>
  );
};

// ─────────────────────────────────────────
// MODALE — AJOUTER UNE RÉSIDENCE
// ─────────────────────────────────────────

const AjouterResidenceModal = ({ onClose }: { onClose: () => void }) => {
  const queryClient = useQueryClient();
  const toast = useToast();
  const requeteVilles = useVilles();
  const requeteZones  = useZones();
  const { data: villes, isLoading: isLoadingVilles } = requeteVilles;
  const { data: zones,  isLoading: isLoadingZones }  = requeteZones;

  const [nom,            setNom]            = useState<string>("");
  const [adresse,        setAdresse]        = useState<string>("");
  const [complement,     setComplement]     = useState<string>("");
  const [codePostal,     setCodePostal]     = useState<string>("");
  const [villeId,        setVilleId]        = useState<string>("");
  const [zoneId,         setZoneId]         = useState<string>("");
  const [latitude,       setLatitude]       = useState<string>("");
  const [longitude,      setLongitude]      = useState<string>("");
  const [rayonDetection, setRayonDetection] = useState<string>("");

  const [error,        setError]        = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setError("");

    if (!nom || !adresse || !codePostal || !villeId) {
      setError("Veuillez remplir tous les champs obligatoires.");
      return;
    }

    setIsSubmitting(true);
    try {
      await createResidence({
        nom,
        adresse,
        complement: complement || undefined,
        codePostal,
        villeId: Number(villeId),
        zoneId: zoneId ? Number(zoneId) : undefined,
        latitude: latitude ? Number(latitude) : undefined,
        longitude: longitude ? Number(longitude) : undefined,
        rayonDetection: rayonDetection ? Number(rayonDetection) : 50,
      });
      toast.success("Résidence créée.");
      await queryClient.invalidateQueries({ queryKey: ["residences"] });
      onClose();
    } catch (err) {
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      setError(backendMessage ?? "Erreur lors de la création de la résidence.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal onClose={onClose} title="Ajouter une résidence" maxWidth={560}>
        <form onSubmit={handleSubmit}>
          {error && <div className="residence-modal__error">{error}</div>}
          {(requeteVilles.isLoadingError || requeteZones.isLoadingError) && (
            <EtatErreur
              message="Impossible de charger les villes ou les zones."
              onReessayer={() => reessayer(requeteVilles, requeteZones)}
            />
          )}

          <div className="residence-modal__grid">
            <div className="residence-modal__field--full">
              <Input
                label="Nom"
                type="text"
                value={nom}
                onChange={(e) => setNom(e.target.value)}
              />
            </div>

            <div className="residence-modal__field--full">
              <Input
                label="Adresse"
                type="text"
                value={adresse}
                onChange={(e) => setAdresse(e.target.value)}
              />
            </div>

            <div className="residence-modal__field--full">
              <Input
                label="Complément (optionnel)"
                type="text"
                value={complement}
                onChange={(e) => setComplement(e.target.value)}
              />
            </div>

            <Input
              label="Code postal"
              type="text"
              value={codePostal}
              onChange={(e) => setCodePostal(e.target.value)}
            />

            <Select
              label="Ville"
              placeholder="Sélectionner..."
              options={(villes ?? []).map(v => ({ value: String(v.id), label: v.nom }))}
              value={villeId}
              onChange={(e) => setVilleId(e.target.value)}
              disabled={isLoadingVilles}
            />

            <Select
              label="Zone (optionnel)"
              placeholder="Aucune"
              options={(zones ?? []).map(z => ({
                value: String(z.id),
                label: `${z.nom}${z.villeNom ? ` (${z.villeNom})` : ""}`,
              }))}
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
              disabled={isLoadingZones}
            />

            <Input
              label="Rayon détection (m)"
              type="number"
              placeholder="50"
              value={rayonDetection}
              onChange={(e) => setRayonDetection(e.target.value)}
            />

            <Input
              label="Latitude (optionnel)"
              type="number"
              step="any"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
            />

            <Input
              label="Longitude (optionnel)"
              type="number"
              step="any"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
            />
          </div>

          <div className="residence-modal__actions">
            <button type="button" className="residence-modal__cancel" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" className="residence-modal__submit" disabled={isSubmitting}>
              {isSubmitting ? "Création..." : "Créer la résidence"}
            </button>
          </div>
        </form>
    </Modal>
  );
};

// ─────────────────────────────────────────
// PAGE PRINCIPALE
// ─────────────────────────────────────────

export default function ResidencesPage() {
  const requeteResidences = useResidences();
  const { data: residences, isLoading: isLoadingResidences, isLoadingError: isErrorResidences } = requeteResidences;
  const residencesListe = residences ?? [];
  const [modalOpen, setModalOpen] = useState<boolean>(false);

  // ── Gardien(s) et arrêt le plus récent de chaque résidence ──
  const gardiensQueries = useQueries({
    queries: residencesListe.map(r => ({
      queryKey: ["residence-gardiens", "residence", r.id],
      queryFn: () => getGardiensByResidence(r.id),
      enabled: !!residences,
    })),
  });

  const arretsQueries = useQueries({
    queries: residencesListe.map(r => ({
      queryKey: ["arrets", "residence", r.id],
      queryFn: () => getArretsByResidence(r.id),
      enabled: !!residences,
    })),
  });

  if (isLoadingResidences) {
    return <LoadingSpinner />;
  }

  // Sans ce garde, une requête en erreur (data: undefined) retombait
  // silencieusement sur "0 résidences enregistrées" — indiscernable
  // d'un vrai compte sans résidence, sans log console (pas un throw,
  // ErrorBoundary ne le voit jamais) et sans message explicite.
  if (isErrorResidences) {
    return (
      <div>
        <div className="residences__header">
          <h1 className="residences__title">Résidences</h1>
        </div>
        <EtatErreur message="Impossible de charger les résidences." onReessayer={() => reessayer(requeteResidences)} />
      </div>
    );
  }

  return (
    <div>
      <div className="residences__header">
        <div>
          <h1 className="residences__title">Résidences</h1>
          <p className="residences__subtitle">
            {residencesListe.length} résidences enregistrées
          </p>
        </div>
        <button className="residences__add" onClick={() => setModalOpen(true)}>
          Ajouter une résidence
        </button>
      </div>

      {[...gardiensQueries, ...arretsQueries].some(q => q.isLoadingError) && (
        <EtatErreur
          message="Certaines informations (gardiens ou derniers passages) n'ont pas pu être chargées."
          onReessayer={() => reessayer(...gardiensQueries, ...arretsQueries)}
        />
      )}

      {modalOpen && <AjouterResidenceModal onClose={() => setModalOpen(false)} />}

      <StaggerContainer className="residences__grid">
        {residencesListe.map((r, i) => {
          const gardiensListe = gardiensQueries[i]?.data ?? [];
          const gardien = gardiensListe.find(g => g.principal) ?? gardiensListe[0];

          // Arrêt "actuel" : le plus récent par id décroissant — pas un
          // vrai filtre par date, même logique pragmatique que
          // GardienHomePage (pas d'endpoint filtré côté backend).
          const arretsListe = arretsQueries[i]?.data ?? [];
          const arretActuel = arretsListe.length > 0
            ? [...arretsListe].sort((a, b) => b.id - a.id)[0]
            : undefined;

          return (
            <StaggerItem key={r.id}>
              <ResidenceCard residence={r} gardien={gardien} arret={arretActuel} />
            </StaggerItem>
          );
        })}
      </StaggerContainer>
    </div>
  );
}