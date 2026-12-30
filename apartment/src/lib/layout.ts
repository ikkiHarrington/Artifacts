import { spaceState } from "./parking";
import type { Box, ParkingLot, Space } from "@/types/parking";

/** 配置の編集で位置と大きさをそろえる単位 */
export const GRID = 10;
export const MIN_SIZE = 20;
const MAX_BULK = 200;

export function snap(n: number, min = 0): number {
  return Math.max(min, Math.round(n / GRID) * GRID);
}

/** すべての区画と目印が入る大きさ */
export function extent(boxes: Box[]): { w: number; h: number } {
  return { w: Math.max(1, ...boxes.map((b) => b.x + b.w)), h: Math.max(1, ...boxes.map((b) => b.y + b.h)) };
}

export function boxesOverlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * 「23, 25-33, 35」のような書き方を番号の一覧にする。22-15 のように減っていく並びも書ける。
 * 数字の範囲でないものは、そのまま名前として扱う。
 */
export function parseLabels(input: string): string[] {
  const labels: string[] = [];
  const normalized = input.replace(/[\uff10-\uff19]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  for (const part of normalized.split(/[,\u3001\uff0c\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d{1,6})[-~\u301c\uff5e\uff0d](\d{1,6})$/);
    if (!m) {
      labels.push(part);
      continue;
    }
    const [from, to] = [Number(m[1]), Number(m[2])];
    const step = from <= to ? 1 : -1;
    if (Math.abs(to - from) >= MAX_BULK) throw new Error(`一度に追加できるのは${MAX_BULK}区画までです`);
    for (let n = from; n !== to + step; n += step) labels.push(String(n));
  }
  if (labels.length > MAX_BULK) throw new Error(`一度に追加できるのは${MAX_BULK}区画までです`);
  return labels;
}

/** 番号の順に、すき間なく並べた区画を作る */
export function rowOfSpaces(
  labels: string[],
  opt: { direction: "right" | "down"; x: number; y: number; w: number; h: number; fee: number | null },
  newId: () => string,
): Space[] {
  return labels.map((label, i) => ({
    id: newId(),
    label,
    kind: "rent",
    x: opt.x + (opt.direction === "right" ? i * opt.w : 0),
    y: opt.y + (opt.direction === "down" ? i * opt.h : 0),
    w: opt.w,
    h: opt.h,
    fee: opt.fee,
    memo: "",
  }));
}

/** 編集した配置を保存してよいか。だめなら理由を返す。before は編集前の駐車場 */
export function checkLayout(before: ParkingLot, after: ParkingLot, today: string): string | null {
  if (!after.name.trim()) return "駐車場の名前を入力してください";
  if (after.spaces.some((s) => !s.label.trim())) return "番号のない区画があります";
  if (after.landmarks.some((l) => !l.name.trim())) return "名前のない目印があります";
  const labels = after.spaces.map((s) => s.label.trim());
  const dup = labels.find((l, i) => labels.indexOf(l) !== i);
  if (dup) return `区画「${dup}」が2つあります`;
  for (const s of before.spaces) {
    const next = after.spaces.find((v) => v.id === s.id);
    if (!next && before.contracts.some((c) => c.spaceId === s.id)) return `区画「${s.label}」には契約の記録があるため、消せません`;
    if (next && next.kind !== "rent") {
      const st = spaceState(before, s, today);
      if (st.current || st.upcoming.length) return `区画「${s.label}」は契約があるため、貸出用から変えられません`;
    }
  }
  return null;
}
