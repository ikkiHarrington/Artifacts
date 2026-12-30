import { boxesOverlap, checkLayout, parseLabels, rowOfSpaces, snap } from "./layout";
import { contract, lot, space } from "./parking.fixture";

describe("parseLabels", () => {
  it("欠番のある並びを書ける", () => expect(parseLabels("23, 25-27, 30")).toEqual(["23", "25", "26", "27", "30"]));
  it("減っていく並びを書ける", () => expect(parseLabels("8-6")).toEqual(["8", "7", "6"]));
  it("全角の数字と記号を読める", () => expect(parseLabels("1〜3、A")).toEqual(["1", "2", "3", "A"]));
  it("数字でない名前はそのまま使う", () => expect(parseLabels("A-1 北側")).toEqual(["A-1", "北側"]));
  it("多すぎる指定は断る", () => expect(() => parseLabels("1-99999")).toThrow());
});

it("rowOfSpaces は順番に並べる", () => {
  let n = 0;
  const row = rowOfSpaces(["3", "2"], { direction: "down", x: 10, y: 20, w: 200, h: 60, fee: null }, () => `id${n++}`);
  expect(row.map((s) => [s.label, s.x, s.y])).toEqual([["3", 10, 20], ["2", 10, 80]]);
});

it("snap は 10 単位にそろえ、下限を守る", () => {
  expect(snap(14)).toBe(10);
  expect(snap(-30)).toBe(0);
  expect(snap(3, 20)).toBe(20);
});

it("boxesOverlap は、隣り合うだけなら重なりとしない", () => {
  const a = { x: 0, y: 0, w: 60, h: 60 };
  expect(boxesOverlap(a, { ...a, x: 60 })).toBe(false);
  expect(boxesOverlap(a, { ...a, x: 50 })).toBe(true);
});

describe("checkLayout", () => {
  const TODAY = "2026-12-30";
  const before = lot({ spaces: [space("s1"), space("s2")], contracts: [contract("c", "s1")] });
  it("契約の記録がある区画は消せない", () => {
    expect(checkLayout(before, { ...before, spaces: [space("s2")] }, TODAY)).toContain("消せません");
    expect(checkLayout(before, { ...before, spaces: [space("s1")] }, TODAY)).toBeNull();
  });
  it("使用中の区画は貸出用から変えられない", () => {
    expect(checkLayout(before, { ...before, spaces: [space("s1", { kind: "closed" }), space("s2")] }, TODAY)).toContain("変えられません");
  });
  it("同じ番号は使えない", () => {
    expect(checkLayout(before, { ...before, spaces: [space("s1", { label: "1" }), space("s2", { label: "1 " })] }, TODAY)).toContain("2つ");
  });
});
