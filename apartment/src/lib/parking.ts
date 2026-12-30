import { CAR_COLORS, CAR_TYPES } from "./car";
import { checkIds, date, list, money, obj, oneOf, text, type Raw } from "./parse";
import { checkTenancies, duplicateLabel, isMoney, MONEY_ERROR, tenancyState, validateTenancy, type TenancyErrors, type TenancyState } from "./tenancy";
import { SPACE_KINDS } from "@/types/parking";
import type { Box, Contract, Landmark, ParkingLot, Space } from "@/types/parking";

export function emptyLot(name: string): ParkingLot {
  return { format: "parking", version: 1, name: name.trim(), address: "", memo: "", spaces: [], landmarks: [], contracts: [] };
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
      fee: money(s, "fee", where),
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
      leaseId: text(c, "leaseId", where),
      phone: text(c, "phone", where),
      email: text(c, "email", where),
      startDate,
      termEndDate,
      endDate,
      fee: money(c, "fee", where),
      car: {
        plate: text(car, "plate", where),
        type: oneOf({ type: car.type ?? "" }, "type", ["", ...CAR_TYPES] as const, `${where}の車`),
        color: oneOf({ color: car.color ?? "" }, "color", ["", ...CAR_COLORS] as const, `${where}の車`),
        model: text(car, "model", where),
      },
      memo: text(c, "memo", where),
    };
  });

  if (contracts.some((c) => landmarks.some((l) => l.id === c.spaceId))) throw new Error("目印に契約が付いています");
  checkIds([...spaces, ...landmarks], contracts, contracts.map((c) => c.spaceId), "区画");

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
  const dup = duplicateLabel(lot.spaces);
  return dup ? `区画「${dup}」が2つあります` : checkTenancies(lot.contracts, (c) => c.spaceId);
}

export type SpaceStatus = "used" | "reserved" | "free" | "visitor" | "closed";
export const STATUS_LABELS: Record<SpaceStatus, string> = {
  used: "使用中",
  reserved: "予約あり",
  free: "空き",
  visitor: "来客用",
  closed: "停止中",
};

export interface SpaceState extends TenancyState<Contract> {
  status: SpaceStatus;
}

/** 契約の日付から、区画の今の状態を決める */
export function spaceState(lot: ParkingLot, space: Space, today: string): SpaceState {
  const state = tenancyState(
    lot.contracts.filter((c) => c.spaceId === space.id),
    today,
  );
  const status = space.kind !== "rent" ? space.kind : state.current ? "used" : state.upcoming.length ? "reserved" : "free";
  return { status, ...state };
}

export type ContractErrors = TenancyErrors & { fee?: string };

/** 登録・編集する契約を確かめる。問題がなければ空のオブジェクト */
export function validateContract(c: Contract, lot: ParkingLot): ContractErrors {
  const e: ContractErrors = validateTenancy(
    c,
    lot.contracts.filter((d) => d.spaceId === c.spaceId),
  );
  if (!isMoney(c.fee)) e.fee = MONEY_ERROR;
  return e;
}
