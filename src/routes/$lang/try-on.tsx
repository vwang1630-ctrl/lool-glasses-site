import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { pickLang } from "@/lib/lang";
import { FRAME_PNGS } from "@/data/products";
import { useCatalogProducts } from "@/lib/use-catalog-products";
import { Button } from "@/components/ui/button";
import { Camera, X, Check, Sliders, ImageDown, Glasses } from "lucide-react";
import { FilesetResolver, FaceLandmarker } from "@mediapipe/tasks-vision";
import { trackCustomerEvent } from "@/lib/customer-audit";

interface TryOnSearch {
  frame?: string;
}

export const Route = createFileRoute("/$lang/try-on")({
  head: () => ({ meta: [{ title: "lool — Virtual Try-On" }] }),
  validateSearch: (s: Record<string, unknown>): TryOnSearch => ({
    frame: typeof s.frame === "string" ? s.frame : undefined,
  }),
  component: TryOn,
});

// Frame picker is now driven by the live catalog (see useCatalogProducts).
// Static FRAME_PNGS retained as a last-resort fallback if catalog hasn't
// loaded yet.
const FALLBACK_FRAME_SRC = FRAME_PNGS.tortoise;

// Cheap stable hash for deterministic shuffles.
function hashStr(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return h >>> 0;
}

type StepDef = {
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  done: boolean;
};

