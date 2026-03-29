#!/bin/sh
set -e

echo "Starting Discord bot..."
node --enable-source-maps /home/runner/workspace/artifacts/discord-bot/dist/index.cjs &
BOT_PID=$!

echo "Starting API server..."
node --enable-source-maps /home/runner/workspace/artifacts/api-server/dist/index.mjs &
API_PID=$!

cleanup() {
  echo "Shutting down..."
  kill $BOT_PID 2>/dev/null || true
  kill $API_PID 2>/dev/null || true
}

trap cleanup INT TERM

wait $API_PID
