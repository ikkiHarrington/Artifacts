import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PropertyApp } from "./PropertyApp";
import { addDays, localDate } from "@/lib/date";
import { emptyApartment } from "@/lib/apartment";
import { apartment, contract, lease, lot, room, space } from "@/lib/fixture";
import { emptyLot } from "@/lib/parking";
import type { Apartment } from "@/types/apartment";
import type { ParkingLot } from "@/types/parking";
import type { Loaded, Property } from "@/types/property";

const today = localDate(new Date());
let files: Loaded[];
const parkingData = (i = 0) => files[i].data as ParkingLot;
const apartmentData = (i = 0) => files[i].data as Apartment;
let failNext: { status: number; error: string } | null;

function serve(...properties: Property[]) {
  files = properties.map((data) => ({ file: `${data.name}.${data.format}.json`, revision: "r0", data }));
  failNext = null;
  let n = 0;
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (!init?.method) return reply({ files, errors: [] });
    if (failNext) {
      const { status, error } = failNext;
      failNext = null;
      return reply({ error }, status);
    }
    const body = JSON.parse(String(init.body));
    if (init.method === "POST") {
      const made = {
        file: `${body.name}.${body.kind}.json`,
        revision: "r0",
        data: body.kind === "apartment" ? emptyApartment(body.name) : emptyLot(body.name),
      };
      files.push(made);
      return reply(made);
    }
    const target = files.find((f) => f.file === body.file)!;
    if (target.revision !== body.revision) return reply({ error: "ほかで変わっています" }, 409);
    target.revision = `r${++n}`;
    target.data = body.data;
    return reply(target);
  });
}

const s1 = space("s1");
const s2 = space("s2", { x: 60 });
const used = contract("c1", "s1", { name: "鈴木", car: { plate: "", type: "SUV", color: "赤", model: "" } });
const slot = (name: RegExp) => screen.findByRole("button", { name });

it("配置図に、使っている人・空き・車の種類と色が出る", async () => {
  serve(lot({ spaces: [s1, s2], contracts: [used] }));
  const { container } = render(<PropertyApp />);
  expect(await slot(/^1番 使用中 鈴木 外部 赤 SUV$/)).toBeInTheDocument();
  expect(await slot(/^2番 空き$/)).toBeInTheDocument();
  expect(container.querySelector('[data-car="赤 SUV"]')).toBeInTheDocument();
});

it("空き区画に契約を登録できる。月額は区画の標準の賃料から始まる", async () => {
  serve(lot({ spaces: [s1] }));
  const user = userEvent.setup();
  render(<PropertyApp />);
  await user.click(await slot(/^1番 空き/));
  await user.click(screen.getByRole("button", { name: "契約を登録" }));
  expect(screen.getByLabelText("月額(円)")).toHaveValue("7000");
  expect(screen.getByRole("form")).toHaveTextContent("* は必須の項目です");
  expect(screen.getByRole("form")).toHaveTextContent("契約者名*");
  expect(screen.getByRole("form").querySelectorAll("label input:required")).toHaveLength(2);
  await user.click(screen.getByRole("button", { name: "保存" }));
  expect(screen.getByText("契約者名を入力してください")).toBeInTheDocument();

  await user.type(screen.getByLabelText(/契約者名/), "佐藤");
  await user.click(screen.getByLabelText("アパートの住人"));
  await user.type(screen.getByLabelText("部屋番号"), "101");
  await user.click(screen.getByRole("button", { name: "ミニバン" }));
  await user.click(screen.getByRole("button", { name: "青" }));
  await user.click(screen.getByRole("button", { name: "保存" }));

  expect(await slot(/^1番 使用中 佐藤 101号室 青 ミニバン$/)).toBeInTheDocument();
  expect(parkingData().contracts[0]).toMatchObject({ name: "佐藤", spaceId: "s1", startDate: today, fee: 7000 });
});

it("解約して日が過ぎた契約は、過去の利用者に残る", async () => {
  const yesterday = addDays(today, -1);
  serve(lot({ spaces: [s1], contracts: [contract("c1", "s1", { startDate: "2020-01-01" })] }));
  const user = userEvent.setup();
  render(<PropertyApp />);
  await user.click(await slot(/^1番/));
  await user.click(screen.getByRole("button", { name: "解約を登録" }));
  fireEvent.change(screen.getByLabelText(/解約日/), { target: { value: yesterday } });
  await user.click(screen.getByRole("button", { name: "解約日を保存" }));
  expect(await slot(/^1番 空き$/)).toBeInTheDocument();
  expect(screen.getByText("鈴木")).toBeInTheDocument();
  expect(parkingData().contracts).toHaveLength(1);
});

