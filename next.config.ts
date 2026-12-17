import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdf-parse runs pdf.js, which loads its worker file at runtime; bundling
  // breaks that, so load both from node_modules as-is.
  serverExternalPackages: ["pdf-parse", "pdfjs-dist"],
};

export default nextConfig;
