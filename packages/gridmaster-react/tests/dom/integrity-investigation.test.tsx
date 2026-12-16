import { act, fireEvent, render, renderHook } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { GridMaster, createColumnFactory, createInitialSelectionState, resolveColumns, setActiveCell } from "../../src/index";
import { useClipboard } from "../../src/react/hooks/useClipboard";
import { useEditing } from "../../src/react/hooks/useEditing";
import type { GridEditCell } from "../../src/core/types";

type Row = { id: string; value: string };
const rows: Row[] = [{ id: "first", value: "same" }, { id: "second", value: "same" }];
const columns = resolveColumns([createColumnFactory<Row>().text("value")]);
const selection = setActiveCell(createInitialSelectionState(), { row: 0, col: 0 });

afterEach(() => {
  Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
});

it("does not apply a draft to a different row after the view order changes", () => {
  const updateRows = vi.fn();
  const onOperationCanceled = vi.fn();
  const hook = renderHook(({ indexes }) => {
    const [editingCell, setEditingCell] = useState<GridEditCell>(null);
    return useEditing({ mode: "editable", rows, columns, visibleColumns: columns,
      displayRowIndexes: indexes, selection, editingCell, setEditingCell, updateRows,
      focusViewport: () => {}, props: { onOperationCanceled } });
  }, { initialProps: { indexes: [0, 1] } });
  act(() => { hook.result.current.startEditing(); });
  act(() => { hook.result.current.setEditingValue("draft"); });
  hook.rerender({ indexes: [1, 0] });
  act(() => { hook.result.current.commitEditing(); });
  const written = updateRows.mock.calls[0]?.[0] as Row[] | undefined;
  expect(written?.find((row) => row.id === "second")?.value ?? "same").toBe("same");
  expect(onOperationCanceled).toHaveBeenCalledOnce();
  expect(onOperationCanceled).toHaveBeenCalledWith({ action: "edit", reason: "target-changed" });
});

it("does not paste after editing is disabled while the clipboard read is pending", async () => {
  let resolveRead!: (value: string) => void;
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { readText: () => new Promise<string>((resolve) => { resolveRead = resolve; }) } });
  const updateRows = vi.fn();
  const onOperationCanceled = vi.fn();
  const hook = renderHook(({ enabled }) => useClipboard({ rows, displayRows: rows,
    displayRowIndexes: [0, 1], columns, selection, clipboard: null, setClipboard: vi.fn(),
    updateRows, onOperationCanceled, enableEditing: enabled }), { initialProps: { enabled: true } });
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.paste(); });
  hook.rerender({ enabled: false });
  await act(async () => { resolveRead("new"); await pending; });
  expect(updateRows).not.toHaveBeenCalled();
  expect(onOperationCanceled).toHaveBeenCalledExactlyOnceWith({ action: "paste", reason: "state-changed" });
});

it("does not paste after the grid is unmounted while the clipboard read is pending", async () => {
  let resolveRead!: (value: string) => void;
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { readText: () => new Promise<string>((resolve) => { resolveRead = resolve; }) } });
  const updateRows = vi.fn();
  const onOperationCanceled = vi.fn();
  const hook = renderHook(() => useClipboard({ rows, displayRows: rows,
    displayRowIndexes: [0, 1], columns, selection, clipboard: null, setClipboard: vi.fn(), updateRows, onOperationCanceled }));
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.paste(); });
  hook.unmount();
  await act(async () => { resolveRead("new"); await pending; });
  expect(updateRows).not.toHaveBeenCalled();
  expect(onOperationCanceled).not.toHaveBeenCalled();
});

it("reports a canceled paste to the latest callback", async () => {
  let resolveRead!: (value: string) => void;
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { readText: () => new Promise<string>((resolve) => { resolveRead = resolve; }) } });
  const initialCallback = vi.fn();
  const latestCallback = vi.fn();
  const indexes = [0, 1];
  const hook = renderHook(({ enabled, callback }) => useClipboard({ rows, displayRows: rows,
    displayRowIndexes: indexes, columns, selection, clipboard: null, setClipboard: vi.fn(),
    updateRows: vi.fn(), enableEditing: enabled, onOperationCanceled: callback }),
    { initialProps: { enabled: true, callback: initialCallback } });
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.paste(); });
  hook.rerender({ enabled: false, callback: latestCallback });
  await act(async () => { resolveRead("new"); await pending; });
  expect(initialCallback).not.toHaveBeenCalled();
  expect(latestCallback).toHaveBeenCalledExactlyOnceWith({ action: "paste", reason: "state-changed" });
});

