# 🏥 Hub de communication médicale

Un hub centralisé pour gérer la communication réseaux sociaux de **plusieurs structures**
médicales, esthétiques et ophtalmologiques : stratégie éditoriale, génération de visuels
et descriptions, **validation humaine obligatoire**, puis publication sur **Instagram** et
**LinkedIn**.

> MVP fonctionnel. Tourne immédiatement sans aucune clé API (génération par templates,
> publication simulée en *sandbox*). Branchez vos clés/tokens pour passer en mode réel.

## ✨ Fonctionnalités

- **Multi-structures (multi-tenant)** — chaque clinique a son identité de marque, ses
  comptes sociaux et ses posts.
- **Stratégie de contenu** — génération de sujets de posts conformes à la déontologie
  médicale, adaptés à la spécialité et au ton de marque.
- **Studio de contenu** — génération automatique des descriptions, hashtags et briefs
  visuels (via l'API Claude, avec repli sur des templates).
- **Workflow de validation** — `brouillon → à valider → approuvé → planifié → publié`.
  Aucune publication ne contourne l'approbation humaine (sécurité juridique).
- **Publication** — connecteurs Instagram (Graph API) et LinkedIn (Marketing API), plus
  un planificateur qui publie automatiquement les posts approuvés à l'heure prévue.

## 🚀 Démarrage

```bash
npm install
npm run seed     # (optionnel) 3 cliniques de démonstration
npm start        # http://localhost:3000
```

## ⚙️ Configuration

Copiez `.env.example` vers `.env` :

| Variable | Rôle |
|----------|------|
| `ANTHROPIC_API_KEY` | Active la génération de contenu par Claude. Sans clé → templates. |
| `PUBLISH_MODE` | `sandbox` (simulé, par défaut) ou `live` (vrais appels API). |
| `IG_GRAPH_API_VERSION` / `LINKEDIN_API_VERSION` | Versions d'API des connecteurs. |

### Passer en publication réelle

1. **Instagram** : compte Business/Creator relié à une page Facebook → token longue durée
   et `IG business id` (renseignés à la connexion du compte).
2. **LinkedIn** : page entreprise → `organization urn` + access token (Marketing API).
3. Mettre `PUBLISH_MODE=live`.

## 🧱 Architecture

```
server/
  index.js                  Serveur Express + démarrage du planificateur
  db.js                     SQLite (cliniques, comptes, posts, journal)
  routes/                   clinics · posts · publish
  services/
    ai.js                   Génération (Claude API + fallback templates)
    scheduler.js            Publication auto des posts planifiés
    connectors/             instagram · linkedin (adapter pattern)
public/                     Interface web (HTML/CSS/JS)
```

## ⚖️ Conformité

La publicité pour les actes médicaux/esthétiques est encadrée (déontologie, RGPD pour les
photos de patients). Le hub impose une **validation humaine** avant toute publication et
les prompts de génération évitent les promesses de résultat. La conformité finale reste de
la responsabilité de chaque structure.
