import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Screens renamed in the 2026-12 redesign. The query string carries over, so
  // old links to a folder or a note still open it.
  async redirects() {
    return [
      { source: "/dashboard", destination: "/inbox", permanent: false },
      { source: "/folders", destination: "/notes", permanent: false },
    ];
  },
};

export default nextConfig;
