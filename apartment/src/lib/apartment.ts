import { checkIds, date, list, money, obj, text, type Raw } from "./parse";
import { checkTenancies, duplicateLabel, isMoney, MONEY_ERROR, tenancyState, validateTenancy, type TenancyErrors, type TenancyState } from "./tenancy";
import type { Apartment, Lease, Room } from "@/types/apartment";

export function emptyApartment(name: string): Apartment {
  return {
    format: "apartment",
    version: 1,
    name: name.trim(),
    address: "",
    builtOn: "",
    structure: "",
    floors: null,
    memo: "",
    rooms: [],
    contracts: [],
  };
}

function number(o: Raw, key: string, where: string, ok: (n: number) => boolean): number | null {
  const v = o[key] ?? null;
  if (v !== null && !(typeof v === "number" && Number.isFinite(v) && ok(v))) throw new Error(`${where}の ${key} が正しくありません`);
  return v as number | null;
}
const isFloor = (n: number) => Number.isInteger(n) && n >= -9 && n <= 99;

/** ファイルの中身を検証して Apartment にする。おかしければ理由つきの Error を投げる */
export function parseApartment(raw: unknown): Apartment {
  const o = obj(raw, "ファイル");
  if (o.format !== "apartment") throw new Error("アパートのファイルではありません");
  if (o.version !== 1) throw new Error("このアプリが対応していない版のファイルです");
  const builtOn = text(o, "builtOn", "アパート");
  if (builtOn && !/^\d{4}-(0[1-9]|1[0-2])$/.test(builtOn)) throw new Error("アパートの builtOn が年月(YYYY-MM)ではありません");

  const rooms = list(o, "rooms").map((v, i): Room => {
    const where = `${i + 1}番目の部屋`;
    const r = obj(v, where);
    return {
      id: text(r, "id", where, true),
      label: text(r, "label", where, true),
      floor: number(r, "floor", where, isFloor),
      layout: text(r, "layout", where),
      area: number(r, "area", where, (n) => n > 0),
      rent: money(r, "rent", where),
      commonFee: money(r, "commonFee", where),
      memo: text(r, "memo", where),
    };
  });
  const contracts = list(o, "contracts").map((v, i): Lease => {
    const where = `${i + 1}番目の契約`;
    const c = obj(v, where);
    return {
      id: text(c, "id", where, true),
      roomId: text(c, "roomId", where, true),
      name: text(c, "name", where, true),
      phone: text(c, "phone", where),
      email: text(c, "email", where),
      startDate: date(c, "startDate", where, true),
      termEndDate: date(c, "termEndDate", where),
      endDate: date(c, "endDate", where),
      rent: money(c, "rent", where),
      commonFee: money(c, "commonFee", where),
      memo: text(c, "memo", where),
    };
  });
  checkIds(rooms, contracts, contracts.map((c) => c.roomId), "部屋");

  return {
    format: "apartment",
    version: 1,
    name: text(o, "name", "アパート", true),
    address: text(o, "address", "アパート"),
    builtOn,
    structure: text(o, "structure", "アパート"),
    floors: number(o, "floors", "アパート", (n) => Number.isInteger(n) && n >= 1 && n <= 99),
    memo: text(o, "memo", "アパート"),
    rooms,
    contracts,
  };
}

/** 保存してよい内容か。だめなら理由を返す */
export function checkApartment(a: Apartment): string | null {
  const dup = duplicateLabel(a.rooms);
  return dup ? `部屋「${dup}」が2つあります` : checkTenancies(a.contracts, (c) => c.roomId);
}

export type RoomStatus = "used" | "reserved" | "free";
export const ROOM_STATUS_LABELS: Record<RoomStatus, string> = { used: "入居中", reserved: "入居予定", free: "空室" };

export interface RoomState extends TenancyState<Lease> {
  status: RoomStatus;
}

export function roomState(a: Apartment, room: Room, today: string): RoomState {
  const state = tenancyState(
    a.contracts.filter((c) => c.roomId === room.id),
    today,
  );
  return { status: state.current ? "used" : state.upcoming.length ? "reserved" : "free", ...state };
}

export type LeaseErrors = TenancyErrors & { rent?: string; commonFee?: string };

export function validateLease(c: Lease, a: Apartment): LeaseErrors {
  const e: LeaseErrors = validateTenancy(
    c,
    a.contracts.filter((d) => d.roomId === c.roomId),
    { start: "入居日", end: "退去日" },
  );
  if (!isMoney(c.rent)) e.rent = MONEY_ERROR;
  if (!isMoney(c.commonFee)) e.commonFee = MONEY_ERROR;
  return e;
}

/** 部屋番号から階を推測する(101 → 1、1203 → 12)。分からなければ null */
export function floorOf(label: string): number | null {
  return /^\d{3,4}$/.test(label) && Number(label) >= 100 ? Math.floor(Number(label) / 100) : null;
}

/** 階ごとにまとめる。上の階から並べ、階が未設定の部屋は最後にする */
export function roomsByFloor(rooms: Room[]): { floor: number | null; rooms: Room[] }[] {
  const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => (b ?? -Infinity) - (a ?? -Infinity));
  return floors.map((floor) => ({
    floor,
    rooms: rooms.filter((r) => r.floor === floor).sort((a, b) => a.label.localeCompare(b.label, "ja", { numeric: true })),
  }));
}

/** 編集した部屋の一覧を保存してよいか。だめなら理由を返す */
export function checkRooms(before: Apartment, after: Apartment): string | null {
  if (!after.name.trim()) return "アパートの名前を入力してください";
  if (after.rooms.some((r) => !r.label.trim())) return "番号のない部屋があります";
  const dup = duplicateLabel(after.rooms);
  if (dup) return `部屋「${dup}」が2つあります`;
  const gone = before.rooms.find((r) => !after.rooms.some((v) => v.id === r.id) && before.contracts.some((c) => c.roomId === r.id));
  return gone ? `部屋「${gone.label}」には契約の記録があるため、消せません` : null;
}
