# Zeelool 商品 spec 字段分布分析

> 来源：解析 2101 个 `goods-detail__*.html`，成功提取 2101 个商品 spec
>
> 数据从 Next.js `self.__next_f.push` streaming JSON 中抽取
>
> 用途：lool.work v2 schema 字段全集 + enum 取值 + 分布参考

## `name`

覆盖 2101 个值，1665 个不同。

(超过 30 种取值，展示前 20)

| 值                                      | 次数 |
| --------------------------------------- | ---- |
| `Arddin ( Age 8-12 )`                   | 6    |
| `Greene Square Glasses`                 | 4    |
| `Amaker ( Age 8-12 )`                   | 4    |
| `Benitez Square Two-Tone Glasses`       | 4    |
| `Rodz Square Green Glasses`             | 4    |
| `Isaebella Butterfly Tortoise Glasses`  | 3    |
| `Danielle Tortoise Rectangle Glasses`   | 3    |
| `Hype Geometric Gold Glasses`           | 3    |
| `Nelida Round Purple Glasses`           | 3    |
| `Rodz Square Pink Glasses`              | 3    |
| `Lamar Butterfly Multicolor Glasses`    | 3    |
| `Pascal Aviator Two-Tone Glasses`       | 3    |
| `Braidsby Browline Clear Glasses`       | 3    |
| `2pcs Adjustable Sports Glasses Straps` | 3    |
| `Stylish  Colorful Eyeglasses Chains`   | 3    |
| `Richard Rectangle Black Glasses`       | 2    |
| `Riley Rectangle Black Glasses`         | 2    |
| `Lamont Rectangle Black Glasses`        | 2    |
| `Lamont Rectangle Tortoise Glasses`     | 2    |
| `Isaebella Butterfly Black Glasses`     | 2    |

## `short_name`

覆盖 2101 个值，714 个不同。

(超过 30 种取值，展示前 20)

| 值          | 次数 |
| ----------- | ---- |
| `Rodz`      | 34   |
| `Malcolm`   | 26   |
| `Isaebella` | 24   |
| `Fenn`      | 18   |
| `Yomary`    | 17   |
| `Hilary`    | 15   |
| `Libby`     | 14   |
| `Jacqui`    | 14   |
| `Payton`    | 14   |
| `Ebony`     | 14   |
| `Chanty`    | 13   |
| `Minguela`  | 13   |
| `Farris`    | 13   |
| `Kilworth`  | 13   |
| `Brandon`   | 12   |
| `Krystle`   | 12   |
| `Alberta`   | 11   |
| `Benitez`   | 10   |
| `Minfia`    | 10   |
| `Harrell`   | 10   |

## `sku`

覆盖 2101 个值，1534 个不同。

(超过 30 种取值，展示前 20)

| 值             | 次数 |
| -------------- | ---- |
| `JGM470487-01` | 3    |
| `JGM470487-02` | 3    |
| `JGM635348-01` | 3    |
| `JGT776862-04` | 3    |
| `OA01968-05`   | 3    |
| `OP01899-01`   | 3    |
| `FA0176-02`    | 2    |
| `FA0178-02`    | 2    |
| `FA0249-01`    | 2    |
| `FA0431-01`    | 2    |
| `FA0434-02`    | 2    |
| `FA0481-01`    | 2    |
| `FA0602-01`    | 2    |
| `FA0761-03`    | 2    |
| `FA0764-01`    | 2    |
| `FA0892-01`    | 2    |
| `FA0892-02`    | 2    |
| `FM0125-01`    | 2    |
| `FM0125-02`    | 2    |
| `FM0361-01`    | 2    |

## `spu`

覆盖 2101 个值，687 个不同。

(超过 30 种取值，展示前 20)

| 值         | 次数 |
| ---------- | ---- |
| `TX548130` | 34   |
| `VFT0269`  | 26   |
| `FP0044`   | 24   |
| `JG389724` | 18   |
| `OX368841` | 17   |
| `FX0206`   | 15   |
| `OP791781` | 14   |
| `JG285314` | 14   |
| `OT465170` | 14   |
| `OP652540` | 14   |
| `DX978968` | 13   |
| `WA953631` | 13   |
| `OP02098`  | 13   |
| `JG135988` | 13   |
| `VFP0306`  | 12   |
| `OX999416` | 12   |
| `FP0668`   | 11   |
| `WA035804` | 10   |
| `JG151789` | 10   |
| `OP049594` | 10   |

