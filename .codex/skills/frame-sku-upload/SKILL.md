---
name: frame-sku-upload
description: 把一批供应商素材（frames/<model>/ 下的产品图）端到端转成 lool.work 一个新镜框 SKU。包括：图片去重 / 去水印筛选、R2 批量上传、写 products 行、写 6 个 product_colors 行、用 fal birefnet 生成透明 PNG tryon、写 EN+ZH 文案、线上验证。当用户说"我有一个新镜框 SKU 的素材"/"把 frames/XXXX 入库"/"建一个新镜框 SKU" 等等触发。
---

# frame-sku-upload — 镜框 SKU 上传 SKILL

把供应商交付的一坨产品图（典型路径 `frames/<model_no>/{主图,sku,修}/...`），变成 lool.work 上一个完整、上线、有 tryon 图、有像样文案的镜框 SKU。

> **数据库直改 + R2 直传**：不开 worktree（不动代码）。如果未来扩展成需要改 schema / 改前端，再开 worktree。

## 前置

| 检查                        | 命令                              |
| --------------------------- | --------------------------------- |
| 在 `lool.work` 仓库根目录   | `pwd` 看是不是 `…/DTCS/lool.work` |
| `FAL_KEY` 已在 `.env`       | `grep ^FAL_KEY= .env`             |
| `wrangler` 可用             | `npx wrangler --version`          |
| 素材在 `frames/<model_no>/` | `ls frames/<model_no>/`           |
| 准备工作目录                | `mkdir -p /tmp/lool-<model_no>`   |

> 站名 / D1 名 / R2 binding 都是固定的：D1 = `lool-work`，R2 bucket = `lool-work-products`，公开读 R2 走 `/api/admin/r2/<key>`（route 在 `src/routes/api/admin/r2/$.ts`，匿名可读）。

## 流程总览（10 步）

```
1. 素材校对（眼看 + 找镜腿钢印拿尺寸 + 4 视图 + 产品级 2 图 齐备性检查）
2. 21+ 张产品图上传 R2（jpg）
3. INSERT products 一行（含 card_image_url + card_hover_image_url）
4. INSERT product_colors 六行（tryon_image_url + views_json 一起写）
5. fal birefnet 给 6 个顶视图去背 → 6 张透明 PNG
6. 上传 6 张 PNG → UPDATE product_colors.tryon_image_url
7. 写 EN+ZH 文案（name/intro/description）→ UPDATE products
8. 完整性硬检查：5 个 SKU 的产品级 card_image_url / card_hover_image_url 都非 NULL；每个 product_color.views_json 必须有 front/side/angle/folded 4 个 key 全填（front/side 缺则报错卡住）
9. 线上复核（/api/catalog、商品页 EN+ZH、图片 200）
10. 报告给用户：slug + 页面 url + 任何留给人工的尾巴
```

### 图片分两层

**产品级（`products` 表，2 张）**——卡片图，跟颜色无关、一个 SKU 拍一次：

| 字段                   | 含义                                        | 必填 | 典型素材来源                                    |
| ---------------------- | ------------------------------------------- | ---- | ----------------------------------------------- |
| `card_image_url`       | ProductCard 正面（首页 / 列表卡片默认显示） | ✅   | 一张干净的 3/4 hero（白底 / 浅色底）            |
| `card_hover_image_url` | ProductCard 鼠标 hover 翻转背面             | ✅   | 模特实拍 lifestyle 图（找一个最具代表性的颜色） |

**颜色级（`product_colors.views_json`，4 个 view）**——选某颜色后 PDP 用：

| key      | 含义                             | 必填 | 典型素材来源                        |
| -------- | -------------------------------- | ---- | ----------------------------------- |
| `front`  | head-on 正面，无人脸             | ✅   | 供应商单独提供（3/4 sku 图不算）    |
| `side`   | 90° 侧视，看到 temple 全长       | ✅   | 供应商单独提供                      |
| `angle`  | 3/4 斜角度（PDP 主图默认 cover） | ✅   | `sku/N.jpg` 6 张就是这个            |
| `folded` | 顶视折叠                         | ✅   | `修/4M8A258X` 或 `修/~76X-79X` 系列 |

> ~~`hover`~~ 已**移除**——卡片 hover 图是产品级的（`products.card_hover_image_url`），不是颜色级的。

**没有 front/side 就报错卡住**——不要 AI 生成（fal kontext / img-to-img 视角转换实测质量不稳定，会出现镜框比例失真、镜腿幻觉等问题）。让用户去找供应商补拍/补图。

