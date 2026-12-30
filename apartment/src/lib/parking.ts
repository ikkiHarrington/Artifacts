import { CAR_COLORS, CAR_TYPES } from "./car";
import { addDays, formatDate, isDate } from "./date";
import { SPACE_KINDS } from "@/types/parking";
import type { Box, Contract, Landmark, ParkingLot, Space } from "@/types/parking";

export const RENEWAL_NOTICE_DAYS = 60;

export function emptyLot(name: string): ParkingLot {
  return { format: "parking", version: 1, name: name.trim(), address: "", memo: "", spaces: [], landmarks: [], contracts: [] };
}

// ---- 読み込み時の検証 ----
// 黙って直したり捨てたりすると、次の保存で元のデータを失う。おかしな値は場所を示してエラーにする。

type Raw = Record<string, unknown>;

function obj(v: unknown, where: string): Raw {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error(`${where}の形が正しくありません`);
  return v as Raw;
}
function text(o: Raw, key: string, where: string, required = false): string {
  const v = o[key] ?? "";
  if (typeof v !== "string") throw new Error(`${where}の ${key} が文字ではありません`);
  if (required && !v.trim()) throw new Error(`${where}の ${key} がありません`);
  return v;
}
function list(o: Raw, key: string): unknown[] {
  const v = o[key] ?? [];
  if (!Array.isArray(v)) throw new Error(`${key} が一覧になっていません`);
  return v;
}
function oneOf<T extends string>(o: Raw, key: string, values: readonly T[], where: string): T {
  const v = o[key];
  if (!values.includes(v as T)) throw new Error(`${where}の ${key} の値が正しくありません`);
  return v as T;
}
function money(o: Raw, where: string): number | null {
  const v = o.fee ?? null;
  if (v !== null && !(typeof v === "number" && Number.isInteger(v) && v >= 0)) throw new Error(`${where}の fee が正しくありません`);
  return v as number | null;
}
function date(o: Raw, key: string, where: string, required = false): string {
  const v = text(o, key, where, required);
  if (v && !isDate(v)) throw new Error(`${where}の ${key} が日付(YYYY-MM-DD)ではありません`);
  return v;
}
function box(o: Raw, where: string): Box {
  const n = (key: string, min: number) => {
    const v = o[key];
    if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > 100_000) throw new Error(`${where}の ${key} が正しくありません`);
    return v;
  };
  return { x: n("x", 0), y: n("y", 0), w: n("w", 1), h: n("h", 1) };
}

/** ファイルの中身を検証して ParkingLot にする。おかしければ理由つきの Error を投げる */
export function parseParking(raw: unknown): ParkingLot {
  const o = obj(raw, "ファイル");
  if (o.format !== "parking") throw new Error("駐車場のファイルではありません");
  if (o.version !== 1) throw new Error("このアプリが対応していない版のファイルです");

  const spaces = list(o, "spaces").map((v, i): Space => {
    const where = `${i + 1}番目の区画`;
    const s = obj(v, where);
    return {
      id: text(s, "id", where, true),
      label: text(s, "label", where, true),
      kind: oneOf(s, "kind", SPACE_KINDS, where),
      ...box(s, where),
      fee: money(s, where),
      memo: text(s, "memo", where),
    };
  });
  const landmarks = list(o, "landmarks").map((v, i): Landmark => {
    const where = `${i + 1}番目の目印`;
    const l = obj(v, where);
    return { id: text(l, "id", where, true), name: text(l, "name", where, true), ...box(l, where) };
  });
  const contracts = list(o, "contracts").map((v, i): Contract => {
    const where = `${i + 1}番目の契約`;
    const c = obj(v, where);
    const car = obj(c.car ?? {}, `${where}の車`);
    const startDate = date(c, "startDate", where, true);
    const termEndDate = date(c, "termEndDate", where);
    const endDate = date(c, "endDate", where);
    return {
      id: text(c, "id", where, true),
      spaceId: text(c, "spaceId", where, true),
      name: text(c, "name", where, true),
      renter: oneOf(c, "renter", ["resident", "external"] as const, where),
      room: text(c, "room", where),
      phone: text(c, "phone", where),
      email: text(c, "email", where),
      startDate,
      termEndDate,
      endDate,
      fee: money(c, where),
      car: {
        plate: text(car, "plate", where),
        type: oneOf({ type: car.type ?? "" }, "type", ["", ...CAR_TYPES] as const, `${where}の車`),
        color: oneOf({ color: car.color ?? "" }, "color", ["", ...CAR_COLORS] as const, `${where}の車`),
        model: text(car, "model", where),
      },
      memo: text(c, "memo", where),
    };
  });

  const ids = [...spaces, ...landmarks, ...contracts].map((v) => v.id);
  if (new Set(ids).size !== ids.length) throw new Error("同じ id が2回使われています");
  const spaceIds = new Set(spaces.map((s) => s.id));
  contracts.forEach((c, i) => {
    if (!spaceIds.has(c.spaceId)) throw new Error(`${i + 1}番目の契約の区画が見つかりません`);
  });

  return {
    format: "parking",
    version: 1,
    name: text(o, "name", "駐車場", true),
    address: text(o, "address", "駐車場"),
    memo: text(o, "memo", "駐車場"),
    spaces,
    landmarks,
    contracts,
  };
}

