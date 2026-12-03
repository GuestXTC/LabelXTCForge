import { serializeDesign, designFileErrors } from '@zplab/core/lib/designFile';
import { useLabelStore } from '../store/labelStore';

/**
 * 多文档标签页（仿 DLabel 的标签栏）：同时开多份设计、点标签切换、× 关闭。
 *
 * 每份文档在内存里保留一份序列化后的设计 JSON；切换前先把当前画布的状态写回
 * 自己那份，再载入目标那份。这样画布、属性面板、导出、打印都不需要改，只是
 * 换掉「当前载入的设计」。
 */
export interface DocumentTab {
  id: string;
  /** 标签上显示的文件名。 */
  name: string;
  /** 最近一次保存到磁盘的完整路径；没有就是「还没落过盘」。 */
  path?: string;
  /** 该文档的设计 JSON（与 .prn 文件内容一致）。 */
  design: string;
  /** 首次载入/切换过程中不算修改。 */
  dirty: boolean;
}

let tabs: DocumentTab[] = [];
let activeId = '';
let version = 0;
let seq = 0;
let loading = false;
/** 本会话是否已经从 localStorage 恢复完上次的设计（恢复本身不算一次编辑）。 */
let hydrated = useLabelStore.persist.hasHydrated();
const listeners = new Set<() => void>();

if (!hydrated) {
  useLabelStore.persist.onFinishHydration(() => {
    hydrated = true;
    const tab = tabs.find((t) => t.id === activeId);
    if (tab?.dirty) {
      tab.dirty = false;
      emit();
    }
  });
  // 没有可恢复的数据时不一定回调；一个宏任务之后放行，避免一直把编辑当成启动恢复。
  setTimeout(() => {
    hydrated = true;
  }, 0);
}

/** useSyncExternalStore 要求同一版本内返回同一个对象，否则会无限重渲染。 */
let snap = { tabs: tabs as readonly DocumentTab[], activeId, version };

const emit = () => {
  version += 1;
  snap = { tabs, activeId, version };
  for (const fn of listeners) fn();
};

const snapshot = (): string => {
  const s = useLabelStore.getState();
  return serializeDesign(s.label, s.pages, s.variables, s.columnMapping, s.dataSourceRef);
};

const newId = () => `doc-${(seq += 1)}`;

const nextName = () => `未命名-${seq + 1}.prn`;

function writeActive(): void {
  const tab = tabs.find((t) => t.id === activeId);
  if (tab) tab.design = snapshot();
}

/** 载入某份设计，期间把 store 的改动视为「载入」而不是用户编辑。 */
function loadDesign(design: string): void {
  loading = true;
  try {
    useLabelStore.getState().loadDesignText(design);
  } finally {
    // loadDesignText 是同步的：它一返回，后续变化才算用户编辑。
    loading = false;
  }
}

/** 需要时才登记第一个标签：启动空界面不预先建「未命名」文档，
 *  等用户真正编辑、打开或保存时才出现标签。 */
export function ensureActiveDocument(): void {
  if (tabs.length > 0) return;
  const id = newId();
  tabs = [{ id, name: nextName(), design: snapshot(), dirty: false }];
  activeId = id;
  emit();
}

export function getDocuments(): { tabs: readonly DocumentTab[]; activeId: string; version: number } {
  return snap;
}

