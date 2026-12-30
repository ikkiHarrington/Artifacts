import { needsRenewal, spaceState, STATUS_LABELS, type SpaceState } from "@/lib/parking";
import type { Contract, ParkingLot, Space } from "@/types/parking";

export interface SpaceView extends SpaceState {
  space: Space;
  /** 契約者名。使っている人がいなければ状態の名前 */
  title: string;
  sub: string;
  notice: string;
  car: string;
}

/** 数字だけなら「7番」、名前ならそのまま */
export const spaceName = (label: string) => (/^\d+$/.test(label) ? `${label}番` : label);

export function renterLabel(c: Contract): string {
  if (c.renter === "external") return "外部";
  const room = c.room.trim();
  return !room ? "住人" : /^\d+$/.test(room) ? `${room}号室` : room;
}

export const carLabel = (c: Contract) => [c.car.color, c.car.type].filter(Boolean).join(" ");

/** 配置図と一覧表で共通に使う、区画の見せ方 */
export function viewSpaces(lot: ParkingLot, today: string): SpaceView[] {
  return lot.spaces.map((space) => {
    const state = spaceState(lot, space, today);
    const c = state.status === "used" ? state.current : null;
    return {
      ...state,
      space,
      title: c ? c.name : STATUS_LABELS[state.status],
      sub: c ? renterLabel(c) : "",
      notice: !c ? "" : needsRenewal(c, today) ? "要更新" : c.endDate ? "解約予定" : "",
      car: c ? carLabel(c) : "",
    };
  });
}
