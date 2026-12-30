import { ROOM_STATUS_LABELS, roomState, type RoomState } from "@/lib/apartment";
import { needsRenewal } from "@/lib/tenancy";
import type { Apartment, Room } from "@/types/apartment";

export interface RoomView extends RoomState {
  room: Room;
  /** 契約者名。入居者がいなければ状態の名前 */
  title: string;
  notice: string;
}

export function viewRooms(a: Apartment, today: string): RoomView[] {
  return a.rooms.map((room) => {
    const state = roomState(a, room, today);
    const c = state.current;
    return {
      ...state,
      room,
      title: c ? c.name : ROOM_STATUS_LABELS[state.status],
      notice: !c ? "" : needsRenewal(c, today) ? "要更新" : c.endDate ? "退去予定" : "",
    };
  });
}
