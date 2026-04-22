FROM python:3.12-slim

WORKDIR /app

# Minimal system deps; `playwright install --with-deps` pulls the rest.
RUN apt-get update && apt-get install -y --no-install-recommends \
    wget ca-certificates gnupg \
    && rm -rf /var/lib/apt/lists/*

COPY pyproject.toml ./
RUN pip install --no-cache-dir -e .

# Chromium comes from Playwright's CloudFront CDN, not MCR.
RUN playwright install --with-deps chromium

COPY . .

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
