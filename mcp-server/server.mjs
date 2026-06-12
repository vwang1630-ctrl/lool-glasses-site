#!/usr/bin/env node
// MCP server for lool.work admin.
// Launched by Claude Code / Claude Desktop via stdio. Wraps the site's
// /api/admin/* REST endpoints with Bearer token auth.
//
// Env:
//   LOOL_API_URL    default: https://lool.work
//   LOOL_API_TOKEN  required. Format: lool_<base64url>
//
// See docs/mcp-admin.md for installation + the full tool list.

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const API_URL = process.env.LOOL_API_URL || "https://lool.work";
const TOKEN = process.env.LOOL_API_TOKEN;

if (!TOKEN) {
  console.error("[lool-mcp] Missing LOOL_API_TOKEN env var.");
  process.exit(1);
}

// ---- HTTP helper ----------------------------------------------------------

async function api(method, path, body) {
  const url = `${API_URL}${path}`;
  const init = {
    method,
    headers: { authorization: `Bearer ${TOKEN}` },
  };
  if (body !== undefined) {
    init.headers["content-type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  const resp = await fetch(url, init);
  let data = null;
  const txt = await resp.text();
  try {
    data = txt ? JSON.parse(txt) : null;
  } catch {
    data = txt;
  }
  if (!resp.ok) {
    const err = new Error(`${method} ${path} → HTTP ${resp.status}`);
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

// ---- Tool registry --------------------------------------------------------

const tools = [
  // ==================== DB inspect ====================
  {
    name: "list_tables",
    description: "List all D1 tables with row counts. Start here if you want to know what exists.",
    inputSchema: { type: "object", properties: {} },
    call: () => api("GET", "/api/admin/db/tables"),
  },
  {
    name: "query_table",
    description:
      'Paginated read-only view of a single table. For auditing, debugging, or answering "what\'s in X". Sensitive columns (password_hash, token_hash, code_hash) are redacted.',
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Table name (e.g. products, lens_skus, orders)" },
        limit: { type: "integer", minimum: 1, maximum: 200, default: 50 },
        offset: { type: "integer", minimum: 0, default: 0 },
        orderBy: { type: "string", description: "Column name to sort by (validated server-side)" },
        orderDir: { type: "string", enum: ["asc", "desc"], default: "asc" },
      },
      required: ["name"],
    },
    call: ({ name, ...rest }) =>
      api("GET", `/api/admin/db/tables/${encodeURIComponent(name)}${qs(rest)}`),
  },

  // ==================== Products ====================
  {
    name: "list_products",
    description:
      "List products with optional kind filter / search. Returns each product with its colors[] inlined.",
    inputSchema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["eyeglasses", "sunglasses", "accessory"] },
        q: { type: "string", description: "Substring match on id, slug, or name_json." },
        limit: { type: "integer", minimum: 1, maximum: 200, default: 50 },
        offset: { type: "integer", minimum: 0, default: 0 },
        archived: {
          type: "integer",
          enum: [0, 1],
          description: "Set to 1 to include archived products.",
        },
      },
    },
    call: (args) => api("GET", `/api/admin/products${qs(args)}`),
  },
  {
    name: "get_product",
    description: "Get a single product (full row, all columns) with its colors[].",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
    call: ({ id }) => api("GET", `/api/admin/products/${encodeURIComponent(id)}`),
  },
  {
    name: "create_product",
    description:
      "Create a new product. slug + product_kind + name{zh,en} + price_cents are required. All other fields optional and follow the products schema (shape, rim_type, lens_width_mm, etc.).",
    inputSchema: {
      type: "object",
      properties: {
        slug: { type: "string", description: "lowercase + dashes, 2-81 chars" },
        product_kind: { type: "string", enum: ["eyeglasses", "sunglasses", "accessory"] },
        name: {
          type: "object",
          description: 'Language map; zh and en required, e.g. {"zh":"圆框","en":"Round Frame"}',
        },
        price_cents: { type: "integer", minimum: 0 },
        original_price_cents: { type: "integer", minimum: 0 },
        currency: { type: "string", description: "Default USD" },
        categories: {
          type: "array",
          items: { type: "string", enum: ["presbyopia", "myopia"] },
          description:
            "Use-case tags; multi-value. A frame can be both presbyopia + myopia. Stored as categories_json. Empty array → NULL.",
        },
        shape: {
          type: "string",
          enum: [
            "Square",
            "Rectangle",
            "Cat eye",
            "Butterfly",
            "Round",
            "Geometric",
            "Aviator",
            "Browline",
            "Oval",
          ],
        },
        rim_type: { type: "string", enum: ["Full Rim", "Semi Rim", "Rimless"] },
        size_class: { type: "string", enum: ["Narrow", "Medium", "Wide", "Extra Wide", "Custom"] },
        thickness: { type: "string", enum: ["thin frame", "normal frame", "thick frame"] },
        material: { type: "string" },
        bridge_fit: { type: "string", enum: ["Universal Fit", "Low Fit", "Asian Fit"] },
        styles: {
          type: "array",
          items: { type: "string", enum: ["minimal", "business", "character", "classic"] },
          description: "Style tags; multi-value. Stored as styles_json. Empty array → NULL.",
        },
        supports_progressive: { type: "boolean" },
        supports_transitions: { type: "boolean" },
        is_frame_only_eligible: { type: "boolean" },
        supports_reader: { type: "boolean" },
        supports_single_vision: { type: "boolean" },
        supports_non_prescription: { type: "boolean" },
        spring_hinge: { type: "boolean" },
        adjustable_nosepads: { type: "boolean" },
        is_kids: { type: "boolean" },
        is_new: { type: "boolean" },
        bestseller: { type: "boolean" },
        lens_width_mm: { type: "integer" },
        bridge_mm: { type: "integer" },
        temple_mm: { type: "integer" },
        frame_width_mm: { type: "integer" },
        lens_height_mm: { type: "number" },
        weight_g: { type: "number" },
        intro: { type: "object", description: "Language map" },
        description: { type: "object", description: "Language map" },
        highlights: { type: "object", description: "Language map" },
        face_shape_tags: { type: "array", items: { type: "string" } },
        genders: { type: "array", items: { type: "string" } },
      },
      required: ["slug", "product_kind", "name", "price_cents"],
    },
    call: (args) => api("POST", "/api/admin/products", args),
  },
  {
    name: "update_product",
    description:
      "Patch fields on an existing product. Pass only the fields you want to change. Use `archived: true` to soft-archive.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        slug: { type: "string" },
        product_kind: { type: "string" },
        name: { type: "object" },
        intro: { type: "object" },
        description: { type: "object" },
        highlights: { type: "object" },
        face_shape_tags: { type: "array", items: { type: "string" } },
        genders: { type: "array", items: { type: "string" } },
        categories: {
          type: ["array", "null"],
          items: { type: "string", enum: ["presbyopia", "myopia"] },
          description: "Pass null or empty array to clear; otherwise full replacement.",
        },
        styles: {
          type: ["array", "null"],
          items: { type: "string", enum: ["minimal", "business", "character", "classic"] },
          description: "Pass null or empty array to clear; otherwise full replacement.",
        },
        material: { type: ["string", "null"] },
        currency: { type: ["string", "null"] },
        supplier_id: { type: ["string", "null"] },
        supplier_sku: { type: ["string", "null"] },
        shape: { type: ["string", "null"] },
        rim_type: { type: ["string", "null"] },
        size_class: { type: ["string", "null"] },
        thickness: { type: ["string", "null"] },
        bridge_fit: { type: ["string", "null"] },
        lens_width_mm: { type: ["integer", "null"] },
        bridge_mm: { type: ["integer", "null"] },
        temple_mm: { type: ["integer", "null"] },
        frame_width_mm: { type: ["integer", "null"] },
        lens_height_mm: { type: ["number", "null"] },
        weight_g: { type: ["number", "null"] },
        price_cents: { type: "integer", minimum: 0 },
        original_price_cents: { type: ["integer", "null"] },
        review_count: { type: "integer" },
        rating: { type: "number" },
        supports_progressive: { type: "boolean" },
        supports_transitions: { type: "boolean" },
        is_frame_only_eligible: { type: "boolean" },
        supports_reader: { type: "boolean" },
        supports_single_vision: { type: "boolean" },
        supports_non_prescription: { type: "boolean" },
        spring_hinge: { type: "boolean" },
        adjustable_nosepads: { type: "boolean" },
        is_kids: { type: "boolean" },
        is_new: { type: "boolean" },
        bestseller: { type: "boolean" },
        archived: { type: "boolean", description: "true → set archived_at = now; false → clear" },
      },
      required: ["id"],
    },
    call: ({ id, ...patch }) =>
      api("PATCH", `/api/admin/products/${encodeURIComponent(id)}`, patch),
  },
  {
    name: "delete_product",
    description:
      "Soft-archive a product (default; sets archived_at). Pass hard:true to delete the row entirely; order history items are preserved.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        hard: { type: "boolean", default: false },
      },
      required: ["id"],
    },
    call: ({ id, hard }) =>
      api("DELETE", `/api/admin/products/${encodeURIComponent(id)}${hard ? "?hard=1" : ""}`),
  },

  // ==================== Product colors ====================
  {
    name: "add_product_color",
    description:
      "Append a single color to a product. label requires zh+en at minimum; images is the ordered url list (index 0 = hero).",
    inputSchema: {
      type: "object",
      properties: {
        product_id: { type: "string" },
        color_id: { type: "string", description: "lowercase slug, ≤41 chars" },
        label: { type: "object", description: '{"zh":"…","en":"…"} — both required' },
        hex: { type: "string", description: "#RGB / #RRGGBB / #RRGGBBAA" },
        images: {
          type: "array",
          items: { type: "string" },
          description: "Ordered image URLs; ≥1 required",
        },
        tryon_image_url: { type: ["string", "null"] },
        sort_order: { type: "integer", default: 0 },
      },
      required: ["product_id", "color_id", "label", "hex", "images"],
    },
    call: ({ product_id, ...body }) =>
      api("POST", `/api/admin/products/${encodeURIComponent(product_id)}/colors`, body),
  },
  {
    name: "update_product_color",
    description: "Update an existing color row. Pass only fields to change.",
    inputSchema: {
      type: "object",
      properties: {
        product_id: { type: "string" },
        color_id: { type: "string" },
        label: { type: "object" },
        hex: { type: "string" },
        images: { type: "array", items: { type: "string" } },
        tryon_image_url: { type: ["string", "null"] },
        sort_order: { type: "integer" },
      },
      required: ["product_id", "color_id"],
    },
    call: ({ product_id, color_id, ...body }) =>
      api(
        "PATCH",
        `/api/admin/products/${encodeURIComponent(product_id)}/colors${qs({ color_id })}`,
        body,
      ),
  },
  {
    name: "delete_product_color",
    description: "Remove one color from a product.",
    inputSchema: {
      type: "object",
      properties: {
        product_id: { type: "string" },
        color_id: { type: "string" },
      },
      required: ["product_id", "color_id"],
    },
    call: ({ product_id, color_id }) =>
      api(
        "DELETE",
        `/api/admin/products/${encodeURIComponent(product_id)}/colors${qs({ color_id })}`,
      ),
  },
  {
    name: "replace_product_colors",
    description:
      "Replace ALL colors on a product (delete-all + bulk-insert). Use when reordering or doing wholesale edits.",
    inputSchema: {
      type: "object",
      properties: {
        product_id: { type: "string" },
        colors: {
          type: "array",
          items: {
            type: "object",
            properties: {
              color_id: { type: "string" },
              label: { type: "object" },
              hex: { type: "string" },
              images: { type: "array", items: { type: "string" } },
              tryon_image_url: { type: ["string", "null"] },
              sort_order: { type: "integer" },
            },
            required: ["color_id", "label", "hex", "images"],
          },
        },
      },
      required: ["product_id", "colors"],
    },
    call: ({ product_id, colors }) =>
      api("PUT", `/api/admin/products/${encodeURIComponent(product_id)}/colors`, colors),
  },

  // ==================== Lens SKUs ====================
  {
    name: "list_lens_skus",
    description:
      "List lens SKUs, optionally filter by brand_id, prescription_type, or search string.",
    inputSchema: {
      type: "object",
      properties: {
        brand_id: { type: "string" },
        prescription_type: {
          type: "string",
          enum: [
            "single-vision",
            "progressive",
            "reading",
            "non-prescription",
            "sunglasses-prescription",
            "sunglasses-non-prescription",
            "frame-only",
          ],
        },
        q: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 500, default: 200 },
        offset: { type: "integer", minimum: 0, default: 0 },
      },
    },
    call: (args) => api("GET", `/api/admin/lens-skus${qs(args)}`),
  },
  {
    name: "create_lens_sku",
    description:
      "Create a new lens SKU. id is the slug (caller-chosen). retail_cents is USD cents.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        brand_id: { type: "string" },
        brand_line: { type: ["string", "null"] },
        prescription_type: {
          type: "string",
          enum: [
            "single-vision",
            "progressive",
            "reading",
            "non-prescription",
            "sunglasses-prescription",
            "sunglasses-non-prescription",
            "frame-only",
          ],
        },
        category: {
          type: "string",
          enum: [
            "frame-only",
            "standard",
            "blue-light",
            "photochromic",
            "photochromic-blue-combo",
            "transitions",
            "driving",
            "color-tinted",
            "polarized",
            "classic-progressive",
          ],
        },
        refractive_index: { type: "number", description: "e.g. 1.56, 1.61, 1.67, 1.74" },
        is_premium_material: { type: "boolean" },
        colors: {
          type: "array",
          items: { type: "string" },
          description: "Color slug list. Empty/null → single default color.",
        },
        retail_cents: { type: "integer", minimum: 0 },
        cost_cny_cents: { type: ["integer", "null"] },
        supplier_id: { type: ["string", "null"] },
        supplier_sku: { type: ["string", "null"] },
        display_name_zh: { type: ["string", "null"] },
        display_name_en: { type: ["string", "null"] },
        description_zh: { type: ["string", "null"] },
        description_en: { type: ["string", "null"] },
        hero_img_url: { type: ["string", "null"] },
        recommended: { type: "boolean" },
        sph_min: { type: ["number", "null"] },
        sph_max: { type: ["number", "null"] },
        cyl_min: { type: ["number", "null"] },
        cyl_max: { type: ["number", "null"] },
        add_min: { type: ["number", "null"] },
        add_max: { type: ["number", "null"] },
        active: { type: "boolean", default: true },
        sort_order: { type: "integer" },
      },
      required: [
        "id",
        "brand_id",
        "prescription_type",
        "category",
        "refractive_index",
        "retail_cents",
      ],
    },
    call: (args) => api("POST", "/api/admin/lens-skus", args),
  },
  {
    name: "update_lens_sku",
    description: "Patch a lens SKU. Pass only fields to change.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        brand_id: { type: "string" },
        brand_line: { type: ["string", "null"] },
        prescription_type: { type: "string" },
        category: { type: "string" },
        refractive_index: { type: "number" },
        is_premium_material: { type: "boolean" },
        colors: { type: "array", items: { type: "string" } },
        retail_cents: { type: "integer", minimum: 0 },
        cost_cny_cents: { type: ["integer", "null"] },
        supplier_id: { type: ["string", "null"] },
        supplier_sku: { type: ["string", "null"] },
        display_name_zh: { type: ["string", "null"] },
        display_name_en: { type: ["string", "null"] },
        description_zh: { type: ["string", "null"] },
        description_en: { type: ["string", "null"] },
        hero_img_url: { type: ["string", "null"] },
        recommended: { type: "boolean" },
        sph_min: { type: ["number", "null"] },
        sph_max: { type: ["number", "null"] },
        cyl_min: { type: ["number", "null"] },
        cyl_max: { type: ["number", "null"] },
        add_min: { type: ["number", "null"] },
        add_max: { type: ["number", "null"] },
        active: { type: "boolean" },
        sort_order: { type: "integer" },
      },
      required: ["id"],
    },
    call: ({ id, ...patch }) =>
      api("PATCH", `/api/admin/lens-skus/${encodeURIComponent(id)}`, patch),
  },
  {
    name: "delete_lens_sku",
    description:
      "Soft-deactivate a lens SKU (default; flips active=0). Pass hard:true to delete the row.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        hard: { type: "boolean", default: false },
      },
      required: ["id"],
    },
    call: ({ id, hard }) =>
      api("DELETE", `/api/admin/lens-skus/${encodeURIComponent(id)}${hard ? "?hard=1" : ""}`),
  },

  // ==================== Lens brands ====================
  {
    name: "list_lens_brands",
    description: "List all lens brands.",
    inputSchema: { type: "object", properties: {} },
    call: () => api("GET", "/api/admin/lens-brands"),
  },
  {
    name: "create_lens_brand",
    description: "Create a lens brand. id is the slug; tier is optional positioning marker.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "lowercase slug" },
        name_zh: { type: "string" },
        name_en: { type: "string" },
        description_zh: { type: ["string", "null"] },
        description_en: { type: ["string", "null"] },
        hero_img_url: { type: ["string", "null"] },
        tier: {
          type: ["string", "null"],
          enum: ["budget", "mainstream", "premium", "luxury", null],
        },
        active: { type: "boolean", default: true },
        sort_order: { type: "integer" },
      },
      required: ["id", "name_zh", "name_en"],
    },
    call: (args) => api("POST", "/api/admin/lens-brands", args),
  },
  {
    name: "update_lens_brand",
    description: "Patch a lens brand.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        name_zh: { type: "string" },
        name_en: { type: "string" },
        description_zh: { type: ["string", "null"] },
        description_en: { type: ["string", "null"] },
        hero_img_url: { type: ["string", "null"] },
        tier: { type: ["string", "null"] },
        active: { type: "boolean" },
        sort_order: { type: "integer" },
      },
      required: ["id"],
    },
    call: ({ id, ...patch }) =>
      api("PATCH", `/api/admin/lens-brands/${encodeURIComponent(id)}`, patch),
  },
  {
    name: "delete_lens_brand",
    description: "Soft-deactivate a lens brand (default). hard:true deletes the row.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        hard: { type: "boolean", default: false },
      },
      required: ["id"],
    },
    call: ({ id, hard }) =>
      api("DELETE", `/api/admin/lens-brands/${encodeURIComponent(id)}${hard ? "?hard=1" : ""}`),
  },

  // ==================== Suppliers ====================
  {
    name: "list_suppliers",
    description: "List suppliers (default active only).",
    inputSchema: {
      type: "object",
      properties: {
        kind: {
          type: "string",
          enum: ["lens", "frame", "both", "accessory", "payment", "logistics"],
        },
        inactive: {
          type: "integer",
          enum: [0, 1],
          description: "Set to 1 to include inactive suppliers.",
        },
      },
    },
    call: (args) => api("GET", `/api/admin/suppliers${qs(args)}`),
  },
  {
    name: "create_supplier",
    description:
      'Create a supplier. id is a lowercase slug. For payment/logistics suppliers, set config (object) — e.g. {"provider":"airwallex","account_id":"..."} or {"carrier":"DHL","tracking_url":"..."}',
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        name_zh: { type: "string" },
        name_en: { type: "string" },
        kind: {
          type: "string",
          enum: ["lens", "frame", "both", "accessory", "payment", "logistics"],
        },
        contact_person: { type: ["string", "null"] },
        contact_email: { type: ["string", "null"] },
        contact_phone: { type: ["string", "null"] },
        shipping_address: { type: ["string", "null"] },
        payment_terms: { type: ["string", "null"] },
        lead_time_days: { type: ["integer", "null"] },
        notes: { type: ["string", "null"] },
        config: {
          type: ["object", "null"],
          description:
            "Provider-specific metadata (will be JSON-stringified into config_json column)",
        },
        active: { type: "boolean", default: true },
        sort_order: { type: "integer" },
      },
      required: ["id", "name_zh", "name_en", "kind"],
    },
    call: (args) => api("POST", "/api/admin/suppliers", args),
  },
  {
    name: "update_supplier",
    description:
      "Patch a supplier. To update provider config, pass config (object) or config_json (raw JSON string). Pass null/empty to clear.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        name_zh: { type: "string" },
        name_en: { type: "string" },
        kind: {
          type: "string",
          enum: ["lens", "frame", "both", "accessory", "payment", "logistics"],
        },
        contact_person: { type: ["string", "null"] },
        contact_email: { type: ["string", "null"] },
        contact_phone: { type: ["string", "null"] },
        shipping_address: { type: ["string", "null"] },
        payment_terms: { type: ["string", "null"] },
        notes: { type: ["string", "null"] },
        lead_time_days: { type: ["integer", "null"] },
        config: {
          type: ["object", "null"],
          description: "Provider-specific metadata; JSON-stringified into config_json",
        },
        config_json: {
          type: ["string", "null"],
          description: "Alternative: raw JSON string (must parse)",
        },
        active: { type: "boolean" },
        sort_order: { type: "integer" },
      },
      required: ["id"],
    },
    call: ({ id, ...patch }) =>
      api("PATCH", `/api/admin/suppliers/${encodeURIComponent(id)}`, patch),
  },
  {
    name: "delete_supplier",
    description: "Soft-deactivate a supplier. hard:true deletes the row.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        hard: { type: "boolean", default: false },
      },
      required: ["id"],
    },
    call: ({ id, hard }) =>
      api("DELETE", `/api/admin/suppliers/${encodeURIComponent(id)}${hard ? "?hard=1" : ""}`),
  },

  // ==================== Orders ====================
  {
    name: "list_orders",
    description:
      "Paginated order list. Filter by status or substring search across order_number / email.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["pending", "paid", "shipped", "delivered", "cancelled"] },
        q: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 200, default: 50 },
        offset: { type: "integer", minimum: 0, default: 0 },
      },
    },
    call: (args) => api("GET", `/api/admin/orders${qs(args)}`),
  },
  {
    name: "get_order",
    description: "Full order including order_items[] line entries.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "orders.id (NOT the customer-facing order_number)" },
      },
      required: ["id"],
    },
    call: ({ id }) => api("GET", `/api/admin/orders/${encodeURIComponent(id)}`),
  },
  {
    name: "update_order",
    description:
      "Update order status / payment metadata / shipping address. Server stamps paid_at/shipped_at/delivered_at/cancelled_at on first transition.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        status: { type: "string", enum: ["pending", "paid", "shipped", "delivered", "cancelled"] },
        payment_provider: { type: ["string", "null"] },
        payment_intent_id: { type: ["string", "null"] },
        payment_method: { type: ["string", "null"] },
        email: { type: "string" },
        ship_recipient: { type: "string" },
        ship_country: { type: "string" },
        ship_zip: { type: "string" },
        ship_address: { type: "string" },
        ship_phone: { type: "string" },
      },
      required: ["id"],
    },
    call: ({ id, ...patch }) => api("PATCH", `/api/admin/orders/${encodeURIComponent(id)}`, patch),
  },

  // ==================== Shipments ====================
  {
    name: "list_shipments",
    description: "Paginated shipment list. Joins orders for order_number/email/ship_country.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["pending", "in-transit", "delivered", "returned"] },
        limit: { type: "integer", minimum: 1, maximum: 200, default: 50 },
        offset: { type: "integer", minimum: 0, default: 0 },
      },
    },
    call: (args) => api("GET", `/api/admin/shipments${qs(args)}`),
  },
  {
    name: "create_shipment",
    description: "Attach a shipment to an order.",
    inputSchema: {
      type: "object",
      properties: {
        order_id: { type: "string" },
        carrier: { type: ["string", "null"] },
        tracking_number: { type: ["string", "null"] },
        status: {
          type: "string",
          enum: ["pending", "in-transit", "delivered", "returned"],
          default: "pending",
        },
      },
      required: ["order_id"],
    },
    call: (args) => api("POST", "/api/admin/shipments", args),
  },
  {
    name: "update_shipment",
    description:
      "Patch shipment status / carrier / tracking. Server stamps shipped_at on in-transit, delivered_at on delivered.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        status: { type: "string", enum: ["pending", "in-transit", "delivered", "returned"] },
        carrier: { type: ["string", "null"] },
        tracking_number: { type: ["string", "null"] },
      },
      required: ["id"],
    },
    call: ({ id, ...patch }) =>
      api("PATCH", `/api/admin/shipments/${encodeURIComponent(id)}`, patch),
  },
  {
    name: "delete_shipment",
    description:
      "Hard-delete a shipment row. Rare; usually you want update_shipment with status:returned instead.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
    call: ({ id }) => api("DELETE", `/api/admin/shipments/${encodeURIComponent(id)}`),
  },

  // ==================== Prescriptions ====================
  {
    name: "list_prescriptions",
    description: "Paginated prescription list. Filter by source or email substring.",
    inputSchema: {
      type: "object",
      properties: {
        source: { type: "string", enum: ["manual", "upload", "measure-pd", "readers"] },
        email: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 200, default: 50 },
        offset: { type: "integer", minimum: 0, default: 0 },
      },
    },
    call: (args) => api("GET", `/api/admin/prescriptions${qs(args)}`),
  },

  // ==================== Admin users ====================
  {
    name: "list_admin_users",
    description: "List admin users (no password_hash returned).",
    inputSchema: { type: "object", properties: {} },
    call: () => api("GET", "/api/admin/admin-users"),
  },
  {
    name: "create_admin_user",
    description: "Create a new admin user. Email + password (≥6 chars) + role required.",
    inputSchema: {
      type: "object",
      properties: {
        email: { type: "string" },
        password: { type: "string", description: "≥6 chars" },
        role: { type: "string", enum: ["owner", "staff"] },
      },
      required: ["email", "password", "role"],
    },
    call: (args) => api("POST", "/api/admin/admin-users", args),
  },
  {
    name: "update_admin_user",
    description:
      "Reset password / change role / toggle active. Server protects the last active owner from demotion.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        password: { type: "string", description: "≥6 chars to reset" },
        role: { type: "string", enum: ["owner", "staff"] },
        active: { type: "boolean" },
      },
      required: ["id"],
    },
    call: ({ id, ...patch }) =>
      api("PATCH", `/api/admin/admin-users/${encodeURIComponent(id)}`, patch),
  },
  {
    name: "delete_admin_user",
    description:
      "Soft-deactivate an admin user (default). hard:true deletes the row. Server refuses to remove the last active owner.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        hard: { type: "boolean", default: false },
      },
      required: ["id"],
    },
    call: ({ id, hard }) =>
      api("DELETE", `/api/admin/admin-users/${encodeURIComponent(id)}${hard ? "?hard=1" : ""}`),
  },

  // ==================== Home banners ====================
  {
    name: "get_home_banners",
    description: "List the configured home banners (joined with their featured product).",
    inputSchema: { type: "object", properties: {} },
    call: () => api("GET", "/api/admin/home-banners"),
  },
  {
    name: "set_home_banners",
    description:
      "Bulk-replace the home banner list (delete-all + insert). Max 8 banners; slot must be unique 1-8.",
    inputSchema: {
      type: "object",
      properties: {
        banners: {
          type: "array",
          maxItems: 8,
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              slot: { type: "integer", minimum: 1, maximum: 8 },
              product_id: { type: "string" },
              image_url: { type: "string" },
              subtitle_json: { type: ["object", "null"] },
              eyebrow_json: { type: ["object", "null"] },
              title_json: { type: ["object", "null"] },
              sub_json: { type: ["object", "null"] },
              active: { type: "boolean" },
              sort_order: { type: "integer" },
            },
            required: ["slot", "product_id", "image_url"],
          },
        },
      },
      required: ["banners"],
    },
    call: ({ banners }) => api("PUT", "/api/admin/home-banners", banners),
  },

  // ==================== Audit log ====================
  {
    name: "query_audit_log",
    description: "Read the admin audit log. Filter by resource_type, resource_id, or admin_id.",
    inputSchema: {
      type: "object",
      properties: {
        resource_type: {
          type: "string",
          description: "e.g. products / orders / lens_skus / admin_users",
        },
        resource_id: { type: "string" },
        admin_id: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 200, default: 50 },
        offset: { type: "integer", minimum: 0, default: 0 },
      },
    },
    call: (args) => api("GET", `/api/admin/audit-log${qs(args)}`),
  },
];

const toolMap = new Map(tools.map((t) => [t.name, t]));

// ---- MCP server plumbing --------------------------------------------------

const server = new Server(
  { name: "lool-work-admin", version: "0.1.0" },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const tool = toolMap.get(req.params.name);
  if (!tool) {
    return {
      isError: true,
      content: [{ type: "text", text: `Unknown tool: ${req.params.name}` }],
    };
  }
  try {
    const result = await tool.call(req.params.arguments || {});
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  } catch (e) {
    const msg = e.status
      ? `HTTP ${e.status}\n${JSON.stringify(e.body, null, 2)}`
      : e.message || String(e);
    return {
      isError: true,
      content: [{ type: "text", text: msg }],
    };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(`[lool-mcp] connected. API=${API_URL}, tools=${tools.length}`);
