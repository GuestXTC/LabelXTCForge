import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { serializeDesign } from '@zplab/core/lib/designFile';
import { useLabelStore } from '../store/labelStore';
import {
  closeDocument,
  ensureActiveDocument,
  getDocuments,
  markSaved,
  newDocument,
  openDocument,
  renameActive,
  suggestSaveName,
  switchDocument,
} from './documentTabs';

const state = () => getDocuments();
const activeTab = () => {
  const s = state();
  return s.tabs.find((t) => t.id === s.activeId);
};

beforeEach(() => {
  useLabelStore.getState().newDesign();
  // 模块级状态没有测试重置入口，这里靠全关后自动兜底：先把现有标签都关掉。
  const s = state();
  if (s.tabs.length > 0) {
    for (const tab of s.tabs.slice(1)) closeDocument(tab.id);
  }
  ensureActiveDocument();
  markSaved(); // 清掉 beforeEach 里 newDesign 带来的脏标记
});

afterEach(() => {
  useLabelStore.getState().newDesign();
});

describe('documentTabs', () => {
  it('registers the canvas as the first tab only when asked', () => {
    expect(state().tabs).toHaveLength(1);
    expect(activeTab()?.name).toBe('未命名-2.prn');
    expect(activeTab()?.dirty).toBe(false);
  });

  // 保存时默认文件名沿用标签名，不再写死成 label.zpl。
  it('suggests the tab name as the save filename, normalized to .prn', () => {
    expect(suggestSaveName('未命名-2.zpl')).toBe('未命名-2.prn');
    expect(suggestSaveName('58x40-YY-5060-PP OPP5850.json')).toBe('58x40-YY-5060-PP OPP5850.prn');
    expect(suggestSaveName('旧设计.json')).toBe('旧设计.prn');
  });

  it('writes the saved filename and path back onto the tab', () => {
    renameActive('越阳-5060.zpl', 'E:\\标签\\越阳-5060.zpl');
    expect(activeTab()?.name).toBe('越阳-5060.zpl');
    expect(activeTab()?.path).toBe('E:\\标签\\越阳-5060.zpl');
  });

  it('adds a blank tab on new and switches back and forth', () => {
    const first = state().tabs[0]?.id ?? '';
    newDocument();
    expect(state().tabs).toHaveLength(2);
    const second = state().activeId;
    expect(second).not.toBe(first);

    switchDocument(first);
    expect(state().activeId).toBe(first);
    switchDocument(second);
    expect(state().activeId).toBe(second);
  });

  it('marks the active tab dirty after an edit and clean after save', () => {
    expect(activeTab()?.dirty).toBe(false);
    useLabelStore.getState().newDesign(); // 相当于用户动了一下画布
    expect(activeTab()?.dirty).toBe(true);
    markSaved();
    expect(activeTab()?.dirty).toBe(false);
  });

  it('opens a file as a new tab named after it', () => {
    const before = state().tabs.length;
    openDocument('100X70标签.prn', () => useLabelStore.getState().newDesign(), '{}');
    expect(state().tabs).toHaveLength(before + 1);
    expect(activeTab()?.name).toBe('100X70标签.prn');
    expect(activeTab()?.dirty).toBe(false);
  });

  // 启动时没有任何标签，双击/带参数打开文件：只应出现那一个以文件名命名的标签，
  // 不能被导入过程顺带登记的「未命名」空白标签顶掉。
  it('opens the first file from a blank start as exactly one named tab', () => {
    for (const tab of state().tabs.slice()) closeDocument(tab.id);
    expect(state().tabs).toHaveLength(0);
    openDocument('YY-2503.ddl', () => useLabelStore.getState().newDesign(), '<DLabel/>');
    expect(state().tabs).toHaveLength(1);
    expect(activeTab()?.name).toBe('YY-2503.ddl');
  });

  it('does not add a tab when the file cannot be parsed', () => {
    const before = state().tabs.length;
    openDocument('坏文件.prn', () => {
      useLabelStore.getState().setUserError('parse_error');
    }, 'nope');
    expect(state().tabs).toHaveLength(before);
  });

  it('restores each tab’s own design when switching back', () => {
    const read = () => {
      const s = useLabelStore.getState();
      return serializeDesign(s.label, s.pages, s.variables, s.columnMapping, s.dataSourceRef);
    };
    const firstJson = read();
    const first = state().tabs[0]?.id ?? '';
    // 第二份文档：在首份 JSON 上复制一页（1 页 → 2 页），用来区分两份设计。
    const parsed = JSON.parse(firstJson) as { pages?: unknown[] };
    const pages = parsed.pages ?? [];
    parsed.pages = pages.length > 0 ? [pages[0], pages[0]] : [];
    const secondJson = JSON.stringify(parsed);

    openDocument('宽纸.prn', (t) => useLabelStore.getState().loadDesignText(t), secondJson);
    expect(state().tabs).toHaveLength(2);
    const pageCount = () => (JSON.parse(read()) as { pages?: unknown[] }).pages?.length;
    expect(pageCount()).toBe(2);

    switchDocument(first);
    expect(pageCount()).toBe(1);
    expect(JSON.parse(read())).toEqual(JSON.parse(firstJson));

    const second = state().tabs[1]?.id ?? '';
    switchDocument(second);
    expect(pageCount()).toBe(2);
  });

  it('closes the active tab and falls back to a neighbour', () => {
    newDocument();
    const before = state().tabs.length;
    const active = state().activeId;
    closeDocument(active);
    expect(state().tabs).toHaveLength(before - 1);
    expect(state().activeId).not.toBe(active);
  });

  // 全关之后回到启动时的空界面：不自动补空白标签，也不残留脏标记。
  it('leaves no tab behind when everything is closed', () => {
    for (const tab of state().tabs.slice()) closeDocument(tab.id);
    expect(state().tabs).toHaveLength(0);
    expect(state().activeId).toBe('');
    // 再编辑一次才会重新登记标签
    useLabelStore.getState().newDesign();
    ensureActiveDocument();
    expect(state().tabs).toHaveLength(1);
    expect(activeTab()?.dirty).toBe(true);
  });
});
