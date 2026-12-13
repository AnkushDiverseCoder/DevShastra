#!/bin/bash
# Starts the API and the site in one container (see the Dockerfile at the repository root).
# If either program stops, the other is stopped too and the container exits, so Docker or Dokploy
# restarts it. tini -g passes stop signals (docker stop) to both.
#
# Ports and internal addresses are fixed here: both programs read PORT, so each gets its own.
set -u
APP_HOME="${APP_HOME:-/app}"

PORT=8080 SERVER_ADDRESS=127.0.0.1 WEB_INTERNAL_URL=http://127.0.0.1:3000 \
  java -jar "$APP_HOME/api/app.jar" &
api=$!

(cd "$APP_HOME/web" && PORT=3000 HOSTNAME=0.0.0.0 API_INTERNAL_URL=http://127.0.0.1:8080 \
  exec node server.js) &
web=$!

# Plain polling instead of `wait -n`, so the script behaves the same in any bash.
while kill -0 "$api" 2>/dev/null && kill -0 "$web" 2>/dev/null; do
  sleep 2
done

if kill -0 "$api" 2>/dev/null; then stopped=web; wait "$web"; else stopped=api; wait "$api"; fi
status=$?
echo "devshastra: the $stopped process stopped (exit $status); stopping the container" >&2
kill -TERM "$api" "$web" 2>/dev/null
wait
exit "$status"
