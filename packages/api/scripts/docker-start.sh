#!/bin/sh
set -eu

# Apply only reviewed migrations. Demo/sample seed data is never run here.
node packages/api/node_modules/prisma/build/index.js migrate deploy --schema packages/api/prisma/schema.prisma
exec node packages/api/dist/main.js
