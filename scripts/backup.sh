#!/usr/bin/env bash
# GAME FIT 데이터베이스 백업 (PostgreSQL pg_dump)
# 사용법: DATABASE_URL=postgresql://... ./scripts/backup.sh [출력 폴더]
# Supabase 연결 문자열은 'Session pooler'(5432) 또는 직접 연결을 사용하세요 (트랜잭션 풀러 6543은 pg_dump 비권장).
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL 이 필요합니다}"
OUT_DIR="${1:-backups}"
mkdir -p "$OUT_DIR"
FILE="$OUT_DIR/gamefit-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump --format=custom --no-owner --no-privileges --schema=public "$DATABASE_URL" -f "$FILE"
echo "백업 완료: $FILE"
echo "복원: pg_restore --clean --if-exists --no-owner -d \"\$DATABASE_URL\" \"$FILE\""
