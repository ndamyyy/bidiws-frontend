// ============================================================
// BIDIWS — Types TypeScript
// Fichier : src/types/index.ts
// Miroir exact du schéma de base de données
// ============================================================

// ─────────────────────────────────────────
// ENUMS
// ─────────────────────────────────────────

export type Role =
  | "HABITANT"
  | "GARDIEN"
  | "CHAUFFEUR"
  | "SYNDIC"
  | "MAIRIE"
  | "BAILLEUR"
  | "ADMIN";

export type StatutTournee =
  | "PLANIFIEE"
  | "EN_COURS"
  | "TERMINEE"
  | "ANNULEE";

export type StatutArret =
  | "EN_ATTENTE"
  | "EN_APPROCHE"
  | "COLLECTE_PROBABLE"
  | "COLLECTE_CONFIRMEE"
  | "INCIDENT";

export type ModeDetection =
  | "GPS_AUTO"
  | "VALIDATION_CHAUFFEUR"
  | "CAPTEUR_BENNE"
  | "RFID"
  | "COMMUNAUTAIRE";

export type TypeNotification =
  | "APPROCHE"
  | "COLLECTE_CONFIRMEE"
  | "COLLECTE_PROBABLE"
  | "NON_PASSAGE"
  | "RAPPEL_BAC"
  | "INCIDENT";

export type CanalNotification =
  | "PUSH"
  | "SMS"
  | "EMAIL";

export type TypeSignalement =
  | "BAC_PLEIN"
  | "DEPOT_SAUVAGE"
  | "BAC_ENDOMMAGE"
  | "BAC_NON_RENTRE"
  | "AUTRE";

export type StatutSignalement =
  | "OUVERT"
  | "EN_TRAITEMENT"
  | "RESOLU"
  | "CLOS";

export type SourceGps =
  | "APP"
  | "BOITIER_GPS"
  | "SIMULE";

export type Plateforme =
  | "IOS"
  | "ANDROID"
  | "WEB";

// ─────────────────────────────────────────
// ENTITÉS PRINCIPALES
// ─────────────────────────────────────────

// Forme confirmée directement depuis le DTO Java (UtilisateurResponseDto,
// lu en construisant GET /utilisateurs/moi cette session) : (Long id,
// String email, String nom, String prenom, String telephone, Role role,
// Boolean actif, Long villeId) — exactement ces 8 champs, ni createdAt
// ni updatedAt.
export interface Utilisateur {
  id          : number;
  nom         : string;
  prenom      : string;
  email       : string;
  telephone  ?: string;
  role        : Role;
  actif       : boolean;
  villeId    ?: number;
}

export interface Ville {
  id          : number;
  nom         : string;
  codePostal  : string;
  departement?: string;
  actif       : boolean;
}

// villeNom confirmé en conditions réelles (GET /zones), absent
// jusqu'ici — ajouté en plus des champs déjà là.
export interface Zone {
  id          : number;
  villeId     : number;
  villeNom   ?: string;
  nom         : string;
  code        : string;
  description?: string;
}

// Forme plate confirmée contre le vrai ResidenceResponseDto (testé en
// Postman) : villeId/villeNom et zoneId/zoneNom dénormalisés (pas
// d'objets Ville/Zone imbriqués, pas de champ "code" de zone). Ni
// gardiens ni createdAt dans cette réponse — les gardiens sont une
// relation séparée (GET /residence-gardiens/residence/:id).
export interface Residence {
  id              : number;
  nom             : string;
  adresse         : string;
  complement     ?: string;
  codePostal      : string;
  villeId         : number;
  villeNom        : string;
  zoneId         ?: number;
  zoneNom        ?: string;
  latitude       ?: number;
  longitude      ?: number;
  rayonDetection  : number;
  nbConteneurs    : number;
  actif           : boolean;
}

// Sous-ensemble public de Residence — servi sans authentification par
// GET /residences/publiques pour l'autocomplete du formulaire
// d'inscription, donc sans les champs operationnels internes.
export interface ResidencePublique {
  id        : number;
  nom       : string;
  adresse   : string;
  codePostal: string;
  villeNom  : string;
}

export interface TypeCollecte {
  id      : number;
  code    : string;
  libelle : string;
  couleur?: string;
  icone  ?: string;
}

