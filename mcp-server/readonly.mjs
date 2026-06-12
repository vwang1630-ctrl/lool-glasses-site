#!/usr/bin/env node
// Read-only MCP server for lool.work.
// Intended for LoolOS / Polsia-style operators. It exposes only GET tools and
// should be paired with an admin API token created with scope="read".

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const API_URL = process.env.LOOL_API_URL || "https://lool.work";
const TOKEN = process.env.LOOL_API_TOKEN;

if (!TOKEN) {
  console.error("[lool-readonly-mcp] Missing LOOL_API_TOKEN env var.");
  process.exit(1);
}

async function api(path) {
  const resp = await fetch(`${API_URL}${path}`, {
    method: "GET",
    headers: { authorization: `Bearer ${TOKEN}` },
  });
  const txt = await resp.text();
  let data = txt;
  try {
    data = txt ? JSON.parse(txt) : null;
  } catch {}
  if (!resp.ok) {
    const err = new Error(`GET ${path} → HTTP ${resp.status}`);
    err.status = resp.status;
    err.body = data;
    throw err;
  }
  return data;
}

function qs(params) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) {
    if (v == null || v === "") continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

const tools = [
  {
    name: "get_business_profile",
    description: "Return a concise static profile of lool.work and the safe operating boundary for LoolOS.",
    inputSchema: { type: "object", properties: {} },
    call: async () => ({
      site: "lool.work",
      business: "DTC eyewear store focused on modern reading glasses and prescription eyewear.",
      audience: "Overseas customers, especially age 45-60 readers/presbyopia users.",
      safety: "Read-only MCP. Do not change code, products, orders, prices, payments, Cloudflare, or D1.",
    }),
  },
  {
    name: "list_features",
    description: "Return known feature areas of lool.work for operating analysis.",
    inputSchema: { type: "object", properties: {} },
    call: async () => ({
      features: [
        "Public storefront with language-prefixed routes",
        "Product listing and product detail pages",
        "Lens selection wizard",
        "Prescription upload and OCR extraction",
        "Measure PD",
        "Virtual try-on",
        "Cart, favorites, checkout, Stripe payment",
        "OTP order/account lookup",
        "Blog and SEO pages",
        "Affiliate flow",
        "Admin dashboard",
        "Tracker workflow",
      ],
    }),
  },
  {
    name: "get_catalog_summary",
    description: "Read the public catalog API summary: products and lens options as seen by the storefront.",
    inputSchema: { type: "object", properties: {} },
    call: () => api("/api/catalog"),
  },
  {
    name: "list_products",
    description: "List admin products with colors[] inlined. Read-only.",
    inputSchema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["eyeglasses", "sunglasses", "accessory"] },
        q: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 200, default: 50 },
        offset: { type: "integer", minimum: 0, default: 0 },
        archived: { type: "integer", enum: [0, 1] },
      },
    },
    call: (args) => api(`/api/admin/products${qs(args)}`),
  },
  {
    name: "get_product",
    description: "Get one product with colors[]. Read-only.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    call: ({ id }) => api(`/api/admin/products/${encodeURIComponent(id)}`),
  },
  {
    name: "list_lens_skus",
    description: "List lens SKUs. Read-only.",
    inputSchema: {
      type: "object",
      properties: {
        brand_id: { type: "string" },
        prescription_type: { type: "string" },
        q: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 200, default: 50 },
        offset: { type: "integer", minimum: 0, default: 0 },
      },
    },
    call: (args) => api(`/api/admin/lens-skus${qs(args)}`),
  },
  {
    name: "list_lens_brands",
    description: "List lens brands. Read-only.",
    inputSchema: { type: "object", properties: {} },
    call: () => api("/api/admin/lens-brands"),
  },
  {
    name: "list_suppliers",
    description: "List suppliers. Read-only; intended for operational context, not mutation.",
    inputSchema: { type: "object", properties: { kind: { type: "string" }, inactive: { type: "integer", enum: [0, 1] } } },
    call: (args) => api(`/api/admin/suppliers${qs(args)}`),
  },
  {
    name: "list_orders",
    description: "List orders. Read-only. Use sparingly because rows can include customer data.",
    inputSchema: { type: "object", properties: { status: { type: "string" }, q: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 100, default: 20 }, offset: { type: "integer", minimum: 0, default: 0 } } },
    call: (args) => api(`/api/admin/orders${qs(args)}`),
  },
  {
    name: "get_order",
    description: "Get one order with items. Read-only. Use sparingly because it can include customer data.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    call: ({ id }) => api(`/api/admin/orders/${encodeURIComponent(id)}`),
  },
  {
    name: "list_shipments",
    description: "List shipments. Read-only.",
    inputSchema: { type: "object", properties: { status: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 100, default: 20 }, offset: { type: "integer", minimum: 0, default: 0 } } },
    call: (args) => api(`/api/admin/shipments${qs(args)}`),
  },
  {
    name: "list_prescriptions",
    description: "List prescription rows. Read-only metadata; does not fetch raw uploaded files.",
    inputSchema: { type: "object", properties: { source: { type: "string" }, email: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 100, default: 20 }, offset: { type: "integer", minimum: 0, default: 0 } } },
    call: (args) => api(`/api/admin/prescriptions${qs(args)}`),
  },
  {
    name: "get_home_banners",
    description: "Get home banners. Read-only.",
    inputSchema: { type: "object", properties: {} },
    call: () => api("/api/admin/home-banners"),
  },
  {
    name: "get_audience_banners",
    description: "Get audience-specific home banners. Read-only.",
    inputSchema: { type: "object", properties: {} },
    call: () => api("/api/admin/audience-banners"),
  },
  {
    name: "get_home_promo_banners",
    description: "Get home promo banners. Read-only.",
    inputSchema: { type: "object", properties: {} },
    call: () => api("/api/admin/home-promo-banners"),
  },
  {
    name: "get_home_ugc",
    description: "Get home UGC slots. Read-only.",
    inputSchema: { type: "object", properties: {} },
    call: () => api("/api/admin/home-ugc"),
  },
  {
    name: "list_blog_posts",
    description: "List blog posts from admin API. Read-only.",
    inputSchema: { type: "object", properties: { q: { type: "string" }, status: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 100, default: 50 }, offset: { type: "integer", minimum: 0, default: 0 } } },
    call: (args) => api(`/api/admin/blog${qs(args)}`),
  },
  {
    name: "get_blog_post",
    description: "Get a blog post. Read-only.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    call: ({ id }) => api(`/api/admin/blog/${encodeURIComponent(id)}`),
  },
  {
    name: "list_affiliates",
    description: "List affiliates. Read-only.",
    inputSchema: { type: "object", properties: { status: { type: "string" }, q: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 100, default: 50 }, offset: { type: "integer", minimum: 0, default: 0 } } },
    call: (args) => api(`/api/admin/affiliates${qs(args)}`),
  },
  {
    name: "query_audit_log",
    description: "Query audit log. Read-only.",
    inputSchema: { type: "object", properties: { resource_type: { type: "string" }, resource_id: { type: "string" }, admin_id: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 100, default: 50 }, offset: { type: "integer", minimum: 0, default: 0 } } },
    call: (args) => api(`/api/admin/audit-log${qs(args)}`),
  },
];

const toolMap = new Map(tools.map((t) => [t.name, t]));
const server = new Server({ name: "lool-work-readonly", version: "0.1.0" }, { capabilities: { tools: {} } });

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const tool = toolMap.get(req.params.name);
  if (!tool) return { isError: true, content: [{ type: "text", text: `Unknown tool: ${req.params.name}` }] };
  try {
    const result = await tool.call(req.params.arguments || {});
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  } catch (e) {
    const msg = e.status ? `HTTP ${e.status}\n${JSON.stringify(e.body, null, 2)}` : e.message || String(e);
    return { isError: true, content: [{ type: "text", text: msg }] };
  }
});

await server.connect(new StdioServerTransport());
console.error(`[lool-readonly-mcp] connected. API=${API_URL}, tools=${tools.length}`);
