import { checkApartment, checkRooms, floorOf, parseApartment, roomsByFloor, roomState, validateLease } from "./apartment";
import { apartment, contract, lease, lot, room } from "./fixture";
import { hasMovedOut, parkingsOf, residentsById, syncResidents } from "./link";
import type { Loaded } from "@/types/property";

const TODAY = "2026-12-30";

describe("アパートのファイル", () => {
  const good = apartment({ builtOn: "1994-04", floors: 2, rooms: [room("r101")], contracts: [lease("l1", "r101")] });
  it("正しい内容はそのまま返す", () => expect(parseApartment(JSON.parse(JSON.stringify(good)))).toEqual(good));
  it.each([
    ["駐車場のファイル", lot()],
    ["正しくない築年月", { ...good, builtOn: "1994-13" }],
    ["ない部屋の契約", { ...good, contracts: [lease("l1", "zzz")] }],
    ["負の面積", { ...good, rooms: [room("r101", { area: -1 })] }],
  ])("%s はエラーにする", (_, raw) => expect(() => parseApartment(raw)).toThrow());
  it("部屋番号の重複と、契約の重なりを断る", () => {
    expect(checkApartment(apartment({ rooms: [room("a", { label: "101" }), room("b", { label: "101" })] }))).toContain("101");
    expect(checkApartment(apartment({ rooms: [room("r1")], contracts: [lease("a", "r1"), lease("b", "r1")] }))).toContain("重なって");
  });
});

describe("部屋", () => {
  it("退去日の当日までは入居中、翌日から空室", () => {
    const r = room("r101");
    const status = (endDate: string) => roomState(apartment({ rooms: [r], contracts: [lease("l", "r101", { endDate })] }), r, TODAY).status;
    expect([status(TODAY), status("2026-12-29")]).toEqual(["used", "free"]);
  });
  it("部屋番号から階を推測する", () => expect(["101", "1203", "5", "A-1", "012"].map(floorOf)).toEqual([1, 12, null, null, null]));
  it("上の階から、番号の順に並べる", () => {
    const rooms = [room("r102"), room("r201", { floor: 2 }), room("r101"), room("x", { floor: null })];
    expect(roomsByFloor(rooms).map((f) => [f.floor, f.rooms.map((r) => r.id)])).toEqual([[2, ["r201"]], [1, ["r101", "r102"]], [null, ["x"]]]);
  });
  it("契約の記録がある部屋は消せない", () => {
    const before = apartment({ rooms: [room("r101"), room("r102")], contracts: [lease("l", "r101")] });
    expect(checkRooms(before, { ...before, rooms: [room("r102")] })).toContain("消せません");
    expect(checkRooms(before, { ...before, rooms: [room("r101")] })).toBeNull();
  });
  it("入居の契約は、名前と入居日が必須", () => {
    expect(Object.keys(validateLease(lease("l", "r", { name: "", startDate: "" }), apartment()))).toEqual(["name", "startDate"]);
  });
});

describe("駐車場との結び付け", () => {
  const file = (data: Loaded["data"]): Loaded => ({ file: `${data.name}.${data.format}.json`, revision: "r", data });
  const home = (over = {}) => file(apartment({ rooms: [room("r101")], contracts: [lease("l1", "r101", { name: "山田", phone: "090", ...over })] }));
  const linked = file(lot({ contracts: [contract("c1", "s1", { name: "旧姓", leaseId: "l1" }), contract("c2", "s2", { name: "鈴木" })] }));
  const contracts = (f: Loaded) => (f.data.format === "parking" ? f.data.contracts : []);

  it("名前・連絡先・部屋番号を入居の契約に合わせ、ほかの契約は変えない", () => {
    const [p] = syncResidents([linked, home()]);
    expect(contracts(p)[0]).toMatchObject({ name: "山田", phone: "090", room: "101", renter: "resident" });
    expect(contracts(p)[1]).toBe(contracts(linked)[1]);
  });
  it("アパートがなければ、最後の値を残す", () => expect(syncResidents([linked])[0]).toBe(linked));
  it("合わせ終わっていれば同じものを返す", () => {
    const once = syncResidents([linked, home()]);
    expect(syncResidents(once)[0]).toBe(once[0]);
  });
  it("退去したのに続いている駐車場の契約を見つける", () => {
    const check = (over: object, own: object = {}) =>
      hasMovedOut(contract("c1", "s1", { leaseId: "l1", ...own }), residentsById([home(over)]), TODAY);
    expect(check({ endDate: "2026-11-30" })).toBe(true);
    expect(check({ endDate: TODAY })).toBe(false);
    expect(check({ endDate: "2026-11-30" }, { endDate: "2027-01-31" })).toBe(false);
  });
  it("入居の契約から、借りている駐車場をたどれる", () => {
    expect(parkingsOf("l1", [linked, home()]).map((p) => p.contract.id)).toEqual(["c1"]);
  });
});
