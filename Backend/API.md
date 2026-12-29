# PROBITA Commerce V0.4 — développement local Windows x64

Données synthétiques uniquement. L'API refuse le mode cloud. Le compte de
démonstration React ne fournit aucune identité au serveur. Tous les clients
locaux utilisent le même compte de test issu du seed. Ne pas exposer le
service sur le réseau. Aucun accès à Neon dans le service. Diagnostic séparé en lecture seule.

## Démarrage

Après une installation vierge V0.3, appliquer impérativement les étapes
[de migration locale V0.4](SYNC.md) avant de démarrer FastAPI.
Le poste de développement actuel est déjà migré. Après redémarrage de
Windows, relancer les deux clusters. Omettre toute commande start si le
cluster correspondant tourne déjà. Le cloud de test peut rester arrêté
pour un essai hors ligne.

Depuis D:\Projet-PING\Backend, avec le cluster déjà initialisé,
exécuter la première commande seulement si PostgreSQL est arrêté.

```powershell
.\.venv\Scripts\python.exe local_db.py start
.\.venv\Scripts\python.exe sandbox_db.py start
.\.venv\Scripts\python.exe test_repository.py --api
.\.venv\Scripts\python.exe -m uvicorn api:app --host 127.0.0.1 --port 8000
```

Dans un autre terminal, depuis D:\Projet-PING\Interface, lancer
`npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort`.
Arrêter chaque serveur avec Ctrl+C puis exécuter depuis Backend
`.\.venv\Scripts\python.exe local_db.py stop`. Arrêter le second avec `.\.venv\Scripts\python.exe sandbox_db.py stop`. Les données persistent sur disque.

### Installation vierge uniquement

