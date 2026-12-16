import React, { createContext, useContext } from "react";
import type {
  GridCellChangeEvent,
  GridCellMeta,
  GridColorFilters,
  GridColorSort,
  GridColumnDef,
  GridColumnInsertPosition,
  GridEditCell,
  GridFormatPainterClipboard,
  GridFormatPainterMode,
  GridHistoryState,
  GridMasterProps,
  GridResolvedColumnDef,
  GridRow,
  GridRowInsertPosition,
  GridSelectionState,
  GridSort,
  GridFilters,
  GridClipboardData,
} from "../../core/types";
import type { GridColumnWidths } from "../../core/features/sizing";
import type { GridFillState } from "../../core/features/fill";
import type { GridFormulaEvaluator } from "../../core/features/formulas";

export type GridContextMenuState = {
  kind: "cell" | "row" | "column";
  anchorRect: DOMRect;
  displayRowIndex?: number;
  visibleColumnIndex?: number;
  columnKey?: string;
} | null;

export type GridContextValue<T extends object = GridRow> = {
  props: GridMasterProps<T>;

  viewportRef: React.RefObject<HTMLDivElement | null>;
  focusViewport: () => void;

  rows: T[];
  displayRows: T[];
  displayRowIndexes: number[];
  hiddenColumnKeys: Set<string>;

  columns: GridResolvedColumnDef<T>[];
  rawColumns: GridColumnDef<T>[];
  visibleColumns: GridResolvedColumnDef<T>[];
  formulaEvaluator: GridFormulaEvaluator<T>;
  cellMetaMap: Record<string, GridCellMeta>;

  history: GridHistoryState<T>;
  selection: GridSelectionState;
  editingCell: GridEditCell;
  editingOrigin: "cell" | "formulaBar" | null;
  editingValue: unknown;
  editorAutoSelectOnFocus: boolean;
  isFormulaEditing: boolean;
  sort: GridSort;
  filters: GridFilters;
  colorFilters: GridColorFilters;
  colorSort: GridColorSort;
  clipboard: GridClipboardData;
  /** Shared per-grid clipboard operation sequence; optional for hand-built provider values. */
  clipboardOperationRef?: React.MutableRefObject<number>;
  formatPainterClipboard: GridFormatPainterClipboard;
  formatPainterMode: GridFormatPainterMode;
  fill: GridFillState;
  columnWidths: GridColumnWidths;
  frozenColumns: number;

  rowHeight: number;
  headerHeight: number;
  height: number | string;
  width: number | string;
  mode: "editable" | "readonly";

  visibleRowCount: number;
  contextMenu: GridContextMenuState;

  setRows: (rows: T[]) => void;
  setColumns: (columns: GridColumnDef<T>[]) => void;
  updateRows: (rows: T[]) => void;
  updateColumns: (columns: GridColumnDef<T>[]) => void;
  insertRow: (sourceRowIndex: number, position: GridRowInsertPosition) => T | null;
  deleteRow: (sourceRowIndex: number) => T | null;
  insertColumn: (columnKey: string, position: GridColumnInsertPosition) => GridColumnDef<T> | null;
  deleteColumn: (columnKey: string) => GridColumnDef<T> | null;
  emitCellChange?: (event: GridCellChangeEvent<T>) => void;
  /** Step history and notify a controlled host (see `useGridMaster`); optional for hand-built providers. */
  undo?: () => boolean;
  redo?: () => boolean;
  setEditingValue: React.Dispatch<React.SetStateAction<unknown>>;
  requestViewportFocusAfterEdit: () => void;
  startEditing: (
    cell?: GridEditCell,
    initialValue?: unknown,
    origin?: "cell" | "formulaBar"
  ) => boolean;
  insertFormulaReference: (displayRowIndex: number, visibleColumnIndex: number) => boolean;
  commitEditing: (nextValue?: unknown) => boolean;
  cancelEditing: () => void;
  copyFormat: () => boolean;
  startFormatPainter: (locked?: boolean) => boolean;
  stopFormatPainter: () => void;
  pasteFormatToSelection: () => boolean;
  paintFormatAtCell: (displayRowIndex: number, visibleColumnIndex: number) => boolean;

  setHistory: React.Dispatch<React.SetStateAction<GridHistoryState<T>>>;
  setSelection: React.Dispatch<React.SetStateAction<GridSelectionState>>;
  setEditingCell: React.Dispatch<React.SetStateAction<GridEditCell>>;
  setSort: React.Dispatch<React.SetStateAction<GridSort>>;
  setFilters: React.Dispatch<React.SetStateAction<GridFilters>>;
  setColorFilters: React.Dispatch<React.SetStateAction<GridColorFilters>>;
  setColorSort: React.Dispatch<React.SetStateAction<GridColorSort>>;
  setClipboard: React.Dispatch<React.SetStateAction<GridClipboardData>>;
  setFill: React.Dispatch<React.SetStateAction<GridFillState>>;
  setColumnWidths: React.Dispatch<React.SetStateAction<GridColumnWidths>>;
  setColumnHidden: (columnKey: string, hidden: boolean) => void;
  toggleColumnHidden: (columnKey: string) => void;
  setFrozenColumns: React.Dispatch<React.SetStateAction<number>>;
  openContextMenu: (next: Exclude<GridContextMenuState, null>) => void;
  closeContextMenu: () => void;

  enableSorting: boolean;
  enableFiltering: boolean;
  enableFillHandle: boolean;
  enableColumnResize: boolean;
  enableColumnAutoFit: boolean;
  enableColumnVisibility: boolean;
  enableInsertRow: boolean;
  enableInsertColumn: boolean;
  enableDeleteRow: boolean;
  enableDeleteColumn: boolean;

  // A-004: RESOLVED gating flags (props + mode + presets folded in by useGridMaster, the single
  // source of truth). Optional so a hand-built GridProvider value keeps compiling; consumers read
  // them with a `= true` default, which is exactly the pre-A-004 behaviour.
  /** Selection kinds; `enableSelection={false}` is already folded into the three below. */
  enableSelection?: boolean;
  enableRangeSelection?: boolean;
  enableRowSelection?: boolean;
  enableColumnSelection?: boolean;
  /** Cell VALUE writes; false in readonly mode. */
  enableEditing?: boolean;
  enableClipboard?: boolean;
  enableUndoRedo?: boolean;
  /** Cell META writes: false in readonly mode (formatting, painter). */
  canFormat?: boolean;
  enableCellColoring?: boolean;
  enableWrapText?: boolean;
  enableValidation?: boolean;
};

const GridContext = createContext<GridContextValue<GridRow> | null>(null);

export function GridProvider<T extends object = GridRow>({
  value,
  children,
}: {
  value: GridContextValue<T>;
  children: React.ReactNode;
}) {
  const localClipboardOperationRef = React.useRef(0);
  return (
    <GridContext.Provider value={{
      ...value,
      clipboardOperationRef: value.clipboardOperationRef ?? localClipboardOperationRef,
    } as unknown as GridContextValue<GridRow>}>
      {children}
    </GridContext.Provider>
  );
}

export function useGridContext<T extends object = GridRow>(): GridContextValue<T> {
  const context = useContext(GridContext);

  if (!context) {
    throw new Error('useGridContext must be used inside "GridProvider".');
  }

  return context as GridContextValue<T>;
}