/** 保存してよい内容か。だめなら理由を返す */
export function checkLot(lot: ParkingLot): string | null {
  const labels = new Set<string>();
  for (const s of lot.spaces) {
    if (labels.has(s.label.trim())) return `区画「${s.label.trim()}」が2つあります`;
    labels.add(s.label.trim());
  }
  for (const [i, c] of lot.contracts.entries()) {
    if (c.endDate && c.endDate < c.startDate) return `${c.name}さんの解約日が開始日より前です`;
    const other = lot.contracts.slice(i + 1).find((d) => d.spaceId === c.spaceId && overlaps(c, d));
    if (other) return `${c.name}さんと${other.name}さんの契約期間が重なっています`;
  }
  return null;
}

// ---- 契約と状態 ----

type Period = Pick<Contract, "startDate" | "endDate">;

/** 期間が1日でも重なるか。解約日が空なら、ずっと続くとみなす */
export function overlaps(a: Period, b: Period): boolean {
  return (!b.endDate || a.startDate <= b.endDate) && (!a.endDate || b.startDate <= a.endDate);
}

export type SpaceStatus = "used" | "reserved" | "free" | "visitor" | "closed";
export const STATUS_LABELS: Record<SpaceStatus, string> = {
  used: "使用中",
  reserved: "予約あり",
  free: "空き",
  visitor: "来客用",
  closed: "停止中",
};

export interface SpaceState {
  status: SpaceStatus;
  current: Contract | null;
  /** これから始まる契約(早い順) */
  upcoming: Contract[];
  /** 終わった契約(新しい順) */
  past: Contract[];
}

/** 契約の日付から、区画の今の状態を決める */
export function spaceState(lot: ParkingLot, space: Space, today: string): SpaceState {
  const own = lot.contracts.filter((c) => c.spaceId === space.id);
  const current = own.find((c) => c.startDate <= today && (!c.endDate || c.endDate >= today)) ?? null;
  const upcoming = own.filter((c) => c.startDate > today).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const past = own.filter((c) => c.endDate && c.endDate < today).sort((a, b) => b.endDate.localeCompare(a.endDate));
  const status = space.kind !== "rent" ? space.kind : current ? "used" : upcoming.length ? "reserved" : "free";
  return { status, current, upcoming, past };
}

/** 満了日が近い(60日以内)か過ぎていて、解約日が決まっていない契約 */
export function needsRenewal(c: Contract, today: string): boolean {
  return !!c.termEndDate && !c.endDate && c.termEndDate <= addDays(today, RENEWAL_NOTICE_DAYS);
}

export type ContractErrors = Partial<Record<"name" | "startDate" | "termEndDate" | "endDate" | "fee", string>>;

/** 登録・編集する契約を確かめる。問題がなければ空のオブジェクト */
export function validateContract(c: Contract, lot: ParkingLot): ContractErrors {
  const e: ContractErrors = {};
  if (!c.name.trim()) e.name = "契約者名を入力してください";
  if (!isDate(c.startDate)) e.startDate = "開始日を入力してください";
  if (c.termEndDate && !isDate(c.termEndDate)) e.termEndDate = "日付が正しくありません";
  else if (c.termEndDate && c.termEndDate < c.startDate) e.termEndDate = "開始日より後の日付にしてください";
  if (c.endDate && !isDate(c.endDate)) e.endDate = "日付が正しくありません";
  else if (c.endDate && c.endDate < c.startDate) e.endDate = "開始日より後の日付にしてください";
  if (c.fee !== null && !(Number.isInteger(c.fee) && c.fee >= 0)) e.fee = "0以上の整数で入力してください";
  if (!e.startDate && !e.endDate) {
    const other = lot.contracts.find((d) => d.id !== c.id && d.spaceId === c.spaceId && overlaps(c, d));
    if (other) {
      const until = other.endDate ? `〜${formatDate(other.endDate)}` : "から(解約日なし)";
      e.startDate = `${other.name}さんの契約(${formatDate(other.startDate)}${until})と期間が重なります`;
    }
  }
  return e;
}

/** 同じ id があれば置き換え、なければ足す */
export function putContract(lot: ParkingLot, c: Contract): ParkingLot {
  const exists = lot.contracts.some((d) => d.id === c.id);
  return { ...lot, contracts: exists ? lot.contracts.map((d) => (d.id === c.id ? c : d)) : [...lot.contracts, c] };
}

export function removeContract(lot: ParkingLot, id: string): ParkingLot {
  return { ...lot, contracts: lot.contracts.filter((c) => c.id !== id) };
}
