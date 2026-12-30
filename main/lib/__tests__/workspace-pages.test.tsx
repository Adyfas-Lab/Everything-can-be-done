import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import {
  BoardCard,
  PageNavigation,
  resolvePage,
  type WorkspacePages,
} from "@/components/system/WorkspacePages";

const state = vi.hoisted(() => ({ syncStatus: "tersinkron" }));
vi.mock("@/components/system/WorkspaceContext", () => ({
  useWorkspace: () => state,
}));

const frames = [
  { id: "a", nama: "Masukan" },
  { id: "b", nama: "Ringkasan" },
  { id: "c", nama: "Hasil" },
];
const page = { board: true, frame: "b", index: 1 };

it("keeps the same frame by ID when the order changes", () => {
  expect(resolvePage(page, [frames[1], frames[0]])).toEqual({
    ...page,
    index: 0,
  });
});
it("falls back to the next or previous frame when the current frame disappears", () => {
  expect(resolvePage(page, [frames[0], frames[2]])).toEqual({
    ...page,
    frame: "c",
  });
  expect(resolvePage(page, [frames[0]])).toEqual({
    ...page,
    frame: "a",
    index: 0,
  });
  expect(resolvePage(page, [])).toEqual({ board: false });
});
it("does not open the board automatically when the first frame appears", () => {
  expect(resolvePage({ board: false }, frames)).toEqual({ board: false });
});
function view(count: number, index?: number) {
  return {
    frames: frames.slice(0, count),
    expanded: index === undefined ? undefined : frames[index].id,
    index: index ?? 0,
    lastName: frames[count - 1]?.nama,
  } as WorkspacePages;
}
it("renders the mobile entry only for available frames and offers a retry on failure", () => {
  expect(renderToStaticMarkup(<BoardCard view={view(0)} />)).toBe("");
  const card = renderToStaticMarkup(<BoardCard view={view(2)} />);
  expect(card).toContain("Buka kanvas");
  expect(card).toContain("Ringkasan");
  state.syncStatus = "gagal";
  try {
    expect(renderToStaticMarkup(<BoardCard view={view(0)} />)).toContain(
      "Coba lagi",
    );
  } finally {
    state.syncStatus = "tersinkron";
  }
});
it.each([
  [1, 0, true, true],
  [3, 0, true, false],
  [3, 1, false, false],
  [3, 2, false, true],
] as const)(
  "limits navigation with %i frames at index %i",
  (count, index, prev, next) => {
    const html = renderToStaticMarkup(
      <PageNavigation view={view(count, index)} />,
    );
    expect(html).toContain("Tutup tampilan penuh");
    expect(html).toContain("Pilih kanvas");
    expect(/aria-label="Sebelumnya"[^>]* disabled=""/.test(html)).toBe(prev);
    expect(/aria-label="Berikutnya"[^>]* disabled=""/.test(html)).toBe(next);
  },
);
