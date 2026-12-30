export function transferGroup(
  widgetId: string,
  ids: Set<string>,
  links: {
    sourceComponentId: string;
    targetComponentId: string;
    relationKind?: string | null;
  }[],
  inputs: { form: string; input: string }[],
) {
  const group = new Set([widgetId]),
    forms = new Set<string>();
  // Expand record bindings and form siblings, leaving unrelated visualizations alone.
  let previous = -1;
  while (previous !== group.size) {
    previous = group.size;
    for (const l of links) {
      if (!ids.has(l.sourceComponentId) || !ids.has(l.targetComponentId))
        continue;
      if (!["record_field", "dataset_feed"].includes(l.relationKind ?? ""))
        continue;
      if (group.has(l.sourceComponentId) || group.has(l.targetComponentId)) {
        group.add(l.sourceComponentId);
        group.add(l.targetComponentId);
      }
    }
    for (const i of inputs) if (group.has(i.input)) forms.add(i.form);
    for (const i of inputs) if (forms.has(i.form)) group.add(i.input);
  }
  const moved = [...ids].filter((id) => group.has(id));
  return { group, forms, moved };
}
