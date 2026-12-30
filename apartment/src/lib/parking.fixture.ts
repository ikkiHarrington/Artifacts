import { emptyLot } from "./parking";
import type { Contract, ParkingLot, Space } from "@/types/parking";

/** テスト用の架空データ */
export function space(id: string, over: Partial<Space> = {}): Space {
  return { id, label: id.replace(/\D/g, "") || id, kind: "rent", x: 0, y: 0, w: 60, h: 200, fee: 7000, memo: "", ...over };
}

export function contract(id: string, spaceId: string, over: Partial<Contract> = {}): Contract {
  return {
    id,
    spaceId,
    name: "鈴木",
    renter: "external",
    room: "",
    phone: "",
    email: "",
    startDate: "2025-04-01",
    termEndDate: "",
    endDate: "",
    fee: 7000,
    car: { plate: "", type: "", color: "", model: "" },
    memo: "",
    ...over,
  };
}

export function lot(over: Partial<ParkingLot> = {}): ParkingLot {
  return { ...emptyLot("さくら駐車場"), ...over };
}
