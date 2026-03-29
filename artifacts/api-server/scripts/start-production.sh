#!/bin/sh

if [ ! -f /tmp/discord-bot.lock ]; then
  touch /tmp/discord-bot.lock
  echo "Starting Discord bot..."
  node --enable-source-maps /home/runner/workspace/artifacts/discord-bot/dist/index.cjs &
else
  echo "Discord bot already started, skipping."
fi

echo "Starting API server..."
node --enable-source-maps /home/runner/workspace/artifacts/api-server/dist/index.mjs &

wait
