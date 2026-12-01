# Nova development/test PostgreSQL image.
# Base: official PostgreSQL 18.7 (Debian trixie). Version is pinned; never use "latest".
# Adds pgTAP + pg_prove so the automated database test suite can run inside the container.
# Production should use the plain official image (pgTAP is only installed into the test database).
ARG POSTGRES_IMAGE=postgres:18.7-trixie
FROM ${POSTGRES_IMAGE}

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      postgresql-18-pgtap=1.3.4-2.pgdg13+1 \
      libtap-parser-sourcehandler-pgtap-perl=3.37-1.pgdg130+1 \
 && rm -rf /var/lib/apt/lists/*