it("applies a delayed paste when its view and permissions are unchanged", async () => {
  let resolveRead!: (value: string) => void;
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { readText: () => new Promise<string>((resolve) => { resolveRead = resolve; }) } });
  const updateRows = vi.fn();
  const hook = renderHook(() => useClipboard({ rows, displayRows: rows,
    displayRowIndexes: [0, 1], columns, selection, clipboard: null, setClipboard: vi.fn(), updateRows }));
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.paste(); });
  await act(async () => { resolveRead("new"); await pending; });
  expect(updateRows.mock.calls[0]?.[0]).toEqual([
    { id: "first", value: "new" }, { id: "second", value: "same" },
  ]);
});

it("does not apply an older paste after a newer paste starts", async () => {
  let resolveFirst!: (value: string) => void;
  let resolveSecond!: (value: string) => void;
  const first = new Promise<string>((resolve) => { resolveFirst = resolve; });
  const second = new Promise<string>((resolve) => { resolveSecond = resolve; });
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { readText: vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second) } });
  const updateRows = vi.fn();
  const onOperationCanceled = vi.fn();
  const hook = renderHook(() => useClipboard({ rows, displayRows: rows,
    displayRowIndexes: [0, 1], columns, selection, clipboard: null, setClipboard: vi.fn(),
    updateRows, onOperationCanceled }));
  let oldPaste!: Promise<void>;
  let newPaste!: Promise<void>;
  act(() => { oldPaste = hook.result.current.paste(); newPaste = hook.result.current.paste(); });
  await act(async () => { resolveSecond("new"); await newPaste; resolveFirst("old"); await oldPaste; });
  expect(updateRows).toHaveBeenCalledTimes(1);
  expect(updateRows.mock.calls[0][0][0].value).toBe("new");
  expect(onOperationCanceled).toHaveBeenCalledExactlyOnceWith({ action: "paste", reason: "state-changed" });
});

it("does not paste after the selection changes while the read is pending", async () => {
  let resolveRead!: (value: string) => void;
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { readText: () => new Promise<string>((resolve) => { resolveRead = resolve; }) } });
  const updateRows = vi.fn();
  const indexes = [0, 1];
  const hook = renderHook(({ currentSelection }) => useClipboard({ rows, displayRows: rows,
    displayRowIndexes: indexes, columns, selection: currentSelection, clipboard: null,
    setClipboard: vi.fn(), updateRows }), { initialProps: { currentSelection: selection } });
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.paste(); });
  hook.rerender({ currentSelection: setActiveCell(createInitialSelectionState(), { row: 1, col: 0 }) });
  await act(async () => { resolveRead("new"); await pending; });
  expect(updateRows).not.toHaveBeenCalled();
});

it("does not paste after source rows change while the read is pending", async () => {
  let resolveRead!: (value: string) => void;
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { readText: () => new Promise<string>((resolve) => { resolveRead = resolve; }) } });
  const updateRows = vi.fn();
  const indexes = [0, 1];
  const hook = renderHook(({ currentRows }) => useClipboard({ rows: currentRows, displayRows: currentRows,
    displayRowIndexes: indexes, columns, selection, clipboard: null, setClipboard: vi.fn(), updateRows }),
    { initialProps: { currentRows: rows } });
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.paste(); });
  hook.rerender({ currentRows: [{ id: "first", value: "updated" }, rows[1]] });
  await act(async () => { resolveRead("new"); await pending; });
  expect(updateRows).not.toHaveBeenCalled();
});

it("does not paste after visible columns change while the read is pending", async () => {
  let resolveRead!: (value: string) => void;
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { readText: () => new Promise<string>((resolve) => { resolveRead = resolve; }) } });
  const updateRows = vi.fn();
  const indexes = [0, 1];
  const alternate = resolveColumns([createColumnFactory<Row>().text("id")]);
  const hook = renderHook(({ visible }) => useClipboard({ rows, displayRows: rows,
    displayRowIndexes: indexes, columns: visible, selection, clipboard: null,
    setClipboard: vi.fn(), updateRows }), { initialProps: { visible: columns } });
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.paste(); });
  hook.rerender({ visible: alternate });
  await act(async () => { resolveRead("new"); await pending; });
  expect(updateRows).not.toHaveBeenCalled();
});

