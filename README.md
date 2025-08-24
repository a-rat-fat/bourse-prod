
# Bourse Inter-Agence — V4 (exploitable)

Version **production** : PostgreSQL + API Keys + CRUD complet (sans Prisma), prête pour **OrbStack** et **Railway**.

## Points clés
- **Base PostgreSQL** (Railway plugin ou conteneur local).
- **API Keys**: `READ_API_KEY` (lecture) & `WRITE_API_KEY` (lecture+écriture).
- **CRUD**: Capacités, Besoins, Agences, Logs.
- **Export CSV**.
- **Auto-migration**: création des tables au démarrage.
- **Sans Prisma** (évite les soucis de Nixpacks/wasm).

## Démarrage local (sans Docker)
```bash
# 1) Lancer un Postgres local (ou via Docker)
# 2) Configurer server/.env (voir plus bas)
cd server && npm i
cd ../client && npm i && npm run build
cd ../server && npm start   # http://localhost:3000
```

## OrbStack / Docker
```bash
cp server/.env.example server/.env        # adapte DATABASE_URL, API keys
docker compose up --build                  # http://localhost:3000
```

## Railway
1. Crée le projet depuis GitHub.
2. Ajoute un **PostgreSQL** (plugin) → copie `DATABASE_URL` dans les variables du service web.
3. Ajoute `READ_API_KEY` et `WRITE_API_KEY` (de bonnes valeurs).
4. Déploie (Nixpacks détecte Node). Le `Procfile` lance `server/bootstrap.mjs` (build client + start API).

## Variables d'env (`server/.env`)
```env
PORT=3000

# Security
READ_API_KEY=read-demo-123
WRITE_API_KEY=write-demo-456

# DB
DATABASE_URL=postgresql://postgres:postgres@db:5432/bia

# Features
ALLOW_EXTERNAL=true        # API communes gouv
```

## API (headers)
Inclure `x-api-key: <clé>` dans les requêtes. Les opérations d'écriture nécessitent la **WRITE_API_KEY**.

Endpoints principaux:
- `GET /api/capacites` (R)
- `POST /api/capacites` (W)
- `PUT /api/capacites/:id` (W)
- `DELETE /api/capacites/:id` (W)
- Idem pour `/api/besoins` et `/api/agences`
- `GET /api/logs` (R), `POST /api/logs` (W)
- `GET /api/export/:kind.csv` (R)
- `GET /api/cities` & `GET /api/distance` (R)

Bon run !