中途**始终用 TaskCreate 跟踪**，每步开始 in_progress、做完 completed。

---

## 第 1 步 · 素材校对

供应商目录典型结构：

```
frames/<model_no>/
├─ <model_no>.jpg     # 产品促销/规格大图（带 6 色谱图 + 尺寸图标 + ⚠️ 水印！）
├─ 主图/1-6.jpg       # ⚠️ 通常带"国内外大牌代工厂"等水印，不能用
├─ sku/1-6.jpg        # 6 色 3/4 角度白底干净图 ← 主图首选
└─ 修/                # 实拍/编辑/细节图，jpg/JPG 混
   ├─ ~704-~719       # 6 色 3/4 角度高清（顺序通常 704=GRAY, 707=HAWKSBILL, 710=TEA, 713=GREEN, 716=TRANSPARENT, 719=BLACK，但每个 model 可能乱序，需逐张看）
   ├─ ~764-~779       # 6 色顶视图（眼镜折叠平放）
   ├─ ~146 ~149 ~152 ~167  # BLACK 细节宏拍 + 镜腿铰链特写
   └─ 3M1A1831 ~1242  # BLACK 编辑/造型实拍（最大文件）
```

### 校对要点

1. **看 `<model_no>.jpg`** 拿到设计稿权威信息：6 个颜色名（C1 BLACK / C2 GRAY / C3 TRANSPARENT / C4 HAWKSBILL / C5 TEA / C6 GREEN 是 lool 常用 6 色，但每副可能换颜色）+ 5 个尺寸数字。
2. **5 个尺寸映射别凭直觉猜，找镜腿钢印**：用 `Read` 看 `修/~146.JPG` 或 `修/~776.JPG`（通常顶视图能拍到钢印），钢印格式是 `<model> <lens_w>□<bridge>-<temple> C<n>`。这给你 lens_width / bridge / temple 三个数。剩下两个里大的是 frame_width，小的是 lens_height。
3. **`Read` 工具看每张要用的图**，确认无水印、确认颜色对应。`sku/1.jpg` → C1，`sku/2.jpg` → C2，依此类推（每副可能换序，逐张看）。
4. **跳过 `主图/`**（带水印）和 `<model_no>.jpg`（也带水印 + 是大拼图）。
5. **挑给每个颜色的图集**：典型方案
   - BLACK：`sku/1.jpg` + 1 张 `修/~7XX` 3/4 + 1 张 `修/~76X-79` 顶视 + 2-3 张 BLACK 编辑/细节（这副颜色总是图最多）
   - 其它 5 色：`sku/N.jpg` + 1 张 3/4 + 1 张顶视 = 各 3 张

### 输出 task #1 done 时，必须确定的事

- product_id 准备好（下一步生成）
- 21 张图的完整 `(LOCAL_PATH | ext | TAG)` 清单
- 5 个尺寸（lens_w / lens_h / bridge / frame_w / temple，mm）
- 6 个颜色名（en + zh）+ 6 个 hex（参考下方"参考色卡"）

### 参考色卡（沿用 lool-8668 / lool-8662）

| 颜色 | en          | zh            | hex       | color_family                           |
| ---- | ----------- | ------------- | --------- | -------------------------------------- |
| C1   | BLACK       | 亮黑          | `#000000` | `black`                                |
| C2   | GRAY        | 透灰          | `#d1d1d1` | `silver`                               |
| C3   | TRANSPARENT | 透明          | `#ffffff` | `white`（或 `clear` 若 hex 设为 NULL） |
| C4   | HAWKSBILL   | 玳瑁          | `#8e650b` | `brown`                                |
| C5   | TEA         | 透茶          | `#f4e0cd` | `white`                                |
| C6   | GREEN       | 透绿 / 橄榄绿 | `#888b5b` | `olive`                                |

新颜色（粉、蓝等）按设计稿现挑 hex，sort_order 之后按颜色家族梳理。

### color_family / finish — palette 化（2026-05 起）

颜色不再"自由 hex"——每个 `product_colors` 行必须带 `color_family`，从 12 色固定 palette 中选一个：

`black / tortoise / brown / beige / white / gray / silver / gold / olive / forest / burgundy / clear`