Installer Python 3.12+ et Node avec npm. Depuis Backend sans .env ni cluster,
exécuter ces commandes. Adapter la première commande à l'interpréteur installé.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd install --prefix .local --ignore-scripts --no-audit --no-fund @embedded-postgres/windows-x64@16.16.0-beta.19
.\.venv\Scripts\python.exe local_db.py init
```

Le script démarre un cluster privé SCRAM sur 127.0.0.1:55432, crée probita,
applique tables, indexes, security et seed, génère les secrets locaux et
résout LOCAL_TENANT_ID et LOCAL_USER_ID à partir du compte de recette.
Ne jamais publier .env, .venv ou .local. Ne pas copier le .env Neon.
POSTGRES_USER et POSTGRES_PASSWORD servent au test Repository administrateur.
Le service utilise exclusivement probita_api avec PROBITA_API_PASSWORD,
puis SET LOCAL ROLE probita_backend et app.tenant_id en transaction.
DB_MODE=local, POSTGRES_DB=probita, POSTGRES_HOST=127.0.0.1, POSTGRES_PORT=55432.

Après init, appliquer la migration et initialiser la cible selon [SYNC.md](SYNC.md).
La migration du cluster source est requise même lorsque SYNC_MODE=off.

## Contrat HTTP

Base http://127.0.0.1:8000, OpenAPI /docs. Le champ VITE_COMMERCE_ANALYSIS_URL
désigne la collection complète sans barre finale. Origines Vite autorisées
sur localhost ou 127.0.0.1, port 5173.

| Méthode | Chemin | Résultat |
|---|---|---|
| GET | /health | Processus actif |
| GET | /health/db | Connexion, identité, rôle et RLS |
| POST | /commerce/analyses | multipart file .xlsx, 15 Mio, FULL, source LOCAL_XLSX |
| GET | /commerce/analyses | 500 derniers lots hors seed, analysis_id nullable |
| GET | /commerce/analyses/{aid} | Rapport Commerce complet avec suivi |
| GET | /commerce/analyses/{aid}/opportunites/{sid} | Signal SR analysable par identifiant SQL |
| POST | /commerce/analyses/{aid}/opportunites/{sid} | Suivi JSON, retourne le rapport actualisé |

Le succès renvoie directement CommerceReport (Interface/src/types/commerce.ts),
avec analysis_id et id de signal en chaînes. Rejet métier HTTP 200 avec
rejet=true, motifs, dq=null et signaux vide. Sans période, seul un audit
est créé. HTTP 409 demande une confirmation avant de renvoyer le même fichier
avec approve_changes=true. Aucune correction automatique. HTTP 413/415/422
pour taille, format ou données invalides, 403 droits, 404 introuvable,
503 connexion/configuration et 500 erreur interne. Le détail technique reste privé.

Exemple de suivi `{"statut":"En cours","avis":"Pertinent"}`.
Statuts locaux À traiter, En cours, Traitée, Écartée. Avis facultatif
Pertinent ou Peu pertinent dans status_history.comment. Le dernier avis
non vide reste visible. Historique par tenant, COMMERCE et business_key,
commun aux analyses de même clé, y compris les jeux synthétiques différents.
Ces libellés restent à valider avec le groupe.

## Vérification

Depuis Backend utiliser .\.venv\Scripts\python.exe avec test_recette.py,
test_repository.py --api, test_repository.py (transaction annulée),
puis check_api.py. Ce dernier publie les jeux et confirme les corrections
dans la base de test. Pour check_ui.py, installer playwright dans le venv,
disposer de Chrome, construire Interface et libérer 5173 et 8000.
Le test lance des serveurs temporaires et conserve les versions et avis de test.

## Intégration future

Avant un déploiement partagé, authentifier côté serveur et dériver le tenant
et l'utilisateur de la session vérifiée. Le futur service Stratégie pourra
recevoir un analysis_id Commerce, calculer côté serveur sur son manifeste,
puis appeler Repository.save_strategies et get_strategies. Aucune route
de calcul stratégique exposée en V0.3.

## V0.4 — synchronisation

Les routes suivantes sont à la racine du serveur HTTP. Le frontend utilise
l'origine de VITE_COMMERCE_ANALYSIS_URL. Aucun choix de tenant côté client.

| Requête | Réponse |
|---|---|
| GET /health/local | Alias de /health/db, ok=true ou HTTP 403/503/500 |
| GET /health/cloud | mode mock ou off, ok=true/false/null (désactivé), indépendant de la base locale |
| GET /sync/status | État local, mode, running, pending, failed, conflicts, synced, last_success, last_error et reports par analysis_id |
| GET /sync/history | 100 dernières tentatives du tenant, analyse, type de tâche, heure, état et motif filtré |
| POST /sync/run | Cycle immédiat de 25 tâches au maximum, nombre processed, 409 si désactivé |
| POST /sync/run?retry=true | Reprise immédiate si un échec existe, dans l'ordre des dépendances |

Chaque reports[id] contient local_saved, cloud_saved, last_success et state.
local indique une analyse hors file, pending une attente, failed une tentative
non confirmée, conflict un arrêt pour divergence, synced une confirmation.
cloud_saved porte sur le rapport. Un suivi ultérieur peut être en attente
même lorsque le rapport est confirmé. Les compteurs portent sur les tâches,
pas les lignes de factures. last_error désigne le dernier incident historique,
même après reprise. Une réponse processed=0 n'atteste pas du succès.
Contrôler /sync/status et /sync/history. Les heures sont ISO 8601 avec fuseau.

La mise à jour automatique nécessite un processus FastAPI actif. Le frontend
actualise les états toutes les 12 secondes. Le traitement en cours est un
indicateur du processus courant. Déployer un seul processus en développement.

Pour les tests, fermer FastAPI, laisser les deux bases actives et utiliser
le Python de .venv depuis Backend. Exécuter test_recette.py,
test_repository.py --api, test_repository.py puis check_api.py.
Attendre la vidange de la file ou lancer
`.\.venv\Scripts\python.exe -c "import sync_service as s; print(s.drain(True))"`.
Exécuter check_sync.py puis check_ui.py après le build. check_sync.py
arrête brièvement les deux instances locales à tour de rôle et interrompt
deux sous-processus de test. Il conserve les jeux et les journaux de tentatives.
Ne pas l'exécuter sur un poste partagé ou pendant un import.
