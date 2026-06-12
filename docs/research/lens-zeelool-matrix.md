# Zeelool 镜片完整价格矩阵（API dump 解析）

> 来源：`api.zeelool.com/api/lens/lens_show?prescription_type=...&product_id=9548&...`
>
> 7 个 prescription_type 各调一次（Corlette SKU `ZJGX955573-04` 内部 product_id=9548）。
>
> JSON 原始 dump 在 `lool.work/zeelool-research/lens-api/`。
>
> 解析后扁平化为 SKU 行：每行 = (prescription_type × lens_type × color × index/brand)。

## 拉取摘要

| Prescription Type           | 状态                                                              |
| --------------------------- | ----------------------------------------------------------------- |
| Frame_Only                  | 14 SKU rows                                                       |
| Single-Vision               | code=411 msg=No lens types found for the given prescription type. |
| Progressive                 | 16 SKU rows                                                       |
| Reading_Glasses             | 40 SKU rows                                                       |
| Non-Prescription            | 16 SKU rows                                                       |
| Sunglasses_Non-Prescription | 11 SKU rows                                                       |
| Sunglasses_Prescription     | 22 SKU rows                                                       |

**合计：119 个 SKU 行**

---

## Frame_Only

### Frame Only _<sub>(category: Frame Only)</sub>_

| Index          | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                                                |
| -------------- | ----- | ----- | ---------- | --- | --- | ------ | -------------------------------------------------------------------------- |
| 1.57 Mid-Index | non   | non   | `10000000` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |

### Standard Eyeglass Lenses _<sub>(category: 单光镜)</sub>_

| Index          | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                                                |
| -------------- | ----- | ----- | ---------- | --- | --- | ------ | -------------------------------------------------------------------------- |
| 1.57 Mid-Index | non   | non   | `22100000` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |

### Blue-Light Blocking _<sub>(category: 单光镜)</sub>_

| Index          | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                                                |
| -------------- | ----- | ----- | ---------- | --- | --- | ------ | -------------------------------------------------------------------------- |
| 1.57 Mid-Index | non   | non   | `22200000` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |

### Driving Lenses _<sub>(category: 驾驶镜)</sub>_

| Index           | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                           |
| --------------- | ----- | ----- | ---------- | --- | --- | ------ | ----------------------------------------------------- |
| 1.61 High-Index | non   | non   | `53200000` | $15 | $15 | $15    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |

### Color-Tinted _<sub>(category: 单光镜)</sub>_

| Index          | Brand | Color          | SKU code   | OD$ | OS$ | Index$ | Description                                                                |
| -------------- | ----- | -------------- | ---------- | --- | --- | ------ | -------------------------------------------------------------------------- |
| 1.57 Mid-Index | non   | Dark Brown     | `22001030` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Dark Gray      | `22001010` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Dark Green     | `22001080` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Gradient Brown | `22001040` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Gradient Gray  | `22001020` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Light Brown    | `22001070` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Light Yellow   | `22001060` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Light Red      | `22001050` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |

### Photochromic with Blue-Light Blocking _<sub>(category: 单光镜)</sub>_

| Index          | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                                                |
| -------------- | ----- | ----- | ---------- | --- | --- | ------ | -------------------------------------------------------------------------- |
| 1.57 Mid-Index | non   | Amber | `22603000` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Gray  | `22602000` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |

---

## Progressive

### Classic Lenses _<sub>(category: 渐进镜)</sub>_

| Index                 | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                           |
| --------------------- | ----- | ----- | ---------- | --- | --- | ------ | ----------------------------------------------------- |
| 1.61 High-Index       | non   | non   | `33100000` | $30 | $30 | $30    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index (Pro) | pro   | non   | `33100001` | $45 | $45 | $45    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index       | non   | non   | `34100000` | $60 | $60 | $60    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index (Pro) | pro   | non   | `34100001` | $90 | $90 | $90    |                                                       |

### Blue-Light Blocking _<sub>(category: 渐进镜)</sub>_

| Index                 | Brand | Color | SKU code   | OD$  | OS$  | Index$ | Description                                           |
| --------------------- | ----- | ----- | ---------- | ---- | ---- | ------ | ----------------------------------------------------- |
| 1.61 High-Index       | non   | non   | `33200000` | $32  | $32  | $32    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index (Pro) | pro   | non   | `33200001` | $50  | $50  | $50    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index       | non   | non   | `34200000` | $65  | $65  | $65    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index (Pro) | pro   | non   | `34200001` | $105 | $105 | $105   |                                                       |