it("車を続けて選んでも、どちらの変更も保存される", async () => {
  serve(lot({ spaces: [s1], contracts: [used] }));
  const user = userEvent.setup();
  render(<PropertyApp />);
  await user.click(await slot(/^1番/));
  await user.click(screen.getByRole("button", { name: "車を変える" }));
  fireEvent.click(screen.getByRole("button", { name: "トラック" }));
  await waitFor(() => expect(parkingData().contracts[0].car.type).toBe("トラック"));
  await user.click(screen.getByRole("button", { name: "白" }));
  expect(await slot(/^1番 使用中 鈴木 外部 白 トラック$/)).toBeInTheDocument();
});

it("保存に失敗したら、入力を残したまま理由を出す", async () => {
  serve(lot({ spaces: [s1] }));
  const user = userEvent.setup();
  render(<PropertyApp />);
  await user.click(await slot(/^1番/));
  await user.click(screen.getByRole("button", { name: "契約を登録" }));
  await user.type(screen.getByLabelText(/契約者名/), "佐藤");
  failNext = { status: 409, error: "ほかで変わっています" };
  await user.click(screen.getByRole("button", { name: "保存" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("ほかで変わっています");
  expect(screen.getByLabelText(/契約者名/)).toHaveValue("佐藤");
});

it("入力の途中で別の区画を選ぶと、捨ててよいか確かめる", async () => {
  serve(lot({ spaces: [s1, s2] }));
  const confirm = vi.fn(() => false);
  vi.stubGlobal("confirm", confirm);
  const user = userEvent.setup();
  render(<PropertyApp />);
  await user.click(await slot(/^1番/));
  await user.click(screen.getByRole("button", { name: "契約を登録" }));
  await user.type(screen.getByLabelText(/契約者名/), "佐藤");
  await user.click(await slot(/^2番/));
  expect(confirm).toHaveBeenCalled();
  expect(screen.getByLabelText(/契約者名/)).toHaveValue("佐藤");
});

it("駐車場を作り、欠番のある区画をまとめて置ける", async () => {
  serve();
  const user = userEvent.setup();
  render(<PropertyApp />);
  await user.type(await screen.findByLabelText(/駐車場の名前/), "駅前");
  await user.click(screen.getByRole("button", { name: "追加" }));
  await user.click(await screen.findByRole("button", { name: "区画を置く" }));
  const bulk = within(screen.getByRole("form", { name: "区画を追加" }));
  await user.type(bulk.getByLabelText(/番号/), "1-2, 5");
  await user.click(bulk.getByRole("button", { name: "追加" }));
  await user.click(screen.getByRole("button", { name: "目印(建物など)を追加" }));
  await user.click(screen.getByRole("button", { name: "配置を保存" }));
  expect(await slot(/^5番 空き$/)).toBeInTheDocument();
  expect(parkingData().spaces.map((s) => [s.label, s.x])).toEqual([["1", 0], ["2", 60], ["5", 120]]);
  expect(parkingData().landmarks).toHaveLength(1);
});

it("契約の記録がある区画は、配置の編集でも消せない", async () => {
  serve(lot({ spaces: [s1], contracts: [used] }));
  const user = userEvent.setup();
  render(<PropertyApp />);
  await user.click(await screen.findByRole("button", { name: "配置を編集" }));
  await user.click(screen.getByRole("button", { name: "1" }));
  await user.click(screen.getByRole("button", { name: "この区画を消す" }));
  expect(screen.getByRole("alert")).toHaveTextContent("消せません");
});

describe("アパート", () => {
  const home = apartment({ rooms: [room("r101"), room("r102")], contracts: [lease("l1", "r101", { name: "山田", phone: "090-0000-0000" })] });
  const tab = (name: string) => screen.findByRole("button", { name });

  it("アパートを作り、部屋をまとめて追加できる。階は部屋番号から決まる", async () => {
    serve();
    const user = userEvent.setup();
    render(<PropertyApp />);
    await user.click(await screen.findByLabelText("アパート"));
    await user.type(screen.getByLabelText(/アパートの名前/), "さくら荘");
    await user.click(screen.getByRole("button", { name: "追加" }));
    await user.click(await screen.findByRole("button", { name: "部屋を追加" }));
    const bulk = within(screen.getByRole("form", { name: "部屋を追加" }));
    await user.type(bulk.getByLabelText(/部屋番号/), "101-102, 201");
    await user.type(bulk.getByLabelText(/間取り/), "2DK");
    await user.type(bulk.getByLabelText(/面積/), "36.74");
    await user.type(bulk.getByLabelText(/賃料/), "56,000");
    await user.type(bulk.getByLabelText(/管理費/), "4000");
    await user.click(bulk.getByRole("button", { name: "追加" }));
    await user.click(screen.getByRole("button", { name: "部屋を保存" }));
    expect(await slot(/^201号室 空室$/)).toBeInTheDocument();
    expect(apartmentData().rooms.map((r) => [r.label, r.floor])).toEqual([["101", 1], ["102", 1], ["201", 2]]);
    expect(apartmentData().rooms[0]).toMatchObject({ layout: "2DK", area: 36.74, rent: 56000, commonFee: 4000 });
  });

  it("空室に入居を登録できる。賃料と管理費は部屋の標準から始まる", async () => {
    serve(home);
    const user = userEvent.setup();
    render(<PropertyApp />);
    await user.click(await slot(/^102号室 空室$/));
    await user.click(screen.getByRole("button", { name: "入居を登録" }));
    expect(screen.getByLabelText(/^賃料/)).toHaveValue("56000");
    await user.type(screen.getByLabelText(/契約者名/), "佐藤");
    await user.click(screen.getByRole("button", { name: "保存" }));
    expect(await slot(/^102号室 入居中 佐藤$/)).toBeInTheDocument();
    expect(apartmentData().contracts[1]).toMatchObject({ name: "佐藤", roomId: "r102", rent: 56000, commonFee: 4000, startDate: today });
  });

  it("駐車場の契約で入居者を選ぶと結び付き、アパートで名前を直すと駐車場も変わる", async () => {
    serve(lot({ spaces: [s1] }), home);
    const user = userEvent.setup();
    render(<PropertyApp />);
    await user.click(await slot(/^1番 空き$/));
    await user.click(screen.getByRole("button", { name: "契約を登録" }));
    await user.click(screen.getByLabelText("アパートの住人"));
    await user.selectOptions(screen.getByLabelText("入居者"), "l1");
    expect(screen.queryByRole("textbox", { name: /契約者名/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "保存" }));
    expect(await slot(/^1番 使用中 山田 101号室$/)).toBeInTheDocument();
    expect(parkingData().contracts[0]).toMatchObject({ leaseId: "l1", name: "山田", phone: "090-0000-0000", room: "101" });

    await user.click(await tab("さくら荘"));
    await user.click(await slot(/^101号室/));
    await user.click(screen.getByRole("button", { name: "契約を編集" }));
    await user.clear(screen.getByLabelText(/契約者名/));
    await user.type(screen.getByLabelText(/契約者名/), "山本");
    await user.click(screen.getByRole("button", { name: "保存" }));
    await waitFor(() => expect(parkingData().contracts[0].name).toBe("山本"));

    await user.click(await screen.findByRole("button", { name: "さくら駐車場 1番を開く" }));
    expect(await slot(/^1番 使用中 山本 101号室$/)).toHaveAttribute("aria-pressed", "true");
  });

  it("退去した人の駐車場の契約が続いていれば知らせる", async () => {
    const left = { ...home, contracts: [lease("l1", "r101", { name: "山田", endDate: addDays(today, -1) })] };
    serve(lot({ spaces: [s1], contracts: [contract("c1", "s1", { name: "山田", renter: "resident", room: "101", leaseId: "l1" })] }), left);
    const user = userEvent.setup();
    render(<PropertyApp />);
    await user.click(await slot(/^1番 使用中 山田 101号室 退去済$/));
    expect(screen.getByText(/アパートは退去済みですが/)).toBeInTheDocument();
  });

  it("駐車場と結び付いた入居の契約は消せない", async () => {
    serve(lot({ spaces: [s1], contracts: [contract("c1", "s1", { leaseId: "l1" })] }), home);
    const user = userEvent.setup();
    render(<PropertyApp />);
    await user.click(await tab("さくら荘"));
    await user.click(await slot(/^101号室/));
    await user.click(screen.getByRole("button", { name: "契約を編集" }));
    await user.click(screen.getByRole("button", { name: "まちがえて登録した契約を消す" }));
    await user.click(screen.getByRole("button", { name: "記録を消す" }));
    expect(screen.getByRole("alert")).toHaveTextContent("消せません");
    expect(apartmentData(1).contracts).toHaveLength(1);
  });
});
