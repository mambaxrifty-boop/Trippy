#!/bin/sh

echo "Starting Discord bot..."
node --enable-source-maps artifacts/discord-bot/dist/index.cjs &

echo "Starting API server..."
node --enable-source-maps artifacts/api-server/dist/index.mjs &

wait