### Progressive Photochromic with Blue-Light Blocking _<sub>(category: 渐进镜)</sub>_

| Index                 | Brand | Color | SKU code   | OD$  | OS$  | Index$ | Description                                           |
| --------------------- | ----- | ----- | ---------- | ---- | ---- | ------ | ----------------------------------------------------- |
| 1.61 High-Index       | non   | Amber | `33603000` | $56  | $56  | $56    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index (Pro) | pro   | Amber | `33603001` | $86  | $86  | $86    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index       | non   | Amber | `34603000` | $96  | $96  | $96    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index (Pro) | pro   | Amber | `34603001` | $116 | $116 | $116   |                                                       |
| 1.61 High-Index       | non   | Gray  | `33602000` | $56  | $56  | $56    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index (Pro) | pro   | Gray  | `33602001` | $86  | $86  | $86    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index       | non   | Gray  | `34602000` | $96  | $96  | $96    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index (Pro) | pro   | Gray  | `34602001` | $116 | $116 | $116   |                                                       |

---

## Reading_Glasses

### Standard Eyeglass Lenses _<sub>(category: 单光镜)</sub>_

| Index                 | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                           |
| --------------------- | ----- | ----- | ---------- | --- | --- | ------ | ----------------------------------------------------- |
| 1.61 High-Index       | non   | non   | `23100000` | $10 | $10 | $10    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index (Pro) | pro   | non   | `23100001` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index       | non   | non   | `24100000` | $50 | $50 | $50    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index (Pro) | pro   | non   | `24100001` | $70 | $70 | $70    |                                                       |

### Blue-Light Blocking _<sub>(category: 单光镜)</sub>_

| Index                 | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                           |
| --------------------- | ----- | ----- | ---------- | --- | --- | ------ | ----------------------------------------------------- |
| 1.61 High-Index       | non   | non   | `23200000` | $10 | $10 | $10    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index (Pro) | pro   | non   | `23200001` | $30 | $30 | $30    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index       | non   | non   | `24200000` | $50 | $50 | $50    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index (Pro) | pro   | non   | `24200001` | $70 | $70 | $70    |                                                       |

### Driving Lenses _<sub>(category: 驾驶镜)</sub>_

| Index           | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                           |
| --------------- | ----- | ----- | ---------- | --- | --- | ------ | ----------------------------------------------------- |
| 1.61 High-Index | non   | non   | `53200000` | $15 | $15 | $15    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | non   | `54200000` | $45 | $45 | $45    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |

### Color-Tinted _<sub>(category: 单光镜)</sub>_

| Index           | Brand | Color          | SKU code   | OD$ | OS$ | Index$ | Description                                           |
| --------------- | ----- | -------------- | ---------- | --- | --- | ------ | ----------------------------------------------------- |
| 1.61 High-Index | non   | Dark Brown     | `23001030` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Dark Brown     | `24001030` | $55 | $55 | $55    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Dark Gray      | `23001010` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Dark Gray      | `24001010` | $55 | $55 | $55    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Dark Green     | `23001080` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Dark Green     | `24001080` | $55 | $55 | $55    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Gradient Brown | `23001040` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Gradient Brown | `24001040` | $55 | $55 | $55    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Gradient Gray  | `23001020` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Gradient Gray  | `24001020` | $55 | $55 | $55    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Light Brown    | `23001070` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Light Brown    | `24001070` | $55 | $55 | $55    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Light Yellow   | `23001060` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Light Yellow   | `24001060` | $55 | $55 | $55    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Light Red      | `23001050` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Light Red      | `24001050` | $55 | $55 | $55    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |

### Polarized Sunglass Lenses _<sub>(category: 单光镜)</sub>_

| Index           | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                           |
| --------------- | ----- | ----- | ---------- | --- | --- | ------ | ----------------------------------------------------- |
| 1.61 High-Index | non   | Amber | `23403000` | $35 | $35 | $35    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Amber | `24403000` | $65 | $65 | $65    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Gray  | `23402000` | $35 | $35 | $35    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Gray  | `24402000` | $65 | $65 | $65    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Green | `23407000` | $35 | $35 | $35    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Green | `24407000` | $65 | $65 | $65    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |

