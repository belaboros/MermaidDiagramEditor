#!/usr/bin/env sh
# Stop the Mermaid diagram editor dev server started by run.sh.
# Only stops the Vite process that runs from this repo's node_modules.
cd "$(dirname "$0")"
DIR="$(pwd -P)"

pids=$(ps -ax -o pid=,command= | grep -F "$DIR/node_modules/" | grep -F vite | grep -v grep | awk '{print $1}')

if [ -z "$pids" ]; then
  echo "Dev server is not running."
  exit 0
fi

echo "Stopping dev server (PID $(echo $pids))..."
kill $pids 2>/dev/null

# Give it a few seconds to exit, then force it.
i=0
while [ $i -lt 10 ]; do
  alive=""
  for p in $pids; do kill -0 "$p" 2>/dev/null && alive="$alive $p"; done
  [ -z "$alive" ] && { echo "Stopped."; exit 0; }
  sleep 0.5
  i=$((i + 1))
done

kill -9 $alive 2>/dev/null
echo "Stopped (forced)."
