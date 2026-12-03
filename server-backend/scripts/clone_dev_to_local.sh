#!/usr/bin/env bash
# Copy the development database (the remote one in server-backend/.env) into a local MongoDB database.
# The remote database is only read. The connection string is never printed.
#
#   bash server-backend/scripts/clone_dev_to_local.sh              # -> local database rp_dev_fresh
#   bash server-backend/scripts/clone_dev_to_local.sh my_copy      # -> local database my_copy
#
# Needs mongodump/mongorestore (brew install mongodb-database-tools) and a local MongoDB on port 27017.
set -euo pipefail

TARGET_DB="${1:-rp_dev_fresh}"
LOCAL_URL="${LOCAL_URL:-mongodb://localhost:27017}"
ENV_FILE="$(cd "$(dirname "$0")/.." && pwd)/.env"

for tool in mongodump mongorestore mongosh; do
  command -v "$tool" >/dev/null || { echo "Missing $tool. Install: brew install mongodb-database-tools mongosh"; exit 1; }
done
[ -f "$ENV_FILE" ] || { echo "No $ENV_FILE"; exit 1; }

# Last non-empty value of a key in .env, without surrounding quotes.
env_value() { grep -E "^$1=" "$ENV_FILE" | cut -d= -f2- | tr -d '"'"'" | grep -v '^$' | tail -1 || true; }

SOURCE_URL="$(env_value DATABASE_URL)"
[ -n "$SOURCE_URL" ] || SOURCE_URL="$(env_value MONGODB_URL)"
SOURCE_DB="$(env_value DATABASE_NAME)"
SOURCE_DB="${SOURCE_DB:-resumeparser}"

[ -n "$SOURCE_URL" ] || { echo "No DATABASE_URL in $ENV_FILE"; exit 1; }
case "$SOURCE_URL" in
  *localhost*|*127.0.0.1*) echo "DATABASE_URL in .env is already local; nothing to clone."; exit 1 ;;
esac
[ "$TARGET_DB" != "$SOURCE_DB" ] || [ "$LOCAL_URL" != "$SOURCE_URL" ] || { echo "Source and target are the same"; exit 1; }

mongosh "$LOCAL_URL" --quiet --eval 'db.runCommand({ping:1})' >/dev/null || { echo "Local MongoDB is not running at $LOCAL_URL (brew services start mongodb-community)"; exit 1; }

DUMP_DIR="$(mktemp -d)"
trap 'rm -rf "$DUMP_DIR"' EXIT   # the dump holds candidate data: never leave it behind

echo "Reading remote database '$SOURCE_DB' (read only) ..."
mongodump --quiet --uri "$SOURCE_URL" --db "$SOURCE_DB" --out "$DUMP_DIR" 2>&1 | sed -E 's#mongodb(\+srv)?://[^ ]+#<hidden>#g'

echo "Writing local database '$TARGET_DB' (replaced if it exists) ..."
mongorestore --quiet --uri "$LOCAL_URL" --nsFrom "$SOURCE_DB.*" --nsTo "$TARGET_DB.*" --drop "$DUMP_DIR"

mongosh "$LOCAL_URL/$TARGET_DB" --quiet --eval '
  let total = 0;
  db.getCollectionNames().sort().forEach(c => {
    const n = db[c].countDocuments(); total += n;
    const none = db[c].countDocuments({company_id: {$in: [null, ""]}});
    print(c.padEnd(30), String(n).padStart(6), "   without company:", none);
  });
  print("TOTAL".padEnd(30), String(total).padStart(6));'

echo
echo "Done: local database '$TARGET_DB' is a copy of the development database."
