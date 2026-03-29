#!/bin/sh

echo "Starting Discord bot..."
node --enable-source-maps /home/runner/workspace/artifacts/discord-bot/dist/index.cjs &

echo "Starting API server..."
node --enable-source-maps /home/runner/workspace/artifacts/api-server/dist/index.mjs &

wait