12 色定义在 `src/lib/color-palette.ts`。**走 admin API**（POST / PUT `/api/admin/products/:id/colors`）时 hex 会被服务端自动落桶；**走直接 SQL INSERT** 时必须自己在 INSERT 里带上 `color_family`，可以临时跑 `bunx tsx -e "import('./src/lib/color-palette').then(m => console.log(m.nearestColorFamily('#xxxxxx')))"` 来反查。

产品级别再加一列 `finish ∈ ('matte','gloss','satin','brushed')`（可空）。AI 看图判工艺：

- **matte 哑光**：无反光，表面均匀漫反射
- **gloss 亮面**：有高光反射、对比强烈
- **satin 缎面**：半哑光，微微反光
- **brushed 拉丝**：金属表面可见拉丝纹理

判不准时留 NULL，不要硬猜——后台人工补即可。

---

## 第 2 步 · 上传产品图到 R2

### 生成 nanoid（21 char base62）

```bash
# 推荐：用 Python（dd 的 bash 版本在 set -e 下经常静默挂掉，不要用）
python3 -c "import secrets,string; print(''.join(secrets.choice(string.ascii_letters+string.digits) for _ in range(21)))"
```

> ~~`nid() { dd if=/dev/urandom bs=1 count=128 ... ; }`~~ 这个 bash 版本曾在生产环境静默失败（manifest.tsv 写空），改用 Python。

### 批量上传

每张图：

```bash
npx wrangler r2 object put "lool-work-products/product/<NANOID>.jpg" \
  --file=<LOCAL_PATH> --content-type=image/jpeg --remote
```

把所有 `(TAG, NANOID, ext, LOCAL_PATH)` 写进 `/tmp/lool-<model>/manifest.tsv`——后面 product_colors 的 `images_json` 要用。

### 命名约定

R2 key = `product/<nanoid>.<ext>`（前缀写死 `product/`，匹配 `src/routes/api/admin/upload.ts` 的 `VALID_PREFIX` 白名单）。
对外 URL = `/api/admin/r2/product/<nanoid>.<ext>`（route 公开可读）。

---

## 第 3 步 · INSERT products

### 必填字段（参考已上线的 lool-8668、lool-8662）

```sql
INSERT INTO products (
  id, slug, product_kind, shape, rim_type, size_class, thickness, material,
  supports_progressive, supports_transitions, is_frame_only_eligible,
  lens_width_mm, bridge_mm, temple_mm, frame_width_mm, lens_height_mm,
  bridge_fit, spring_hinge, adjustable_nosepads,
  face_shape_tags_json, genders_json, is_kids,
  price_cents, original_price_cents, currency, rating, review_count, is_new, bestseller,
  supports_reader, supports_single_vision, supports_non_prescription,
  name_json, intro_json, description_json,
  categories_json, styles_json,
  card_image_url, card_hover_image_url
) VALUES (
  '<PRODUCT_NANOID>',
  'lool-<model_no>',
  'eyeglasses',
  'Round' /* 或 'Square' / 'Aviator'，看实物 */,
  'Full Rim',
  'Medium' /* 或 'Wide'，看 frame_width */,
  'normal frame',
  'CP' /* CP 插针 / TR90 / 醋酸板，依供应商说明 */,
  1, 1, 1,
  <lens_w>, <bridge>, <temple>, <frame_w>, <lens_h>,
  'Universal Fit', 0, 0,
  '["square","oval","oblong","heart","triangle"]' /* 圆框去掉 round / diamond；方框相反 */,
  '["men","women","unisex"]',
  0,
  2400, 2599, 'USD', 5, 0, 1, 0,
  1, 1, 1,
  '<NAME_JSON>',    -- 第 7 步会改，先放占位 {"en":"<model> Frame","zh":"<model> 镜框"}
  '<INTRO_JSON>',   -- 同上，占位
  '<DESC_JSON>',    -- 同上，占位
  '["presbyopia","myopia"]',
  '["minimal","classic"]', /* 看实物风格挑：character / minimal / classic / business */
  '/api/admin/r2/product/<CARD_HERO_NANOID>.jpg',    -- 产品级 3/4 hero (一般用代表色 sku/N.jpg)
  '/api/admin/r2/product/<CARD_HOVER_NANOID>.jpg'   -- 产品级 lifestyle 实拍（有就填，没有暂用代表色 angle 同图）
);
```

`created_at` / `updated_at` / `archived_at` / `weight_g` / `highlights_json` / `supplier_costs_json` 全部省略，跑数据库默认 / NULL。

### 执行方式