### Photochromic with Blue-Light Blocking _<sub>(category: 单光镜)</sub>_

| Index                 | Brand | Color | SKU code   | OD$  | OS$  | Index$ | Description                                           |
| --------------------- | ----- | ----- | ---------- | ---- | ---- | ------ | ----------------------------------------------------- |
| 1.61 High-Index       | non   | Amber | `23603000` | $30  | $30  | $30    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index (Pro) | pro   | Amber | `23603001` | $40  | $40  | $40    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index       | non   | Amber | `24603000` | $65  | $65  | $65    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index (Pro) | pro   | Amber | `24603001` | $115 | $115 | $115   |                                                       |
| 1.61 High-Index       | non   | Gray  | `23602000` | $30  | $30  | $30    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index (Pro) | pro   | Gray  | `23602001` | $40  | $40  | $40    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index       | non   | Gray  | `24602000` | $65  | $65  | $65    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index (Pro) | pro   | Gray  | `24602001` | $115 | $115 | $115   |                                                       |

---

## Non-Prescription

### Standard Eyeglass Lenses _<sub>(category: 单光镜)</sub>_

| Index          | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                                                |
| -------------- | ----- | ----- | ---------- | --- | --- | ------ | -------------------------------------------------------------------------- |
| 1.57 Mid-Index | non   | non   | `22100000` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |

### Blue-Light Blocking _<sub>(category: 单光镜)</sub>_

| Index          | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                                                |
| -------------- | ----- | ----- | ---------- | --- | --- | ------ | -------------------------------------------------------------------------- |
| 1.57 Mid-Index | non   | non   | `22200000` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |

### Driving Lenses _<sub>(category: 驾驶镜)</sub>_

| Index           | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                           |
| --------------- | ----- | ----- | ---------- | --- | --- | ------ | ----------------------------------------------------- |
| 1.61 High-Index | non   | non   | `53200000` | $15 | $15 | $15    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |

### Color-Tinted _<sub>(category: 单光镜)</sub>_

| Index          | Brand | Color          | SKU code   | OD$ | OS$ | Index$ | Description                                                                |
| -------------- | ----- | -------------- | ---------- | --- | --- | ------ | -------------------------------------------------------------------------- |
| 1.57 Mid-Index | non   | Dark Brown     | `22001030` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Dark Gray      | `22001010` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Dark Green     | `22001080` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Gradient Brown | `22001040` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Gradient Gray  | `22001020` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Light Brown    | `22001070` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Light Yellow   | `22001060` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Light Red      | `22001050` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |

### Polarized Sunglass Lenses _<sub>(category: 单光镜)</sub>_

| Index          | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                                                |
| -------------- | ----- | ----- | ---------- | --- | --- | ------ | -------------------------------------------------------------------------- |
| 1.57 Mid-Index | non   | Amber | `22403000` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Gray  | `22402000` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Green | `22407000` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |

### Photochromic with Blue-Light Blocking _<sub>(category: 单光镜)</sub>_

| Index          | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                                                |
| -------------- | ----- | ----- | ---------- | --- | --- | ------ | -------------------------------------------------------------------------- |
| 1.57 Mid-Index | non   | Amber | `22603000` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Gray  | `22602000` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |

---

## Sunglasses_Non-Prescription

### Color-Tinted _<sub>(category: 单光镜)</sub>_

| Index          | Brand | Color          | SKU code   | OD$ | OS$ | Index$ | Description                                                                |
| -------------- | ----- | -------------- | ---------- | --- | --- | ------ | -------------------------------------------------------------------------- |
| 1.57 Mid-Index | non   | Dark Brown     | `22001030` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Dark Gray      | `22001010` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Dark Green     | `22001080` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Gradient Brown | `22001040` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Gradient Gray  | `22001020` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Light Brown    | `22001070` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Light Yellow   | `22001060` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Light Red      | `22001050` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |

### Polarized Sunglass Lenses _<sub>(category: 单光镜)</sub>_