it("does not apply a draft to a replacement row with a different ID", () => {
  const updateRows = vi.fn();
  const getRowId = (row: Row) => row.id;
  const hook = renderHook(({ currentRows }) => {
    const [editingCell, setEditingCell] = useState<GridEditCell>(null);
    return useEditing({ mode: "editable", rows: currentRows, columns, visibleColumns: columns,
      displayRowIndexes: [0, 1], selection, editingCell, setEditingCell, updateRows,
      focusViewport: () => {}, props: { getRowId } });
  }, { initialProps: { currentRows: rows } });
  act(() => { hook.result.current.startEditing(); });
  act(() => { hook.result.current.setEditingValue("draft"); });
  hook.rerender({ currentRows: [rows[1], rows[0]] });
  act(() => { hook.result.current.commitEditing(); });
  expect(updateRows).not.toHaveBeenCalled();
});

it("uses a row's id to detect replacement when getRowId is not supplied", () => {
  const updateRows = vi.fn();
  const hook = renderHook(({ currentRows }) => {
    const [editingCell, setEditingCell] = useState<GridEditCell>(null);
    return useEditing({ mode: "editable", rows: currentRows, columns, visibleColumns: columns,
      displayRowIndexes: [0, 1], selection, editingCell, setEditingCell, updateRows,
      focusViewport: () => {} });
  }, { initialProps: { currentRows: rows } });
  act(() => { hook.result.current.startEditing(); });
  act(() => { hook.result.current.setEditingValue("draft"); });
  hook.rerender({ currentRows: [rows[1], rows[0]] });
  act(() => { hook.result.current.commitEditing(); });
  expect(updateRows).not.toHaveBeenCalled();
});

it("does not apply a draft after the edited row disappears", () => {
  const updateRows = vi.fn();
  const hook = renderHook(({ indexes }) => {
    const [editingCell, setEditingCell] = useState<GridEditCell>(null);
    return useEditing({ mode: "editable", rows, columns, visibleColumns: columns,
      displayRowIndexes: indexes, selection, editingCell, setEditingCell, updateRows, focusViewport: () => {} });
  }, { initialProps: { indexes: [0, 1] } });
  act(() => { hook.result.current.startEditing(); hook.result.current.setEditingValue("draft"); });
  hook.rerender({ indexes: [] });
  act(() => { hook.result.current.commitEditing(); });
  expect(updateRows).not.toHaveBeenCalled();
});

it("does not apply a draft after the visible column changes", () => {
  const updateRows = vi.fn();
  const otherColumns = resolveColumns([createColumnFactory<Row>().text("id")]);
  const hook = renderHook(({ visible }) => {
    const [editingCell, setEditingCell] = useState<GridEditCell>(null);
    return useEditing({ mode: "editable", rows, columns: visible, visibleColumns: visible,
      displayRowIndexes: [0, 1], selection, editingCell, setEditingCell, updateRows, focusViewport: () => {} });
  }, { initialProps: { visible: columns } });
  act(() => { hook.result.current.startEditing(); hook.result.current.setEditingValue("draft"); });
  hook.rerender({ visible: otherColumns });
  act(() => { hook.result.current.commitEditing(); });
  expect(updateRows).not.toHaveBeenCalled();
});

it("does not clear cut data after editing is disabled while the clipboard write is pending", async () => {
  let resolveWrite!: () => void;
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { writeText: () => new Promise<void>((resolve) => { resolveWrite = resolve; }) } });
  const updateRows = vi.fn();
  const onOperationCanceled = vi.fn();
  const indexes = [0, 1];
  const hook = renderHook(({ enabled }) => {
    const [clipboard, setClipboard] = useState<Parameters<typeof useClipboard<Row>>[0]["clipboard"]>(null);
    return useClipboard({ rows, displayRows: rows, displayRowIndexes: indexes, columns,
      selection, clipboard, setClipboard, updateRows, onOperationCanceled, enableEditing: enabled });
  }, { initialProps: { enabled: true } });
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.cut(); });
  hook.rerender({ enabled: false });
  await act(async () => { resolveWrite(); await pending; });
  expect(updateRows).not.toHaveBeenCalled();
  expect(onOperationCanceled).toHaveBeenCalledExactlyOnceWith({ action: "cut", reason: "state-changed" });
});