export function subscribeDocuments(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** 新建一份空白文档（当前文档先存回自己那份）。 */
export function newDocument(): void {
  writeActive();
  useLabelStore.getState().newDesign();
  const id = newId();
  tabs = [...tabs, { id, name: nextName(), design: snapshot(), dirty: false }];
  activeId = id;
  emit();
}

/**
 * 打开一份文件：内容交给 openLabelFileText 分流（JSON 设计 / 原始 ZPL），
 * 载入完成后把结果登记成新标签。
 */
export function openDocument(name: string, open: (text: string) => void, text: string, path?: string): void {
  writeActive();
  const errBefore = useLabelStore.getState().userError;
  // 导入本身会改 store：这一小段必须按「载入」处理，否则订阅里的按需登记
  // 会抢在下面建标签之前先造出一个「未命名」空白标签。
  loading = true;
  try {
    open(text);
  } finally {
    loading = false;
  }
  const errAfter = useLabelStore.getState().userError;
  const design = snapshot();
  // 载入失败（不是有效文件）时不添标签，让调用方的错误提示留在原文档上。
  if (errAfter && errAfter !== errBefore) {
    const active = tabs.find((t) => t.id === activeId);
    if (active) active.design = snapshot();
    emit();
    return;
  }
  const id = newId();
  tabs = [...tabs, { id, name, path, design, dirty: false }];
  activeId = id;
  emit();
}

/** 切到另一份：当前文档内容先存回，再载入目标。 */
export function switchDocument(id: string): void {
  if (id === activeId) return;
  const target = tabs.find((t) => t.id === id);
  if (!target) return;
  writeActive();
  loadDesign(target.design);
  activeId = id;
  emit();
}

/** 关闭一份：关闭当前时切到相邻标签；全关了回到空界面，不再自动补一个空白标签。 */
export function closeDocument(id: string): void {
  const index = tabs.findIndex((t) => t.id === id);
  if (index < 0) return;
  if (id === activeId) writeActive();
  const wasActive = id === activeId;
  tabs = tabs.filter((t) => t.id !== id);
  if (tabs.length === 0) {
    // 清空画布也会触发 store 变更，这里必须当成「载入」处理，
    // 否则订阅里的自动登记会立刻把空白标签又建回来。
    loading = true;
    try {
      useLabelStore.getState().newDesign();
    } finally {
      loading = false;
    }
    activeId = '';
  } else if (wasActive) {
    const next = tabs[Math.min(index, tabs.length - 1)];
    if (!next) return;
    loadDesign(next.design);
    activeId = next.id;
  }
  emit();
}

// 用户改动画布/变量/页面时把当前标签标脏（载入过程中的变化不算）。
// 还没有标签就说明这是启动后的第一次编辑，此刻才登记标签。
useLabelStore.subscribe((s, prev) => {
  if (loading) return;
  if (s.pages === prev.pages && s.label === prev.label && s.variables === prev.variables) return;
  // 启动时把上次的设计从本地存储恢复出来会走一次 store 变更，
  // 那不是用户操作，不登记标签，否则又会在打开软件时冒出「未命名」。
  if (!hydrated) return;
  if (tabs.length === 0) {
    ensureActiveDocument();
    const fresh = tabs.find((t) => t.id === activeId);
    if (fresh) fresh.dirty = true;
    emit();
    return;
  }
  const tab = tabs.find((t) => t.id === activeId);
  if (!tab || tab.dirty) return;
  tab.dirty = true;
  emit();
});

/** 当前标签，用于保存时取文件名与已存路径。 */
export function activeDocument(): DocumentTab | null {
  return tabs.find((t) => t.id === activeId) ?? null;
}

/** 保存对话框的默认文件名：沿用标签名，把后缀统一成 .prn（本应用默认格式）。 */
export function suggestSaveName(name: string): string {
  const base = name.replace(/\.(prn|zpl|json)$/i, '');
  return `${base}.prn`;
}

/** 保存落盘后把真实文件名与路径写回标签，避免下次再猜名字。 */
export function renameActive(name: string, path: string): void {
  const tab = tabs.find((t) => t.id === activeId);
  if (!tab) return;
  tab.name = name;
  tab.path = path;
  emit();
}

/** 保存/导出后把当前标签还原成「未修改」。 */
export function markSaved(): void {
  const tab = tabs.find((t) => t.id === activeId);
  if (!tab) return;
  tab.dirty = false;
  tab.design = snapshot();
  emit();
}

/** 供错误提示复用：载入失败时不添标签的判断依据。 */
export const documentErrors = designFileErrors;
