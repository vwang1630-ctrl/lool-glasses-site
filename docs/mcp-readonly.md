# lool.work — Readonly MCP for LoolOS

This MCP server exposes a read-only view of `lool.work` for LoolOS / Polsia-style operators.
It is intentionally separate from the admin MCP.

## Boundary

Use this server for AI operating analysis, reports, tasks, and proposals.
Do not use it for code changes or production writes.

Pair it with an API token created with:

```json
{ "scope": "read" }
```

Server-side enforcement lives in `src/server/admin.ts`: a `scope='read'` Bearer token can only call `GET` / `HEAD` requests. Any `POST`, `PATCH`, `PUT`, or `DELETE` request returns `403 read_only_token` even if a client tries to call it directly.

## Create a Readonly Token

Use the admin API token endpoint while logged in as an admin:

```bash
curl -sS -X POST https://lool.work/api/admin/api-tokens \
  -H 'content-type: application/json' \
  -b /tmp/lool-cookies.txt \
  -d '{"name":"LoolOS readonly MCP","scope":"read"}'
```

The plaintext token is returned once. Store it in LoolOS / MCP client config as `LOOL_API_TOKEN`.

Existing tokens created before `0075_admin_api_token_scope.sql` default to `write`.

## Claude / MCP Config

```json
{
  "mcpServers": {
    "lool-readonly": {
      "command": "node",
      "args": ["/Users/lucas/code/DTCS/lool.work/mcp-server/readonly.mjs"],
      "env": {
        "LOOL_API_URL": "https://lool.work",
        "LOOL_API_TOKEN": "lool_xxxxx...readonly-token..."
      }
    }
  }
}
```

## Tools

Current readonly tools: 20.

- `get_business_profile`
- `list_features`
- `get_catalog_summary`
- `list_products`
- `get_product`
- `list_lens_skus`
- `list_lens_brands`
- `list_suppliers`
- `list_orders` — can include customer data; use sparingly
- `get_order` — can include customer data; use sparingly
- `list_shipments`
- `list_prescriptions` — metadata only; does not fetch raw RX files
- `get_home_banners`
- `get_audience_banners`
- `get_home_promo_banners`
- `get_home_ugc`
- `list_blog_posts`
- `get_blog_post`
- `list_affiliates`
- `query_audit_log`

## Notes

This is still broader than an ideal analytics-only interface because some admin GET endpoints contain operational details. For fully autonomous LoolOS runs, prefer future aggregate endpoints such as `get_order_metrics` and `get_conversion_snapshot`.
