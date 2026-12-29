# PROBITA V0.4 — synchronisation PostgreSQL

## Périmètre livré

La source de vérité est le cluster Windows privé 127.0.0.1:55432.
Le second cluster 127.0.0.1:55433 simule un cloud de test sur la même machine.
Il ne protège pas contre la perte du disque. Les deux utilisent PostgreSQL
16.16 et le schéma Commerce du groupe. Seul le mode mock est implémenté en
écriture. La variable SYNC_MODE absente ou différente de mock désactive les
envois. Il n'existe aucun repli vers Neon.

Les comptes proviennent de deux seeds indépendants. La session PostgreSQL
vérifie l'utilisateur actif, le tenant actif, le rôle et la RLS. L'expéditeur
vérifie aussi le compte de recette attendu des deux côtés. Les identifiants
SQL de la cible viennent exclusivement de sa propre configuration. L'interface
de démonstration ne constitue pas un contrôle d'accès. Usage sur poste privé
seulement. Ne jamais fournir de données réelles.

## Installation et retour en arrière

Sauvegardes des sources V0.3 modifiées dans .local/v03-backup (Interface.zip
et Backend.zip). Les modules Python de probita_commerce sont à plat dans
l'archive backend, les fichiers de ce paquet sont restés inchangés.
Ces archives ne contiennent ni secrets ni copie des données du cluster.
Pour revenir à V0.3, arrêter les services, restaurer les sources concernées,
retirer les nouveaux modules V0.4 de la compilation et désactiver SYNC_MODE.
Les tables ajoutées peuvent rester sur place. Ne pas supprimer de données.
Les écritures effectuées par V0.3 ne créent pas de tâches.

Sur un nouveau poste, après l'installation V0.3 décrite dans API.md, lancer
depuis Backend avec le cluster local actif et sans API en cours :

```powershell
.\.venv\Scripts\python.exe sandbox_db.py migrate
.\.venv\Scripts\python.exe sandbox_db.py init
```

Le premier script applique database/outbox.sql sur le cluster local. Le second
initialise .local/mock, génère .local/mock.env et applique database/receipts.sql.
Les deux scripts activent et forcent la RLS par tenant dans la transaction
de création. Ne jamais appliquer les fragments SQL seuls. Les scripts vérifient
le répertoire de données et utilisent uniquement des ports de bouclage fixes.
Ajouter SYNC_MODE=mock au .env local pour activer le test. Pour reprendre
une V0.3 existante, avant la première utilisation et après vérification des jeux,
exécuter une seule fois la commande suivante sur la copie de test :

```powershell
.\.venv\Scripts\python.exe -c "from sync_service import bootstrap; bootstrap()"
```

Elle sélectionne les rapports dont les empreintes sont autorisées et leurs
avis par clé commerciale. Les rapports sont ordonnés par snapshot_seq, puis
les avis par identifiant. Ne pas utiliser ce rattrapage pour un tenant réel.

## Transactions et dépendances

1. Sur le chemin FastAPI, la publication FILE ou le suivi COMMERCE et
   sync_outbox sont écrits dans la même transaction Repository. Une erreur
   annule aussi le lot et l'audit. Un rejet sans rapport, une démonstration
   statique et un classeur hors liste ne déclenchent aucun envoi. Les imports
   externes effectués directement par d'autres scripts n'ont pas cet automatisme.
2. Chaque événement possède un UUID persistant. Unicité locale sur tenant,
   rapport et identifiant de suivi avec NULLS NOT DISTINCT. Le producteur
   utilise le verrou de publication existant. Le consommateur prend un verrou
   transactionnel distinct par tenant, sans verrouiller les imports locaux.
   Plusieurs processus peuvent donc se relayer sans livrer deux fois une tâche.
3. Un cycle toutes les cinq secondes traite au plus 25 tâches par ordre de
   création. Le premier échec retarde les suivants pour respecter les versions.
   Délai de reprise 5, 10, 20, 40, 80, 160, puis 300 secondes. Le déclenchement
   manuel ignore ce délai. Un conflit suspend la file, sans écrasement.
4. La cible réserve le verrou de publication du tenant. Le consommateur compare
   les UUID antérieurs avec les reçus de la cible et recherche tout lot publié
   ou suivi indépendant. Un écart bloque l'opération. Cette politique suppose
   un tenant de test dédié et un seul producteur logique. Elle est volontairement
   conservatrice, même pour deux modifications indépendantes.
