import { Bars3Icon, ChevronDownIcon } from "@heroicons/react/24/outline";
import { Menu, MenuButton, MenuItems } from "@headlessui/react";
import { DropdownItem, DropdownSeparator, menuPanelCls } from "../ui/DropdownMenu";
import { useChrome } from "../../hooks/useChrome";

/** 顶部「菜单」下拉：把原先横排的文件·视图·标签·打印·数据·帮助收进一个按钮，
 *  挂在功能条最左（新建之前）。具体动作仍复用 AppShell 里已有的 handler，
 *  避免两套逻辑分叉。编辑（撤销/重做）不再放这里——功能条上已有独立按钮。 */
export interface MenuBarProps {
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  onTemplateLibrary: () => void;
  onPrintJobs: () => void;
  templateLibraryLabel: string;
  printJobsLabel: string;
  onImportZpl: () => void;
  onExportZpl: () => void;
  onImportCsv: () => void;
  onConnectData: () => void;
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

/** 分组小标题：不可点，只做视觉分区。 */
function GroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-3 pt-1.5 pb-0.5 font-mono text-[10px] uppercase tracking-wide text-muted">
      {children}
    </div>
  );
}

export function MenuBar(p: MenuBarProps) {
  const c = useChrome();
  return (
    <Menu>
      <MenuButton className="flex h-[52px] w-14 flex-col items-center justify-center gap-1 rounded text-text transition-colors hover:bg-surface-2 data-[open]:bg-accent-dim data-[open]:text-accent">
        {({ open }) => (
          <>
            <span className="flex items-center gap-0.5">
              <Bars3Icon className="h-[20px] w-[20px]" />
              <ChevronDownIcon className={`h-2.5 w-2.5 transition-transform ${open ? "rotate-180" : ""}`} />
            </span>
            <span className="text-[11px] leading-none">{c.menu}</span>
          </>
        )}
      </MenuButton>
      <MenuItems anchor="bottom start" modal={false} className={`${menuPanelCls} w-52 p-1`}>
        <GroupLabel>{c.groupFile}</GroupLabel>
        <DropdownItem onClick={p.onNew}>{c.newDesign}</DropdownItem>
        <DropdownItem onClick={p.onOpen}>{c.openDesign}</DropdownItem>
        <DropdownItem onClick={p.onSave}>{c.saveDesign}</DropdownItem>
        <DropdownItem onClick={p.onTemplateLibrary}>{p.templateLibraryLabel}</DropdownItem>
        <DropdownItem onClick={p.onPrintJobs}>{p.printJobsLabel}</DropdownItem>
        <DropdownItem onClick={p.onImportZpl}>{c.importZpl}</DropdownItem>
        <DropdownItem onClick={p.onExportZpl}>{c.exportZpl}</DropdownItem>
        <DropdownSeparator />
        <GroupLabel>{c.groupView}</GroupLabel>
        <DropdownItem onClick={p.onToggleGrid}>{p.showGrid ? c.hideGrid : c.showGrid}</DropdownItem>
        <DropdownItem onClick={p.onToggleSnap}>{p.snapEnabled ? c.disableSnap : c.enableSnap}</DropdownItem>
        <DropdownItem onClick={p.onToggleLeft}>{c.leftToolbar}</DropdownItem>
        <DropdownItem onClick={p.onToggleRight}>{c.rightToolbar}</DropdownItem>
        <DropdownItem onClick={p.onToggleTheme}>{c.toggleTheme}</DropdownItem>
        <DropdownSeparator />
        <GroupLabel>{c.groupLabel}</GroupLabel>
        <DropdownItem onClick={p.onLabelSettings}>{c.labelSettings}</DropdownItem>
        <DropdownItem onClick={p.onAddPage}>{c.addPage}</DropdownItem>
        <DropdownSeparator />
        <GroupLabel>{c.groupPrint}</GroupLabel>
        <DropdownItem onClick={p.onOutput}>{c.printPreview}</DropdownItem>
        <DropdownItem onClick={p.onPrinterSettings}>{c.printerSettings}</DropdownItem>
        <DropdownItem onClick={p.onOutputSettings}>{c.outputSettings}</DropdownItem>
        <DropdownSeparator />
        <GroupLabel>{c.groupData}</GroupLabel>
        <DropdownItem onClick={p.onImportCsv}>{c.importCsv}</DropdownItem>
        <DropdownItem onClick={p.onConnectData}>{c.connectData}</DropdownItem>
        <DropdownSeparator />
        <DropdownItem onClick={p.onGithub}>{c.projectHome}</DropdownItem>
      </MenuItems>
    </Menu>
  );
}
