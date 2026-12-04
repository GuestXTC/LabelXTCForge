# LabelXTCForge · 版本索引（基于 ZPLab 二次开发）

本仓库存放 **源码**；安装包走 GitHub Releases 发布（Windows x64，NSIS 安装程序，静默安装参数 `/S`）。

## 下载

| 渠道 | 地址 |
| --- | --- |
| GitHub Releases（推荐） | <https://github.com/GuestXTC/LabelXTCForge/releases/latest> |
| 当前版本直链 | <https://github.com/GuestXTC/LabelXTCForge/releases/download/v0.9.112/LabelXTCForge_0.9.112_x64-setup.exe> |
| Gitee 仓库 | <https://gitee.com/GuestXTC/LabelXTCForge> |

## 当前版本

| 版本 | 安装包 | 主要变更 |
| --- | --- | --- |
| 0.9.113 | `LabelXTCForge_0.9.113_x64-setup.exe` | 俄语 / 印地语 / 孟加拉语 / 越南语补齐面板字典（各 1890 条）与 225 条 ZPL 命令说明；界面语言共 37 种 |
| 0.9.112 | `LabelXTCForge_0.9.112_x64-setup.exe` | 去掉与画布视口条重复的缩放胶囊；依赖修复（calamine 0.39 修 RUSTSEC-2026-0628、pin-project-lite 0.2.19）；e2e / clippy / rustfmt / 许可清单门禁全绿 |
| 0.9.110 | `LabelXTCForge_0.9.110_x64-setup.exe` | 界面语言扩到 15 种：简繁 / 英 / 日 / 韩 / 西 / 法 / 德 / 葡 / 土 / 阿 / 俄 / 印地 / 孟加拉 / 越南 |
| 0.9.109 | `LabelXTCForge_0.9.109_x64-setup.exe` | 自绘界面（标题栏、Ribbon、菜单、状态栏、属性面板字体段）接入 5 语字典，设置里可切换语言 |
| 0.9.108 | `LabelXTCForge_0.9.108_x64-setup.exe` | 内置字体并入默认项，去掉「常用字体」分组标题 |
| 0.9.1 | `LabelXTCForge-定制版-0.9.1-x64-setup.exe` | 首个定制版：支持所有标签打印机（ZPL / TSPL / 系统驱动）；表格为独立对象；所见即所印，打印不再换字体 |

更早的历史版本不单独发布，需要回溯时请看提交历史。

## 安装

```powershell
# 覆盖升级，静默安装
.\LabelXTCForge_0.9.112_x64-setup.exe /S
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

