# LabelXTCForge 0.12.0

主版本起于竞品差距清单的第一项待补功能：**变量公式**。标签上原来只能放「一列数据或一个默认值」，
现在可以放一条算出来的值。

## 变量公式（fx）

- 变量面板每个变量名右侧新增 `fx` 开关；点亮后该变量由「列/默认值」改为「公式」计算，
  普通变量完全不受影响，旧设计文件读入后一律按普通变量处理。
- 公式写在变量面板里，如 `concat(料号, "-", 批次)`、`date("yyyyMMdd")`、`substr(批次,1,4)`。
- 支持函数：`date` `time` `concat` `upper` `lower` `trim` `len` `substr` `left` `right`
  `pad` `replace` `if` `round`；日期格式支持 `yyyy yy MM M dd d HH H mm m ss s`。
- 公式里直接用变量名引用同一标签的其它变量，支持多级引用；循环引用、未知字段、语法错误
  **不会卡住预览或打印**，一律回退为该变量的默认值。
- 行内实时显示「结果：…」与函数提示；语法错误直接红字标出具体原因（如「函数 concat 缺少右括号」）。
- 预览、画布、预检、打印共用同一条取值链（`makeVariableValueOf`），公式值不会出现
  「预览是一套、打出来是另一套」。

## 兼容性

- `Variable` 新增可选字段 `kind` / `formula`，旧 `.zplab` 文件无需迁移。
- 导出的 ZPL 中，公式变量按默认值落地（ZPL 本身没有公式概念）；公式只在本应用打印链路生效。

## 门禁

- `tsc -b`、`eslint --max-warnings 0` 通过；新增 `formula.test.ts`、`variableFormula.test.ts` 共 15 例。