// Forme plate supposée par analogie avec Tournee/Arret/ResidenceGardien
// (dénormalisation confirmée sur ces trois-là, jamais en défaut cette
// session) — mais AUCUNE donnée peuplée disponible pour vérifier
// celle-ci précisément (résidence de test sans calendrier renseigné,
// GET /calendriers-collecte/residence/1 confirmé 200 mais []). La
// convention de jourSemaine (1=lundi...7=dimanche, ISO-8601/
// java.time.DayOfWeek) est un choix motivé par la stack Spring Boot du
// projet, PAS une valeur vérifiée — à confirmer dès qu'une résidence
// avec calendrier réel sera testable.
export interface CalendrierCollecte {
  id                  : number;
  residenceId         : number;
  typeCollecteId      : number;
  typeCollecteLibelle : string;
  jourSemaine         : number;   // 1=lundi ... 7=dimanche (ISO-8601, NON vérifié)
  heureEstimee       ?: string;   // "HH:mm"
  actif               : boolean;
}

// Résidence suggérée pour l'ajout d'un arrêt sur une tournée, déduite du
// calendrier de collecte récurrent — forme exacte de
// ResidenceADesservirDto (backend). nbConteneurs reprend la valeur
// enregistrée sur la résidence, juste une valeur par défaut pratique
// pour préremplir le formulaire d'arrêt côté frontend.
export interface ResidenceADesservir {
  id           : number;
  nom          : string;
  adresse      : string;
  codePostal   : string;
  nbConteneurs?: number;
}

// Forme confirmée contre CamionResponseDto (backend) : villeId/villeNom
// dénormalisés (Camion.villeId, migration V4) — absents jusqu'ici.
export interface Camion {
  id              : number;
  immatriculation : string;
  modele         ?: string;
  typeBenne      ?: string;
  capaciteTonnes ?: number;
  gpsActif        : boolean;
  capteurBenne    : boolean;
  actif           : boolean;
  villeId        ?: number;
  villeNom       ?: string;
}

// Forme confirmée contre ChauffeurCamionResponseDto (backend) : pas de
// PK propre exposée (identifiée par la paire chauffeurId/camionId côté
// API — "terminer" prend les deux en paramètres, pas un id unique).
export interface ChauffeurCamion {
  chauffeurId           : number;
  chauffeurNom          : string;
  chauffeurPrenom       : string;
  camionId              : number;
  camionImmatriculation : string;
  dateDebut              : string; // "YYYY-MM-DD"
  dateFin               ?: string; // "YYYY-MM-DD" — absent = affectation active
}

// Forme confirmée contre ConteneurResponseDto (backend) : residenceId/
// residenceNom dénormalisés, pas de GET liste à plat (uniquement
// /conteneurs/residence/:residenceId et /conteneurs/:id).
export interface Conteneur {
  id           : number;
  code         : string;
  residenceId  : number;
  residenceNom : string;
  rfidTag     ?: string;
  actif        : boolean;
}

// ─────────────────────────────────────────
// APPAREILS IOT (capteurs de benne / lecteurs RFID)
// ─────────────────────────────────────────

export type TypeAppareilIot = "CAPTEUR_BENNE" | "LECTEUR_RFID";

// Forme confirmée contre AppareilIotResponseDto (backend) : ni cleApi
// ni cleApiHash — la clé n'est jamais renvoyée après la création.
export interface AppareilIot {
  id                    : number;
  identifiantMateriel   : string;
  typeAppareil          : TypeAppareilIot;
  conteneurId          ?: number;
  conteneurCode        ?: string;
  camionId             ?: number;
  camionImmatriculation?: string;
  actif                 : boolean;
  createdAt             : string;
}

// Forme confirmée contre AppareilIotRequestDto : conteneurId/camionId
// tous deux optionnels, au plus un des deux (contrainte appliquée côté
// service, aucun des deux n'est requis).
export interface AppareilIotRequest {
  identifiantMateriel: string;
  typeAppareil       : TypeAppareilIot;
  conteneurId       ?: number;
  camionId          ?: number;
}

// Forme confirmée contre AppareilIotCreeResponseDto : uniquement ces 3
// champs, cleApi en clair — renvoyée UNE SEULE FOIS (création ou
// régénération), jamais récupérable ensuite.
export interface AppareilIotCreeResponse {
  id                 : number;
  identifiantMateriel: string;
  cleApi             : string;
}

// Forme confirmée contre AppareilIotImportLigneErreurDto : ligne = numéro
// dans le fichier (1 = en-tête, les données commencent à 2).
export interface AppareilIotImportLigneErreur {
  ligne              : number;
  identifiantMateriel: string;
  raison             : string;
}

// Forme confirmée contre AppareilIotImportResultatDto : crees contient
// les clés API en clair (une seule fois, comme la création unitaire),
// echecs détaille chaque ligne en erreur — jamais un simple compteur.
export interface AppareilIotImportResultat {
  crees : AppareilIotCreeResponse[];
  echecs: AppareilIotImportLigneErreur[];
}

