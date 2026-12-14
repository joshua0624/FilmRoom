# Local FilmRoom backups

The macOS LaunchAgent checks at login and daily at 3:15 AM local time while the user is logged in. It skips snapshots less than 22 hours apart and retains the latest 30 automatic exports. Check backup.log for failures. The Mac needs network access and a signed-in Vercel CLI.

Use a private directory at ~/Library/Application Support/FilmRoom. Link it to the film-room project with the Vercel CLI. Copy the reviewed scripts/backup-filmroom.mjs there and install the plist from scripts in ~/Library/LaunchAgents/app.filmroom.backup.plist after replacing __HOME__ with your absolute home path. The plist assumes Apple Silicon Homebrew paths for Node 22+, Vercel and current libpq. Run node backup-filmroom.mjs from that directory to test, then load the plist with launchctl bootstrap gui/$(id -u) followed by its absolute path. Update the installed script separately when adding tables or enum types.

Backups/*.sql.gz contains private data in compressed, unencrypted form. Keep the directory private and out of Git. Each snapshot includes the 14 FilmRoom tables and NoteVisibility enum. It excludes migration history, roles and unrelated application tables in the shared database. The export buffer limit is 128 MiB.

## Restore drill

Use an empty disposable PostgreSQL database. Verify the destination before running from the private directory with a current psql client.

```sh
set -o pipefail
gzip -dc "$SNAPSHOT" | psql -X --single-transaction -v ON_ERROR_STOP=1 "$EMPTY_TEST_DATABASE_URL"
```

Compare season, roster, session, point and revision counts with the snapshot source. Never restore directly over the shared production database.
