import type { NextConfig } from "next";

// Everything runs in the browser, so the site is exported as plain static files
// (the `out/` folder after `npm run build`). Host it anywhere: Vercel, Netlify,
// GitHub Pages. For GitHub Pages under /<repo>, set NEXT_PUBLIC_BASE_PATH=/<repo>.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true, // /words/index.html, so any static host serves /words
  basePath,
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