## `frame_shape`

覆盖 2101 个值，10 个不同。

| 值          | 出现次数 |
| ----------- | -------- |
| `Square`    | 674      |
| `Rectangle` | 480      |
| `Cat eye`   | 291      |
| `Butterfly` | 138      |
| `Round`     | 127      |
| `Geometric` | 120      |
| `Aviator`   | 112      |
| ``          | 66       |
| `Browline`  | 63       |
| `Oval`      | 30       |

## `frame_type`

覆盖 2101 个值，4 个不同。

| 值         | 出现次数 |
| ---------- | -------- |
| `Full Rim` | 1914     |
| `Semi Rim` | 93       |
| ``         | 66       |
| `Rimless`  | 28       |

## `frame_nose`

覆盖 2101 个值，3 个不同。

| 值    | 出现次数 |
| ----- | -------- |
| `No`  | 1558     |
| `Yes` | 478      |
| ``    | 65       |

## `frame_leg_length`

覆盖 2101 个值，36 个不同。

(超过 30 种取值，展示前 20)

| 值       | 次数 |
| -------- | ---- |
| `145`    | 781  |
| `145.00` | 328  |
| `148`    | 153  |
| `142`    | 144  |
| `143`    | 86   |
| `146`    | 79   |
| ``       | 66   |
| `140`    | 65   |
| `150`    | 56   |
| `144`    | 44   |
| `140.00` | 41   |
| `147`    | 36   |
| `142.00` | 33   |
| `150.00` | 26   |
| `148.00` | 26   |
| `149`    | 25   |
| `138`    | 21   |
| `135`    | 14   |
| `147.00` | 14   |
| `141`    | 11   |

## `glass_height`

覆盖 2101 个值，258 个不同。

(超过 30 种取值，展示前 20)

| 值      | 次数 |
| ------- | ---- |
| `45`    | 101  |
| `46`    | 75   |
| ``      | 66   |
| `47`    | 55   |
| `43`    | 51   |
| `44`    | 47   |
| `49`    | 46   |
| `40`    | 35   |
| `42`    | 33   |
| `46.5`  | 32   |
| `45.5`  | 30   |
| `39`    | 29   |
| `46.2`  | 28   |
| `42.5`  | 28   |
| `48`    | 27   |
| `44.90` | 26   |
| `47.00` | 26   |
| `51`    | 25   |
| `42.3`  | 24   |
| `46.00` | 22   |

## `lens_perimeter`

覆盖 2101 个值，196 个不同。

(超过 30 种取值，展示前 20)

| 值       | 次数 |
| -------- | ---- |
| ``       | 1464 |
| `168.52` | 20   |
| `156.43` | 19   |
| `165.77` | 15   |
| `165.34` | 12   |
| `171.54` | 12   |
| `166.97` | 12   |
| `169.44` | 11   |
| `159.36` | 10   |
| `175.03` | 10   |
| `176.07` | 10   |
| `171.61` | 10   |
| `171.00` | 9    |
| `160.04` | 8    |
| `161.93` | 8    |
| `154.86` | 8    |
| `152.37` | 8    |
| `166.17` | 7    |
| `172.28` | 7    |
| `154.82` | 7    |

## `products_category_en`

覆盖 2101 个值，8 个不同。

| 值                                                       | 出现次数 |
| -------------------------------------------------------- | -------- |
| `Frame/Lens`                                             | 1929     |
| `Frame/Sunglasses/Finished Sunglasses`                   | 71       |
| `Frame/Kids Eyeglasses`                                  | 35       |
| `Accessories/Accessories/Eyeglasses Chain`               | 30       |
| `Accessories/Accessories/Eyeglasses Case/Porch`          | 15       |
| `Accessories/Accessories`                                | 9        |
| `Accessories/Accessories/Anti-slip Cover for Eyeglasses` | 7        |
| `Accessories/Accessories/Storage`                        | 5        |

