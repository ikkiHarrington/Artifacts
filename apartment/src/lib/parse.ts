import { isDate } from "./date";

// ファイルを読み込むときの検証に使う部品。
// 黙って直したり捨てたりすると、次の保存で元のデータを失う。おかしな値は場所を示してエラーにする。

export type Raw = Record<string, unknown>;

export function obj(v: unknown, where: string): Raw {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error(`${where}の形が正しくありません`);
  return v as Raw;
}
export function text(o: Raw, key: string, where: string, required = false): string {
  const v = o[key] ?? "";
  if (typeof v !== "string") throw new Error(`${where}の ${key} が文字ではありません`);
  if (required && !v.trim()) throw new Error(`${where}の ${key} がありません`);
  return v;
}
export function list(o: Raw, key: string): unknown[] {
  const v = o[key] ?? [];
  if (!Array.isArray(v)) throw new Error(`${key} が一覧になっていません`);
  return v;
}
export function oneOf<T extends string>(o: Raw, key: string, values: readonly T[], where: string): T {
  const v = o[key];
  if (!values.includes(v as T)) throw new Error(`${where}の ${key} の値が正しくありません`);
  return v as T;
}
export function money(o: Raw, key: string, where: string): number | null {
  const v = o[key] ?? null;
  if (v !== null && !(typeof v === "number" && Number.isInteger(v) && v >= 0)) throw new Error(`${where}の ${key} が正しくありません`);
  return v as number | null;
}
export function date(o: Raw, key: string, where: string, required = false): string {
  const v = text(o, key, where, required);
  if (v && !isDate(v)) throw new Error(`${where}の ${key} が日付(YYYY-MM-DD)ではありません`);
  return v;
}
/** id が重ならず、契約の相手(区画・部屋)が存在することを確かめる */
export function checkIds(items: { id: string }[], contracts: { id: string }[], placeIds: string[], placeName: string): void {
  const ids = [...items, ...contracts].map((v) => v.id);
  if (new Set(ids).size !== ids.length) throw new Error("同じ id が2回使われています");
  const known = new Set(items.map((v) => v.id));
  placeIds.forEach((id, n) => {
    if (!known.has(id)) throw new Error(`${n + 1}番目の契約の${placeName}が見つかりません`);
  });
}
