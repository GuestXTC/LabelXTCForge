import { DropdownItem, DropdownMenu, DropdownSeparator } from "../ui/DropdownMenu";

/** 顶部文字菜单栏（仿驰腾/Office 的 文件·编辑·视图·标签·打印·数据·帮助）。
 *  只做入口分组，具体动作仍复用 AppShell 里已有的 handler，避免两套逻辑分叉。 */
export interface MenuBarProps {
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  onImportZpl: () => void;
  onExportZpl: () => void;
  onImportCsv: () => void;
  onConnectData: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onOutput: () => void;
  onPrinterSettings: () => void;
  onOutputSettings: () => void;
  onAddPage: () => void;
  onLabelSettings: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  snapEnabled: boolean;
  onToggleSnap: () => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onToggleTheme: () => void;
  onGithub: () => void;
}

const itemCls = "text-[12.5px] px-3 py-[3px]";

export function MenuBar(p: MenuBarProps) {
  return (
    <div className="flex h-8 shrink-0 items-center gap-0.5 border-b border-border bg-surface px-2">
      <DropdownMenu label="文件">
        <DropdownItem onClick={p.onNew}>新建</DropdownItem>
        <DropdownItem onClick={p.onOpen}>打开设计</DropdownItem>
        <DropdownItem onClick={p.onSave}>保存设计</DropdownItem>
        <DropdownSeparator />
        <DropdownItem onClick={p.onImportZpl}>导入 ZPL</DropdownItem>
        <DropdownItem onClick={p.onExportZpl}>导出 ZPL</DropdownItem>
      </DropdownMenu>

      <DropdownMenu label="编辑">
        <DropdownItem onClick={p.onUndo} disabled={!p.canUndo}>
          撤销
        </DropdownItem>
        <DropdownItem onClick={p.onRedo} disabled={!p.canRedo}>
          重做
        </DropdownItem>
      </DropdownMenu>

      <DropdownMenu label="视图">
        <DropdownItem onClick={p.onToggleGrid}>{p.showGrid ? "隐藏网格" : "显示网格"}</DropdownItem>
        <DropdownItem onClick={p.onToggleSnap}>{p.snapEnabled ? "关闭对象吸附" : "开启对象吸附"}</DropdownItem>
        <DropdownSeparator />
        <DropdownItem onClick={p.onToggleLeft}>左侧工具栏</DropdownItem>
        <DropdownItem onClick={p.onToggleRight}>右侧属性面板</DropdownItem>
        <DropdownItem onClick={p.onToggleTheme}>切换明暗主题</DropdownItem>
      </DropdownMenu>

      <DropdownMenu label="标签">
        <DropdownItem onClick={p.onLabelSettings}>标签参数</DropdownItem>
        <DropdownItem onClick={p.onAddPage}>新建页</DropdownItem>
      </DropdownMenu>

      <DropdownMenu label="打印">
        <DropdownItem onClick={p.onOutput}>打印预览</DropdownItem>
        <DropdownItem onClick={p.onPrinterSettings}>打印机设置</DropdownItem>
        <DropdownItem onClick={p.onOutputSettings}>输出设置</DropdownItem>
      </DropdownMenu>

      <DropdownMenu label="数据">
        <DropdownItem onClick={p.onImportCsv}>导入 CSV</DropdownItem>
        <DropdownItem onClick={p.onConnectData}>连接数据库</DropdownItem>
      </DropdownMenu>

      <DropdownMenu label="帮助">
        <DropdownItem onClick={p.onGithub}>项目主页</DropdownItem>
      </DropdownMenu>
    </div>
  );
}

export { itemCls };
