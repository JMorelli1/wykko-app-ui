import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone",
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [
      {
        source: "/tournaments/:id/competitors",
        destination: "/competitors?tournamentId=:id",
        permanent: false,
      },
      {
        source: "/scorekeeper/tournaments/:id",
        destination: "/myevents?tournamentId=:id",
        permanent: false,
      },
    ];
  },
  turbopack: {
    rules: {
      // CSS Modules must use Next.js's native loader to preserve scoped exports.
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
