// GET /sitemap.xml
// Dynamic XML sitemap for AI/search crawlers. Includes static informational
// pages + every non-archived product slug from D1. Output complies with the
// sitemap.org 0.9 spec.
//
// Filename uses TanStack's [.] escape so the literal "." in the URL path works.

import { createFileRoute } from "@tanstack/react-router";
import { getDB } from "@/server/db";
import { SUPPORTED_LANG_CODES } from "@/lib/i18n";

const SITE = "https://lool.work";

// Static, content-rich pages. Each is emitted × 10 languages with hreflang
// xhtml:link alternates so AI/search crawlers index the right language for
// the right region. The path here is the SUFFIX (without /$lang prefix).
const STATIC_PAGES: { path: string; changefreq?: string; priority?: number }[] = [
  { path: "/", changefreq: "daily", priority: 1.0 },
  { path: "/products", changefreq: "daily", priority: 0.9 },
  { path: "/presbyopia", changefreq: "weekly", priority: 0.9 },
  { path: "/myopia", changefreq: "weekly", priority: 0.9 },
  { path: "/try-on", changefreq: "monthly", priority: 0.7 },
  { path: "/measure-pd", changefreq: "monthly", priority: 0.6 },
  { path: "/find-your-fit", changefreq: "monthly", priority: 0.5 },
  { path: "/choose-eyeglasses", changefreq: "monthly", priority: 0.5 },
  { path: "/prescription-guide", changefreq: "monthly", priority: 0.5 },
  { path: "/help", changefreq: "weekly", priority: 0.7 },
  { path: "/blog", changefreq: "weekly", priority: 0.7 },
  { path: "/about", changefreq: "monthly", priority: 0.6 },
  { path: "/why-lool", changefreq: "monthly", priority: 0.6 },
  { path: "/promise", changefreq: "monthly", priority: 0.5 },
  { path: "/shipping-returns", changefreq: "monthly", priority: 0.5 },
  { path: "/education-discount", changefreq: "monthly", priority: 0.4 },
  { path: "/affiliate", changefreq: "monthly", priority: 0.4 },
  { path: "/refer", changefreq: "monthly", priority: 0.3 },
  { path: "/rewards", changefreq: "monthly", priority: 0.3 },
  { path: "/privacy", changefreq: "yearly", priority: 0.3 },
  { path: "/cookies", changefreq: "yearly", priority: 0.3 },
  { path: "/terms", changefreq: "yearly", priority: 0.3 },
  { path: "/accessibility", changefreq: "yearly", priority: 0.3 },
  { path: "/contact", changefreq: "yearly", priority: 0.4 },
];

/** Build hreflang alternate links block for one canonical path suffix. */
function alternatesForPath(suffix: string): string {
  const links = SUPPORTED_LANG_CODES.map(
    (l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE}/${l}${suffix}"/>`,
  );
  links.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}/en${suffix}"/>`);
  return links.join("\n");
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function urlEntry(opts: {
  loc: string;
  lastmod?: string;
  changefreq?: string;
  priority?: number;
  /** Path suffix used to emit hreflang alternates (omit for non-localizable URLs). */
  alternatesForSuffix?: string;
}): string {
  const parts = [`    <loc>${escapeXml(opts.loc)}</loc>`];
  if (opts.lastmod) parts.push(`    <lastmod>${opts.lastmod}</lastmod>`);
  if (opts.changefreq) parts.push(`    <changefreq>${opts.changefreq}</changefreq>`);
  if (typeof opts.priority === "number")
    parts.push(`    <priority>${opts.priority.toFixed(1)}</priority>`);
  if (opts.alternatesForSuffix) parts.push(alternatesForPath(opts.alternatesForSuffix));
  return `  <url>\n${parts.join("\n")}\n  </url>`;
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const db = getDB();
        const productsRes = await db
          .prepare(
            "SELECT slug, updated_at FROM products WHERE archived_at IS NULL ORDER BY updated_at DESC",
          )
          .all<{ slug: string; updated_at: number }>();
        const products = productsRes.results ?? [];

        const entries: string[] = [];
        // For each canonical URL, emit one <url> per language (10×) with the
        // full set of hreflang alternates inline. This is what AI/search
        // crawlers use to map (lang, region) → indexable URL.
        for (const p of STATIC_PAGES) {
          for (const lang of SUPPORTED_LANG_CODES) {
            entries.push(
              urlEntry({
                loc: `${SITE}/${lang}${p.path === "/" ? "/" : p.path}`,
                changefreq: p.changefreq,
                priority: p.priority,
                alternatesForSuffix: p.path === "/" ? "/" : p.path,
              }),
            );
          }
        }
        for (const p of products) {
          const lastmod = p.updated_at
            ? new Date(p.updated_at).toISOString().slice(0, 10)
            : undefined;
          for (const lang of SUPPORTED_LANG_CODES) {
            entries.push(
              urlEntry({
                loc: `${SITE}/${lang}/product/${p.slug}`,
                lastmod,
                changefreq: "weekly",
                priority: 0.8,
                alternatesForSuffix: `/product/${p.slug}`,
              }),
            );
          }
        }
        const xml =
          `<?xml version="1.0" encoding="UTF-8"?>\n` +
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
          entries.join("\n") +
          `\n</urlset>\n`;

        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=600, s-maxage=3600",
          },
        });
      },
    },
  },
});
