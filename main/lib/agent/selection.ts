import { transferGroup } from "@/lib/transfer-group";
import { createHash } from "node:crypto";
import type { RunSnapshot } from "./snapshot";

export function relatedWidgets(snapshot: RunSnapshot, id: string) {
  const source = snapshot.components.get(id)?.canvasId;
  return transferGroup(
    id,
    new Set(
      [...snapshot.components.values()]
        .filter((w) => w.canvasId === source)
        .map((w) => w.id),
    ),
    [...snapshot.links.values()],
    [...snapshot.forms.values()]
      .filter((f) => f.canvasId === source)
      .flatMap((f) =>
        f.inputs.map((i) => ({ form: f.id, input: i.componentId })),
      ),
  ).moved.sort();
}

type Call = { name: string; args: Record<string, unknown> };
export type SelectionScope = { selected: string[]; created: string[] };
type Review = { blocked: string } | { summary: string; scope: string } | null;

// Resolve against the server snapshot. Selecting a widget never grants its siblings.
export function reviewSelection(
  calls: Call[],
  snapshot: RunSnapshot,
  selection: SelectionScope,
  actor: string,
): Review {
  const { canvases, components, links, forms } = snapshot;
  const { selected, created } = selection;
  const allowed = new Set([...selected, ...created]);
  const labels: string[] = [];
  const evidence: unknown[] = [];
  const frameName = (id: string) =>
    canvases.get(id)?.name ?? "kanvas tidak tersedia";
  const label = (id: string) => {
    const w = components.get(id);
    return w
      ? "“" + w.title + "” di “" + frameName(w.canvasId) + "”"
      : "kanvas “" + frameName(id) + "”";
  };
  const frameAllowed = (id: string) =>
    canvases.has(id) && (!selected.length || allowed.has(id));
  const widgetAllowed = (id: string) => {
    const w = components.get(id);
    if (!w) return false;
    evidence.push(w, canvases.get(w.canvasId));
    return !selected.length || allowed.has(id) || allowed.has(w.canvasId);
  };
  const conflict = (id: string) => ({
    blocked: selected.length
      ? "Pilihan Anda (" +
        selected.map(label).join(", ") +
        ") berbeda dari target tindakan (" +
        label(id) +
        "). Mana yang ingin Anda ubah? Pilih ulang target atau klik area kosong untuk melepas pilihan, lalu kirim perintah lagi. Tindakan ini belum dijalankan."
      : "Target tidak tersedia. Pilih ulang kanvas atau komponen yang ingin diubah.",
  });
  const checkLink = (id: string) => {
    const l = links.get(id);
    if (!l)
      return {
        blocked: "Koneksi sudah berubah. Pilih kembali kedua komponennya.",
      };
    evidence.push(l);
    for (const end of [l.sourceComponentId, l.targetComponentId])
      if (!widgetAllowed(end)) return conflict(end);
    labels.push(
      "Putuskan koneksi " +
        label(l.sourceComponentId) +
        " dengan " +
        label(l.targetComponentId),
    );
  };
  for (const { name, args: a } of calls) {
    const id = String(a.widget_id);
    const frame = String(a.canvas_id);
    if (name === "request_decision" && a.kind === "approval") {
      const target = String(a.target);
      if (target.startsWith("delete_canvas:")) {
        const canvas = target.slice("delete_canvas:".length);
        if (!frameAllowed(canvas)) return conflict(canvas);
      }
      // Deletion is executed inside request_decision, with its own scoped approval.
    } else if (name === "delete_canvas") {
      if (!frameAllowed(frame)) return conflict(frame);
    } else if (
      ["update_widget", "delete_widget", "move_widget"].includes(name)
    ) {
      if (!widgetAllowed(id)) return conflict(id);
      if (name === "delete_widget") {
        const attached = [...links.values()]
          .filter(
            (link) =>
              link.sourceComponentId === id || link.targetComponentId === id,
          )
          .sort((l, r) => l.id.localeCompare(r.id));
        evidence.push(attached);
        labels.push(
          "Hapus komponen " +
            label(id) +
            (attached.length ? " beserta " + attached.length + " koneksi" : ""),
        );
      }
      if (name === "update_widget") {
        const fields: Record<string, string> = {
          dataset_id: "sumber data",
          mapping: "pemetaan kolom",
          props: "pengaturan",
          appearance: "tampilan",
          size: "ukuran",
          type: "jenis visual",
        };
        const changes = Object.keys(a)
          .filter((k) => Object.hasOwn(fields, k))
          .map((k) => fields[k]);
        if (a.title) changes.push("judul menjadi “" + a.title + "”");
        labels.push(
          "Perbarui " +
            label(id) +
            (changes.length ? " (" + changes.join(", ") + ")" : ""),
        );
      }
      if (name === "move_widget") {
        const dest = String(a.target_canvas_id);
        if (a.target_canvas_id && !frameAllowed(dest)) return conflict(dest);
        const group = a.target_canvas_id ? relatedWidgets(snapshot, id) : [id];
        if (a.target_canvas_id) {
          evidence.push(canvases.get(dest));
          for (const member of group)
            if (!widgetAllowed(member)) return conflict(member);
        }
        labels.push(
          a.target_canvas_id
            ? "Pindahkan " + group.map(label).join(", ") + " ke " + label(dest)
            : "Ubah urutan " + label(id),
        );
      }
    } else if (name === "link_canvases") {
      const ends = [String(a.source_widget_id), String(a.target_widget_id)];
      for (const end of ends) if (!widgetAllowed(end)) return conflict(end);
      labels.push("Hubungkan " + ends.map(label).join(" dengan "));
    } else if (name === "unlink_canvases") {
      const error = checkLink(String(a.link_id));
      if (error) return error;
    } else if (name === "create_canvas" && selected.length) {
      labels.push(
        "Buat kanvas baru “" +
          a.name +
          "” terpisah dari pilihan " +
          selected.map(label).join(", "),
      );
    } else if (name === "create_widget" || name === "configure_record_flow") {
      const parent = selected.some(
        (x) => components.get(x)?.canvasId === frame,
      );
      if (!frameAllowed(frame) && !parent) return conflict(frame);
      evidence.push(canvases.get(frame));
      if (name === "create_widget") {
        if (parent && !frameAllowed(frame))
          labels.push("Tambahkan “" + a.title + "” ke " + label(frame));
        continue;
      }
      const ends = new Set<string>();
      for (const binding of Array.isArray(a.bindings) ? a.bindings : []) {
        ends.add(String(binding?.input_widget_id));
        ends.add(String(binding?.target_table_widget_id));
      }
      for (const end of ends) if (!widgetAllowed(end)) return conflict(end);
      for (const link of Array.isArray(a.remove_binding_ids)
        ? a.remove_binding_ids
        : []) {
        const error = checkLink(String(link));
        if (error) return error;
      }
      if (a.form_id && forms.get(String(a.form_id))?.canvasId !== frame)
        return conflict(frame);
      let changingForm = false;
      for (const form of forms.values()) {
        if (form.canvasId !== frame) continue;
        if (
          form.id !== a.form_id &&
          !form.inputs.some(
            (i) =>
              ends.has(i.componentId) ||
              [...links.values()].some(
                (l) =>
                  l.sourceComponentId === i.componentId &&
                  ends.has(l.targetComponentId),
              ),
          )
        )
          continue;
        changingForm = true;
        evidence.push(form);
        for (const input of form.inputs)
          if (!widgetAllowed(input.componentId))
            return conflict(input.componentId);
      }
      if (changingForm || selected.length)
        labels.push(
          "Atur formulir di " +
            label(frame) +
            " untuk " +
            [...ends].map(label).join(", "),
        );
    }
  }
  if (!labels.length) return null;
  const summary = labels.join(". ");
  // JSONB and checkpoint serialization may reorder object keys between turns.
  const scope = createHash("sha256")
    .update(
      JSON.stringify(
        [
          snapshot.workspaceId,
          snapshot.threadId,
          actor,
          selection,
          calls,
          summary,
          evidence,
        ],
        (_key, value) =>
          value && typeof value === "object" && !Array.isArray(value)
            ? Object.fromEntries(
                Object.keys(value)
                  .sort()
                  .map((key) => [key, value[key]]),
              )
            : value,
      ),
    )
    .digest("hex");
  return { summary, scope };
}
