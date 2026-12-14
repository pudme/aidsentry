import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = join(here, "../public");
const appUrl = (process.env.APP_URL ?? "http://127.0.0.1:4318").replace(/\/$/, "");

const paths = [
  "/",
  "/how-it-works",
  "/pricing",
  "/quiz",
  "/about",
  "/security",
  "/terms",
  "/privacy",
  "/contact",
];

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths
  .map(
    (path) => `  <url>
    <loc>${appUrl}${path === "/" ? "/" : path}</loc>
  </url>`,
  )
  .join("\n")}
</urlset>
`;

const robots = `User-agent: *
Allow: /

Sitemap: ${appUrl}/sitemap.xml
`;

mkdirSync(publicDir, { recursive: true });
writeFileSync(join(publicDir, "sitemap.xml"), sitemap);
writeFileSync(join(publicDir, "robots.txt"), robots);
console.log(`Wrote sitemap.xml and robots.txt for ${appUrl}`);
