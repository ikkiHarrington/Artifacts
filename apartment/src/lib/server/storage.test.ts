// @vitest-environment node
import { mkdtemp, readdir, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { BACKUP_KEEP, createParking, listParkings, saveParking } from "./storage";
import { contract, lot, space } from "@/lib/parking.fixture";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "apartment-test-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const backups = () => readdir(path.join(dir, "backup"));

describe("listParkings", () => {
  it("フォルダがなければ空を返す", async () => {
    expect(await listParkings(path.join(dir, "none"))).toEqual({ lots: [], errors: [] });
  });
  it("駐車場のファイルだけを読み、壊れたファイルがあってもほかは返す", async () => {
    await createParking("駅前", dir);
    await writeFile(path.join(dir, "壊れ.parking.json"), "{");
    await writeFile(path.join(dir, "さくら荘.apartment.json"), "{}");
    await mkdir(path.join(dir, "backup"));
    await writeFile(path.join(dir, "backup", "古い.parking.json"), "{}");
    const r = await listParkings(dir);
    expect(r.lots.map((l) => l.data.name)).toEqual(["駅前"]);
    expect(r.errors.map((e) => e.file)).toEqual(["壊れ.parking.json"]);
  });
  it("メモ帳などが付ける BOM があっても読める", async () => {
    await writeFile(path.join(dir, "a.parking.json"), `\uFEFF${JSON.stringify(lot())}`);
    expect((await listParkings(dir)).lots).toHaveLength(1);
  });
});

describe("createParking", () => {
  it("同じ名前でも上書きせず、別のファイルにする", async () => {
    const [a, b] = [await createParking("駅前", dir), await createParking("駅前", dir)];
    expect([a.file, b.file]).toEqual(["駅前.parking.json", "駅前(2).parking.json"]);
  });
  it("ファイル名に使えない文字を置き換え、フォルダの外に作らない", async () => {
    const r = await createParking("../北/南:1", dir);
    expect(r.data.name).toBe("../北/南:1");
    expect(await readdir(dir)).toEqual([r.file]);
  });
  it("空の名前は断る", async () => {
    await expect(createParking("  ", dir)).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("saveParking", () => {
  it("保存した内容を読み直せる", async () => {
    const made = await createParking("駅前", dir);
    const data = { ...made.data, spaces: [space("s1")], contracts: [contract("c1", "s1")] };
    const saved = await saveParking(made.file, made.revision, data, dir);
    expect((await listParkings(dir)).lots).toEqual([saved]);
    expect(saved.data).toEqual(data);
  });
  it("読み込んだあとにファイルが変わっていたら上書きしない", async () => {
    const made = await createParking("駅前", dir);
    const file = path.join(dir, made.file);
    const changed = JSON.stringify(lot({ name: "手で変えた" }));
    await writeFile(file, changed);
    await expect(saveParking(made.file, made.revision, made.data, dir)).rejects.toMatchObject({ code: "conflict" });
    expect(await readFile(file, "utf8")).toBe(changed);
  });
  it("同じ revision で同時に保存したら、片方だけが通る", async () => {
    const made = await createParking("駅前", dir);
    const r = await Promise.allSettled(["A", "B"].map((memo) => saveParking(made.file, made.revision, { ...made.data, memo }, dir)));
    expect(r.map((x) => x.status)).toEqual(["fulfilled", "rejected"]);
  });
  it("不正な内容は保存しない", async () => {
    const made = await createParking("駅前", dir);
    const bad = { ...made.data, spaces: [space("a", { label: "1" }), space("b", { label: "1" })] };
    await expect(saveParking(made.file, made.revision, bad, dir)).rejects.toMatchObject({ code: "invalid" });
    await expect(saveParking(made.file, made.revision, null, dir)).rejects.toMatchObject({ code: "invalid" });
  });
  it.each(["../x.parking.json", "a\\b.parking.json", "C:x.parking.json", "x.json", ".parking.json"])("フォルダの外や別の種類のファイル名 %s は断る", async (file) => {
    await expect(saveParking(file, "", lot(), dir)).rejects.toMatchObject({ code: "invalid" });
  });
  it("消えたファイルは作り直さずに知らせる", async () => {
    await expect(saveParking("ない.parking.json", "", lot(), dir)).rejects.toMatchObject({ code: "not-found" });
  });
  it("バックアップは1日1つで、その日の最初の変更前を残す", async () => {
    const made = await createParking("駅前", dir);
    const day = new Date(2026, 11, 30);
    const one = await saveParking(made.file, made.revision, { ...made.data, memo: "1" }, dir, day);
    await saveParking(made.file, one.revision, { ...made.data, memo: "2" }, dir, day);
    expect(await backups()).toEqual(["駅前.2026-12-30.parking.json"]);
    expect(JSON.parse(await readFile(path.join(dir, "backup", "駅前.2026-12-30.parking.json"), "utf8")).memo).toBe("");
  });
  it("古いバックアップだけを消し、ほかの駐車場のものは残す", async () => {
    const made = await createParking("駅前", dir);
    await mkdir(path.join(dir, "backup"));
    await writeFile(path.join(dir, "backup", "駅前.北.2020-01-01.parking.json"), "{}");
    let rev = made.revision;
    for (let i = 1; i <= BACKUP_KEEP + 2; i++) {
      rev = (await saveParking(made.file, rev, { ...made.data, memo: String(i) }, dir, new Date(2026, 0, i))).revision;
    }
    const names = await backups();
    expect(names).toHaveLength(BACKUP_KEEP + 1);
    expect(names).toContain("駅前.北.2020-01-01.parking.json");
    expect(names).not.toContain("駅前.2026-01-02.parking.json");
  });
});