it("clears cut data after the expected internal clipboard update", async () => {
  let resolveWrite!: () => void;
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { writeText: () => new Promise<void>((resolve) => { resolveWrite = resolve; }) } });
  const updateRows = vi.fn();
  const indexes = [0, 1];
  const hook = renderHook(() => {
    const [clipboard, setClipboard] = useState<Parameters<typeof useClipboard<Row>>[0]["clipboard"]>(null);
    return useClipboard({ rows, displayRows: rows, displayRowIndexes: indexes, columns,
      selection, clipboard, setClipboard, updateRows });
  });
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.cut(); });
  await act(async () => { resolveWrite(); await pending; });
  expect(updateRows.mock.calls[0]?.[0]).toEqual([
    { id: "first", value: "" }, { id: "second", value: "same" },
  ]);
});

it("does not clear cut data after the grid unmounts", async () => {
  let resolveWrite!: () => void;
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { writeText: () => new Promise<void>((resolve) => { resolveWrite = resolve; }) } });
  const updateRows = vi.fn();
  const indexes = [0, 1];
  const hook = renderHook(() => useClipboard({ rows, displayRows: rows, displayRowIndexes: indexes,
    columns, selection, clipboard: null, setClipboard: vi.fn(), updateRows }));
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.cut(); });
  hook.unmount();
  await act(async () => { resolveWrite(); await pending; });
  expect(updateRows).not.toHaveBeenCalled();
});

it("does not clear cut data after the selection changes", async () => {
  let resolveWrite!: () => void;
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { writeText: () => new Promise<void>((resolve) => { resolveWrite = resolve; }) } });
  const updateRows = vi.fn();
  const indexes = [0, 1];
  const hook = renderHook(({ currentSelection }) => useClipboard({ rows, displayRows: rows,
    displayRowIndexes: indexes, columns, selection: currentSelection, clipboard: null,
    setClipboard: vi.fn(), updateRows }), { initialProps: { currentSelection: selection } });
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.cut(); });
  hook.rerender({ currentSelection: setActiveCell(createInitialSelectionState(), { row: 1, col: 0 }) });
  await act(async () => { resolveWrite(); await pending; });
  expect(updateRows).not.toHaveBeenCalled();
});

it("does not clear cut data after the underlying rows change", async () => {
  let resolveWrite!: () => void;
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { writeText: () => new Promise<void>((resolve) => { resolveWrite = resolve; }) } });
  const updateRows = vi.fn();
  const indexes = [0, 1];
  const hook = renderHook(({ currentRows }) => useClipboard({ rows: currentRows, displayRows: currentRows,
    displayRowIndexes: indexes, columns, selection, clipboard: null, setClipboard: vi.fn(), updateRows }),
    { initialProps: { currentRows: rows } });
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.cut(); });
  hook.rerender({ currentRows: [{ id: "first", value: "updated" }, rows[1]] });
  await act(async () => { resolveWrite(); await pending; });
  expect(updateRows).not.toHaveBeenCalled();
});

it("does not clear an older cut after a newer copy starts", async () => {
  let resolveFirst!: () => void;
  let resolveSecond!: () => void;
  const writes = [
    new Promise<void>((resolve) => { resolveFirst = resolve; }),
    new Promise<void>((resolve) => { resolveSecond = resolve; }),
  ];
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { writeText: vi.fn().mockImplementationOnce(() => writes[0]).mockImplementationOnce(() => writes[1]) } });
  const updateRows = vi.fn();
  const indexes = [0, 1];
  const hook = renderHook(() => useClipboard({ rows, displayRows: rows, displayRowIndexes: indexes,
    columns, selection, clipboard: null, setClipboard: vi.fn(), updateRows }));
  let cut!: Promise<void>;
  let copy!: Promise<void>;
  act(() => { cut = hook.result.current.cut(); copy = hook.result.current.copy(); });
  await act(async () => { resolveSecond(); await copy; resolveFirst(); await cut; });
  expect(updateRows).not.toHaveBeenCalled();
});

it("completes an ordinary delayed cut through GridMaster after its clipboard state updates", async () => {
  let resolveWrite!: () => void;
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { writeText: () => new Promise<void>((resolve) => { resolveWrite = resolve; }) } });
  const onRowsChange = vi.fn();
  const { container } = render(<GridMaster rows={rows} columns={[createColumnFactory<Row>().text("value")]}
    onRowsChange={onRowsChange} />);
  const cell = container.querySelector<HTMLElement>("td.gm-td .gm-cell-shell");
  const viewport = container.querySelector<HTMLElement>("[role='grid']");
  if (!cell || !viewport) throw new Error("Grid cell or viewport missing");
  fireEvent.mouseDown(cell);
  fireEvent.click(cell);
  fireEvent.keyDown(viewport, { key: "x", ctrlKey: true });
  await act(async () => { resolveWrite(); await Promise.resolve(); });
  expect(onRowsChange.mock.calls[0]?.[0]).toEqual([
    { id: "first", value: "" }, { id: "second", value: "same" },
  ]);
});

