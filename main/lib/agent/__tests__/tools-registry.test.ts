import { describe, expect, it } from "vitest";
import {
  AGENT_TOOLS,
  APPROVAL_GATED_TOOLS,
  getPhaseLabelForTool,
  READ_ONLY_TOOLS,
  TOOL_ALLOWLIST,
  TOOLS_BY_NAME,
  validateToolCall,
} from "@/lib/agent/tools";

const EXPECTED_TOOL_NAMES = [
  "list_datasets",
  "profile_dataset",
  "sample_rows",
  "distinct_values",
  "create_dataset",
  "run_query",
  "list_recipes",
  "save_recipe",
  "use_recipe",
  "update_data_dictionary",
  "copy_dataset_snapshot",
  "list_canvases",
  "create_canvas",
  "delete_canvas",
  "create_widget",
  "update_widget",
  "delete_widget",
  "move_widget",
  "link_canvases",
  "unlink_canvases",
  "update_plan",
  "request_decision",
  "build_scorecard",
  "analyze_variance",
  "forecast_trend",
  "inspect_canvas",
  "configure_record_flow",
  "import_tabular_file",
];

describe("agent tools registry", () => {
  it("preserves all 28 unique tools with matching registry maps", () => {
    expect(AGENT_TOOLS).toHaveLength(28);
    expect(TOOLS_BY_NAME.size).toBe(28);
    expect([...TOOL_ALLOWLIST].sort()).toEqual([...EXPECTED_TOOL_NAMES].sort());
    for (const name of EXPECTED_TOOL_NAMES) {
      expect(TOOLS_BY_NAME.get(name)?.name).toBe(name);
      expect(getPhaseLabelForTool(name).length).toBeGreaterThan(0);
    }
  });

  it("keeps read-only and approval-gated sets within the allowlist", () => {
    for (const name of READ_ONLY_TOOLS) {
      expect(TOOL_ALLOWLIST.has(name)).toBe(true);
    }
    for (const name of APPROVAL_GATED_TOOLS) {
      expect(TOOL_ALLOWLIST.has(name)).toBe(true);
    }
    expect(READ_ONLY_TOOLS.has("list_canvases")).toBe(true);
    expect(READ_ONLY_TOOLS.has("inspect_canvas")).toBe(true);
    expect(APPROVAL_GATED_TOOLS.has("delete_canvas")).toBe(true);
  });

  it("rejects unregistered tool names", () => {
    expect(validateToolCall("nonexistent_tool", {}, null)?.code).toBe("NOT_FOUND");
    expect(validateToolCall("list_datasets", {}, null)).toBeNull();
  });
});
