import type { DatasetProvenance } from "./types";
type Source = {
  id: string;
  kind: string;
  threadId: string | null;
  provenance: unknown;
};

// Follow only local lineage. A copied snapshot must never write back to another thread.
export function writableSources(start: string, datasets: Map<string, Source>) {
  const seen = new Set<string>(),
    sources = new Set<string>();
  const thread = datasets.get(start)?.threadId;
  function visit(id: string) {
    if (seen.has(id)) return;
    seen.add(id);
    const d = datasets.get(id);
    if (!d || !thread || d.threadId !== thread) return;
    if (d.kind === "raw" || d.kind === "records") sources.add(id);
    else if (d.kind === "derived") {
      for (const p of (d.provenance as DatasetProvenance)?.parents ?? [])
        if (p.threadId === thread) visit(p.datasetId);
    }
  }
  visit(start);
  return [...sources].sort();
}
