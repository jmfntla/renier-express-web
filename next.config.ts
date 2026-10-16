import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: {
    // Styles arrive with the HTML instead of a render-blocking stylesheet request,
    // so text (and its fonts) can render sooner on slow phone connections.
    inlineCss: true,
  },
};

export default nextConfig;
