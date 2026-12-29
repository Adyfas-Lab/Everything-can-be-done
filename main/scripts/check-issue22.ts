import { undoAuditEntryService } from "@/lib/db/services/approvals";
import assert from "node:assert/strict";
import { getDb, getSqlClient } from "@/lib/db/client";
import { loadRunSnapshot } from "@/lib/agent/snapshot";
import { loadWorkspaceSnapshot } from "@/lib/db/services/workspace";
import {
  configureRecordFlowService,
  submitFormService,
} from "@/lib/db/services/forms";
import {
  startAgentRun,
  finishAgentRun,
  resolveFollowup,
  latestFollowup,
} from "@/lib/db/repositories/runs";

async function test(mode: "keep" | "replace") {
  const url = new URL(process.env.DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.port, "55422");
  const q = getSqlClient(),
    db = getDb();
  const [
    actorId,
    workspaceId,
    threadId,
    canvasId,
    source,
    target,
    table,
    input,
  ] = Array.from({ length: 8 }, () => crypto.randomUUID());
  await q`insert into auth.users(id) values (${actorId})`;
  await q`insert into profiles(id,email) values (${actorId},${actorId + "@example.test"})`;
  await q`insert into workspaces(id,owner_id) values (${workspaceId},${actorId})`;
  await q`insert into threads(id,workspace_id) values (${threadId},${workspaceId})`;
  await q`insert into canvases(id,workspace_id,thread_id) values (${canvasId},${workspaceId},${threadId})`;
  const targetFrame = mode === "keep" ? canvasId : crypto.randomUUID();
  if (targetFrame !== canvasId)
    await q`insert into canvases(id,workspace_id,thread_id,offset_x) values (${targetFrame},${workspaceId},${threadId},75)`;
  const cols = (name: string) =>
    JSON.stringify([{ name, type: "number", role: "measure" }]);
  const p = {
    parents: [{ datasetId: source, threadId, version: 1 }],
    query: {
      source,
      metrics: [{ fn: "sum", column: "amount", name: "total" }],
    },
  };
  await q`insert into datasets(id,workspace_id,thread_id,name,kind,version,columns,row_count,provenance) values
 (${source},${workspaceId},${threadId},'Sales','raw',1,${cols("amount")},1,'{}'),
 (${target},${workspaceId},${threadId},'Sum','derived',1,${cols("total")},1,${JSON.stringify(p)})`;
  await q`insert into dataset_rows(workspace_id,dataset_id,row_index,data) values (${workspaceId},${source},0,'{"amount":10}'),(${workspaceId},${target},0,'{"total":10}')`;
  await q`insert into canvas_components(id,workspace_id,canvas_id,title,component_type,dataset_id,position,props) values
 (${table},${workspaceId},${targetFrame},'Sales','table',${source},0,'{}'),
 (${input},${workspaceId},${canvasId},'Amount','input_field',null,1,'{"input_type":"number"}')`;
  const ctx = { workspaceId, actorId, canvasId };
  const config = {
    ...ctx,
    choices: { [source]: { mode, version: 1, rowCount: 1 } },
    bindings: [
      {
        input_widget_id: input,
        target_table_widget_id: table,
        target_column: "amount",
      },
    ],
  };
  await assert.rejects(configureRecordFlowService({ ...config, choices: {} }));
  const r = await configureRecordFlowService(config);
  await assert.rejects(configureRecordFlowService(config));
  const submit = {
    ...ctx,
    formId: r.form_id,
    values: { [input]: 7 },
    idempotencyKey: crypto.randomUUID(),
  };
  await submitFormService(submit);
  assert.equal((await submitFormService(submit)).replayed, true);
  const snapshot = await loadRunSnapshot(db, workspaceId, threadId);
  assert.equal(
    snapshot.datasets.get(source)?.rowCount,
    mode === "keep" ? 2 : 1,
  );
  assert.equal(snapshot.components.get(table)?.datasetId, source);
  const [row] =
    await q`select data from dataset_rows where dataset_id=${target}`;
  assert.equal(Number(row.data.total), mode === "keep" ? 17 : 7);
  assert.equal(
    (await loadWorkspaceSnapshot(workspaceId, { threadId })).forms.length,
    1,
  );
  if (mode === "replace") {
    const [entry] =
      await q`select id from audit_logs where target=${source} and action='records.replace'`;
    await undoAuditEntryService({ actorId, workspaceId, auditId: entry.id });
    const [restored] =
      await q`select data from dataset_rows where dataset_id=${target}`;
    assert.equal(Number(restored.data.total), 17);
  }
  // A broken recipe cannot discard the last valid result or roll back a new input.
  const [lastValid] =
    await q`select data from dataset_rows where dataset_id=${target}`;
  await q`update datasets set provenance=provenance - 'query' where id=${target}`;
  await submitFormService({ ...submit, idempotencyKey: crypto.randomUUID() });
  const [stale] =
    await q`select d.provenance, r.data from datasets d join dataset_rows r on r.dataset_id=d.id where d.id=${target}`;
  assert.equal(stale.provenance.stale, true);
  assert.deepEqual(stale.data, lastValid.data);
  await q`update datasets set provenance=${JSON.stringify(p)} where id=${target}`;
  const run = await startAgentRun(db, {
    workspaceId,
    threadId,
    userId: actorId,
    mode: "message",
    model: null,
  });
  await finishAgentRun(db, run.id, { status: "partial" });
  const card = await latestFollowup(db, threadId, actorId);
  assert.ok(card);
  await db.transaction((tx) => resolveFollowup(tx, threadId, actorId, card));
  await assert.rejects(
    db.transaction((tx) => resolveFollowup(tx, threadId, actorId, card)),
  );
  assert.equal(await latestFollowup(db, threadId, actorId), null);
  console.log(mode, "OK");
}
test("keep")
  .then(() => test("replace"))
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
