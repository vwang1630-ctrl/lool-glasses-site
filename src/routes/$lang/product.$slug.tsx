import { LangLink } from "@/components/LangLink";
import { createFileRoute, Link as TSLink, useNavigate, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import type { Product } from "@/data/products";
import { useI18n, shapeLabel, materialLabel } from "@/lib/i18n";
import { useCart } from "@/contexts/CartContext";
import { useFavorites } from "@/contexts/FavoritesContext";
import { ProductCard } from "@/components/product/ProductCard";
import { Button } from "@/components/ui/button";
import {
  LensFlowWizard,
  selectionToRxSnapshot,
  type LensFlowMode,
} from "@/components/product/LensFlowWizard";
import {
  Camera,
  Star,
  Check,
  Truck,
  RotateCcw,
  ShieldCheck,
  Upload,
  FileCheck2,
  Heart,
  Share2,
  Minus,
  Plus,
  ChevronRight,
  ChevronDown,
  Tag,
  Zap,
  Ruler,
  Eye,
  Sparkles,
  HeartPulse,
  BadgeCheck,
  Monitor,
  Sun,
  Layers,
  Car,
  Palette,
} from "lucide-react";
import { useState, useRef, useEffect, useMemo, type FormEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy, X, MessageCircle, Mail, Link2 } from "lucide-react";
import { toast } from "sonner";
import { FrameMeasurementsDiagram } from "@/components/product/FrameMeasurementsDiagram";
import { JsonLd, productSchema, breadcrumbSchema } from "@/lib/jsonld";
import { pickLang, pickLangArray } from "@/lib/lang";
import { finishDef, type FinishId } from "@/lib/color-palette";

function finishLabel(id: string, lang: string): string {
  return pickLang(finishDef(id as FinishId).label, lang);
}


// Per-color gallery (angle/side/folded) is now served from product_colors
// columns; no static asset table needed here.

interface ApiColor {
  id: string;
  label: Record<string, string>;
  hex: string;
  images: string[];
  tryonImageUrl: string | null;
}
interface ApiProduct {
  id: string;
  slug: string;
  productKind: "eyeglasses" | "sunglasses" | "accessory";
  categories: string[];
  styles: string[];
  material: string | null;
  finish?: string | null;
  shape: string | null;
  genders: string[];
  name: Record<string, string>;
  priceCents: number;
  originalPriceCents: number | null;
  weightG: number | null;
  rating: number;
  reviewCount: number;
  reviewQuality: number;
  reviewFit: number;
  reviewDesign: number;
  size: { lensWidth: number | null; bridge: number | null; temple: number | null };
  isNew: boolean;
  bestseller: boolean;
  supportsReader?: boolean;
  supportsSingleVision?: boolean;
  supportsProgressive?: boolean;
  supportsNonPrescription?: boolean;
  highlights: Record<string, string[]>;
  colors: ApiColor[];
}

function adaptProduct(p: ApiProduct): Product {
  const colors = p.colors.map((c) => ({
    id: c.id,
    label: c.label,
    hex: c.hex,
    images: c.images.length > 0 ? c.images : [""],
    tryonImageUrl: c.tryonImageUrl ?? c.images[0] ?? null,
  }));
  const framePng = colors[0]?.images[0] ?? "";
  const heroImg = framePng;
  const shape = (p.shape ?? "round").toLowerCase().replace(/\s+/g, "") as Product["shape"];
  const categories = (p.categories ?? []).filter(
    (c): c is "presbyopia" | "myopia" => c === "presbyopia" || c === "myopia",
  ) as Product["categories"];
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    categories,
    fashion: true,
    styles: (p.styles ?? []).filter(
      (s): s is "minimal" | "business" | "character" | "classic" =>
        s === "minimal" || s === "business" || s === "character" || s === "classic",
    ) as Product["styles"],
    material: (p.material ?? "acetate").toLowerCase() as Product["material"],
    finish: (p.finish ?? null) as Product["finish"],
    shape,
    genders: (p.genders.length ? p.genders : ["unisex"]) as Product["genders"],
    priceUSD: Math.round(p.priceCents / 100),
    originalPriceUSD:
      p.originalPriceCents != null ? Math.round(p.originalPriceCents / 100) : undefined,
    weightG: p.weightG ?? undefined,
    colors,
    rating: p.rating,
    reviewCount: p.reviewCount,
    reviewQuality: p.reviewQuality,
    reviewFit: p.reviewFit,
    reviewDesign: p.reviewDesign,
    highlights: p.highlights,
    size: {
      lensWidth: p.size.lensWidth ?? 0,
      bridge: p.size.bridge ?? 0,
      temple: p.size.temple ?? 0,
    },
    framePng,
    hero: heroImg,
    isNew: p.isNew,
    bestseller: p.bestseller,
    supportsReader: p.supportsReader ?? true,
    supportsSingleVision: p.supportsSingleVision ?? true,
    supportsProgressive: p.supportsProgressive ?? false,
    supportsNonPrescription: p.supportsNonPrescription ?? true,
  };
}

// Server function: reads D1 directly. createServerFn isolates the body to the
// server bundle (handler is stripped from client) — necessary because the
// catalog loader pulls in `cloudflare:workers` (env binding).
const fetchProductBySlug = createServerFn({ method: "GET" })
  .inputValidator((slug: unknown) => String(slug))
  .handler(async ({ data: slug }) => {
    const { loadProductBySlug } = await import("@/server/catalog-loader");
    return loadProductBySlug(slug);
  });

export const Route = createFileRoute("/$lang/product/$slug")({
  // SSR loader reads D1 via server function. Provides head() with dynamic
  // per-product title/description/og:image so search & AI crawlers see real
  // metadata in initial HTML. Component still does its own /api/catalog
  // fetch on mount to populate the "recommended" list.
  loader: async ({ params }) => {
    const product = await fetchProductBySlug({ data: params.slug });
    return { slug: params.slug, ssrProduct: product };
  },
  head: ({ loaderData }) => {
    const p = loaderData?.ssrProduct;
    if (!p) return { meta: [{ title: "lool — Product" }] };
    const name = p.name.en ?? p.name.zh ?? p.slug;
    const desc =
      p.description?.en ||
      p.description?.zh ||
      p.intro?.en ||
      p.intro?.zh ||
      `${name} — modern eyewear from lool. ${p.shape ?? ""} ${p.material ?? ""} frame, $${(p.priceCents / 100).toFixed(0)}.`.trim();
    const heroImg = p.colors[0]?.images[0];
    const ogImg = heroImg
      ? heroImg.startsWith("http")
        ? heroImg
        : `https://lool.work${heroImg}`
      : undefined;
    return {
      meta: [
        { title: `lool — ${name}` },
        { name: "description", content: desc },
        { property: "og:title", content: `lool — ${name}` },
        { property: "og:description", content: desc },
        { property: "og:type", content: "product" },
        ...(ogImg ? [{ property: "og:image", content: ogImg } as const] : []),
        ...(ogImg ? [{ name: "twitter:image", content: ogImg } as const] : []),
        { name: "twitter:title", content: `lool — ${name}` },
        { name: "twitter:description", content: desc },
      ],
    };
  },
  notFoundComponent: () => <NotFoundView />,
  component: ProductDetail,
});

function NotFoundView() {
  const { t } = useI18n();
  return (
    <div className="py-32 text-center">
      <p className="text-muted-foreground mb-4">{t("pdp.notFound")}</p>
      <LangLink to="/" className="text-primary underline">
        {t("pdp.goHome")}
      </LangLink>
    </div>
  );
}

const lensTypes = [
  { id: "single" as const, label: { zh: "单光", en: "Single vision" }, extra: 0 },
  { id: "blue" as const, label: { zh: "蓝光防护", en: "Blue-light" }, extra: 25 },
  { id: "progressive" as const, label: { zh: "渐进多焦", en: "Progressive" }, extra: 89 },
];
const lensIndex = [
  { id: "1.56" as const, label: "1.56", extra: 0 },
  { id: "1.61" as const, label: "1.61 thin", extra: 20 },
  { id: "1.67" as const, label: "1.67 ultra-thin", extra: 45 },
];

type RxMode = "single" | "reading" | "frameOnly";
const COATINGS = [
  { id: "bluelight" as const, key: "rx.coating.bluelight", extra: 12 },
  { id: "uv" as const, key: "rx.coating.uv", extra: 8 },
  { id: "antiglare" as const, key: "rx.coating.antiglare", extra: 10 },
  { id: "scratch" as const, key: "rx.coating.scratch", extra: 6 },
] as const;

type ProductReview = {
  id: string;
  name: string;
  age?: string;
  rating: number;
  quality: number;
  fit: number;
  design: number;
  text: string;
  createdAt: string;
  verified?: boolean;
};

type ReviewStats = {
  average: number;
  count: number;
  distribution: { stars: number; count: number; pct: number }[];
  subRatings: { label: string; value: number }[];
};

type ReviewInput = Pick<
  ProductReview,
  "name" | "rating" | "quality" | "fit" | "design" | "text"
> & {
  age?: string;
};

type ReviewAggregates = {
  rating: number;
  reviewCount: number;
  reviewQuality: number;
  reviewFit: number;
  reviewDesign: number;
};