it("reports a canceled toolbar cut when editing becomes disabled", async () => {
  let resolveWrite!: () => void;
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { writeText: () => new Promise<void>((resolve) => { resolveWrite = resolve; }) } });
  const onRowsChange = vi.fn();
  const onOperationCanceled = vi.fn();
  const definitions = [createColumnFactory<Row>().text("value")];
  const { container, rerender } = render(<GridMaster rows={rows} columns={definitions}
    onRowsChange={onRowsChange} onOperationCanceled={onOperationCanceled} />);
  const cell = container.querySelector<HTMLElement>("td.gm-td .gm-cell-shell");
  const cut = container.querySelector<HTMLButtonElement>('button[title="Cut selected cells"]');
  if (!cell || !cut) throw new Error("Grid cell or cut button missing");
  fireEvent.mouseDown(cell);
  fireEvent.click(cell);
  fireEvent.click(cut);
  rerender(<GridMaster rows={rows} columns={definitions} enableEditing={false}
    onRowsChange={onRowsChange} onOperationCanceled={onOperationCanceled} />);
  await act(async () => { resolveWrite(); await Promise.resolve(); });
  expect(onRowsChange).not.toHaveBeenCalled();
  expect(onOperationCanceled).toHaveBeenCalledExactlyOnceWith({ action: "cut", reason: "state-changed" });
});

it("completes a normal toolbar cut without reporting cancellation", async () => {
  let resolveWrite!: () => void;
  Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { writeText: () => new Promise<void>((resolve) => { resolveWrite = resolve; }) } });
  const onRowsChange = vi.fn();
  const onOperationCanceled = vi.fn();
  const definitions = [createColumnFactory<Row>().text("value")];
  const { container } = render(<GridMaster rows={rows} columns={definitions}
    onRowsChange={onRowsChange} onOperationCanceled={onOperationCanceled} />);
  const cell = container.querySelector<HTMLElement>("td.gm-td .gm-cell-shell");
  const cut = container.querySelector<HTMLButtonElement>('button[title="Cut selected cells"]');
  if (!cell || !cut) throw new Error("Grid cell or cut button missing");
  fireEvent.mouseDown(cell);
  fireEvent.click(cell);
  fireEvent.click(cut);
  await act(async () => { resolveWrite(); await Promise.resolve(); });
  expect(onRowsChange.mock.calls[0]?.[0]).toEqual([
    { id: "first", value: "" }, { id: "second", value: "same" },
  ]);
  expect(onOperationCanceled).not.toHaveBeenCalled();
});

it("does not clear a toolbar cut after a newer keyboard copy starts", async () => {
  let resolveCut!: () => void;
  let resolveCopy!: () => void;
  const cutWrite = new Promise<void>((resolve) => { resolveCut = resolve; });
  const copyWrite = new Promise<void>((resolve) => { resolveCopy = resolve; });
  const writeText = vi.fn().mockReturnValueOnce(cutWrite).mockReturnValueOnce(copyWrite);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  const onRowsChange = vi.fn();
  const onOperationCanceled = vi.fn();
  const definitions = [createColumnFactory<Row>().text("value")];
  const { container } = render(<GridMaster rows={rows} columns={definitions}
    onRowsChange={onRowsChange} onOperationCanceled={onOperationCanceled} />);
  const cell = container.querySelector<HTMLElement>("td.gm-td .gm-cell-shell");
  const viewport = container.querySelector<HTMLElement>("[role='grid']");
  const cut = container.querySelector<HTMLButtonElement>('button[title="Cut selected cells"]');
  if (!cell || !viewport || !cut) throw new Error("Grid controls missing");
  fireEvent.mouseDown(cell);
  fireEvent.click(cell);
  fireEvent.click(cut);
  fireEvent.keyDown(viewport, { key: "c", ctrlKey: true });
  expect(writeText).toHaveBeenCalledTimes(2);
  await act(async () => { resolveCopy(); await copyWrite; resolveCut(); await cutWrite; });
  expect(onRowsChange).not.toHaveBeenCalled();
  expect(onOperationCanceled).toHaveBeenCalledExactlyOnceWith({ action: "cut", reason: "state-changed" });
});

