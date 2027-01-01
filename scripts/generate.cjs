// The JS driver client uses bundled WASM. Avoid downloading an unused native
// migration engine during install. Leave migrate deploy's engine resolution intact.
const { execFileSync } = require("node:child_process");
execFileSync(
  process.execPath,
  ["node_modules/prisma/build/index.js", "generate"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      PRISMA_SCHEMA_ENGINE_BINARY:
        process.env.PRISMA_SCHEMA_ENGINE_BINARY ||
        "node_modules/prisma/build/prisma_schema_build_bg.wasm",
    },
  },
);
