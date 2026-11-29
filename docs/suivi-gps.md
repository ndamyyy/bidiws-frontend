# Suivi GPS du chauffeur

## Fonctionnement actuel

Le partage de position est assuré par le hook `src/hooks/useSuiviGps.ts`, appelé
uniquement par la page « Ma tournée ».

| Règle | Comportement |
|---|---|
| Déclenchement | Seulement si la tournée est `EN_COURS` et l'interrupteur activé |
| Fréquence | Au plus un envoi toutes les 12 s (`INTERVALLE_ENVOI_MS`) |
| « Position partagée » | Affiché seulement après un envoi accepté par `POST /signaux-gps`, avec l'heure du relevé transmis |
| Échec d'envoi | Signalé à l'écran ; nouvel essai au relevé suivant |
| Permission refusée | Le suivi se désactive et le message reste affiché |
| Fin de tournée | `clearWatch` est appelé |

## Limite : le suivi s'arrête avec l'écran

- **Quitter « Ma tournée »** (autre page, déconnexion) arrête le suivi : le hook
  est démonté et `clearWatch` est appelé.
- **Écran verrouillé ou application en arrière-plan** : aucune garantie. Le
  navigateur ou le système peut suspendre la WebView. Ce cas n'a pas été testé
  sur un téléphone.
- **Téléphone immobile** : le système peut ne plus émettre de relevé. L'heure
  affichée à côté de « position partagée » indique l'âge de la dernière
  position transmise.
- **Hors ligne** : les positions non envoyées sont perdues (elles ne passent pas
  par la file hors-ligne).

La page « Ma tournée » le dit au chauffeur sous l'interrupteur.

## État de la configuration native

- `android/` déclare `ACCESS_COARSE_LOCATION` et `ACCESS_FINE_LOCATION`.
- Rien pour l'arrière-plan : ni `ACCESS_BACKGROUND_LOCATION`, ni service de
  premier plan, ni notification persistante.
- Pas de projet iOS.
- `@capacitor/geolocation` fournit la position quand l'application est active ;
  il ne constitue pas à lui seul un service d'arrière-plan.

Le suivi en arrière-plan n'est donc **pas implémenté**.

## Architecture cible

### Étape 1 — suivi persistant tant que l'application est ouverte (web et natif)

Un `SuiviGpsProvider` monté au-dessus des routes, sous `AuthProvider`.

```
AuthProvider
└─ SuiviGpsProvider        décide s'il faut suivre
   └─ useSuiviGps()        inchangé : lecture, envoi, erreurs
      └─ Routes
         ├─ Ma tournée     lit l'état, bascule la préférence
         ├─ Suivi GPS      lit l'état
         └─ Layout         indicateur « partage en cours » toujours visible
```

- Actif uniquement si l'utilisateur est un `CHAUFFEUR` et que
  `choisirTournee(...)` renvoie une tournée `EN_COURS` qui est la sienne.
- La préférence activé/désactivé vit dans le provider (et peut être conservée
  avec `@capacitor/preferences`).
- Un indicateur visible sur toutes les pages est obligatoire : le chauffeur ne
  doit jamais être suivi sans le voir.
- La déconnexion et l'expiration de session coupent le suivi.

Le hook actuel est repris tel quel ; seul son appelant change.

### Étape 2 — arrière-plan (natif uniquement)

À faire seulement après l'étape 1, et après décision sur les points suivants.

1. **Source de position** derrière une interface commune
   (`demarrer(callback)` / `arreter()`), avec deux implémentations :
   `@capacitor/geolocation` (web et premier plan) et un plugin de
   géolocalisation en arrière-plan (natif). Le choix du plugin reste à évaluer :
   maintenance, compatibilité avec Capacitor 8, licence.
2. **Android** : service de premier plan de type `location` avec notification
   persistante, permissions associées, demande de la localisation en
   arrière-plan avec explication préalable.
3. **iOS** : créer le projet, ajouter le mode d'arrière-plan `location` et les
   textes d'autorisation.
4. **Envoi** : prévoir l'envoi depuis la couche native si la WebView est
   suspendue, ce qui impose de gérer le renouvellement du jeton hors de React.
5. **Hors ligne** : file de positions bornée, avec leur horodatage d'origine.
6. **Magasins d'applications** : déclaration et justification de la
   localisation en arrière-plan.

### Validation à faire sur un vrai téléphone

- [ ] Aucune position envoyée avant le démarrage de la tournée.
- [ ] Après démarrage : « Actif — position partagée à HH:mm », et l'heure avance en roulant.
- [ ] Refus de la permission : message affiché, interrupteur désactivé.
- [ ] Mode avion : l'échec est signalé, puis le partage reprend.
- [ ] Écran verrouillé et application en arrière-plan : noter si des positions arrivent.
- [ ] Fin de tournée : plus aucun envoi.

## Point à clarifier avec le backend

- `horodatage` est envoyé en UTC (`toISOString()`), alors que le champ est un
  `LocalDateTime` sans fuseau, comme les heures que le backend génère lui-même.
  Les deux ne coïncident que si le serveur est en UTC. **Écart mesuré** sur un
  poste en UTC+1 : tournée démarrée à `15:31:00` (heure générée par le backend),
  signal envoyé six secondes plus tard enregistré à `14:31:06`. Le contrat n'a
  pas été modifié, car la bonne correction dépend du fuseau du serveur de
  production (le plus sûr : un `Instant` côté backend, ou un serveur et une
  base en UTC).
- `precisionM` est déclaré facultatif dans le DTO, mais le service appelle
  `precisionM().shortValue()` sans contrôle : un envoi sans précision provoque
  une erreur 500. Le front l'envoie toujours, bornée à 32767.
