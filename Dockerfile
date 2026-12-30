# Finance Dashboard — works on Railway, Render, Fly.io, or any host
# that builds a Dockerfile. No dependencies to install (stdlib only).
FROM python:3.12-slim

WORKDIR /app

COPY app.py ./
COPY static ./static
COPY scripts ./scripts
COPY README.md ./README.md

RUN mkdir -p data/uploads

# App listens on $PORT (default 8000) on 0.0.0.0 — set by the host.
EXPOSE 8000
CMD ["python3", "-u", "app.py"]
