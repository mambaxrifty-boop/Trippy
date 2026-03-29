#!/bin/sh

echo "Starting API server..."
node --enable-source-maps artifacts/api-server/dist/index.mjs &

wait
