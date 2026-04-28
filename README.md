# Sprocket

Configure AI agents that actually do things — browse the web, log in, download files, extract data, on a schedule.

## Stack

- Backend: FastAPI, SQLAlchemy (async), Alembic, APScheduler
- Agent: Claude via Anthropic SDK (tool use) + Playwright
- Database: SQLite (dev) — portable types only, swap to Postgres later if needed
- Frontend: React + Vite
- Vault: Fernet-encrypted credentials

## Run locally

One-time setup:

```bash
cp .env.example .env
# Fill ANTHROPIC_API_KEY; generate SPROCKET_SECRET_KEY:
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"

# Backend
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -e .
playwright install chromium
alembic upgrade head
cd ..

# Frontend
cd frontend
npm install
cd ..
```

Run (two terminals):

```bash
# Terminal 1 — backend
cd backend && source .venv/bin/activate
uvicorn app.main:app --reload
```

```bash
# Terminal 2 — frontend
cd frontend && npm run dev
```

- UI: http://localhost:5173
- API: http://localhost:8000/docs

The SQLite file lands at `backend/sprocket.db`; screenshots at `backend/storage/screenshots/`.

## Docker

The `docker-compose.yml` and Dockerfiles are kept for eventual deployment but aren't the dev path — builds are heavy (Playwright + Chromium) and not worth it for local iteration.