把整条 SQL 写到 `/tmp/lool-<model>/insert_product.sql`（含特殊字符的 JSON 用文件传比 `--command` 字符串拼接安全），然后：

```bash
npx wrangler d1 execute lool-work --remote --file=/tmp/lool-<model>/insert_product.sql
```

---

## 第 4 步 · INSERT 6 个 product_colors

```sql
INSERT INTO product_colors (id, product_id, color_id, hex, color_family, sort_order, tryon_image_url, images_json, views_json, label_json) VALUES
  ('pc-<PRODUCT_ID>-black-<model>',       '<PRODUCT_ID>', 'black-<model>',       '#000000', 'black',  0,  NULL, '[...]', '<VIEWS>', '{"en":"BLACK","zh":"亮黑"}'),
  -- ... 5 more colors (color_family 必填，从 12 色 palette 中选；参考上面的 color_family 列) ...
```

> **products** 表的 `finish` 列也在这一步写入：在 INSERT products 时带上 `finish='matte'`（或 gloss/satin/brushed/NULL）。AI 看完图后选一个。

字段说明：

- `images_json` = `["/api/admin/r2/product/<nanoid>.jpg", ...]`，从 manifest 拉。**全部 4-5 张图都放进来**，包括所有视图 + lifestyle + 细节，作为 PDP 缩略图区的"图集"。
- `tryon_image_url` 先 **NULL**，第 5-6 步补上（AR 透明 PNG）。
- `views_json` 必填（schema 自 migration 0050 起新增，migration 0051 把 `hover` 移除掉），4 个 key：
  ```json
  {
    "front": "/api/admin/r2/product/<front-nanoid>.jpg",
    "side": "/api/admin/r2/product/<side-nanoid>.jpg",
    "angle": "/api/admin/r2/product/<sku-3q-nanoid>.jpg",
    "folded": "/api/admin/r2/product/<top-down-nanoid>.jpg"
  }
  ```

  - `front` / `side` 缺值 → **报错卡住**，不要 AI 兜底生成。
  - `angle` = `sku/N.jpg` 那个 3/4 cover。
  - `folded` = `修/258X` 或 `修/76X-79X` 顶视图。
  - **没有 `hover`**——卡片 hover 图升到了产品级（见第 3 步 `card_hover_image_url`），跟某个颜色无关。
- `sort_order` 用 0/10/20/30/40/50（留间隔便于以后插队）。

---

## 第 5 步 · fal birefnet 生成 6 张透明 PNG

### 为什么用顶视图（修/~76X-~79X）当输入

`birefnet` 是矩形去背模型，输出图就是输入图把背景抠成透明。顶视图里眼镜镜腿是折叠在镜框后面的，所以输出 PNG ≈ 镜框正面 + 折叠的镜腿在背后（不像 sku 3/4 角度图镜腿斜伸出去）。这是离 AR 试戴用的"正面镜框 only"形态最近的可选源——人脸 landmark 定位时，折叠在背后的镜腿大概率会被头/耳朵挡掉。

如果将来要更标准的 tryon（参考 lool-8668 的 2048×2048 正面镜框 only），需要：a) 拍一张真正的 head-on 正面图，或 b) 用 fal img-to-img / Flux Kontext 把 3/4 转 head-on——目前先用 birefnet 顶视图凑合，效果可接受。

### 调用 fal

```bash
source .env  # 拿到 FAL_KEY

curl -sS -X POST 'https://fal.run/fal-ai/birefnet' \
  -H "Authorization: Key $FAL_KEY" \
  -H "Content-Type: application/json" \
  -d '{"image_url":"https://lool.work/api/admin/r2/product/<TOPDOWN_NANOID>.jpg"}'
```

返回 `{"image":{"url":"https://v3b.fal.media/files/.../XXX.png", ...}}`。`curl -sS "$url" -o tryon-<COLOR>.png` 把它存下来。

6 个颜色循环跑就行。同步调用快，30 秒内 6 个都能跑完。

---

## 第 6 步 · 上传 6 张 PNG + UPDATE product_colors

每张：

```bash
npx wrangler r2 object put "lool-work-products/product/<NEW_NANOID>.png" \
  --file=tryon-<COLOR>.png --content-type=image/png --remote
```

然后 6 条 UPDATE：

```sql
UPDATE product_colors SET tryon_image_url='/api/admin/r2/product/<NEW_NANOID>.png'
WHERE id='pc-<PRODUCT_ID>-<color>-<model>';
```

