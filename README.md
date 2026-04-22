# Sprocket

Configure AI agents that actually do things — browse the web, log in, download files, extract data, on a schedule.

## Stack

- Backend: FastAPI, SQLAlchemy (async), Alembic, APScheduler
- Agent: Claude via Anthropic SDK (tool use) + Playwright
- Database: Postgres
- Frontend: React + Vite
- Vault: Fernet-encrypted credentials

## Quick start

```bash
cp .env.example .env
# Fill ANTHROPIC_API_KEY; generate SPROCKET_SECRET_KEY:
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"

docker compose up --build
```

- UI: http://localhost:5173
- API: http://localhost:8000/docs