// Forme plate confirmée contre le vrai TourneeResponseDto (testé en
// Postman) — le backend dénormalise typeCollecte/camion/chauffeur/zone
// au lieu de les imbriquer. `createdAt` n'a pas pu être confirmé
// (absent de l'échantillon vérifié, tentative de retest en session
// bloquée par des 500 backend sur /tournees) — laissé optionnel par
// prudence plutôt que deviné. `arrets` conservé tel quel : absent de
// l'échantillon DTO mais toujours utilisé comme état imbriqué mutable
// par ChauffeurTourneePage/TourneesPage (mocks) — sortir ce champ du
// type est un changement plus large que le simple aplatissement demandé
// ici, à traiter quand ces pages seront débranchées des mocks.
export interface Tournee {
  id                    : number;
  dateTournee           : string;       // "YYYY-MM-DD"
  typeCollecteId        : number;
  typeCollecteLibelle   : string;
  camionId              : number;
  camionImmatriculation : string;
  chauffeurId           : number;
  chauffeurNom          : string;
  chauffeurPrenom       : string;
  zoneId               ?: number;
  zoneNom              ?: string;
  statut                : StatutTournee;
  heureDebut           ?: string;
  heureFin             ?: string;
  createdAt            ?: string;
  arrets                 : Arret[];
}

// Forme plate confirmée contre le vrai backend (GET /arrets/residence/:id
// testé en session) : residence dénormalisée en residenceId/residenceNom
// (pas d'objet Residence imbriqué), et createdAt/updatedAt CONFIRMÉS
// ABSENTS du DTO réel (c'est ce qui faisait planter le tri par createdAt
// dans GardienHomePage — undefined.localeCompare(...)).
// residenceAdresse : NON confirmé côté vrai DTO (absent de l'échantillon
// testé) — gardé en optionnel uniquement pour ne pas casser l'affichage
// adresse de TourneesPage/ChauffeurTourneePage, qui restent sur mocks.
export interface Arret {
  id                   : number;
  tourneeId            : number;
  residenceId          : number;
  residenceNom         : string;
  residenceAdresse    ?: string;
  ordre                : number;
  statut               : StatutArret;
  heureEstimee        ?: string;
  heureApproche       ?: string;
  heureCollecte       ?: string;
  scoreConfiance       : number;   // 0 à 100
  modeDetection       ?: ModeDetection;
  nbConteneurs         : number;
  typesConteneurs     ?: string;
  poidsKg             ?: number;
  incident             : boolean;
  descriptionIncident ?: string;
  photoIncidentUrl    ?: string;
}

// Détail d'un bac/conteneur rattaché à un arrêt — forme exacte du
// backend ArretConteneurResponseDto (vérifiée en conditions réelles,
// session du 16/08/2026)
export interface ArretConteneur {
  id                     : number;
  conteneurId            : number;
  conteneurCode          : string;
  statut                 : 'EN_ATTENTE' | 'EN_APPROCHE' | 'COLLECTE_PROBABLE' | 'COLLECTE_CONFIRMEE' | 'INCIDENT';
  modeDetection          : 'VALIDATION_CHAUFFEUR' | 'CAPTEUR_BENNE' | 'RFID' | 'GPS_AUTO' | null;
  scoreConfiance         : number | null;
  horodatageConfirmation : string | null;
  niveauRemplissagePct   : number | null;
}

export interface SignalGps {
  id          : number;
  tourneeId   : number;
  latitude    : number;
  longitude   : number;
  vitesseKmh ?: number;
  cap        ?: number;
  precisionM ?: number;
  horodatage  : string;
  source      : SourceGps;
}

export interface Notification {
  id              : number;
  destinataireId  : number;
  arretId        ?: number;
  residenceId    ?: number;
  type            : TypeNotification;
  titre           : string;
  message         : string;
  canal           : CanalNotification;
  lu              : boolean;
  envoye          : boolean;
  heureEnvoi     ?: string;
  heureLecture   ?: string;
  createdAt       : string;
}

// Forme plate NON confirmée en conditions réelles — GET /signalements
// renvoie 500 avec les comptes GARDIEN et CHAUFFEUR disponibles cette
// session (cause à investiguer séparément côté backend, sans rapport
// avec le typage). Alignée par cohérence sur la convention systématique
// du reste du projet (Tournee/Arret/Residence/ResidenceGardien, tous
// confirmés dénormalisés) — à ajuster dès qu'un vrai test sera possible.
export interface Signalement {
  id             : number;
  auteurId       : number;
  auteurNom     ?: string;
  auteurPrenom  ?: string;
  residenceId   ?: number;
  residenceNom  ?: string;
  arretId       ?: number;
  type           : TypeSignalement;
  description   ?: string;
  photoUrl      ?: string;
  latitude      ?: number;
  longitude     ?: number;
  statut         : StatutSignalement;
  createdAt      : string;
  resoluAt      ?: string;
}