## `products_category`

覆盖 2101 个值，8 个不同。

| 值                                                  | 出现次数 |
| --------------------------------------------------- | -------- |
| `Ã©ÂÂÃ¦Â¡Â/Ã¥ÂÂÃ¥Â­Â¦Ã©ÂÂ`                          | 1929     |
| `Ã©ÂÂÃ¦Â¡Â/Ã¥Â¤ÂªÃ©ÂÂ³Ã©ÂÂ/Ã¦ÂÂÃ¥ÂÂÃ¥Â¤ÂªÃ©ÂÂ³Ã©ÂÂ` | 71       |
| `Ã©ÂÂÃ¦Â¡Â/Ã¥ÂÂ¿Ã§Â«Â¥Ã©ÂÂ`                         | 35       |
| `Ã©ÂÂÃ©Â¥Â°/Ã©ÂÂÃ¤Â»Â¶/Ã§ÂÂ¼Ã©ÂÂÃ©ÂÂ¾`              | 30       |
| `Ã©ÂÂÃ©Â¥Â°/Ã©ÂÂÃ¤Â»Â¶/Ã©ÂÂÃ§ÂÂ/Ã©ÂÂÃ¨Â¢Â`          | 15       |
| `Ã©ÂÂÃ©Â¥Â°/Ã©Â¥Â°Ã¥ÂÂ`                             | 9        |
| `Ã©ÂÂÃ©Â¥Â°/Ã©ÂÂÃ¤Â»Â¶/Ã§ÂÂ¼Ã©ÂÂÃ©ÂÂ²Ã¦Â»ÂÃ¥Â¥Â`    | 7        |
| `Ã©ÂÂÃ©Â¥Â°/Ã©ÂÂÃ¤Â»Â¶/Ã¦ÂÂ¶Ã§ÂºÂ³`                 | 5        |

## `product_thickness`

覆盖 2101 个值，4 个不同。

| 值             | 出现次数 |
| -------------- | -------- |
| `normal frame` | 1270     |
| ``             | 556      |
| `thick frame`  | 141      |
| `thin frame`   | 134      |

## `intro`

覆盖 2101 个值，1410 个不同。

(超过 30 种取值，展示前 20)

| 值                                                                                 | 次数 |
| ---------------------------------------------------------------------------------- | ---- |
| ``                                                                                 | 329  |
| `Made with premium materials, these glasses are durable and wear-resisting. The f` | 29   |
| `Made with premium materials, these glasses are durable and wear-resisting. The f` | 11   |
| `Made with premium materials, this stylish pair of glasses is suitable for all-da` | 10   |
| `With Kilworth, you may find new things in your daily life. Made with premium mat` | 9    |
| `Made with premium materials, this pair of glasses is suitable for all-day comfor` | 9    |
| `Made with high-quality material, the whole frame is very smooth and soft, lettin` | 7    |
| `Made with premium materials, this pair of glasses is suitable for all-day comfor` | 7    |
| `Made with high-quality material, these glasses are very lightweight. The frame i` | 6    |
| `Made with premium materials, this pair of glasses is suitable for all-day comfor` | 6    |
| `Present your cool side with these aviator glasses. Crafted from premium material` | 6    |
| `Made with premium materials, these glasses are durable and wear-resisting. The s` | 6    |
| `Made with premium materials, this stylish pair of cat-eye glasses is suitable fo` | 5    |
| `These stylish eyeglasses are professional enough to wear in the workroom but are` | 5    |
| `Made with high-quality material, these magnetic eyeglasses strap look lovely and` | 5    |
| `The cat-eye comes on strong with these chic frames for women. The full-rim cat-e` | 4    |
| `The cat-eye comes on strong with these chic frames for women. The full-rim butte` | 4    |
| `With Kenish, you may find new things in your daily life. Made with premium aceta` | 4    |
| `With Savitrie, you may find new things in your daily life. Made with premium mat` | 4    |
| `Made with premium materials, this stylish pair of glasses is suitable for all-da` | 4    |

## `description`

覆盖 2101 个值，1397 个不同。

(超过 30 种取值，展示前 20)