| Index          | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                                                |
| -------------- | ----- | ----- | ---------- | --- | --- | ------ | -------------------------------------------------------------------------- |
| 1.57 Mid-Index | non   | Amber | `22403000` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Gray  | `22402000` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.57 Mid-Index | non   | Green | `22407000` | $0  | $0  | $0     | Standard Thickness / Updated Hard Coating / Anti-Scratch / Anti-Reflective |

---

## Sunglasses_Prescription

### Color-Tinted _<sub>(category: 单光镜)</sub>_

| Index           | Brand | Color          | SKU code   | OD$ | OS$ | Index$ | Description                                           |
| --------------- | ----- | -------------- | ---------- | --- | --- | ------ | ----------------------------------------------------- |
| 1.61 High-Index | non   | Dark Brown     | `23001030` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Dark Brown     | `24001030` | $55 | $55 | $55    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Dark Gray      | `23001010` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Dark Gray      | `24001010` | $55 | $55 | $55    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Dark Green     | `23001080` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Dark Green     | `24001080` | $55 | $55 | $55    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Gradient Brown | `23001040` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Gradient Brown | `24001040` | $55 | $55 | $55    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Gradient Gray  | `23001020` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Gradient Gray  | `24001020` | $55 | $55 | $55    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Light Brown    | `23001070` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Light Brown    | `24001070` | $55 | $55 | $55    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Light Yellow   | `23001060` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Light Yellow   | `24001060` | $55 | $55 | $55    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Light Red      | `23001050` | $25 | $25 | $25    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Light Red      | `24001050` | $55 | $55 | $55    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |

### Polarized Sunglass Lenses _<sub>(category: 单光镜)</sub>_

| Index           | Brand | Color | SKU code   | OD$ | OS$ | Index$ | Description                                           |
| --------------- | ----- | ----- | ---------- | --- | --- | ------ | ----------------------------------------------------- |
| 1.61 High-Index | non   | Amber | `23403000` | $35 | $35 | $35    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Amber | `24403000` | $65 | $65 | $65    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Gray  | `23402000` | $35 | $35 | $35    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Gray  | `24402000` | $65 | $65 | $65    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.61 High-Index | non   | Green | `23407000` | $35 | $35 | $35    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |
| 1.67 High-Index | non   | Green | `24407000` | $65 | $65 | $65    | Updated Hard Coating / Anti-Scratch / Anti-Reflective |

---

## 跨 prescription type 对比

### 每 prescription_type 含哪些 lens_type

| Prescription                | Lens Types                                                                                                                                    |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Frame_Only                  | Blue-Light Blocking, Color-Tinted, Driving Lenses, Frame Only, Photochromic with Blue-Light Blocking, Standard Eyeglass Lenses                |
| Progressive                 | Blue-Light Blocking, Classic Lenses, Progressive Photochromic with Blue-Light Blocking                                                        |
| Reading_Glasses             | Blue-Light Blocking, Color-Tinted, Driving Lenses, Photochromic with Blue-Light Blocking, Polarized Sunglass Lenses, Standard Eyeglass Lenses |
| Non-Prescription            | Blue-Light Blocking, Color-Tinted, Driving Lenses, Photochromic with Blue-Light Blocking, Polarized Sunglass Lenses, Standard Eyeglass Lenses |
| Sunglasses_Non-Prescription | Color-Tinted, Polarized Sunglass Lenses                                                                                                       |
| Sunglasses_Prescription     | Color-Tinted, Polarized Sunglass Lenses                                                                                                       |

### 所有出现过的折射率/品牌组合

| index_name            | brand |
| --------------------- | ----- |
| 1.57 Mid-Index        | non   |
| 1.61 High-Index       | non   |
| 1.61 High-Index (Pro) | pro   |
| 1.67 High-Index       | non   |
| 1.67 High-Index (Pro) | pro   |

### 所有镜片颜色（12 种）

| color          | color_title    |
| -------------- | -------------- |
| Amber          | Amber          |
| Dark Brown     | Dark Brown     |
| Dark Gray      | Dark Gray      |
| Dark Green     | Dark Green     |
| Gradient Brown | Gradient Brown |
| Gradient Gray  | Gradient Gray  |
| Gray           | Gray           |
| Green          | Green          |
| Light Brown    | Light Brown    |
| Light Yellow   | Light Yellow   |
| Pink           | Light Red      |
| non            | non            |
