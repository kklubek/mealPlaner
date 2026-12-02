#!/bin/sh
set -e

echo "[Start] Wykonywanie migracji bazy danych Prisma..."
prisma migrate deploy

echo "[Start] Uruchamianie serwera Planer Posiłków..."
exec node server.js
