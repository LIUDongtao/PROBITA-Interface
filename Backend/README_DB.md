# V0.4 — deux clusters locaux isolés

Suivre [API.md](API.md) et [SYNC.md](SYNC.md) pour V0.4. Les notes Neon ci-dessous décrivent
le projet partagé du groupe. Ne pas les appliquer au cluster local.

# PROBITA · Commerce V2 — PostgreSQL sur Neon

La base partagée `probita` est déjà prête. Utilisez uniquement des données fictives. L'accès nécessite une autorisation du groupe.

## Configuration

Garder DB_MODE=local pour V0.4. Les scripts locaux créent leurs propres
paramètres. Ne jamais copier le fichier de configuration du groupe dans
le projet. Le contrôle facultatif inspect_neon.py accepte le chemin d'un
fichier externe autorisé. Il vérifie uniquement les catalogues en lecture
seule. Voir [SYNC.md](SYNC.md) pour les prérequis et le résultat historique.

## Tables métier

| Tables | Contenu |
|---|---|
| `tenants`, `users`, `sales_assignments` | Entreprises, utilisateurs et affectations commerciales |
| `products`, `customers`, `price_grids` | Produits, clients et tarifs contractuels |
| `import_batches`, `invoice_lines` | Lots importés et lignes de factures |
| `analysis_runs`, `indicators`, `signals` | Analyses, indicateurs et signaux |
| `strategies`, `status_history`, `audit_logs` | Stratégies, changements de statut et journal d’audit |
