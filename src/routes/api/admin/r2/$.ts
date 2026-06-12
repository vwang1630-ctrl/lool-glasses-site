// GET /api/admin/r2/<key>  — serve an R2 PRODUCTS_BUCKET object as image/binary
// Public-read (no admin gate) so uploaded images can be referenced from the
// storefront. Object keys are nanoid-based so they're unguessable.

import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

export const Route = createFileRoute("/api/admin/r2/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const key = (params._splat ?? "").replace(/^\/+/, "");
        if (!key) return new Response("not found", { status: 404 });

        const bucket = (env as unknown as { PRODUCTS_BUCKET?: R2Bucket }).PRODUCTS_BUCKET;
        if (!bucket) return new Response("r2_binding_missing", { status: 500 });

        const obj = await bucket.get(key);
        if (!obj) return new Response("not found", { status: 404 });

        const headers = new Headers();
        const ct = obj.httpMetadata?.contentType ?? "application/octet-stream";
        headers.set("Content-Type", ct);
        headers.set("Cache-Control", "public, max-age=31536000, immutable");
        if (obj.etag) headers.set("ETag", obj.etag);

        return new Response(obj.body, { headers });
      },
    },
  },
});