---

## 第 7 步 · 文案（10 语言全量）

### 架构：动态 10 语言（2026-05-23 起）

`type ContentLang = Lang`（10 语言）。商品内容 JSON（`name_json` / `intro_json` /
`description_json` / `label_json`）**任意子集的 10 语言 key 都会被运行时识别**：
`pickLang(field, contentLang)` 优先取当前 UI 语言，没有再退到 en → zh → 第一个非空。

10 个 lang code：`en, zh, ja, ko, es, fr, de, it, pt, ar`。

**最少 `en + zh`**（lool 品牌内部主语言）；其余 8 个看预算：

- 全填进 SQL 一把上线
- 留空让 admin 后续在 `LangJsonEditor`（products.$id.tsx 编辑页已是 10 tab）里慢慢补——`pickLang` 自动回退 en，不破

> 别再写"schema 只接 en+zh"的话——那是 2026-05-23 前的状态。现在底座 ready，写多少进去就显示多少。

### 风格

参考 lool-8668（Visionary Square，bold/architectural 调）和 lool-8662（Atelier Panto，quiet/literary 调）——
**lool 品牌定位 45-60 代际"去老年化"，文案需要：成熟、有质感、不油腻、不卖弄"年轻"**。
开头一个故事段（这副镜框为谁做、什么场景），中间工艺段（材质 + 镜片技术 + 配色家族），最后参数段（dimensions + lens + gender）。

每个语言不要简单机翻——用该语言写作的逻辑重写一遍，留各自语言的阅读节奏。

### 执行

写到 `/tmp/lool-<model>/update_copy.sql`：

```sql
UPDATE products SET
  name_json = '{"en":"...","zh":"...","ja":"...","ko":"...","es":"...","fr":"...","de":"...","it":"...","pt":"...","ar":"..."}',
  intro_json = '{"en":"...","zh":"...","ja":"...","ko":"...","es":"...","fr":"...","de":"...","it":"...","pt":"...","ar":"..."}',
  description_json = '{"en":"...","zh":"..."}'  -- 长描述可只填 en+zh，让其他语言走 fallback
WHERE slug = 'lool-<model>';

-- 6 色 label_json 同理 10 语言（短，全填值得）：
UPDATE product_colors SET label_json = '{"en":"BLACK","zh":"亮黑","ja":"ブラック","ko":"블랙","es":"Negro","fr":"Noir","de":"Schwarz","it":"Nero","pt":"Preto","ar":"أسود"}' WHERE id='pc-...-black-<model>';
-- ... 6 条 ...
```

注意 SQL 字符串里的单引号要转义成 `''`（如 `you''re`、`season''s`）。JSON 里的双引号自然保留。

> **真实 sample**：lool-8662 的 name_json / intro_json / 6 色 label_json 全部填 10 语言，可以复制结构。访问 `/ja/product/lool-8662`、`/fr/product/lool-8662` 等就能看到各自语言渲染。

---

## 第 8 步 · 完整性硬检查（上线门禁）

两层都要齐：

1. **产品级**：`products.card_image_url` + `card_hover_image_url` 都非 NULL
2. **颜色级**：每个 product_color 的 `views_json` 必须有 front/side/angle/folded 四个 key 全填非 null

```bash
npx wrangler d1 execute lool-work --remote --json --command \
  "SELECT slug, card_image_url, card_hover_image_url FROM products WHERE id='<PRODUCT_ID>'" \
  | python3 -c "
import sys,json
d = json.load(sys.stdin)
r = d[0]['results'][0]
miss = [k for k in ('card_image_url','card_hover_image_url') if not r.get(k)]
if miss:
    print(f'❌ product {r[\"slug\"]}: missing {miss}')
    sys.exit(1)
print(f'✅ product {r[\"slug\"]}: card + hover set')"

npx wrangler d1 execute lool-work --remote --json --command \
  "SELECT color_id, views_json FROM product_colors WHERE product_id='<PRODUCT_ID>'" \
  | python3 -c "
import sys,json
KEYS = ['front','side','angle','folded']
d = json.load(sys.stdin)
fail = False
for r in d[0]['results']:
    v = json.loads(r['views_json'] or '{}')
    missing = [k for k in KEYS if not v.get(k)]
    if missing:
        print(f'❌ {r[\"color_id\"]}: missing {missing}')
        fail = True
    else:
        print(f'✅ {r[\"color_id\"]}: 4/4 views set')
sys.exit(1 if fail else 0)"
```

