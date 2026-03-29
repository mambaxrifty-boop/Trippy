#!/bin/sh

if mkdir /tmp/discord-bot.lock 2>/dev/null; then
  echo "Starting Discord bot..."
  node --enable-source-maps /home/runner/workspace/artifacts/discord-bot/dist/index.cjs &
else
  echo "Discord bot already started, skipping."
fi

echo "Starting API server..."
node --enable-source-maps /home/runner/workspace/artifacts/api-server/dist/index.mjs &

wait
