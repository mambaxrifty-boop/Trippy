#!/bin/bash
set -e

# Start the API server in the background
node --enable-source-maps artifacts/api-server/dist/index.mjs &
API_PID=$!

# Start the Discord bot in the background
node --enable-source-maps artifacts/discord-bot/dist/index.mjs &
BOT_PID=$!

# If either process exits, kill both and exit
wait_any() {
  wait -n $API_PID $BOT_PID
  EXIT_CODE=$?
  kill $API_PID $BOT_PID 2>/dev/null || true
  exit $EXIT_CODE
}

wait_any
