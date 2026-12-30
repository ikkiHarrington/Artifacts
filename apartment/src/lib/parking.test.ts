import { contract, lot, space } from "./fixture";
import { checkLot, parseParking, spaceState, validateContract } from "./parking";
import { needsRenewal, overlaps, putContract } from "./tenancy";

const TODAY = "2026-12-30";

describe("spaceState", () => {
  const s = space("s1");
  const status = (...contracts: ReturnType<typeof contract>[]) => spaceState(lot({ spaces: [s], contracts }), s, TODAY).status;

  it("契約がなければ空き", () => expect(status()).toBe("free"));
  it("開始日の当日から使用中", () => expect(status(contract("c", "s1", { startDate: TODAY }))).toBe("used"));
  it("解約日の当日までは使用中", () => expect(status(contract("c", "s1", { endDate: TODAY }))).toBe("used"));
  it("解約日の翌日から空き", () => expect(status(contract("c", "s1", { endDate: "2026-12-29" }))).toBe("free"));
  it("満了日を過ぎても、解約日がなければ使用中", () => expect(status(contract("c", "s1", { termEndDate: "2026-03-31" }))).toBe("used"));
  it("これから始まる契約だけなら予約あり", () => expect(status(contract("c", "s1", { startDate: "2027-01-01" }))).toBe("reserved"));
  it("ほかの区画の契約は数えない", () => expect(status(contract("c", "s2"))).toBe("free"));
  it("貸出用でない区画は、種類がそのまま状態になる", () => {
    const v = space("v", { kind: "visitor" });
    expect(spaceState(lot({ spaces: [v] }), v, TODAY).status).toBe("visitor");
  });
  it("終わった契約を新しい順に返す", () => {
    const old = contract("a", "s1", { startDate: "2020-01-01", endDate: "2021-01-01" });
    const recent = contract("b", "s1", { startDate: "2022-01-01", endDate: "2023-01-01" });
    expect(spaceState(lot({ contracts: [old, recent] }), s, TODAY).past.map((c) => c.id)).toEqual(["b", "a"]);
  });
});

describe("overlaps", () => {
  const p = (startDate: string, endDate = "") => ({ startDate, endDate });
  it("解約日の翌日からの契約は重ならない", () => expect(overlaps(p("2025-01-01", "2025-12-31"), p("2026-01-01"))).toBe(false));
  it("同じ日が含まれれば重なる", () => expect(overlaps(p("2025-01-01", "2026-01-01"), p("2026-01-01"))).toBe(true));
  it("解約日のない契約より後の契約は重なる", () => expect(overlaps(p("2025-01-01"), p("2030-01-01"))).toBe(true));
});

describe("needsRenewal", () => {
  it("満了まで60日以内なら知らせ、61日なら知らせない", () => {
    expect(needsRenewal(contract("c", "s", { termEndDate: "2027-02-28" }), TODAY)).toBe(true);
    expect(needsRenewal(contract("c", "s", { termEndDate: "2027-03-01" }), TODAY)).toBe(false);
  });
  it("解約日が決まっていれば知らせない", () => {
    expect(needsRenewal(contract("c", "s", { termEndDate: "2027-01-31", endDate: "2027-01-31" }), TODAY)).toBe(false);
  });
});

describe("validateContract", () => {
  const base = lot({ spaces: [space("s1")], contracts: [contract("a", "s1", { name: "田中" })] });
  it("名前と開始日は必須", () => {
    expect(validateContract(contract("n", "s1", { name: " ", startDate: "" }), lot())).toMatchObject({ name: expect.any(String), startDate: expect.any(String) });
  });
  it("期間が重なる契約は、相手の名前つきで断る", () => {
    expect(validateContract(contract("n", "s1", { startDate: "2026-01-01" }), base).startDate).toContain("田中");
  });
  it("自分自身とは重ならない", () => expect(validateContract(base.contracts[0], base)).toEqual({}));
  it("解約日が開始日より前なら断る", () => {
    expect(validateContract(contract("n", "s1", { endDate: "2020-01-01" }), lot()).endDate).toBeTruthy();
  });
});

describe("putContract", () => {
  it("新しい契約は足し、同じ id は置き換える", () => {
    const one = putContract(lot(), contract("a", "s1"));
    expect(putContract(one, contract("b", "s1")).contracts).toHaveLength(2);
    expect(putContract(one, contract("a", "s1", { name: "佐藤" })).contracts.map((c) => c.name)).toEqual(["佐藤"]);
  });
});

describe("parseParking", () => {
  const good = lot({ spaces: [space("s1")], contracts: [contract("c1", "s1", { car: { plate: "", type: "SUV", color: "赤", model: "" } })] });
  it("正しい内容はそのまま返す", () => expect(parseParking(JSON.parse(JSON.stringify(good)))).toEqual(good));
  it("省略できる項目は空で補う", () => {
    const r = parseParking({ format: "parking", version: 1, name: "駅前", contracts: [], spaces: [{ id: "a", label: "1", kind: "rent", x: 0, y: 0, w: 60, h: 60 }] });
    expect(r).toMatchObject({ address: "", landmarks: [], spaces: [{ fee: null, memo: "" }] });
  });
  it.each([
    ["別の種類のファイル", { ...good, format: "apartment" }],
    ["新しい版", { ...good, version: 2 }],
    ["実在しない日付", { ...good, contracts: [contract("c", "s1", { startDate: "2026-02-30" })] }],
    ["ない区画の契約", { ...good, contracts: [contract("c", "zzz")] }],
    ["id の重複", { ...good, spaces: [space("s1"), space("s1")] }],
    ["一覧にない車の種類", { ...good, contracts: [{ ...contract("c", "s1"), car: { type: "戦車" } }] }],
    ["負の位置", { ...good, spaces: [space("s1", { x: -1 })] }],
  ])("%s はエラーにする(黙って捨てない)", (_, raw) => expect(() => parseParking(raw)).toThrow());
});

describe("checkLot", () => {
  it("番号の重複と契約の重なりを見つける", () => {
    expect(checkLot(lot({ spaces: [space("a", { label: "1" }), space("b", { label: "1" })] }))).toContain("1");
    expect(checkLot(lot({ spaces: [space("s1")], contracts: [contract("a", "s1"), contract("b", "s1")] }))).toContain("重なって");
    expect(checkLot(lot({ spaces: [space("s1")], contracts: [contract("a", "s1")] }))).toBeNull();
  });
});