| 值                                                                                 | 次数 |
| ---------------------------------------------------------------------------------- | ---- |
| ``                                                                                 | 288  |
| `Zeelool new designer Sparkle semi-frame glasses are suited for women to show sty` | 6    |
| `Zeelool Zeyna glasses in square shapes are the new pair of modern fashion glasse` | 6    |
| `Zeelool Violet square frame glasses with metal material at a terrific price are ` | 5    |
| `The Zeelool latest Donnalyn eyeglasses have Donnalyn for mobile and computer,  c` | 5    |
| `The latest stylish magnetic glasses strap accessories in floral color to show yo` | 5    |
| `Zeelool top-quality Chanty TR90 frame glasses withÃÂ try-onÃÂ tool, round Chan`   | 4    |
| `Gleam black and pink glasses attract attention for their rectangular frame desig` | 4    |
| `The Brookins frames glasses with rectangular design are fine and affordable. Ord` | 4    |
| `Zeelool square Dacarine glasses are for sale online. Dacarine eyeglasses at affo` | 4    |
| `Try Malcolm nerdy square glasses with a try-onÃÂ tool at Zeelool. These best sq`  | 4    |
| `Zeelool top-quality Ebony TR90 frame glasses withÃÂ try-onÃÂ tool, square Ebon`   | 4    |
| `The Lidia leopard frames glasses with a cat-eye shape design are fine and afford` | 4    |
| `Zeelool new designer Poutine mixed-materials full frame glasses are suited for w` | 4    |
| `The Pascal black prescription glasses with aviator frames are unique and so styl` | 4    |
| `Zeelool top-quality Ismail acetate frame glasses withÃÂ try-onÃÂ tool, aviator`   | 3    |
| `The Barrett browline prescription glasses are unique and so stylish, good for me` | 3    |
| `Zeelool men's geometric sunglasses in silver color are the new pair of modern fa` | 3    |
| `Zeelool men's geometric glasses in silver color are the new pair of modern fashi` | 3    |
| `Zeelool geometric Sileidy glasses for sale online, purple-pink Sileidy eyeglasse` | 3    |

## `is_frame_only`

覆盖 2101 个值，2 个不同。

| 值  | 出现次数 |
| --- | -------- |
| `1` | 1356     |
| `2` | 745      |

## `is_transitions_lens`

覆盖 2101 个值，2 个不同。

| 值  | 出现次数 |
| --- | -------- |
| `2` | 1361     |
| `1` | 740      |

## `is_smart`

覆盖 2101 个值，1 个不同。

| 值  | 出现次数 |
| --- | -------- |
| `2` | 2101     |

## `is_web_sunglasses_classification`

覆盖 2101 个值，2 个不同。

| 值  | 出现次数 |
| --- | -------- |
| `2` | 1467     |
| `1` | 634      |

## `progressive_lenses`

覆盖 2101 个值，2 个不同。

| 值  | 出现次数 |
| --- | -------- |
| `1` | 1944     |
| `2` | 157      |

## `recipient_rule`

覆盖 2101 个值，1 个不同。

| 值  | 出现次数 |
| --- | -------- |
| `1` | 2101     |

## `designer_name`

覆盖 2101 个值，47 个不同。

(超过 30 种取值，展示前 20)

| 值               | 次数 |
| ---------------- | ---- |
| ``               | 1018 |
| `Yulia`          | 181  |
| `Winni`          | 171  |
| `C.TREE`         | 98   |
| `Jasmine`        | 96   |
| `Finn`           | 82   |
| `Youjia`         | 67   |
| `JINX`           | 56   |
| `Ethan`          | 54   |
| `Wawa`           | 52   |
| `IB`             | 46   |
| `GALE`           | 44   |
| `20300`          | 12   |
| `Sheila`         | 11   |
| `Jasmine/C.TREE` | 10   |
| `1071`           | 9    |
| `Monster`        | 8    |
| `20022`          | 7    |
| `Jasmine/Winni`  | 7    |
| `865`            | 6    |

## `eco_material`

覆盖 2101 个值，3 个不同。

