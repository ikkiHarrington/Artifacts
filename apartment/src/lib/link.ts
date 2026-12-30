import { hasEnded } from "./tenancy";
import type { Apartment, Lease, Room } from "@/types/apartment";
import type { Contract, ParkingLot } from "@/types/parking";
import { isApartment, isParking, type Loaded } from "@/types/property";

export interface Resident {
  lease: Lease;
  room: Room;
  apartment: Apartment;
}

/** 読み込まれているアパートの、すべての入居の契約(契約の id で引ける) */
export function residentsById(files: Loaded[]): Map<string, Resident> {
  const map = new Map<string, Resident>();
  for (const { data: apartment } of files.filter(isApartment)) {
    for (const lease of apartment.contracts) {
      const room = apartment.rooms.find((r) => r.id === lease.roomId);
      if (room) map.set(lease.id, { lease, room, apartment });
    }
  }
  return map;
}

/**
 * 結び付けた駐車場の契約の名前・連絡先・部屋番号を、入居の契約に合わせる。
 * アパートのファイルがないときは、最後に合わせた値がそのまま残る。変わらないファイルは同じものを返す。
 */
export function syncResidents(files: Loaded[]): Loaded[] {
  const residents = residentsById(files);
  return files.map((f) => {
    if (!isParking(f)) return f;
    let changed = false;
    const contracts = f.data.contracts.map((c): Contract => {
      const r = residents.get(c.leaseId);
      if (!r) return c;
      const next: Contract = { ...c, renter: "resident", name: r.lease.name, phone: r.lease.phone, email: r.lease.email, room: r.room.label };
      if (next.name === c.name && next.phone === c.phone && next.email === c.email && next.room === c.room && c.renter === "resident") return c;
      changed = true;
      return next;
    });
    return changed ? { ...f, data: { ...f.data, contracts } } : f;
  });
}

/** アパートは退去したのに、まだ終わっていない駐車場の契約か */
export function hasMovedOut(c: Contract, residents: Map<string, Resident>, today: string): boolean {
  const r = residents.get(c.leaseId);
  return !!r && hasEnded(r.lease, today) && !c.endDate;
}

export interface LinkedParking {
  file: string;
  lot: ParkingLot;
  contract: Contract;
  spaceId: string;
  spaceLabel: string;
}

/** その入居の契約に結び付いた駐車場の契約 */
export function parkingsOf(leaseId: string, files: Loaded[]): LinkedParking[] {
  return files.filter(isParking).flatMap(({ file, data: lot }) =>
    lot.contracts
      .filter((c) => c.leaseId === leaseId)
      .map((contract) => ({
        file,
        lot,
        contract,
        spaceId: contract.spaceId,
        spaceLabel: lot.spaces.find((s) => s.id === contract.spaceId)?.label ?? "",
      })),
  );
}