缺 front/side 时：停下来跟所有者说素材不全，让供应商补拍正面 + 侧面，**不要 AI 生成**。

## 第 9 步 · 线上复核

```bash
# 1. 在 catalog 里
curl -s 'https://lool.work/api/catalog' | python3 -c "
import sys,json; d=json.load(sys.stdin)
slugs=[p.get('slug') for p in d.get('products',[])]
print('lool-<model> in catalog:', 'lool-<model>' in slugs)"

# 2. 商品页 EN 渲染、关键文案命中
curl -s 'https://lool.work/en/product/lool-<model>' | grep -c '<EN_NAME>'

# 3. 商品页 ZH 渲染
curl -s 'https://lool.work/zh/product/lool-<model>' | grep -c '<ZH_NAME>'

# 4. 21 张 jpg + 6 张 png 都 200
for ID in <all_21_jpg_ids> <all_6_png_ids>; do
  curl -sS "https://lool.work/api/admin/r2/product/$ID" -o /dev/null \
    -w "$ID  status=%{http_code}  ct=%{content_type}\n"
done

# 5. DB readback
npx wrangler d1 execute lool-work --remote --json --command \
  "SELECT color_id, tryon_image_url, views_json, json_array_length(images_json) AS n_imgs
   FROM product_colors WHERE product_id='<PRODUCT_ID>' ORDER BY sort_order"
```

期望：全 200，content-type 正确（jpg → image/jpeg，png → image/png），6 行 tryon_image_url 都非 NULL，views_json 5 个 key 全有，images_json 数量对得上。

---

## 第 9 步 · 报告

给用户一份精炼的总结，包含：

- ✅ 上线页面 URL：`https://lool.work/en/product/lool-<model>` 和 `/zh/...`
- 入库的关键字段（id / slug / name / 尺寸 / 价格 / 6 色 hex）
- 21 张产品图 + 6 张 tryon PNG 的 R2 key 列表
- **留给人工的尾巴**（如果有）：
  - 没拍到的角度（例：没有 head-on 正面）
  - 翻译只到 en+zh，其它 8 语言走 fallback
  - 任何凭判断填的字段（如 face_shape_tags、styles），让用户确认 / 修
  - review_count = 0（新品）

---

## 常见坑

| 坑                                                             | 怎么躲                                                                                            |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `tr -dc < /dev/urandom \| head -c N` 在 `set -e` 下挂          | 改用 `dd if=/dev/urandom bs=1 count=128 \| tr -dc ... \| cut -c1-N`                               |
| 主图 / `<model>.jpg` 带水印（"国内外大牌代工厂" / "源头厂家"） | 全部跳过，只用 `sku/` + `修/`                                                                     |
| 5 个尺寸数字顺序猜错                                           | 找镜腿钢印 `<model> <lens_w>□<bridge>-<temple> C<n>` 锁三个                                       |
| `curl -I`（HEAD）对 R2 route 返回 `text/html`                  | 这是 SPA route 截胡 HEAD，用 `curl -X GET -sI` 或 `curl -o /dev/null -w '%{content_type}'` 取真值 |
| /api/catalog 响应里翻不出新 SKU                                | 字段名是 `products` 不是 `items`                                                                  |
| SQL 里 JSON 含单引号（`you're`、`season's`）                   | 写到 `.sql` 文件用 `npx wrangler d1 execute --file=`，单引号转 `''`                               |
| ~~想给 10 语言写 description~~                                 | ~~别写，schema 只接 en+zh~~ → **2026-05-23 起 10 语言全开**，看第 7 步                            |
| 想用 sku/ 3/4 图当 tryon 源                                    | 不行，birefnet 出来镜腿斜伸出去，AR 不能用。用 `修/~76X-~79X` 顶视图                              |

---

## 参照实例

- `lool-8668`（Square，53/48/19/150/148，6 色，最早的样本）—— 文档结构基本沿用它
- `lool-8662`（Round Panto，44/46/25/138/148，6 色，CP 插针）—— 第一个走完全流程的样本，本 skill 就是从它复盘出来的
- 文案样本对比：8668 走 bold/architectural，8662 走 quiet/literary，新 SKU 按实物质感挑一档

---

## 触发短语

- "我有/上传/新增 一个镜框 SKU"
- "把 frames/XXXX 入库"
- "建一个新镜框 SKU"
- "frames/<model> 这个素材你处理一下"
