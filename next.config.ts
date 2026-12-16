import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Don't generate AGENTS.md / CLAUDE.md on `next dev`.
  agentRules: false,

  // Lets a phone on the same wifi open the dev server. Development only —
  // `next build` and Vercel ignore this entirely. Set the computer's wifi
  // address as DEV_ORIGIN in .env.local.
  allowedDevOrigins: process.env.DEV_ORIGIN ? [process.env.DEV_ORIGIN] : [],

  // The Diwali promo is one plain HTML file in public/, served at /diwali.
  async rewrites() {
    return [{ source: "/diwali", destination: "/diwali.html" }];
  },
};

export default nextConfig;