| 值                   | 出现次数 |
| -------------------- | -------- |
| `Ã¦Â­Â£Ã¥Â¸Â¸Ã¦Â¬Â¾` | 2009     |
| ``                   | 67       |
| `Ã§ÂÂ¯Ã¤Â¿ÂÃ¦Â¬Â¾`   | 25       |

## `feature_introduction_id`

覆盖 2101 个值，4 个不同。

| 值  | 出现次数 |
| --- | -------- |
| `0` | 2098     |
| `1` | 1        |
| `2` | 1        |
| `4` | 1        |

## `products_promotions_id_wap`

覆盖 2101 个值，14 个不同。

| 值    | 出现次数 |
| ----- | -------- |
| `0`   | 622      |
| `87`  | 393      |
| `90`  | 311      |
| `53`  | 246      |
| `89`  | 229      |
| `60`  | 169      |
| `102` | 45       |
| `103` | 24       |
| `108` | 17       |
| `91`  | 12       |
| `92`  | 12       |
| `113` | 9        |
| `93`  | 8        |
| `95`  | 4        |

## `prescription_type` (list field)

覆盖 2115 个值，8 个不同。

| 值                            | 出现次数 |
| ----------------------------- | -------- |
| `Single-Vision`               | 1263     |
| `Progressive`                 | 386      |
| ``                            | 150      |
| `Single Vision`               | 146      |
| `Sunglasses Prescription`     | 90       |
| `Reading Glasses`             | 45       |
| `Non-Prescription`            | 27       |
| `Sunglasses Non-Prescription` | 8        |

## `product_frame_color` (list field)

覆盖 2206 个值，24 个不同。

| 值           | 出现次数 |
| ------------ | -------- |
| `Black`      | 476      |
| `Tortoise`   | 277      |
| `Clear`      | 169      |
| `Two-tone`   | 151      |
| `Pink`       | 114      |
| `Brown`      | 106      |
| `Glitter`    | 96       |
| `Blue`       | 95       |
| `Gold`       | 91       |
| `Green`      | 90       |
| `Multicolor` | 77       |
| `Beige`      | 70       |
| `Red`        | 61       |
| `Silver`     | 59       |
| `Gray`       | 56       |
| `Purple`     | 49       |
| `Animal`     | 35       |
| `Pattern`    | 30       |
| `Floral`     | 22       |
| `Iridescent` | 22       |
| `White`      | 21       |
| `Yellow`     | 16       |
| `Orange`     | 14       |
| `Rose Gold`  | 9        |

---

## 商品支持的 prescription_type 组合（频次）

共 3 种独特组合：

| 组合                                                             | 商品数 |
| ---------------------------------------------------------------- | ------ |
|                                                                  | 22     |
| Non-Prescription / Progressive / Reading Glasses / Single Vision | 10     |
| Sunglasses Non-Prescription / Sunglasses Prescription            | 6      |

---

## frame_shape × frame_type 交叉

| frame_shape |     | Full Rim | Rimless | Semi Rim |
| ----------- | --- | -------- | ------- | -------- |
|             | 66  | 0        | 0       | 0        |
| Aviator     | 0   | 106      | 0       | 6        |
| Browline    | 0   | 61       | 0       | 2        |
| Butterfly   | 0   | 135      | 2       | 1        |
| Cat eye     | 0   | 280      | 1       | 10       |
| Geometric   | 0   | 108      | 2       | 10       |
| Oval        | 0   | 30       | 0       | 0        |
| Rectangle   | 0   | 443      | 20      | 17       |
| Round       | 0   | 111      | 3       | 13       |
| Square      | 0   | 640      | 0       | 34       |

---

## 数值字段分布

### `frame_leg_length` (2035 样本)

- 最小: 126.0
- 25%: 145.0
- 中位: 145.0
- 75%: 145.0
- 最大: 160.0
- 平均: 144.7

### `glass_height` (2035 样本)

- 最小: 29.3
- 25%: 41.8
- 中位: 44.5
- 75%: 46.6
- 最大: 54.0
- 平均: 44.1

### `lens_perimeter` (637 样本)

- 最小: 120.8
- 25%: 156.4
- 中位: 164.7
- 75%: 168.5
- 最大: 179.2
- 平均: 162.2
