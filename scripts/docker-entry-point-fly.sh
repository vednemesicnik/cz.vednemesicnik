#!/bin/sh -ex

# Run db migrations
pnpm prisma:migrate:deploy

# Žádosti was Účty until #1585: its database takes the new name once, with its WAL files, before
# the server opens it. Nothing runs on the volume yet, so the three files move together.
if [ -e /data/ucty.sqlite ] && [ ! -e "$ZADOSTI_DATABASE_PATH" ]; then
  for suffix in '' -wal -shm; do
    if [ -e "/data/ucty.sqlite$suffix" ]; then
      mv "/data/ucty.sqlite$suffix" "$ZADOSTI_DATABASE_PATH$suffix"
    fi
  done
fi

# Start the server with the Sentry instrument, as `pnpm app:start-with-sentry` does. exec,
# and node rather than pnpm, so the stop signal reaches the server: neither sh nor pnpm
# passes it on, and the machine was killed instead of closing its connections.
exec node --enable-source-maps --import ./instrument.server.ts server.ts
