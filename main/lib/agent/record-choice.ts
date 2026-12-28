import { interrupt } from "@langchain/langgraph";
import type { RunSnapshot } from "./snapshot";
import { refreshOrder } from "@/lib/db/services/refresh";
import { AppApiError } from "@/lib/api-error";

export type RecordChoice = {
  version: number;
  rowCount: number;
  mode: "keep" | "replace";
};
export function askForRecords(snapshot: RunSnapshot, ids: string[]) {
  const choices: Record<string, RecordChoice> = {};
  const graph = [...snapshot.datasets.values()]
    .filter((d) => d.kind === "derived")
    .map((d) => ({
      id: d.id,
      parents: (d.provenance.parents ?? []).map((p) => p.datasetId),
    }));
  for (const id of [...new Set(ids)].sort()) {
    const d = snapshot.datasets.get(id);
    if (!d || d.kind === "derived")
      throw new AppApiError(
        "RECORD_TARGET_INVALID",
        "Pilih tabel sumber yang dapat diisi.",
        400,
      );
    let mode: RecordChoice["mode"] = "keep";
    if (d.rowCount) {
      const demo = /\b(dummy|demo|contoh|sample)\b/i.test(
        d.provenance.sourceName ?? "",
      );
      const { order, blocked } = refreshOrder([id], graph);
      const widgets = [...snapshot.components.values()].filter(
        (w) =>
          w.datasetId &&
          [id, ...order, ...blocked].includes(w.datasetId) &&
          w.componentType !== "table",
      );
      const decision_id = "records:" + id + ":" + d.version + ":" + d.rowCount;
      const response = interrupt({
        decision_id,
        kind: "question",
        question:
          d.name +
          " berisi " +
          d.rowCount +
          " baris. Apa yang ingin Anda lakukan?",
        reason:
          (demo
            ? "Saya menyarankan mengganti karena sumber ditandai sebagai contoh."
            : "Saya menyarankan mempertahankan agar riwayat transaksi tetap tersedia.") +
          " Pertahankan untuk menggabungkan data lama dan baru. Ganti untuk mengarsipkan baris lama dan memulai dari tabel kosong. " +
          order.length +
          " analisis dan " +
          widgets.length +
          " komponen terkait akan mengikuti data tersisa. " +
          widgets
            .slice(0, 4)
            .map((w) => w.title)
            .join(", "),
        options: [
          { label: "Pertahankan data lama", value: "keep", recommended: !demo },
          {
            label: "Ganti dengan data baru",
            value: "replace",
            recommended: demo,
          },
        ],
      }) as { answer?: string; decision_id?: string };
      const answer = response.answer;
      if (
        response.decision_id !== decision_id ||
        ![
          "keep",
          "replace",
          "Pertahankan data lama",
          "Ganti dengan data baru",
        ].includes(answer ?? "")
      )
        throw new AppApiError(
          "VALIDATION_ERROR",
          "Pilihan tidak sesuai versi data. Periksa kembali tabel.",
          409,
        );
      mode =
        answer === "replace" || answer === "Ganti dengan data baru"
          ? "replace"
          : "keep";
    }
    choices[id] = { version: d.version, rowCount: d.rowCount, mode };
  }
  return choices;
}