function clampReviewScore(value: number) {
  if (!Number.isFinite(value)) return 5;
  return Math.min(5, Math.max(1, Math.round(value)));
}

function buildReviewStats(
  aggregates: ReviewAggregates,
  reviews: ProductReview[],
  labels: { quality: string; fit: string; design: string },
): ReviewStats {
  const distribution: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const review of reviews) {
    distribution[clampReviewScore(review.rating)] += 1;
  }
  const distributionCount = reviews.length;

  return {
    average: aggregates.reviewCount > 0 ? aggregates.rating : 0,
    count: aggregates.reviewCount,
    distribution: [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: distribution[stars],
      pct: distributionCount > 0 ? Math.round((distribution[stars] / distributionCount) * 100) : 0,
    })),
    subRatings: [
      { label: labels.quality, value: aggregates.reviewQuality },
      { label: labels.fit, value: aggregates.reviewFit },
      { label: labels.design, value: aggregates.reviewDesign },
    ],
  };
}

function ProductDetail() {
  const { slug, ssrProduct } = Route.useLoaderData();
  const [state, setState] = useState<
    | { kind: "loading" }
    | { kind: "loaded"; product: Product; recommended: Product[] }
    | { kind: "notfound" }
  >({ kind: "loading" });

  // SSR-time JSON-LD. Built from the loader's product data so AI / search
  // crawlers see Product + Breadcrumb structured data on initial HTML — even
  // though the React UI only fully renders after the client /api/catalog
  // fetch resolves.
  const ssrSchemas = ssrProduct
    ? {
        product: productSchema({
          slug: ssrProduct.slug,
          name: ssrProduct.name,
          description: ssrProduct.description,
          intro: ssrProduct.intro,
          priceCents: ssrProduct.priceCents,
          originalPriceCents: ssrProduct.originalPriceCents,
          rating: ssrProduct.rating,
          reviewCount: ssrProduct.reviewCount,
          categories: ssrProduct.categories,
          shape: ssrProduct.shape,
          material: ssrProduct.material,
          colors: ssrProduct.colors.map((c) => ({
            id: c.id,
            label: c.label,
            images: c.images,
          })),
          hero: ssrProduct.colors[0]?.images[0] ?? null,
        }),
        breadcrumb: breadcrumbSchema([
          { name: "Home", url: "https://lool.work/" },
          {
            name: ssrProduct.categories.includes("presbyopia")
              ? "Reading Glasses"
              : "Everyday Eyeglasses",
            url: `https://lool.work/${ssrProduct.categories.includes("presbyopia") ? "presbyopia" : "myopia"}`,
          },
          {
            name: ssrProduct.name.en ?? ssrProduct.name.zh ?? ssrProduct.slug,
            url: `https://lool.work/product/${ssrProduct.slug}`,
          },
        ]),
      }
    : null;

  useEffect(() => {
    let alive = true;
    fetch("/api/catalog", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { products: ApiProduct[] }) => {
        if (!alive) return;
        const api = d.products.find((p) => p.slug === slug);
        if (!api) {
          setState({ kind: "notfound" });
          return;
        }
        const product = adaptProduct(api);
        const recommended = d.products
          .filter(
            (p) =>
              p.slug !== slug &&
              ((api.categories ?? []).length === 0 ||
                (p.categories ?? []).some((c) => api.categories.includes(c))),
          )
          .slice(0, 4)
          .map(adaptProduct);
        setState({ kind: "loaded", product, recommended });
      })
      .catch(() => {
        if (alive) setState({ kind: "notfound" });
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  const body =
    state.kind === "loading" ? (
      <div className="mx-auto max-w-7xl px-6 lg:px-8 py-16">
        <div className="grid lg:grid-cols-2 gap-10">
          <div className="aspect-square rounded-2xl bg-secondary/40 animate-pulse" />
          <div className="space-y-4">
            <div className="h-8 w-3/4 bg-secondary/50 rounded animate-pulse" />
            <div className="h-4 w-1/2 bg-secondary/40 rounded animate-pulse" />
            <div className="h-12 w-1/3 bg-secondary/40 rounded animate-pulse" />
            <div className="h-32 w-full bg-secondary/30 rounded animate-pulse" />
          </div>
        </div>
      </div>
    ) : state.kind === "notfound" ? (
      <NotFoundView />
    ) : (
      <ProductDetailRendered product={state.product} recommended={state.recommended} />
    );

  return (
    <>
      {ssrSchemas && (
        <>
          <JsonLd schema={ssrSchemas.product} />
          <JsonLd schema={ssrSchemas.breadcrumb} />
        </>
      )}
      {body}
    </>
  );
}

function ProductDetailRendered({
  product,
  recommended,
}: {
  product: Product;
  recommended: Product[];
}) {
  const { t, lang, contentLang, localizeProductName, localizeColorName } = useI18n();
  const { add } = useCart();
  const { has: isFav, toggle: toggleFav } = useFavorites();
  const navigate = useNavigate();
  const [type, setType] = useState<(typeof lensTypes)[number]["id"]>(
    product.categories.includes("presbyopia") ? "single" : "single",
  );
  const [idx, setIdx] = useState<(typeof lensIndex)[number]["id"]>("1.61");
  const [rxMode, setRxMode] = useState<RxMode>(
    product.categories.includes("presbyopia") ? "reading" : "single",
  );
  const [coatings, setCoatings] = useState<string[]>(["bluelight", "uv"]);
  const [uploaded, setUploaded] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  type ColorOpt = {
    id: string;
    label: { zh: string; en: string };
    hex: string;
    images: string[];
    tryonImageUrl?: string | null;
  };
  const colors: ColorOpt[] = product.colors ?? [
    {
      id: "default",
      label: { zh: "默认", en: "Default" },
      hex: "#444",
      images: [product.framePng],
    },
  ];
  const [colorId, setColorId] = useState(colors[0].id);
  const activeColor = colors.find((c) => c.id === colorId) ?? colors[0];
  // Localized display strings for the active product + color. PDP shows the
  // active language for every lang in LANGUAGES (not just zh/en), unlike the
  // raw product.name[contentLang] which only carries en+zh.
  const displayProductName = localizeProductName(product.slug, pickLang(product.name, contentLang));
  const displayActiveColor = localizeColorName(
    activeColor.label.en,
    pickLang(activeColor.label, contentLang),
  );
  const [activeImg, setActiveImg] = useState(0);
  const mobileGalleryRef = useRef<HTMLDivElement>(null);
  // Reset mobile carousel to the first frame whenever color changes — without
  // this the user lands on slide 3 of the new color's gallery after swiping
  // and changing the swatch.
  useEffect(() => {
    setActiveImg(0);
    const el = mobileGalleryRef.current;
    if (el) el.scrollTo({ left: 0, behavior: "instant" as ScrollBehavior });
  }, [colorId]);
  const [qty, setQty] = useState(1);
  const [tab, setTab] = useState<"details" | "description" | "lens" | "shipping" | "reviews">(
    "details",
  );
  const [showLensFlow, setShowLensFlow] = useState(false);
  const [wizardMode, setWizardMode] = useState<LensFlowMode | null>(null);
  const [openCard, setOpenCard] = useState<"prescription" | "guarantees" | null>("prescription");
  const [shareOpen, setShareOpen] = useState(false);
  const [sizeChartOpen, setSizeChartOpen] = useState(false);
  const [heartBurst, setHeartBurst] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied">("idle");
  // Mobile viewport-locks the PDP: image carousel + action panel always
  // visible. Tabs (Details / Description / Lens / Shipping / Reviews) +
  // recommended products live in a slide-up sheet opened from the panel.
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  // Hero-image zoom (PC hover): origin = % position of cursor inside the
  // image container, null while not hovered. Touch devices never fire
  // mousemove so the image stays in its un-zoomed state — users on phones
  // still get the native pinch-to-zoom gesture.
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number } | null>(null);
  // Per-color gallery from DB. Ordered list, [0] is the hero.
  const gallery = activeColor.images.length > 0 ? activeColor.images : [product.framePng];
  const liked = isFav(product.id);
  const [backendReviews, setBackendReviews] = useState<ProductReview[]>([]);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewAggregates, setReviewAggregates] = useState<ReviewAggregates>({
    rating: product.rating,
    reviewCount: product.reviewCount,
    reviewQuality: product.reviewQuality,
    reviewFit: product.reviewFit,
    reviewDesign: product.reviewDesign,
  });

  useEffect(() => {
    setReviewAggregates({
      rating: product.rating,
      reviewCount: product.reviewCount,
      reviewQuality: product.reviewQuality,
      reviewFit: product.reviewFit,
      reviewDesign: product.reviewDesign,
    });
  }, [
    product.id,
    product.rating,
    product.reviewCount,
    product.reviewQuality,
    product.reviewFit,
    product.reviewDesign,
  ]);

  useEffect(() => {
    let alive = true;
    setBackendReviews([]);
    setReviewError(null);
    fetch(`/api/products/${encodeURIComponent(product.id)}/reviews`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { reviews?: ProductReview[] }) => {
        if (!alive) return;
        setBackendReviews(Array.isArray(data.reviews) ? data.reviews : []);
      })
      .catch(() => {
        if (alive) setReviewError(lang === "zh" ? "评价加载失败。" : "Reviews failed to load.");
      });
    return () => {
      alive = false;
    };
  }, [lang, product.id]);

  const reviewStats = useMemo(
    () =>
      buildReviewStats(reviewAggregates, backendReviews, {
        quality: t("pdp.reviews.quality"),
        fit: t("pdp.reviews.fit"),
        design: t("pdp.reviews.design"),
      }),
    [backendReviews, reviewAggregates, t],
  );
  const visibleReviews = backendReviews;
  const reviewAverageText = reviewStats.average.toFixed(1).replace(/\.0$/, "");

  const submitReview = async (input: ReviewInput) => {
    setReviewSubmitting(true);
    setReviewError(null);
    try {
      const response = await fetch(`/api/products/${encodeURIComponent(product.id)}/reviews`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await response.json().catch(() => ({}))) as {
        reviews?: ProductReview[];
        aggregates?: ReviewAggregates;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || String(response.status));
      }
      setBackendReviews(Array.isArray(data.reviews) ? data.reviews : []);
      if (data.aggregates) setReviewAggregates(data.aggregates);
      toast.success(lang === "zh" ? "评价已提交" : "Review submitted");
    } catch {
      setReviewError(
        lang === "zh" ? "评价提交失败，请稍后再试。" : "Review failed. Please try again.",
      );
      throw new Error("review_failed");
    } finally {
      setReviewSubmitting(false);
    }
  };

  // Frame Color block — single row of swatches. Rendered twice on the page:
  // once on mobile directly under the swipe carousel (so the user can swap
  // colors without scrolling past title/price), and once on desktop in its
  // normal info-column position. Same state, same JSX, different visibility.
  const frameColorPicker =
    colors.length > 1 ? (
      <>
        <div className="text-sm mb-3">
          <span className="font-semibold">{t("pdp.frameColor")}: </span>
          <span className="text-foreground/80">{displayActiveColor}</span>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {colors.map((c) => {
            const active = colorId === c.id;
            const colorLabel = localizeColorName(c.label.en, pickLang(c.label, contentLang));
            return (
              <button
                key={c.id}
                onClick={() => setColorId(c.id)}
                title={colorLabel}
                aria-label={colorLabel}
                className={`relative shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-md overflow-hidden border-2 bg-secondary/40 transition-smooth ${active ? "border-primary shadow-soft" : "border-transparent hover:border-border"}`}
              >
                <img
                  src={c.images[0] ?? ""}
                  alt={colorLabel}
                  className="absolute inset-0 w-full h-full object-cover object-center"
                  loading="lazy"
                />
              </button>
            );
          })}
        </div>
      </>
    ) : null;

  // PDP header price = frame price only. Lens upgrades are picked + priced
  // inside LensFlowWizard from real /api/lens/skus data, not here. The
  // legacy lensTypes / lensIndex / COATINGS arrays at the top of this file
  // are pre-wizard mock and were inflating the headline number by ~+$40
  // (1.61 thin +$20 + bluelight +$12 + uv +$8 defaults).
  const isFrameOnly = rxMode === "frameOnly";
  const lensExtra = 0;
  const total = product.priceUSD * qty;

  const toggleCoating = (id: string) =>
    setCoatings((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const onUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      setUploaded(f.name);
      toast.success(t("rx.uploaded"));
    }
  };

  const onAdd = () => {
    for (let i = 0; i < qty; i++)
      add({ product, qty: 1, colorId, lens: { type, index: idx, extraUSD: lensExtra } });
    toast.success(t("product.addedToCart"));
  };
  const onBuy = () => {
    add({ product, qty: 1, colorId, lens: { type, index: idx, extraUSD: lensExtra } });
    navigate({ to: `/${lang}/checkout` });
  };

  // JSON-LD lives at the parent ProductDetail level (built from SSR loader
  // data) so structured data is in initial HTML for crawlers.

  return (
    <>
      {/* MOBILE — normal document flow. The previous fixed viewport layer
          left a blank screen below the action panel on taller phones/tablets,
          because product details lived in a separate sheet. Keeping the
          mobile PDP in-flow lets the page end where the visible content ends. */}
      <div className="md:hidden bg-background">
        {/* Image carousel — square (width = height) */}
        <div className="relative w-full aspect-square bg-white overflow-hidden shrink-0">
          <div
            ref={mobileGalleryRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              const next = Math.round(el.scrollLeft / el.clientWidth);
              if (next !== activeImg && next >= 0 && next < gallery.length) {
                setActiveImg(next);
              }
            }}
            className="absolute inset-0 flex overflow-x-auto snap-x snap-mandatory scrollbar-hide"
          >
            {gallery.map((src, i) => (
              <div key={i} className="snap-center shrink-0 w-screen h-full bg-white">
                {/* object-cover (not contain) so the photo fills the carousel
                    slot — otherwise tall portraits get letterboxed top/bottom
                    and the NEW / -8% badges, counter pill, and Try-on
                    overlays end up floating on white margin instead of on
                    the image itself. */}
                <img
                  src={src}
                  alt={`${displayProductName} ${i + 1}`}
                  className="w-full h-full object-cover"
                  loading={i === 0 ? "eager" : "lazy"}
                />
              </div>
            ))}
          </div>
          {/* Badges top-left */}
          <div className="absolute top-3 left-3 flex flex-col gap-1.5 items-start pointer-events-none">
            {product.isNew && (
              <span className="bg-primary text-primary-foreground text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-full">
                {t("pdp.badge.new")}
              </span>
            )}
            {product.originalPriceUSD && product.originalPriceUSD > product.priceUSD && (
              <span className="bg-destructive text-destructive-foreground text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-full">
                -{Math.round((1 - product.priceUSD / product.originalPriceUSD) * 100)}%
              </span>
            )}
          </div>
          {/* Counter pill bottom-left */}
          {gallery.length > 1 && (
            <div className="absolute bottom-3 left-3 bg-black/55 text-white text-[11px] font-medium px-2.5 py-1 rounded-full tabular-nums">
              {Math.min(activeImg, gallery.length - 1) + 1} / {gallery.length}
            </div>
          )}
          {/* AR Try-On bottom-right */}
          <LangLink
            to="/try-on"
            search={{ frame: product.slug } as never}
            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 bg-card/95 backdrop-blur px-3.5 py-1.5 rounded-full text-xs font-medium shadow-soft"
          >
            <Camera className="w-3.5 h-3.5" /> {t("product.tryon")}
          </LangLink>
        </div>

        {/* Bottom action panel — always visible */}
        <div
          className="shrink-0 bg-background border-t border-border"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          {/* Title + price row */}
          <div className="px-4 pt-3 flex items-center justify-between gap-3">
            <h1 className="text-base font-semibold truncate min-w-0">{displayProductName}</h1>
            <div className="shrink-0 flex items-baseline gap-1.5">
              <span className="text-lg font-bold">${total}</span>
              {product.originalPriceUSD && product.originalPriceUSD > product.priceUSD && (
                <span className="text-xs line-through text-muted-foreground">
                  ${product.originalPriceUSD}
                </span>
              )}
            </div>
          </div>

          {/* Color swatches (compact) */}
          {colors.length > 1 && (
            <div className="px-4 pt-2">
              <div className="flex gap-1.5 overflow-x-auto scrollbar-hide pb-1">
                {colors.map((c) => {
                  const active = colorId === c.id;
                  const colorLabel = localizeColorName(c.label.en, pickLang(c.label, contentLang));
                  return (
                    <button
                      key={c.id}
                      onClick={() => setColorId(c.id)}
                      title={colorLabel}
                      aria-label={colorLabel}
                      className={`relative shrink-0 w-12 h-12 rounded-md overflow-hidden border-2 bg-secondary/40 transition-smooth ${active ? "border-primary shadow-soft" : "border-transparent"}`}
                    >
                      <img
                        src={c.images[0] ?? ""}
                        alt={colorLabel}
                        className="absolute inset-0 w-full h-full object-cover object-center"
                        loading="lazy"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* CTA buttons */}
          <div className="px-4 pt-2 flex gap-2">
            <Button
              onClick={() => setWizardMode("frameOnly")}
              variant="outline"
              className="flex-1 h-11 rounded-full text-sm font-semibold border-2"
            >
              {t("rx.mode.frameOnly")}
            </Button>
            <Button
              onClick={() => setWizardMode("lenses")}
              className="flex-[1.6] h-11 rounded-full text-sm font-semibold shadow-soft"
            >
              {t("pdp.selectLens")}
            </Button>
          </div>

          {/* Detail tabs trigger */}
          <button
            onClick={() => setMobileSheetOpen(true)}
            className="w-full mt-2 border-t border-border px-4 py-2.5 flex items-center justify-between text-xs text-foreground/70 active:bg-secondary/40"
          >
            <span className="truncate">
              {t("pdp.tabs.details")} · {t("pdp.tabs.description")} · {t("pdp.tabs.reviews")}
            </span>
            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>

      {/* DESKTOP layout — md+ keeps the existing two-column page unchanged.
          Mobile-only blocks inside (gallery, color picker) stay for code
          locality but are inert here because this wrapper is hidden on
          mobile. */}
      <div className="hidden md:block mx-auto max-w-7xl px-6 lg:px-8 pt-10 pb-10">
        <nav className="hidden md:block text-xs text-muted-foreground mb-6">
          <LangLink to="/" className="hover:text-primary">
            {t("nav.home")}
          </LangLink>{" "}
          /{" "}
          <LangLink
            to={product.categories.includes("presbyopia") ? "/presbyopia" : "/myopia"}
            className="hover:text-primary"
          >
            {product.categories.includes("presbyopia") ? t("nav.presbyopia") : t("nav.myopia")}
          </LangLink>{" "}
          / <span className="text-foreground">{displayProductName}</span>
        </nav>

        <div className="grid lg:grid-cols-2 gap-12 lg:items-start">
          {/* Gallery — sticky so it stays aligned while right column scrolls the page */}
          <div className="lg:sticky lg:top-6 lg:self-start">
            {/* Mobile gallery — full-bleed swipe carousel with counter pill +
              AR Try-On overlay. Matches the zeelool mobile PDP pattern so
              the hero frame gets the full screen width instead of being
              squeezed by the vertical thumb rail. */}
            <div className="md:hidden -mx-6">
              <div className="relative">
                <div
                  ref={mobileGalleryRef}
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    const next = Math.round(el.scrollLeft / el.clientWidth);
                    if (next !== activeImg && next >= 0 && next < gallery.length) {
                      setActiveImg(next);
                    }
                  }}
                  className="flex overflow-x-auto snap-x snap-mandatory scrollbar-hide"
                >
                  {gallery.map((src, i) => (
                    <div key={i} className="snap-center shrink-0 w-screen aspect-square bg-white">
                      <img
                        src={src}
                        alt={`${displayProductName} ${i + 1}`}
                        className="w-full h-full object-contain"
                        loading={i === 0 ? "eager" : "lazy"}
                      />
                    </div>
                  ))}
                </div>
                {/* Badges top-left */}
                <div className="absolute top-3 left-3 flex flex-col gap-1.5 items-start pointer-events-none">
                  {product.isNew && (
                    <span className="bg-primary text-primary-foreground text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-full">
                      {t("pdp.badge.new")}
                    </span>
                  )}
                  {product.originalPriceUSD && product.originalPriceUSD > product.priceUSD && (
                    <span className="bg-destructive text-destructive-foreground text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-full">
                      -{Math.round((1 - product.priceUSD / product.originalPriceUSD) * 100)}%
                    </span>
                  )}
                </div>
                {/* Counter pill bottom-left (e.g. "2 / 6") */}
                {gallery.length > 1 && (
                  <div className="absolute bottom-3 left-3 bg-black/55 text-white text-[11px] font-medium px-2.5 py-1 rounded-full tabular-nums">
                    {Math.min(activeImg, gallery.length - 1) + 1} / {gallery.length}
                  </div>
                )}
                {/* AR Try-On bottom-right */}
                <LangLink
                  to="/try-on"
                  search={{ frame: product.slug } as never}
                  className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 bg-card/95 backdrop-blur px-3.5 py-1.5 rounded-full text-xs font-medium shadow-soft"
                >
                  <Camera className="w-3.5 h-3.5" /> {t("product.tryon")}
                </LangLink>
              </div>
            </div>

            {/* Mobile-only color picker — sits directly under the swipe
              carousel so the user can swap colors without scrolling past
              title/price. Desktop renders the same picker in the info column. */}
            {frameColorPicker && <div className="md:hidden mt-5">{frameColorPicker}</div>}

            {/* Desktop gallery — vertical thumb rail + zoomable main image */}
            <div className="hidden md:flex gap-3">
              {/* Vertical thumbnail strip on the left (zeelool-style) */}
              {gallery.length > 1 && (
                <div className="flex flex-col gap-2 w-16 shrink-0">
                  {gallery.map((src, i) => (
                    <button
                      key={i}
                      onClick={() => setActiveImg(i)}
                      className={`aspect-square rounded-lg overflow-hidden border-2 transition-smooth bg-secondary/40 ${
                        Math.min(activeImg, gallery.length - 1) === i
                          ? "border-primary"
                          : "border-transparent hover:border-border"
                      }`}
                      aria-label={`${displayProductName} ${i + 1}`}
                    >
                      <img
                        src={src}
                        alt={`${displayProductName} ${i + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
              {/* Main image — hover anywhere on PC to zoom into that point
                (cursor-zoom-in). Touch devices skip the JS zoom and keep
                native pinch-to-zoom on the underlying image. */}
              <div
                className="relative aspect-square flex-1 rounded-3xl overflow-hidden cursor-zoom-in bg-white shadow-card"
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setZoomOrigin({
                    x: ((e.clientX - rect.left) / rect.width) * 100,
                    y: ((e.clientY - rect.top) / rect.height) * 100,
                  });
                }}
                onMouseLeave={() => setZoomOrigin(null)}
              >
                {product.isNew && (
                  <span className="absolute top-4 left-4 z-10 bg-primary text-primary-foreground text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-full pointer-events-none">
                    {t("pdp.badge.new")}
                  </span>
                )}
                {product.originalPriceUSD && product.originalPriceUSD > product.priceUSD && (
                  <span
                    className="absolute top-4 left-4 z-10 mt-0 bg-destructive text-destructive-foreground text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-full pointer-events-none"
                    style={{ marginTop: product.isNew ? "32px" : 0 }}
                  >
                    -{Math.round((1 - product.priceUSD / product.originalPriceUSD) * 100)}%
                  </span>
                )}
                <img
                  src={gallery[Math.min(activeImg, gallery.length - 1)] ?? product.framePng}
                  alt={displayProductName}
                  className="w-full h-full object-contain transition-transform duration-150 ease-out will-change-transform"
                  style={
                    zoomOrigin
                      ? {
                          transform: "scale(2.5)",
                          transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                        }
                      : undefined
                  }
                />
                <LangLink
                  to="/try-on"
                  search={{ frame: product.slug } as never}
                  className="absolute top-4 right-4 inline-flex items-center gap-1.5 bg-card/95 backdrop-blur px-4 py-2 rounded-full text-xs font-medium hover:bg-card transition-smooth shadow-soft"
                >
                  <Camera className="w-3.5 h-3.5" /> {t("product.tryon")}
                </LangLink>
              </div>
            </div>
          </div>

          {/* Info */}
          <div>
            {/* Title row with rating immediately under (Zeelool-style) */}
            <div className="flex items-start justify-between gap-3">
              <div>
                {product.fashion && (
                  <span className="inline-block text-[10px] uppercase tracking-[0.2em] text-primary mb-2">
                    {t("product.fashionTag")}
                  </span>
                )}
                <h1 className="text-3xl md:text-4xl font-semibold font-display leading-none -mt-1">
                  {displayProductName}
                </h1>
                <p className="text-sm text-muted-foreground mt-1.5 capitalize">
                  {shapeLabel(product.shape, t)} · {materialLabel(product.material, t)}
                  {product.finish ? ` · ${finishLabel(product.finish, contentLang)}` : ""} ·{" "}
                  {product.categories.includes("presbyopia")
                    ? t("nav.presbyopia")
                    : t("nav.myopia")}
                </p>
              </div>
              <div className="flex gap-1 shrink-0">
                <button
                  onClick={() => {
                    const wasLiked = liked;
                    toggleFav(product.id);
                    if (!wasLiked) {
                      setHeartBurst(true);
                      setTimeout(() => setHeartBurst(false), 700);
                    }
                    toast.success(wasLiked ? t("favorites.removed") : t("favorites.added"), {
                      action: !wasLiked
                        ? {
                            label: t("pdp.fav.viewAction"),
                            onClick: () => navigate({ to: `/${lang}/favorites` }),
                          }
                        : undefined,
                    });
                  }}
                  className="relative w-10 h-10 rounded-full border border-border hover:border-primary/50 flex items-center justify-center transition-smooth overflow-visible"
                  aria-label={liked ? t("pdp.unfav") : t("pdp.fav")}
                >
                  <Heart
                    className={`w-4 h-4 transition-transform ${liked ? "fill-primary text-primary" : ""} ${heartBurst ? "animate-heart-pop" : ""}`}
                  />
                  {heartBurst && (
                    <>
                      <span className="pointer-events-none absolute inset-0 rounded-full bg-primary/20 animate-ping" />
                      {[0, 60, 120, 180, 240, 300].map((deg) => (
                        <span
                          key={deg}
                          className="pointer-events-none absolute left-1/2 top-1/2 w-1.5 h-1.5 rounded-full bg-primary animate-heart-particle"
                          style={{ ["--angle" as never]: `${deg}deg` }}
                        />
                      ))}
                    </>
                  )}
                </button>
                <button
                  onClick={() => setShareOpen(true)}
                  className="w-10 h-10 rounded-full border border-border hover:border-primary/50 flex items-center justify-center transition-smooth"
                  aria-label={t("pdp.share")}
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Rating row */}
            <div className="flex items-center gap-3 mt-3 text-sm">
              <div className="flex items-center gap-0.5 text-amber-500">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`w-3.5 h-3.5 ${i < Math.round(reviewStats.average) ? "fill-amber-500" : "fill-muted text-muted"}`}
                  />
                ))}
              </div>
              <span className="text-foreground font-medium">{reviewAverageText}</span>
              <span className="text-muted-foreground">
                ({reviewStats.count} {t("product.reviews")})
              </span>
            </div>

            {/* Price block — large, Zeelool-style */}
            <div className="mt-5">
              <div className="flex items-baseline gap-3">
                <p className="text-2xl font-bold text-foreground">${total}</p>
                {product.originalPriceUSD && (
                  <p className="text-base line-through text-muted-foreground">
                    ${product.originalPriceUSD}
                  </p>
                )}
                {product.originalPriceUSD && product.originalPriceUSD > product.priceUSD && (
                  <span className="text-xs font-semibold font-display bg-destructive/10 text-destructive px-2 py-1 rounded">
                    -{Math.round((1 - product.priceUSD / product.originalPriceUSD) * 100)}%{" "}
                    {t("pdp.discount.off")}
                  </span>
                )}
              </div>
            </div>

            {/* Size — Zeelool-style: label + dimension string + Size chart link */}
            <div className="mt-6">
              <div className="flex items-center justify-between">
                <div className="text-sm">
                  <span className="font-semibold">{t("pdp.size.label")}: </span>
                  <span className="text-foreground/80">
                    {t("pdp.size.medium")} ({product.size.lensWidth}-{product.size.bridge}-
                    {product.size.temple} mm)
                  </span>
                </div>
                <button
                  onClick={() => setSizeChartOpen(true)}
                  className="text-xs text-foreground/70 inline-flex items-center gap-1 hover:text-primary transition-smooth"
                >
                  {t("pdp.size.chart")} <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Frame Color (desktop) — mobile renders the same picker directly
              below the image carousel; this copy is hidden there. */}
            {frameColorPicker && <div className="hidden md:block mt-6">{frameColorPicker}</div>}

            {/* Primary CTAs — Select Lenses + Frame Only. Hidden on mobile
              because the same buttons live in a sticky bottom bar (see end
              of component) so the user always has a single, reachable CTA. */}
            <div className="mt-6 hidden md:grid grid-cols-2 gap-3">
              <Button
                size="lg"
                onClick={() => setWizardMode("lenses")}
                className="rounded-full h-14 text-base font-semibold shadow-soft"
              >
                {t("pdp.selectLens")}
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={() => setWizardMode("frameOnly")}
                className="rounded-full h-14 text-base font-semibold border-2"
              >
                {t("rx.mode.frameOnly")}
              </Button>
            </div>
            <div className="mt-2 flex items-center justify-center gap-x-4 gap-y-1 flex-wrap text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Zap className="w-3 h-3" /> {t("pdp.inStock")}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Tag className="w-3 h-3" /> {t("pdp.promo.line1")}
              </span>
            </div>

            {/* Collapsible Services & Guarantees card */}
            <div className="mt-3 rounded-2xl border border-border overflow-hidden">
              <button
                onClick={() => setOpenCard((c) => (c === "guarantees" ? null : "guarantees"))}
                className="w-full flex items-center justify-between px-5 py-4 hover:bg-secondary/30 transition-smooth"
              >
                <span className="text-sm font-semibold">{t("pdp.guarantees.title")}</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${openCard === "guarantees" ? "rotate-180" : ""}`}
                />
              </button>
              {openCard === "guarantees" && (
                <div className="px-5 pb-5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
                  {[
                    { Icon: BadgeCheck, label: t("pdp.g.fsa") },
                    { Icon: Truck, label: t("pdp.g.shipping") },
                    { Icon: RotateCcw, label: t("pdp.g.returns") },
                    { Icon: ShieldCheck, label: t("pdp.g.warranty") },
                    { Icon: HeartPulse, label: t("pdp.g.delivery") },
                  ].map(({ Icon, label }) => (
                    <div key={label} className="flex items-center gap-2 text-foreground/80">
                      <Icon className="w-4 h-4 text-primary shrink-0" strokeWidth={1.5} />
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Detail tabs */}
        <div className="mt-16 border-t border-border pt-10">
          <div className="flex flex-wrap gap-1 border-b border-border mb-8">
            {(["details", "description", "lens", "shipping", "reviews"] as const).map((id) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`px-5 py-3 text-sm font-medium border-b-2 -mb-px transition-smooth ${tab === id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
              >
                {t(`pdp.tabs.${id}` as never)}
                {id === "reviews" && (
                  <span className="ml-1.5 text-xs text-muted-foreground">
                    ({reviewStats.count})
                  </span>
                )}
              </button>
            ))}
          </div>

          <div>
            {tab === "details" && (
              <div className="rounded-2xl bg-secondary/30 p-6 md:p-10">
                <div className="grid lg:grid-cols-[1fr_1fr_1.4fr] gap-8 lg:gap-12 text-sm">
                  {/* Column 1 — frame attributes */}
                  <dl className="space-y-4">
                    {[
                      [t("pdp.sku"), product.id.toUpperCase()],
                      [t("pdp.specs.shape"), shapeLabel(product.shape, t)],
                      [t("pdp.size.label"), t("pdp.size.medium")],
                      [t("pdp.specs.frameMaterial"), materialLabel(product.material, t)],
                      ...(product.finish
                        ? [
                            [
                              contentLang === "zh" ? "工艺" : "Finish",
                              finishLabel(product.finish, contentLang),
                            ],
                          ]
                        : []),
                      [t("pdp.specs.rim"), t("pdp.specs.rimFull")],
                      [
                        t("pdp.specs.progressive"),
                        product.categories.includes("presbyopia")
                          ? t("pdp.specs.yes")
                          : t("pdp.specs.no"),
                      ],
                      [t("pdp.specs.springHinge"), t("pdp.specs.no")],
                      [t("pdp.specs.adjustableNosepads"), t("pdp.specs.no")],
                    ].map(([k, v]) => (
                      <div key={k} className="grid grid-cols-[140px_1fr] gap-3">
                        <dt className="text-muted-foreground">{k}:</dt>
                        <dd className="text-foreground font-semibold capitalize">{v}</dd>
                      </div>
                    ))}
                  </dl>

                  {/* Column 2 — measurements */}
                  <dl className="space-y-4">
                    {[
                      [t("pdp.specs.weight"), product.weightG ? `${product.weightG} g` : "19.1 g"],
                      [
                        t("pdp.specs.frameWidth"),
                        `${product.size.lensWidth * 2 + product.size.bridge + 5} mm`,
                      ],
                      [t("pdp.specs.bridgeFit"), t("pdp.specs.universalFit")],
                      [t("product.lensWidth"), `${product.size.lensWidth} mm`],
                      [t("product.bridge"), `${product.size.bridge} mm`],
                      [
                        t("pdp.specs.lensHeight"),
                        `${Math.round(product.size.lensWidth * 0.78)} mm`,
                      ],
                      [t("product.temple"), `${product.size.temple} mm`],
                      [t("pdp.specs.rxRange"), "-20.00 ~ +10.00"],
                      [t("pdp.specs.pdRange"), "54 ~ 78"],
                    ].map(([k, v]) => (
                      <div key={k} className="grid grid-cols-[140px_1fr] gap-3">
                        <dt className="text-muted-foreground">{k}:</dt>
                        <dd className="text-foreground font-semibold">{v}</dd>
                      </div>
                    ))}
                  </dl>

                  {/* Column 3 — measurement diagram (live from product.size) */}
                  <div className="flex flex-col items-center justify-center">
                    <FrameMeasurementsDiagram
                      lensWidth={product.size.lensWidth}
                      bridge={product.size.bridge}
                      temple={product.size.temple}
                      shape={product.shape}
                      className="max-w-md"
                    />
                  </div>
                </div>

                {/* Spec-tab gallery removed: redundant with main hero + thumbnails. */}
              </div>
            )}

            {tab === "description" && (
              <div className="space-y-10 text-sm text-foreground/80 leading-relaxed">
                <div className="grid md:grid-cols-2 gap-8 items-center">
                  <div className="space-y-4">
                    <p>{t("pdp.details.body")}</p>
                    <p>{t("pdp.desc.body")}</p>
                    <ul className="grid gap-2 pt-2">
                      {pickLangArray(product.highlights, contentLang).map((h: string) => (
                        <li key={h} className="flex items-start gap-2">
                          <Check className="w-4 h-4 text-primary mt-0.5 shrink-0" /> {h}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <figure className="space-y-2">
                      <div className="rounded-2xl overflow-hidden bg-secondary/30 border border-border aspect-[4/3]">
                        <img
                          src={activeColor.views?.front ?? activeColor.views?.angle ?? gallery[0]}
                          alt={t("pdp.gallery.front")}
                          className="w-full h-full object-cover"
                          loading="lazy"
                          width={1024}
                          height={768}
                        />
                      </div>
                      <figcaption className="text-xs text-muted-foreground text-center uppercase tracking-wider">
                        {t("pdp.gallery.front")}
                      </figcaption>
                    </figure>
                    <figure className="space-y-2">
                      <div className="rounded-2xl overflow-hidden bg-secondary/30 border border-border aspect-[4/3]">
                        <img
                          src={activeColor.views?.side ?? gallery[1] ?? gallery[0]}
                          alt={t("pdp.gallery.side")}
                          className="w-full h-full object-cover"
                          loading="lazy"
                          width={1024}
                          height={768}
                        />
                      </div>
                      <figcaption className="text-xs text-muted-foreground text-center uppercase tracking-wider">
                        {t("pdp.gallery.side")}
                      </figcaption>
                    </figure>
                  </div>
                </div>
              </div>
            )}

            {tab === "lens" && (
              <div className="space-y-6 text-sm text-foreground/80 leading-relaxed">
                <p>{t("pdp.lens.body")}</p>
                <div className="grid sm:grid-cols-2 gap-x-8 gap-y-6 pt-2">
                  {[
                    {
                      Icon: Monitor,
                      titleKey: "pdp.lens.feat.blue.title",
                      descKey: "pdp.lens.feat.blue.desc",
                    },
                    {
                      Icon: Sun,
                      titleKey: "pdp.lens.feat.photo.title",
                      descKey: "pdp.lens.feat.photo.desc",
                    },
                    {
                      Icon: Layers,
                      titleKey: "pdp.lens.feat.polar.title",
                      descKey: "pdp.lens.feat.polar.desc",
                    },
                    {
                      Icon: Car,
                      titleKey: "pdp.lens.feat.driving.title",
                      descKey: "pdp.lens.feat.driving.desc",
                    },
                    {
                      Icon: Palette,
                      titleKey: "pdp.lens.feat.tinted.title",
                      descKey: "pdp.lens.feat.tinted.desc",
                    },
                  ].map(({ Icon, titleKey, descKey }) => (
                    <div key={titleKey} className="flex gap-4">
                      <div className="w-14 h-14 shrink-0 rounded-2xl bg-secondary/60 flex items-center justify-center shadow-soft">
                        <Icon className="w-6 h-6 text-foreground" strokeWidth={1.5} />
                      </div>
                      <div>
                        <h4 className="font-semibold text-foreground mb-1">
                          {t(titleKey as never)}
                        </h4>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                          {t(descKey as never)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="pt-4 border-t border-border">
                  <h4 className="text-xs uppercase tracking-wider text-muted-foreground mb-3">
                    {t("rx.coatings")}
                  </h4>
                  <ul className="grid sm:grid-cols-2 gap-2">
                    {COATINGS.map((c) => (
                      <li key={c.id} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-primary mt-0.5 shrink-0" />{" "}
                        {t(c.key as never)}{" "}
                        <span className="text-muted-foreground">+${c.extra}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {tab === "shipping" && (
              <div className="space-y-4 text-sm text-foreground/80 leading-relaxed">
                <p>{t("pdp.shipping.body")}</p>
                <div className="grid sm:grid-cols-3 gap-3 pt-2">
                  <div className="rounded-xl border border-border p-4">
                    <Truck className="w-4 h-4 text-primary mb-2" />
                    <p className="font-medium">{t("service.global")}</p>
                  </div>
                  <div className="rounded-xl border border-border p-4">
                    <RotateCcw className="w-4 h-4 text-primary mb-2" />
                    <p className="font-medium">{t("service.return")}</p>
                  </div>
                  <div className="rounded-xl border border-border p-4">
                    <ShieldCheck className="w-4 h-4 text-primary mb-2" />
                    <p className="font-medium">{t("service.warranty")}</p>
                  </div>
                </div>
              </div>
            )}

            {tab === "reviews" && (
              <ProductReviews
                lang={contentLang}
                reviews={visibleReviews}
                stats={reviewStats}
                starsLabel={t("pdp.reviews.stars")}
                reviewsLabel={t("product.reviews")}
                avgTitle={t("pdp.reviews.avgTitle")}
                onSubmit={submitReview}
                submitting={reviewSubmitting}
                error={reviewError}
              />
            )}
          </div>
        </div>

        {/* Recommended */}
        {recommended.length > 0 && (
          <section className="mt-20">
            <div className="flex items-end justify-between mb-6">
              <h2 className="text-2xl font-semibold font-display">{t("pdp.recommend.title")}</h2>
              <LangLink
                to={product.categories.includes("presbyopia") ? "/presbyopia" : "/myopia"}
                className="text-sm text-primary inline-flex items-center gap-1 hover:underline"
              >
                {t("nav.viewAll")} <ChevronRight className="w-3.5 h-3.5" />
              </LangLink>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
              {recommended.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Mobile detail sheet — slides up from the bottom panel's tab row.
          Hosts a mobile-tuned tab nav + per-tab content + recommended
          grid; desktop layout above shows the same data inline. */}
      {mobileSheetOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/50 animate-in fade-in duration-200"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="absolute inset-x-0 top-16 bottom-0 bg-background rounded-t-2xl overflow-hidden flex flex-col animate-in slide-in-from-bottom duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-border">
              <h2 className="text-base font-semibold">{t("pdp.tabs.details")}</h2>
              <button
                onClick={() => setMobileSheetOpen(false)}
                className="w-9 h-9 rounded-full hover:bg-secondary/60 flex items-center justify-center"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4">
              <div className="flex flex-wrap gap-1 border-b border-border mb-6 -mx-1">
                {(["details", "description", "lens", "shipping", "reviews"] as const).map((id) => (
                  <button
                    key={id}
                    onClick={() => setTab(id)}
                    className={`px-3 py-2 text-xs font-medium border-b-2 -mb-px transition-smooth ${tab === id ? "border-primary text-foreground" : "border-transparent text-muted-foreground"}`}
                  >
                    {t(`pdp.tabs.${id}` as never)}
                    {id === "reviews" && (
                      <span className="ml-1 text-muted-foreground">({reviewStats.count})</span>
                    )}
                  </button>
                ))}
              </div>
              <div className="text-sm">
                {tab === "details" && (
                  <dl className="grid grid-cols-1 gap-2 rounded-2xl bg-secondary/30 p-4">
                    {[
                      [t("pdp.sku"), product.id.toUpperCase()],
                      [t("pdp.specs.shape"), shapeLabel(product.shape, t)],
                      [t("pdp.size.label"), t("pdp.size.medium")],
                      [t("pdp.specs.frameMaterial"), materialLabel(product.material, t)],
                      ...(product.finish
                        ? [
                            [
                              contentLang === "zh" ? "工艺" : "Finish",
                              finishLabel(product.finish, contentLang),
                            ],
                          ]
                        : []),
                      [t("pdp.specs.weight"), product.weightG ? `${product.weightG} g` : "19.1 g"],
                      [
                        t("pdp.specs.frameWidth"),
                        `${product.size.lensWidth * 2 + product.size.bridge + 5} mm`,
                      ],
                      [t("product.lensWidth"), `${product.size.lensWidth} mm`],
                      [t("product.bridge"), `${product.size.bridge} mm`],
                      [t("product.temple"), `${product.size.temple} mm`],
                    ].map(([k, v]) => (
                      <div key={k} className="grid grid-cols-[130px_1fr] gap-3">
                        <dt className="text-muted-foreground">{k}:</dt>
                        <dd className="text-foreground font-semibold capitalize">{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {tab === "description" && (
                  <div className="space-y-3 text-foreground/80 leading-relaxed">
                    <p>{t("pdp.details.body")}</p>
                    <p>{t("pdp.desc.body")}</p>
                    <ul className="grid gap-2 pt-1">
                      {pickLangArray(product.highlights, contentLang).map((h: string) => (
                        <li key={h} className="flex items-start gap-2">
                          <Check className="w-4 h-4 text-primary mt-0.5 shrink-0" /> {h}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {tab === "lens" && (
                  <div className="space-y-4 text-foreground/80 leading-relaxed">
                    <p>{t("pdp.lens.body")}</p>
                    <div className="grid gap-4">
                      {[
                        {
                          Icon: Monitor,
                          titleKey: "pdp.lens.feat.blue.title",
                          descKey: "pdp.lens.feat.blue.desc",
                        },
                        {
                          Icon: Sun,
                          titleKey: "pdp.lens.feat.photo.title",
                          descKey: "pdp.lens.feat.photo.desc",
                        },
                        {
                          Icon: Layers,
                          titleKey: "pdp.lens.feat.polar.title",
                          descKey: "pdp.lens.feat.polar.desc",
                        },
                        {
                          Icon: Car,
                          titleKey: "pdp.lens.feat.driving.title",
                          descKey: "pdp.lens.feat.driving.desc",
                        },
                        {
                          Icon: Palette,
                          titleKey: "pdp.lens.feat.tinted.title",
                          descKey: "pdp.lens.feat.tinted.desc",
                        },
                      ].map(({ Icon, titleKey, descKey }) => (
                        <div key={titleKey} className="flex gap-3">
                          <div className="w-11 h-11 shrink-0 rounded-xl bg-secondary/60 flex items-center justify-center">
                            <Icon className="w-5 h-5 text-foreground" strokeWidth={1.5} />
                          </div>
                          <div className="min-w-0">
                            <h4 className="font-semibold text-foreground mb-0.5 text-sm">
                              {t(titleKey as never)}
                            </h4>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                              {t(descKey as never)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {tab === "shipping" && (
                  <div className="space-y-3 text-foreground/80 leading-relaxed">
                    <p>{t("pdp.shipping.body")}</p>
                    <div className="grid grid-cols-1 gap-2 pt-1">
                      <div className="rounded-xl border border-border p-3 flex items-center gap-2">
                        <Truck className="w-4 h-4 text-primary shrink-0" />
                        <p className="font-medium text-sm">{t("service.global")}</p>
                      </div>
                      <div className="rounded-xl border border-border p-3 flex items-center gap-2">
                        <RotateCcw className="w-4 h-4 text-primary shrink-0" />
                        <p className="font-medium text-sm">{t("service.return")}</p>
                      </div>
                      <div className="rounded-xl border border-border p-3 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                        <p className="font-medium text-sm">{t("service.warranty")}</p>
                      </div>
                    </div>
                  </div>
                )}
                {tab === "reviews" && (
                  <ProductReviews
                    compact
                    lang={contentLang}
                    reviews={visibleReviews}
                    stats={reviewStats}
                    starsLabel={t("pdp.reviews.stars")}
                    reviewsLabel={t("product.reviews")}
                    avgTitle={t("pdp.reviews.avgTitle")}
                    onSubmit={submitReview}
                    submitting={reviewSubmitting}
                    error={reviewError}
                  />
                )}
              </div>

              {recommended.length > 0 && (
                <div className="mt-8 pt-6 border-t border-border">
                  <div className="flex items-end justify-between mb-4">
                    <h3 className="text-base font-semibold font-display">
                      {t("pdp.recommend.title")}
                    </h3>
                    <LangLink
                      to={product.categories.includes("presbyopia") ? "/presbyopia" : "/myopia"}
                      className="text-xs text-primary inline-flex items-center gap-1"
                      onClick={() => setMobileSheetOpen(false)}
                    >
                      {t("nav.viewAll")} <ChevronRight className="w-3 h-3" />
                    </LangLink>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {recommended.map((p) => (
                      <ProductCard key={p.id} product={p} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {wizardMode && (
        <LensFlowWizard
          product={product}
          mode={wizardMode}
          initialColorId={colorId}
          onClose={() => setWizardMode(null)}
          onComplete={(sel, lensPriceUsd, lensSkuId) => {
            add({
              product,
              qty: 1,
              colorId: sel.colorId,
              lensSkuId: lensSkuId ?? undefined,
              lensColorId: sel.lensFunctionColorId,
              rxSnapshot: selectionToRxSnapshot(sel) ?? undefined,
              lens: { type: sel.category, index: sel.index, extraUSD: lensPriceUsd },
            });
            toast.success(t("product.addedToCart"));
            setWizardMode(null);
            navigate({ to: `/${lang}/cart` });
          }}
        />
      )}

      {shareOpen && (
        <ShareModal
          product={product}
          onClose={() => setShareOpen(false)}
          copyState={copyState}
          setCopyState={setCopyState}
        />
      )}

      {sizeChartOpen && (
        <SizeChartModal product={product} onClose={() => setSizeChartOpen(false)} />
      )}
    </>
  );
}

function ProductReviews({
  compact = false,
  lang,
  reviews,
  stats,
  starsLabel,
  reviewsLabel,
  avgTitle,
  onSubmit,
  submitting,
  error,
}: {
  compact?: boolean;
  lang: string;
  reviews: ProductReview[];
  stats: ReviewStats;
  starsLabel: string;
  reviewsLabel: string;
  avgTitle: string;
  onSubmit: (input: ReviewInput) => Promise<void>;
  submitting: boolean;
  error: string | null;
}) {
  const { t } = useI18n();
  void lang;
  const copy = {
    all: t("review.all"),
    sort: t("review.sort"),
    newest: t("review.newest"),
    highest: t("review.highest"),
    lowest: t("review.lowest"),
    verified: t("review.verified"),
    noReviews: t("review.noReviews"),
    write: t("review.write"),
    name: t("review.name"),
    age: t("review.age"),
    review: t("review.review"),
    overall: t("review.overall"),
    quality: t("review.quality"),
    fit: t("review.fit"),
    design: t("review.design"),
    submit: t("review.submit"),
    cancel: t("review.cancel"),
    required: t("review.required"),
    placeholder: t("review.placeholder"),
  };
  const [filter, setFilter] = useState<number | "all">("all");
  const [sort, setSort] = useState<"newest" | "highest" | "lowest">("newest");
  const [formOpen, setFormOpen] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [form, setForm] = useState<ReviewInput>({
    name: "",
    age: "",
    rating: 5,
    quality: 5,
    fit: 5,
    design: 5,
    text: "",
  });

  const filteredReviews = useMemo(() => {
    const next = reviews.filter((review) => filter === "all" || review.rating === filter);
    return [...next].sort((a, b) => {
      if (sort === "highest") return b.rating - a.rating;
      if (sort === "lowest") return a.rating - b.rating;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [filter, reviews, sort]);

  const updateForm = <K extends keyof ReviewInput>(key: K, value: ReviewInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError(null);
    if (!form.name.trim() || !form.text.trim()) {
      setLocalError(copy.required);
      return;
    }
    try {
      await onSubmit(form);
      setForm({
        name: "",
        age: "",
        rating: 5,
        quality: 5,
        fit: 5,
        design: 5,
        text: "",
      });
      setFormOpen(false);
    } catch {
      // Parent owns the visible async error message.
    }
  };

  return (
    <div className={compact ? "space-y-5" : "space-y-8"}>
      <div
        className={
          compact
            ? "space-y-5 pb-5 border-b border-border"
            : "grid md:grid-cols-[180px_1fr_1fr] gap-8 pb-6 border-b border-border"
        }
      >
        <div>
          <div className={compact ? "text-4xl font-bold" : "text-5xl font-bold"}>
            {stats.average.toFixed(1).replace(/\.0$/, "")}
          </div>
          <StarRating value={stats.average} size={compact ? "sm" : "md"} className="mt-2" />
          <div className="text-xs text-muted-foreground mt-1.5">
            {stats.count} {reviewsLabel}
          </div>
        </div>

        <div className="space-y-1.5">
          {stats.distribution.map((row) => (
            <button
              type="button"
              key={row.stars}
              onClick={() => setFilter(filter === row.stars ? "all" : row.stars)}
              className={`w-full flex items-center gap-3 text-xs rounded-md px-1 py-0.5 transition-smooth ${
                filter === row.stars ? "bg-secondary" : "hover:bg-secondary/60"
              }`}
            >
              <span className="w-14 text-left text-foreground/80">
                {row.stars} {starsLabel}
              </span>
              <span className="flex-1 h-2 rounded-full bg-secondary overflow-hidden">
                <span className="block h-full bg-amber-500" style={{ width: `${row.pct}%` }} />
              </span>
              <span className="w-10 text-right text-muted-foreground tabular-nums">{row.pct}%</span>
            </button>
          ))}
        </div>

        <div>
          <h4 className="text-xs uppercase tracking-wider text-muted-foreground mb-3">
            {avgTitle}
          </h4>
          <div className="space-y-2.5 text-sm">
            {stats.subRatings.map((rating) => (
              <div key={rating.label} className="flex items-center gap-3">
                <span className="w-16 text-foreground/80">{rating.label}</span>
                <div className="flex-1 h-1.5 rounded-full bg-secondary overflow-hidden">
                  <div
                    className="h-full bg-primary"
                    style={{ width: `${(rating.value / 5) * 100}%` }}
                  />
                </div>
                <span className="w-8 text-right text-muted-foreground tabular-nums text-xs">
                  {rating.value.toFixed(1)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex justify-end">
          <Button type="button" variant="outline" size="sm" onClick={() => setFormOpen((v) => !v)}>
            {formOpen ? copy.cancel : copy.write}
          </Button>
        </div>
        {formOpen && (
          <form
            onSubmit={submitForm}
            className="space-y-4 rounded-lg border border-border bg-background p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-xs text-muted-foreground">
                {copy.name}
                <input
                  value={form.name}
                  onChange={(event) => updateForm("name", event.target.value)}
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
                  maxLength={80}
                />
              </label>
              <label className="grid gap-1.5 text-xs text-muted-foreground">
                {copy.age}
                <input
                  value={form.age ?? ""}
                  onChange={(event) => updateForm("age", event.target.value)}
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
                  maxLength={20}
                />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <ReviewScoreInput
                label={copy.overall}
                value={form.rating}
                onChange={(value) => updateForm("rating", value)}
              />
              <ReviewScoreInput
                label={copy.quality}
                value={form.quality}
                onChange={(value) => updateForm("quality", value)}
              />
              <ReviewScoreInput
                label={copy.fit}
                value={form.fit}
                onChange={(value) => updateForm("fit", value)}
              />
              <ReviewScoreInput
                label={copy.design}
                value={form.design}
                onChange={(value) => updateForm("design", value)}
              />
            </div>
            <label className="grid gap-1.5 text-xs text-muted-foreground">
              {copy.review}
              <textarea
                value={form.text}
                onChange={(event) => updateForm("text", event.target.value)}
                className="min-h-24 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
                maxLength={2000}
                placeholder={copy.placeholder}
              />
            </label>
            {(localError || error) && (
              <p className="text-xs text-destructive">{localError || error}</p>
            )}
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={submitting}>
                {copy.submit}
              </Button>
            </div>
          </form>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={filter === "all" ? "default" : "outline"}
            size="sm"
            onClick={() => setFilter("all")}
          >
            {copy.all}
          </Button>
          {[5, 4, 3, 2, 1].map((stars) => (
            <Button
              type="button"
              key={stars}
              variant={filter === stars ? "default" : "outline"}
              size="sm"
              onClick={() => setFilter(stars)}
            >
              {stars}
            </Button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          {copy.sort}
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as "newest" | "highest" | "lowest")}
            className="h-9 rounded-md border border-input bg-background px-2 text-foreground outline-none"
          >
            <option value="newest">{copy.newest}</option>
            <option value="highest">{copy.highest}</option>
            <option value="lowest">{copy.lowest}</option>
          </select>
        </label>
      </div>

      <div className="space-y-0">
        {filteredReviews.length === 0 ? (
          <p className="py-8 text-sm text-muted-foreground">{copy.noReviews}</p>
        ) : (
          filteredReviews.map((review) => (
            <article key={review.id} className="border-b border-border py-4 last:border-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-medium text-sm">
                  {review.name}
                  {review.age ? ` · ${review.age}` : ""}
                </span>
                <StarRating value={review.rating} size="sm" />
                {review.verified && (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                    {copy.verified}
                  </span>
                )}
                <time className="text-[11px] text-muted-foreground">
                  {new Intl.DateTimeFormat(lang === "zh" ? "zh-CN" : "en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  }).format(new Date(review.createdAt))}
                </time>
              </div>
              <p
                className={
                  compact ? "text-xs text-foreground/80 mt-1.5" : "text-sm text-foreground/80 mt-2"
                }
              >
                {review.text}
              </p>
            </article>
          ))
        )}
      </div>
    </div>
  );
}

function ReviewScoreInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="grid gap-1.5 text-xs text-muted-foreground">
      <span>{label}</span>
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((scoreValue) => (
          <button
            key={scoreValue}
            type="button"
            onClick={() => onChange(scoreValue)}
            className="h-8 w-8 rounded-md border border-border bg-background text-amber-500 hover:bg-secondary"
            aria-label={`${label} ${scoreValue}`}
          >
            <Star
              className={`mx-auto h-4 w-4 ${scoreValue <= value ? "fill-amber-500" : "fill-muted text-muted"}`}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

function StarRating({
  value,
  size = "sm",
  className = "",
}: {
  value: number;
  size?: "sm" | "md";
  className?: string;
}) {
  const iconSize = size === "md" ? "w-4 h-4" : "w-3 h-3";
  return (
    <div className={`flex items-center gap-0.5 text-amber-500 ${className}`}>
      {Array.from({ length: 5 }).map((_, index) => (
        <Star
          key={index}
          className={`${iconSize} ${index < Math.round(value) ? "fill-amber-500" : "fill-muted text-muted"}`}
        />
      ))}
    </div>
  );
}

function SizeChartModal({ product, onClose }: { product: Product; onClose: () => void }) {
  const { t } = useI18n();
  const frameWidth = product.size.lensWidth * 2 + product.size.bridge + 5;
  const lensHeight = Math.round(product.size.lensWidth * 0.78);
  const rows: { label: string; value: string }[] = [
    {
      label: t("pdp.sizeModal.frameWidth"),
      value: `${frameWidth} mm`,
    },
    { label: t("product.lensWidth"), value: `${product.size.lensWidth} mm` },
    { label: t("product.bridge"), value: `${product.size.bridge} mm` },
    { label: t("pdp.sizeModal.lensHeight"), value: `${lensHeight} mm` },
    { label: t("product.temple"), value: `${product.size.temple} mm` },
  ];

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl rounded-3xl bg-background shadow-2xl p-7 md:p-9 animate-in zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto overscroll-contain"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-9 h-9 rounded-full hover:bg-secondary flex items-center justify-center transition-smooth"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="text-center pr-8">
          <h3 className="text-xl md:text-2xl font-semibold font-display">{t("pdp.size.chart")}</h3>
          <p className="text-sm text-muted-foreground mt-1.5">{t("pdp.sizeModal.subtitle")}</p>
        </div>

        <div className="mt-5 flex items-center justify-center gap-2 text-sm">
          <Ruler className="w-4 h-4 text-primary" />
          <span className="font-medium">{t("pdp.sizeModal.thisSize")}:</span>
          <span className="text-foreground/80">
            {t("pdp.size.medium")} ({product.size.lensWidth}-{product.size.bridge}-
            {product.size.temple} mm)
          </span>
        </div>

        <div className="mt-5 rounded-2xl bg-secondary/40 p-4 md:p-6">
          <FrameMeasurementsDiagram
            lensWidth={product.size.lensWidth}
            bridge={product.size.bridge}
            temple={product.size.temple}
            shape={product.shape}
            className="max-w-md mx-auto"
          />
        </div>

        <dl className="mt-5 grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
          {rows.map((r) => (
            <div
              key={r.label}
              className="flex items-center justify-between gap-3 border-b border-border/60 pb-2"
            >
              <dt className="text-muted-foreground">{r.label}</dt>
              <dd className="text-foreground font-semibold tabular-nums">{r.value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-5 rounded-2xl border border-border bg-secondary/30 p-4 text-xs text-foreground/75 leading-relaxed">
          {t("pdp.sizeModal.tip")}
        </div>
      </div>
    </div>
  );
}

function ShareModal({
  product,
  onClose,
  copyState,
  setCopyState,
}: {
  product: { name: Record<string, string>; framePng: string; priceUSD: number };
  onClose: () => void;
  copyState: "idle" | "copied";
  setCopyState: (s: "idle" | "copied") => void;
}) {
  const { t, contentLang } = useI18n();
  const url = typeof window !== "undefined" ? window.location.href : "";
  const title = pickLang(product.name, contentLang);
  const shareText = t("pdp.share.text").replace("{title}", title).replace("{url}", url);

  const copyLink = async () => {
    try {
      await navigator.clipboard?.writeText(url);
      setCopyState("copied");
      toast.success(t("pdp.share.linkCopied"));
      setTimeout(() => setCopyState("idle"), 1800);
    } catch {
      toast.error(t("pdp.share.copyFailed"));
    }
  };

  const channels = [
    {
      id: "wechat",
      label: t("pdp.share.wechat"),
      Icon: MessageCircle,
      color: "bg-emerald-500",
      onClick: () => toast.info(t("pdp.share.wechatHint")),
    },
    {
      id: "x",
      label: "X / Twitter",
      Icon: Share2,
      color: "bg-foreground",
      onClick: () =>
        window.open(
          `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`,
          "_blank",
        ),
    },
    {
      id: "fb",
      label: "Facebook",
      Icon: Share2,
      color: "bg-blue-600",
      onClick: () =>
        window.open(
          `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
          "_blank",
        ),
    },
    {
      id: "mail",
      label: "Email",
      Icon: Mail,
      color: "bg-amber-500",
      onClick: () =>
        window.open(
          `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(shareText)}`,
        ),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-3xl bg-background shadow-2xl p-7 animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-9 h-9 rounded-full hover:bg-secondary flex items-center justify-center transition-smooth"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="text-center">
          <h3 className="text-xl font-semibold">{t("pdp.share.title")}</h3>
          <p className="text-sm text-muted-foreground mt-1.5 line-clamp-1">{title}</p>
        </div>

        {/* QR + product preview */}
        <div className="mt-6 flex items-center gap-5 p-4 rounded-2xl bg-secondary/50">
          <div className="bg-background p-2.5 rounded-xl border border-border shrink-0">
            <QRCodeSVG value={url} size={108} level="M" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="aspect-[4/3] rounded-lg bg-background border border-border flex items-center justify-center mb-2 overflow-hidden">
              <img
                src={product.framePng}
                alt={title}
                className="max-h-full object-contain mix-blend-multiply"
              />
            </div>
            <p className="text-sm font-medium truncate">{title}</p>
            <p className="text-sm text-primary font-semibold">${product.priceUSD}</p>
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground text-center mt-2">
          {t("pdp.share.scanHint")}
        </p>

        {/* Channels */}
        <div className="mt-5 grid grid-cols-4 gap-3">
          {channels.map((c) => (
            <button
              key={c.id}
              onClick={c.onClick}
              className="flex flex-col items-center gap-1.5 group"
            >
              <span
                className={`w-12 h-12 rounded-full ${c.color} text-white flex items-center justify-center transition-transform group-hover:scale-110 shadow-soft`}
              >
                <c.Icon className="w-5 h-5" />
              </span>
              <span className="text-[11px] text-muted-foreground">{c.label}</span>
            </button>
          ))}
        </div>

        {/* Copy link */}
        <div className="mt-5 flex items-center gap-2 p-2 pl-4 rounded-full border border-border bg-secondary/30">
          <Link2 className="w-4 h-4 text-muted-foreground shrink-0" />
          <input
            readOnly
            value={url}
            className="flex-1 bg-transparent text-xs text-foreground/80 outline-none truncate"
          />
          <button
            onClick={copyLink}
            className={`shrink-0 inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full text-xs font-medium transition-smooth ${
              copyState === "copied"
                ? "bg-emerald-500 text-white"
                : "bg-primary text-primary-foreground hover:opacity-90"
            }`}
          >
            {copyState === "copied" ? (
              <>
                <Check className="w-3.5 h-3.5" />
                {t("pdp.share.copied")}
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                {t("pdp.share.copy")}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
