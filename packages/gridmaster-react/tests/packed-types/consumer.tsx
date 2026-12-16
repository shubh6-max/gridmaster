import { GridMaster, createColumnFactory, type GridOperationCanceledEvent } from "../../dist/index";

type Row = { id: string; name: string };
const columns = [createColumnFactory<Row>().text("name")];
const onOperationCanceled = (event: GridOperationCanceledEvent) => event.action;
export const grid = <GridMaster rows={[{ id: "1", name: "Example" }]} columns={columns}
  onOperationCanceled={onOperationCanceled} />;
