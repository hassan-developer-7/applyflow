import path from "node:path";
export default {
  outputFileTracingRoot: path.resolve(import.meta.dirname, "../.."),
  output: "standalone",
  devIndicators: false,
  poweredByHeader: false,
  agentRules: false,
  experimental: { cpus: 2, agentUpgrade: false },
};