5. Pour chaque lot, le module retrouve le classeur de recette par SHA-256 dans
   jeux_test. Les cinq empreintes sont figées dans sync_service.py. Il rejoue
   le fichier via Repository.import_file sur la cible, une fois la continuité
   établie. Les corrections déjà publiées localement restent des versions
   distinctes. Les tables import_batches, products, customers, price_grids et
   invoice_lines sont remplies selon les clés ERP et row_hash existants.
   Les versions identiques sont réutilisées. analysis_runs et signals sont
   reconstruits avec les clés étrangères, les identifiants sources et le
   manifeste de la cible. Les séquences de publication sont propres à chaque
   cluster. La correspondance est assurée par le reçu UUID, pas par égalité
   des clés numériques. Les IDs de signaux ne sont pas transférés.
6. L'empreinte de contrôle porte sur données brutes, fichier, qualité, paramètres,
   version moteur, période, confiance, empreintes ordonnées des lignes du
   manifeste et détails SR avec références normalisées. Un écart annule la
   transaction distante. Conserver les jeux et la même version du moteur.
   Un changement du moteur peut nécessiter un traitement manuel.
7. Le suivi est append-only dans status_history et dépend du reçu parent.
   La business_key doit exister sur la cible. Statut, avis et date sont vérifiés.
   L'historique étant commun à une clé commerciale, un avis en attente affecte
   aussi les autres analyses qui montrent ce signal.
8. Le reçu sync_receipts est écrit dans la transaction distante. Après son
   commit, le consommateur marque le succès local et ajoute sync_attempts.
   Un arrêt entre les commits laisse une tâche à reprendre. Le reçu et
   l'empreinte sont revérifiés sans nouvelle insertion. Les erreurs visibles
   sont des catégories fixes, jamais le contenu des requêtes ou des exceptions.
9. tenants et users ne sont pas copiés. sales_assignments reste une responsabilité
   du système d'identité commercial. Chaque base produit ses propres audit_logs.
   Les futurs indicators, signals ST et strategies nécessiteront un événement
   enfant versionné, lié au reçu Commerce, avec traduction des références ST
   et des lignes sources. Aucun calcul de stratégie dans ce module.

Les états de sauvegarde sont des confirmations historiques de commit, pas un
contrôle permanent de l'existence des données. Si la cible est remplacée,
suspendre les envois et vérifier les reçus avant reprise. Aucun bouton de
suppression, de fusion forcée ou de restauration descendante.

## Neon — diagnostic et proposition à approuver

inspect_neon.py lit un chemin .env fourni explicitement, dans un processus
distinct. Il utilise probita_api, TLS verify-full, racines certifi, channel
binding obligatoire et transactions en lecture seule. Pas de contexte tenant
ni de lecture métier. Le 30 décembre 2026, Neon 18.7 et PostgreSQL local 16.16
ont présenté les mêmes 14 tables métier, 197 colonnes (nom/type/nullabilité),
14 politiques, 38 index et 12 définitions de déclencheurs. Les contrôles
SELECT/INSERT/UPDATE au niveau table concordent. Les 90 contraintes locales
ont été retrouvées avec 126 NOT NULL supplémentaires dans le catalogue Neon.
Cela ne valide ni le corps des fonctions ni les droits d'écriture effectifs
sur un tenant. Aucun DDL ou DML n'a été exécuté sur Neon.

Avant toute écriture partagée, faire approuver séparément le plan suivant :

- Créer une branche de test isolée et un tenant synthétique dédié. Authentifier
  l'opérateur côté serveur, vérifier appartenance, permissions, révocation et
  correspondance explicite tenant/appareil. Interdire les comptes de démonstration.
- Examiner avec le DBA la présence d'un registre de reçus équivalent. Sinon,
  préparer une migration transactionnelle de sync_receipts avec origine,
  version de protocole et identité de cible, unicité tenant/origine/UUID,
  FK composites, politique RLS forcée et droits SELECT/INSERT uniquement.
  Tester les politiques et le rôle technique sans BYPASSRLS. Aucun changement
  des 14 tables métier prévu. Le SQL de simulation n'est pas une migration Neon.
- Déployer un adaptateur distant distinct avec TLS vérifié, secrets serveur
  séparés, destination liée aux tâches et quotas. Conserver la liste blanche.
  Pour plusieurs producteurs, ajouter une comparaison du parent par clé et un
  mécanisme explicite de résolution des divergences. Ne pas activer la reprise
  de V0.3 ni envoyer la file mock à Neon.
- Sur autorisation explicite, exécuter les tests de rejouabilité, pannes,
  contraintes, concurrence et isolement inter-tenant sur la branche de test.
  Contrôler les reçus et les audits avant toute extension. En cas d'anomalie,
  couper le consommateur et conserver les deux historiques pour expertise.
- La récupération cloud vers local reste désactivée. Elle devra vérifier
  l'identité, les droits de lecture du tenant et le manifeste signé ou vérifié,
  isoler les données par tenant et traiter les conflits avant commit local.