function StepsGuide({
  title,
  steps,
}: {
  active: boolean;
  frameId: string;
  scaleTouched: boolean;
  snapped: boolean;
  title: string;
  steps: StepDef[];
}) {
  const currentIdx = steps.findIndex((s) => !s.done);
  return (
    <div className="mb-10">
      <h2 className="text-xs uppercase tracking-[0.2em] text-muted-foreground text-center mb-4">
        {title}
      </h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {steps.map((s, i) => {
          const Icon = s.icon;
          const isCurrent = i === currentIdx;
          return (
            <div
              key={i}
              className={`relative rounded-2xl border p-4 transition-smooth ${
                s.done
                  ? "border-primary/40 bg-primary/5"
                  : isCurrent
                    ? "border-primary bg-background shadow-soft"
                    : "border-border/60 bg-secondary/30"
              }`}
            >
              <div className="flex items-center gap-3 mb-2">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-medium ${
                    s.done
                      ? "bg-primary text-primary-foreground"
                      : isCurrent
                        ? "bg-primary/15 text-primary"
                        : "bg-secondary text-muted-foreground"
                  }`}
                >
                  {s.done ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                </div>
                <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Step {i + 1}
                </span>
              </div>
              <p className="text-sm font-medium mb-1">{s.title}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{s.desc}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TryOn() {
  const { t, contentLang } = useI18n();
  const products = useCatalogProducts();
  const search = Route.useSearch();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameImgRef = useRef<HTMLImageElement | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [frameId, setFrameId] = useState<string>("");
  const [scale, setScale] = useState(1);
  const [scaleTouched, setScaleTouched] = useState(false);
  const [snapped, setSnapped] = useState(false);

  // Active product comes from ?frame=<slug> (e.g. set by PDP "Try on" link).
  // Falls back to the first catalog product so the page is usable cold.
  const activeProduct = useMemo(() => {
    if (search.frame) {
      const m = products.find((p) => p.slug === search.frame);
      if (m) return m;
    }
    return products[0];
  }, [products, search.frame]);

  // PICK A FRAME = different colors of the active product. Each option is one
  // color of the active product; the overlay PNG is its tryon-specific image
  // (transparent background) when set, else the first regular image.
  const frameOptions = useMemo(() => {
    if (!activeProduct?.colors) return [];
    return activeProduct.colors.map((c) => ({
      id: c.id,
      name: pickLang(c.label, contentLang),
      src: c.tryonImageUrl ?? c.images[0] ?? "",
      hex: c.hex,
    }));
  }, [activeProduct, contentLang]);

  // MORE FRAMES = 3 random products other than the active one. Stable per
  // catalog snapshot (random seed = catalog length) so navigating doesn't
  // re-shuffle wildly between renders.
  const moreFrames = useMemo(() => {
    const others = products.filter((p) => p.id !== activeProduct?.id);
    // deterministic shuffle: seeded sort by hash(slug) % length
    const ordered = others
      .map((p) => ({ p, k: hashStr(p.slug + ":" + products.length) }))
      .sort((a, b) => a.k - b.k)
      .map((x) => x.p);
    return ordered.slice(0, 3);
  }, [products, activeProduct]);

  // Default-select the first color of the active product when it loads or changes.
  useEffect(() => {
    if (frameOptions.length === 0) return;
    if (!frameOptions.some((f) => f.id === frameId)) {
      setFrameId(frameOptions[0].id);
    }
  }, [frameId, frameOptions]);

  // Load frame image whenever the selected frame changes. Our placeholder
  // PNGs have opaque white where the lenses are (product-photo "demo lenses"),
  // so we alpha-key near-white pixels to transparent before using as overlay.
  useEffect(() => {
    const opt = frameOptions.find((f) => f.id === frameId);
    const src = opt?.src ?? FALLBACK_FRAME_SRC;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = src;
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctxOff = canvas.getContext("2d");
        if (!ctxOff) {
          frameImgRef.current = img;
          return;
        }
        ctxOff.drawImage(img, 0, 0);
        const data = ctxOff.getImageData(0, 0, canvas.width, canvas.height);
        const px = data.data;
        const W = canvas.width;
        const H = canvas.height;

        // Flood-fill alpha-key from each lens center. Any pixel connected to
        // the lens center via "light" pixels (lum > LUM_THRESH) gets alpha=0.
        // The dark frame rim acts as a barrier, so this also wipes out
        // temple-tip artifacts that were drawn behind the lens "shine".
        const LUM_THRESH = 90;
        const visited = new Uint8Array(W * H);
        const stack: number[] = [];
        const seed = (xPct: number, yPct: number) => {
          const cx0 = Math.floor(W * xPct);
          const cy0 = Math.floor(H * yPct);
          // Search a small box around the expected center for a light pixel.
          for (let dy = -20; dy <= 20; dy += 4) {
            for (let dx = -20; dx <= 20; dx += 4) {
              const x = cx0 + dx;
              const y = cy0 + dy;
              if (x < 0 || x >= W || y < 0 || y >= H) continue;
              const idx = y * W + x;
              const pi = idx * 4;
              const lum = (px[pi] + px[pi + 1] + px[pi + 2]) / 3;
              if (lum > LUM_THRESH && !visited[idx]) {
                visited[idx] = 1;
                stack.push(idx);
                return;
              }
            }
          }
        };
        seed(0.27, 0.5);
        seed(0.73, 0.5);

        while (stack.length > 0) {
          const idx = stack.pop()!;
          const pi = idx * 4;
          const lum = (px[pi] + px[pi + 1] + px[pi + 2]) / 3;
          if (lum < LUM_THRESH) continue;
          px[pi + 3] = 0;
          const y = Math.floor(idx / W);
          const x = idx % W;
          if (x > 0) {
            const ni = idx - 1;
            if (!visited[ni]) {
              visited[ni] = 1;
              stack.push(ni);
            }
          }
          if (x < W - 1) {
            const ni = idx + 1;
            if (!visited[ni]) {
              visited[ni] = 1;
              stack.push(ni);
            }
          }
          if (y > 0) {
            const ni = idx - W;
            if (!visited[ni]) {
              visited[ni] = 1;
              stack.push(ni);
            }
          }
          if (y < H - 1) {
            const ni = idx + W;
            if (!visited[ni]) {
              visited[ni] = 1;
              stack.push(ni);
            }
          }
        }

        // Morphological "thinning of opaque" passes: thin opaque structures
        // (≤ ~5px wide) surrounded by transparent space are temple-tip outline
        // residue still inside the lens area. The rim has solid frame body on
        // its outside, so only its inside edge sees transparent — that's 1 hit
        // out of 4, below threshold. Safe.
        const REACH = 5;
        const MIN_HITS = 3;
        for (let pass = 0; pass < 3; pass++) {
          const toClear: number[] = [];
          for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
              const idx = y * W + x;
              if (px[idx * 4 + 3] === 0) continue;
              let hits = 0;
              if (x - REACH >= 0 && px[(y * W + (x - REACH)) * 4 + 3] === 0) hits++;
              if (x + REACH < W && px[(y * W + (x + REACH)) * 4 + 3] === 0) hits++;
              if (y - REACH >= 0 && px[((y - REACH) * W + x) * 4 + 3] === 0) hits++;
              if (y + REACH < H && px[((y + REACH) * W + x) * 4 + 3] === 0) hits++;
              if (hits >= MIN_HITS) toClear.push(idx);
            }
          }
          if (toClear.length === 0) break;
          for (const idx of toClear) px[idx * 4 + 3] = 0;
        }

        ctxOff.putImageData(data, 0, 0);
        const processed = new Image();
        processed.src = canvas.toDataURL();
        processed.onload = () => {
          frameImgRef.current = processed;
        };
      } catch {
        // CORS or other failure → fall back to raw image
        frameImgRef.current = img;
      }
    };
  }, [frameId, frameOptions]);

  const start = async () => {
    setError(null);
    setLoading(true);
    try {
      const fileset = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.34/wasm",
      );
      const lm = await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
        },
        runningMode: "VIDEO",
        numFaces: 1,
      });
      landmarkerRef.current = lm;

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 1280, height: 720 },
      });
      streamRef.current = stream;
      const v = videoRef.current!;
      v.srcObject = stream;
      await v.play();
      setActive(true);
      setLoading(false);
      trackCustomerEvent({
        action: "TRYON_REQUEST",
        resourceType: "tryon",
        resourceId: activeProduct?.id ?? frameId,
        meta: { frameSlug: activeProduct?.slug ?? null, colorId: frameId },
      });
      loop();
    } catch (e) {
      console.error(e);
      setError(t("tryon.error"));
      setLoading(false);
      trackCustomerEvent({
        action: "TRYON_FAILED",
        resourceType: "tryon",
        resourceId: activeProduct?.id ?? frameId,
        meta: { frameSlug: activeProduct?.slug ?? null },
      });
    }
  };

  const stop = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    // Detach the video element from the stream and clear the canvas so closing
    // doesn't leave the last camera frame frozen on screen.
    const v = videoRef.current;
    if (v) {
      try {
        v.pause();
      } catch {
        /* pause() can reject if no media is loaded — safe to ignore */
      }
      v.srcObject = null;
    }
    const c = canvasRef.current;
    if (c) {
      const ctx = c.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, c.width, c.height);
    }
    // Reset transient session state so reopening the page is a fresh start.
    setSnapped(false);
    setScaleTouched(false);
    setError(null);
    setLoading(false);
    setActive(false);
  };

  useEffect(() => () => stop(), []);

  const loop = () => {
    const v = videoRef.current;
    const c = canvasRef.current;
    const lm = landmarkerRef.current;
    if (!v || !c || !lm || v.readyState < 2) {
      rafRef.current = requestAnimationFrame(loop);
      return;
    }
    const w = v.videoWidth;
    const h = v.videoHeight;
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const ctx = c.getContext("2d")!;
    // mirror video
    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(v, 0, 0, w, h);
    ctx.restore();

    const result = lm.detectForVideo(v, performance.now());
    if (result.faceLandmarks?.[0] && frameImgRef.current) {
      const lmk = result.faceLandmarks[0];
      // landmark indices: 33 right eye outer, 263 left eye outer, 168 nose bridge top
      const r = lmk[33],
        l = lmk[263],
        n = lmk[168];
      const rx = (1 - r.x) * w; // mirrored
      const ry = r.y * h;
      const lx = (1 - l.x) * w;
      const ly = l.y * h;
      const nx = (1 - n.x) * w;
      const ny = n.y * h;
      const dx = lx - rx;
      const dy = ly - ry;
      const eyeDist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const img = frameImgRef.current;
      const frameW = eyeDist * 2.15 * scale;
      const frameH = frameW * (img.height / img.width);
      // Landmark 168 (鼻梁顶) sits between the brows — centering the frame on
      // it pushes the top rim above the eyes. Nudge the anchor down by ~14% of
      // frame height so the lenses line up with the pupils.
      const FRAME_Y_OFFSET_RATIO = 0.14;
      ctx.save();
      ctx.translate(nx, ny + frameH * FRAME_Y_OFFSET_RATIO);
      ctx.rotate(angle);
      // Flip the frame vertically to correct the upside-down rendering observed
      // when overlaying these top-down product photos onto a face viewed from
      // a slightly-below-camera angle (laptop webcam).
      ctx.scale(1, -1);
      ctx.drawImage(img, -frameW / 2, -frameH / 2, frameW, frameH);
      ctx.restore();
    }
    rafRef.current = requestAnimationFrame(loop);
  };

  const snapshot = () => {
    const c = canvasRef.current;
    if (!c) return;
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `lool-tryon-${Date.now()}.png`;
    a.click();
    setSnapped(true);
    trackCustomerEvent({
      action: "TRYON_SUCCEEDED",
      resourceType: "tryon",
      resourceId: activeProduct?.id ?? frameId,
      meta: { frameSlug: activeProduct?.slug ?? null, colorId: frameId, snapshot: true },
    });
  };

  return (
    <div className="mx-auto max-w-6xl px-6 lg:px-8 py-12">
      <div className="text-center mb-8">
        <span className="text-xs uppercase tracking-[0.2em] text-primary/70">
          {t("tryon.eyebrow")}
        </span>
        <h1 className="text-4xl font-semibold font-display mt-2">{t("tryon.title")}</h1>
        <p className="text-muted-foreground mt-3 text-sm max-w-xl mx-auto">{t("tryon.tip")}</p>
      </div>

      <StepsGuide
        active={active}
        frameId={frameId}
        scaleTouched={scaleTouched}
        snapped={snapped}
        title={t("tryon.steps.title")}
        steps={[
          {
            title: t("tryon.step1.title"),
            desc: t("tryon.step1.desc"),
            icon: Camera,
            done: active,
          },
          {
            title: t("tryon.step2.title"),
            desc: t("tryon.step2.desc"),
            icon: Glasses,
            done: active && !!frameId,
          },
          {
            title: t("tryon.step3.title"),
            desc: t("tryon.step3.desc"),
            icon: Sliders,
            done: active && scaleTouched,
          },
          {
            title: t("tryon.step4.title"),
            desc: t("tryon.step4.desc"),
            icon: ImageDown,
            done: snapped,
          },
        ]}
      />

      <div className="grid lg:grid-cols-[1fr_280px] gap-8">
        <div className="relative rounded-3xl overflow-hidden bg-secondary/40 aspect-[4/3] shadow-card">
          <video ref={videoRef} className="hidden" playsInline muted />
          <canvas ref={canvasRef} className="absolute inset-0 w-full h-full object-cover" />
          {!active && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
              <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
                <Camera className="w-6 h-6 text-primary" />
              </div>
              <Button
                onClick={start}
                disabled={loading}
                className="rounded-full px-6 h-11 shadow-soft"
              >
                {loading ? t("tryon.loading") : t("tryon.start")}
              </Button>
              {error && (
                <p className="text-xs text-destructive max-w-xs text-center px-4">{error}</p>
              )}
            </div>
          )}
          {active && (
            <div className="absolute top-3 right-3 flex gap-2">
              <Button size="sm" variant="secondary" onClick={snapshot} className="rounded-full h-9">
                {t("tryon.snapshot")}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={stop}
                className="rounded-full h-9 w-9 p-0"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          )}
        </div>

        <aside className="space-y-6">
          {activeProduct && (
            <div className="rounded-xl bg-secondary/30 p-3">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
                {t("tryon.eyebrow")}
              </p>
              <Link
                to="/product/$slug"
                params={{ slug: activeProduct.slug }}
                className="text-sm font-medium hover:text-primary transition-smooth"
              >
                {pickLang(activeProduct.name, contentLang)}
              </Link>
              <p className="text-xs text-muted-foreground mt-0.5">${activeProduct.priceUSD}</p>
            </div>
          )}
          <div>
            <h3 className="text-xs uppercase tracking-wider text-muted-foreground mb-3">
              {t("tryon.choose")}
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {frameOptions.length === 0 ? (
                <p className="col-span-3 text-xs text-muted-foreground text-center py-6">
                  {t("wiz.loading")}
                </p>
              ) : (
                frameOptions.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setFrameId(f.id)}
                    title={f.name}
                    className={`aspect-square rounded-xl bg-secondary/60 p-2 border-2 transition-smooth ${frameId === f.id ? "border-primary" : "border-transparent"}`}
                  >
                    <img src={f.src} alt={f.name} className="w-full h-full object-contain" />
                  </button>
                ))
              )}
            </div>
          </div>
          <div>
            <h3 className="text-xs uppercase tracking-wider text-muted-foreground mb-3">
              {t("tryon.scale")}
            </h3>
            <input
              type="range"
              min="0.7"
              max="1.4"
              step="0.02"
              value={scale}
              onChange={(e) => {
                setScale(Number(e.target.value));
                setScaleTouched(true);
              }}
              className="w-full accent-primary"
            />
          </div>
          <div className="rounded-xl bg-secondary/40 p-4 text-xs text-muted-foreground leading-relaxed">
            {t("tryon.helperTip")}
          </div>
          <div>
            <h3 className="text-xs uppercase tracking-wider text-muted-foreground mb-3">
              {t("tryon.more")}
            </h3>
            <div className="space-y-2">
              {moreFrames.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">…</p>
              ) : (
                moreFrames.map((p) => (
                  <Link
                    key={p.id}
                    to="/try-on"
                    search={{ frame: p.slug } as never}
                    className="flex items-center gap-3 p-2 rounded-lg hover:bg-secondary/40 transition-smooth"
                  >
                    <div className="w-12 h-12 rounded-md bg-secondary flex-shrink-0">
                      <img
                        src={p.colors?.[0]?.images[0] ?? p.framePng}
                        alt=""
                        className="w-full h-full object-contain p-1"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm truncate">{pickLang(p.name, contentLang)}</p>
                      <p className="text-xs text-muted-foreground">${p.priceUSD}</p>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
