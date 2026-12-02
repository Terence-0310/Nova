#!/usr/bin/env bash
# Nova database helper for Linux/macOS (equivalent of the PowerShell scripts, core commands).
#   ./scripts/nova-db.sh setup|start|stop|migrate [db]|seed [--reset]|test|backup|restore <file>|health
set -euo pipefail
export MSYS_NO_PATHCONV=1   # Git Bash on Windows: do not rewrite /nova/... container paths
cd "$(dirname "$0")/.."
[ -f .env ] || { echo ".env not found: cp .env.example .env and set passwords"; exit 1; }
set -a; . ./.env; set +a
C=nova-postgres
psql_c() { local db=$1; shift; docker exec -i "$C" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$db" "$@"; }
flyway() { local db=$1 cmd=${2:-migrate}; shift 2 || shift $#; NOVA_DB_NAME=$db docker compose --profile tools run --rm flyway "$cmd" "$@"; }
seed_folder() {  # $1 = folder under database/, $2 = simulator file; one transaction as nova_migrator/nova_owner
  local args=(--single-transaction -f "$2")
  for f in database/$1/[0-9]*.sql; do args+=(-f "/nova/$f"); done
  docker exec -i -e PGOPTIONS="-c role=nova_owner" "$C" psql -X -q -v ON_ERROR_STOP=1 -U nova_migrator -d nova_dev "${args[@]}"
}
wait_healthy() { for _ in $(seq 60); do [ "$(docker inspect -f '{{.State.Health.Status}}' $C 2>/dev/null)" = healthy ] && return 0; sleep 2; done; echo "not healthy"; exit 1; }

case "${1:-}" in
  setup)
    docker compose up -d --build postgres; wait_healthy
    docker exec -i -e NOVA_MIGRATOR_PASSWORD -e NOVA_APP_PASSWORD -e NOVA_READONLY_PASSWORD "$C" \
      psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres -f /nova/database/config/bootstrap-cluster.sql
    flyway nova_dev migrate ;;
  start) docker compose up -d postgres; wait_healthy ;;
  stop)  docker compose stop postgres ;;
  migrate) flyway "${2:-nova_dev}" "${3:-migrate}" ;;
  seed)
    if [ "${2:-}" = "--reset" ]; then
      # v3 reproducible reset: recreate -> V018 -> v2 single-vendor history -> latest (V027 backfill) -> marketplace demo
      psql_c postgres -v dbname=nova_dev -f /nova/database/scripts/recreate-database.sql
      flyway nova_dev migrate -target=18
      seed_folder seeds/legacy-v2 /nova/database/seeds/legacy-v2/_nova_sim_v2.sql
    fi
    flyway nova_dev migrate
    seed_folder seeds /nova/database/tests/support/nova_sim.sql
    psql_c nova_dev -f /nova/database/queries/consistency_checks.sql ;;
  test)
    psql_c postgres -v dbname=nova_test -f /nova/database/scripts/recreate-database.sql
    flyway nova_test migrate
    psql_c nova_test -f /nova/database/tests/support/nova_sim.sql -f /nova/database/tests/support/test_helpers.sql \
      -f /nova/database/tests/fixtures/base_fixture.sql
    docker exec "$C" pg_prove -U postgres -d nova_test --verbose $(ls database/tests/*.sql | sed 's#^#/nova/#') ;;
  backup)
    f="nova_dev_$(date +%Y%m%d_%H%M%S).dump"
    docker exec "$C" pg_dump -U postgres -d nova_dev -Fc -Z 6 --exclude-schema=nova_sim -f "/backups/$f"
    (cd database/backup && sha256sum "$f" > "$f.sha256"); echo "database/backup/$f" ;;
  restore)
    f=$(basename "${2:?usage: restore <file.dump>}")
    psql_c postgres -v dbname=nova_restore_check -f /nova/database/scripts/recreate-database.sql
    docker exec "$C" pg_restore -U postgres -d nova_restore_check --exit-on-error --single-transaction "/backups/$f"
    psql_c nova_restore_check -f /nova/database/queries/consistency_checks.sql
    flyway nova_restore_check validate ;;
  health)
    docker exec "$C" pg_isready -U postgres -h 127.0.0.1
    psql_c nova_dev -At -c "select 'schema V'||max(version) from nova.flyway_schema_history where version is not null"
    psql_c nova_dev -f /nova/database/queries/consistency_checks.sql ;;
  *) echo "usage: $0 setup|start|stop|migrate [db] [cmd]|seed [--reset]|test|backup|restore <file>|health"; exit 2 ;;
esac