it("does not clear a keyboard cut after a newer toolbar copy starts", async () => {
  let resolveCut!: () => void;
  let resolveCopy!: () => void;
  const cutWrite = new Promise<void>((resolve) => { resolveCut = resolve; });
  const copyWrite = new Promise<void>((resolve) => { resolveCopy = resolve; });
  const writeText = vi.fn().mockReturnValueOnce(cutWrite).mockReturnValueOnce(copyWrite);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  const onRowsChange = vi.fn();
  const onOperationCanceled = vi.fn();
  const definitions = [createColumnFactory<Row>().text("value")];
  const { container } = render(<GridMaster rows={rows} columns={definitions}
    onRowsChange={onRowsChange} onOperationCanceled={onOperationCanceled} />);
  const cell = container.querySelector<HTMLElement>("td.gm-td .gm-cell-shell");
  const viewport = container.querySelector<HTMLElement>("[role='grid']");
  const copy = container.querySelector<HTMLButtonElement>('button[title="Copy selected cells"]');
  if (!cell || !viewport || !copy) throw new Error("Grid controls missing");
  fireEvent.mouseDown(cell);
  fireEvent.click(cell);
  fireEvent.keyDown(viewport, { key: "x", ctrlKey: true });
  fireEvent.click(copy);
  expect(writeText).toHaveBeenCalledTimes(2);
  await act(async () => { resolveCopy(); await copyWrite; resolveCut(); await cutWrite; });
  expect(onRowsChange).not.toHaveBeenCalled();
  expect(onOperationCanceled).toHaveBeenCalledExactlyOnceWith({ action: "cut", reason: "state-changed" });
});

it("does not report an intentional edit cancellation as a stale operation", () => {
  const onOperationCanceled = vi.fn();
  const hook = renderHook(() => {
    const [editingCell, setEditingCell] = useState<GridEditCell>(null);
    return useEditing({ mode: "editable", rows, columns, visibleColumns: columns,
      displayRowIndexes: [0, 1], selection, editingCell, setEditingCell, updateRows: vi.fn(),
      focusViewport: () => {}, props: { onOperationCanceled } });
  });
  act(() => { hook.result.current.startEditing(); });
  act(() => { hook.result.current.cancelEditing(); });
  expect(onOperationCanceled).not.toHaveBeenCalled();
});

it("reports a stale edit through GridMaster after its rows are reordered", () => {
  const onRowsChange = vi.fn();
  const onOperationCanceled = vi.fn();
  const definitions = [createColumnFactory<Row>().text("value")];
  const { container, rerender } = render(<GridMaster rows={rows} columns={definitions}
    onRowsChange={onRowsChange} onOperationCanceled={onOperationCanceled} />);
  const cell = container.querySelector<HTMLElement>("td.gm-td .gm-cell-shell");
  if (!cell) throw new Error("Grid cell missing");
  fireEvent.doubleClick(cell);
  const input = container.querySelector<HTMLTextAreaElement>("td.gm-td textarea");
  if (!input) throw new Error("Grid editor missing");
  fireEvent.change(input, { target: { value: "draft" } });
  rerender(<GridMaster rows={[rows[1], rows[0]]} columns={definitions}
    onRowsChange={onRowsChange} onOperationCanceled={onOperationCanceled} />);
  const activeInput = container.querySelector<HTMLTextAreaElement>("td.gm-td textarea");
  if (!activeInput) throw new Error("Grid editor unexpectedly closed");
  fireEvent.keyDown(activeInput, { key: "Enter" });
  expect(onRowsChange).not.toHaveBeenCalled();
  expect(onOperationCanceled).toHaveBeenCalledExactlyOnceWith({ action: "edit", reason: "target-changed" });
});

it("reports a canceled edit if its row is removed while editing", () => {
  const onOperationCanceled = vi.fn();
  const definitions = [createColumnFactory<Row>().text("value")];
  const { container, rerender } = render(<GridMaster rows={rows} columns={definitions}
    onOperationCanceled={onOperationCanceled} />);
  const cell = container.querySelectorAll<HTMLElement>("td.gm-td .gm-cell-shell")[1];
  if (!cell) throw new Error("Second grid cell missing");
  fireEvent.doubleClick(cell);
  expect(container.querySelector("td.gm-td textarea")).not.toBeNull();
  rerender(<GridMaster rows={[rows[0]]} columns={definitions} onOperationCanceled={onOperationCanceled} />);
  expect(onOperationCanceled).toHaveBeenCalledExactlyOnceWith({ action: "edit", reason: "target-changed" });
});
