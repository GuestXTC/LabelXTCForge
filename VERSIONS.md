# LabelXTCForge · 版本索引（基于 ZPLab 二次开发）

本仓库存放 **源码** 与 **当前版本安装包**。安装包在 `installers/` 目录，为 Windows x64 的 NSIS 安装程序，静默安装参数 `/S`。

## 当前版本

| 安装包 | 主要变更 |
| --- | --- |
| `LabelXTCForge-定制版-0.9.1-x64-setup.exe` | 支持所有标签打印机（ZPL / TSPL / 系统驱动）；表格为独立对象（单 Canvas 绘制、拖线改列宽/行高、右键合并拆分）；所见即所印，打印不再换字体 |

历史版本不再随仓库发布，需要回溯时请看提交历史。

## 安装

```powershell
# 覆盖升级，静默安装
.\LabelXTCForge-定制版-0.9.1-x64-setup.exe /S
```

首次运行若被 SmartScreen 拦截，点「更多信息 → 仍要运行」（安装包未做签名）。

## 源码

根目录即完整源码树（Tauri 2 + React + Rust，pnpm workspace）：

```bash
pnpm install
pnpm dev                            # 开发
pnpm tauri build --bundles nsis     # 出安装包
```

环境：Node 20+、pnpm 9+、Rust stable。

## 与实机的对应关系

- 标签机：QR-588 系列（`50X40`、`100X70` 两个队列），TSPL 指令集，USB 直连
- 办公打印机：HP Smart Tank 510（WSD + 原厂驱动双队列）
- 设计目标「所见即所印」：画布用系统原字体渲染，打印不改字体
