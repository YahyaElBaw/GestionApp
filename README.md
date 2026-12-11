# Gestion — Gestion de Trésorerie (Entrées / Sorties)

Application web full-stack TypeScript permettant de gérer les entrées et sorties de trésorerie, suivre le solde en temps réel, éditer des rapports PDF (par période, catégorie ou groupe) et importer des données JSON par glisser-déposer (`recettes` -> entrées, `dépenses` -> sorties) avec prévisualisation et annulation transactionnelle.

## Stack Technique

- **Backend** (`/backend`) : NestJS 10+, Mongoose (MongoDB replica set / Atlas), `class-validator` / `class-transformer`, JWT (cookie `httpOnly`), `pdfmake`, Swagger (`/api/docs`), Jest + `supertest` + `mongodb-memory-server`.
- **Frontend** (`/frontend`) : Vue 3 (`<script setup>`, Composition API), Vite, TypeScript, Tailwind CSS, Vue Router, Pinia, Axios, Chart.js + `vue-chartjs`, `dayjs`, Vitest.
- **Base de données** : MongoDB distant (ex. MongoDB Atlas replica set via `MONGO_URI` dans `backend/.env`) ou `docker-compose.yml` (MongoDB 7 replica set `rs0`).
- **Règle monétaire** : Tous les montants sont stockés et calculés en **millimes entiers** (`1 TND = 1000 millimes`). Aucune arithmétique flottante.

## Structure du Monorepo

```text
/
├── backend/              # API NestJS (/api) + Swagger (/api/docs)
├── frontend/             # Application Vue 3 + Vite + Tailwind CSS
├── docker-compose.yml    # Optionnel : MongoDB 7 replica set local "rs0"
├── eslint.config.mjs     # Configuration ESLint partagée (TS + Vue 3)
├── .prettierrc           # Configuration Prettier partagée
├── .env.example          # Exemple de variables d'environnement
└── brain.txt             # Spécification complète et suivi d'avancement
```

## Démarrage Rapide

### 1. Installer les dépendances

```bash
npm run install:all
```

### 2. Configurer les variables d'environnement

1. Copier `backend/.env.example` vers `backend/.env` et renseigner votre lien MongoDB distant dans `MONGO_URI` (ex. `mongodb+srv://...`).
2. Copier `frontend/.env.example` vers `frontend/.env`.

_(Optionnel : si vous souhaitez un MongoDB local via Docker au lieu d'un lien distant, exécutez `docker compose up -d`.)_

### 3. Démarrer le Backend et le Frontend

Dans deux terminaux distincts :

```bash
# Terminal 1 : Backend NestJS sur http://localhost:3000
npm run dev:backend

# Terminal 2 : Frontend Vue 3 sur http://localhost:5173
npm run dev:frontend
```

- **Frontend** : http://localhost:5173
- **API Santé** : http://localhost:3000/api/health
- **Swagger UI** : http://localhost:3000/api/docs

## Qualité & Tests

Les tests e2e utilisent `mongodb-memory-server` en mode isolé (`NODE_ENV=test` ignore `backend/.env` afin de ne jamais toucher la base distante).

```bash
# Tous les tests (Jest unit + Jest e2e + Vitest)
npm test

# Lint ESLint (backend + frontend)
npm run lint

# Vérification du formatage Prettier
npm run format:check

# Seed des données de démonstration (6 mois d'entrées/sorties)
npm run seed:demo
```

## Déploiement Production & Sauvegardes

- **Docker + Nginx** : `docker compose -f docker-compose.prod.yml up -d --build` (reverse proxy Nginx dans [deploy/nginx.conf](deploy/nginx.conf) avec `client_max_body_size 10m` pour `/api/imports/preview`).
- **PM2** : `npm run build` puis `pm2 start ecosystem.config.cjs`.
- **Sauvegarde MongoDB quotidienne (`mongodump`)** : planifier [deploy/backup-mongo.sh](deploy/backup-mongo.sh) via cron (ex. `0 2 * * * MONGO_URI="..." /app/deploy/backup-mongo.sh`).