// ─────────────────────────────────────────
// DTOs — REQUÊTES (ce qu'on envoie au back)
// ─────────────────────────────────────────

export interface LoginRequest {
  email      : string;
  motDePasse : string;
}

// Pas de champ role : le backend (UtilisateurService.register) assigne
// toujours HABITANT côté serveur — l'auto-inscription publique ne peut
// pas choisir un autre rôle (retiré du DTO backend pour empêcher une
// escalade de privilège).
// adresse/codePostal/ville/latitude/longitude : issus de la suggestion
// choisie sur l'autocomplete API Adresse (data.gouv.fr), tous optionnels
// — le backend ne tente le rattachement automatique à une résidence que
// s'ils sont fournis (voir RattachementResidenceService côté backend).
export interface RegisterRequest {
  nom        : string;
  prenom     : string;
  email      : string;
  motDePasse : string;
  telephone ?: string;
  adresse   ?: string;
  codePostal?: string;
  ville     ?: string;
  latitude  ?: number;
  longitude ?: number;
}

// Réponse de POST /auth/register (InscriptionResponseDto) — résultat du
// rattachement automatique en plus du compte créé :
// - residenceId/residenceNom renseignés : rattaché (résidence existante
//   à proximité immédiate, ou nouvellement créée).
// - zoneNonCouverte=true                : aucune ville embarquée ne
//   correspond à l'adresse choisie, compte créé sans résidence.
// - ni l'un ni l'autre                  : aucune adresse fournie.
export interface InscriptionResponse {
  utilisateur     : Utilisateur;
  residenceId    ?: number;
  residenceNom   ?: string;
  zoneNonCouverte : boolean;
}

// Suggestion d'adresse renvoyée par l'API Adresse du gouvernement
// français (https://api-adresse.data.gouv.fr/search/) — sous-ensemble
// utile à BIDIWS, pas la forme brute de l'API (voir adresse.api.ts).
export interface AdresseSuggestion {
  label     : string;
  adresse   : string;
  codePostal: string;
  ville     : string;
  latitude  : number;
  longitude : number;
}

export interface TourneeRequest {
  dateTournee     : string;
  typeCollecteId  : number;
  camionId        : number;
  chauffeurId     : number;
  zoneId         ?: number;
}

export interface ArretRequest {
  tourneeId       : number;
  residenceId     : number;
  ordre           : number;
  nbConteneurs    : number;
  typesConteneurs?: string;
}

export interface ArretValiderRequest {
  modeDetection   : ModeDetection;
  typesConteneurs?: string;
  nbConteneurs   ?: number;
  poidsKg        ?: number;
}

export interface SignalGpsRequest {
  tourneeId   : number;
  latitude    : number;
  longitude   : number;
  vitesseKmh ?: number;
  cap        ?: number;
  precisionM ?: number;
  horodatage  : string;
  source      : SourceGps;
}

export interface SignalementRequest {
  residenceId ?: number;
  arretId     ?: number;
  type         : TypeSignalement;
  description ?: string;
  photoUrl    ?: string;
  latitude    ?: number;
  longitude   ?: number;
}

// ─────────────────────────────────────────
// DTOs — RÉPONSES (ce qu'on reçoit du back)
// ─────────────────────────────────────────

export interface AuthResponse {
  accessToken  : string;
  refreshToken : string;
}

export interface PageResponse<T> {
  content       : T[];
  totalElements : number;
  totalPages    : number;
  size          : number;
  number        : number;
  first         : boolean;
  last          : boolean;
}

export interface ApiError {
  status    : number;
  message   : string;
  timestamp : string;
  path      : string;
}


// ─────────────────────────────────────────
// TYPES UTILITAIRES FRONTEND
// ─────────────────────────────────────────

// Utilisateur connecté stocké dans le contexte Auth
export interface AuthUser {
  token       : string;
  utilisateur : Utilisateur;
}

// État d'une requête API
export type ApiStatus = "idle" | "loading" | "success" | "error";

// Statistiques dashboard syndic
export interface DashboardStats {
  totalResidences     : number;
  tourneesEnCours     : number;
  collectesConfirmees : number;
  collectesProbables  : number;
  enAttente           : number;
  incidents           : number;
  notificationsNonLues: number;
}

// Position GPS temps réel du camion
export interface PositionCamion {
  tourneeId : number;
  latitude  : number;
  longitude : number;
  vitesse   : number;
  horodatage: string;
}