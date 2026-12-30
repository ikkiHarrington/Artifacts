import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ParkingApp } from "./ParkingApp";
import { addDays, localDate } from "@/lib/date";
import { emptyLot } from "@/lib/parking";
import { contract, lot, space } from "@/lib/parking.fixture";
import type { LoadedLot, ParkingLot } from "@/types/parking";

const today = localDate(new Date());
let files: LoadedLot[];
let failNext: { status: number; error: string } | null;

function serve(...lots: ParkingLot[]) {
  files = lots.map((data) => ({ file: `${data.name}.parking.json`, revision: "r0", data }));
  failNext = null;
  let n = 0;
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (!init?.method) return reply({ lots: files, errors: [] });
    if (failNext) {
      const { status, error } = failNext;
      failNext = null;
      return reply({ error }, status);
    }
    const body = JSON.parse(String(init.body));
    if (init.method === "POST") {
      const made = { file: `${body.name}.parking.json`, revision: "r0", data: emptyLot(body.name) };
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
  const { container } = render(<ParkingApp />);
  expect(await slot(/^1番 使用中 鈴木 外部 赤 SUV$/)).toBeInTheDocument();
  expect(await slot(/^2番 空き$/)).toBeInTheDocument();
  expect(container.querySelector('[data-car="赤 SUV"]')).toBeInTheDocument();
});

it("空き区画に契約を登録できる。月額は区画の標準の賃料から始まる", async () => {
  serve(lot({ spaces: [s1] }));
  const user = userEvent.setup();
  render(<ParkingApp />);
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
  expect(files[0].data.contracts[0]).toMatchObject({ name: "佐藤", spaceId: "s1", startDate: today, fee: 7000 });
});

it("解約して日が過ぎた契約は、過去の利用者に残る", async () => {
  const yesterday = addDays(today, -1);
  serve(lot({ spaces: [s1], contracts: [contract("c1", "s1", { startDate: "2020-01-01" })] }));
  const user = userEvent.setup();
  render(<ParkingApp />);
  await user.click(await slot(/^1番/));
  await user.click(screen.getByRole("button", { name: "解約を登録" }));
  fireEvent.change(screen.getByLabelText(/解約日/), { target: { value: yesterday } });
  await user.click(screen.getByRole("button", { name: "解約日を保存" }));
  expect(await slot(/^1番 空き$/)).toBeInTheDocument();
  expect(screen.getByText("鈴木")).toBeInTheDocument();
  expect(files[0].data.contracts).toHaveLength(1);
});

it("車を続けて選んでも、どちらの変更も保存される", async () => {
  serve(lot({ spaces: [s1], contracts: [used] }));
  const user = userEvent.setup();
  render(<ParkingApp />);
  await user.click(await slot(/^1番/));
  await user.click(screen.getByRole("button", { name: "車を変える" }));
  fireEvent.click(screen.getByRole("button", { name: "トラック" }));
  await waitFor(() => expect(files[0].data.contracts[0].car.type).toBe("トラック"));
  await user.click(screen.getByRole("button", { name: "白" }));
  expect(await slot(/^1番 使用中 鈴木 外部 白 トラック$/)).toBeInTheDocument();
});

it("保存に失敗したら、入力を残したまま理由を出す", async () => {
  serve(lot({ spaces: [s1] }));
  const user = userEvent.setup();
  render(<ParkingApp />);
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
  render(<ParkingApp />);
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
  render(<ParkingApp />);
  await user.type(await screen.findByLabelText(/駐車場の名前/), "駅前");
  await user.click(screen.getByRole("button", { name: "追加" }));
  await user.click(await screen.findByRole("button", { name: "区画を置く" }));
  const bulk = within(screen.getByRole("form", { name: "区画を追加" }));
  await user.type(bulk.getByLabelText(/番号/), "1-2, 5");
  await user.click(bulk.getByRole("button", { name: "追加" }));
  await user.click(screen.getByRole("button", { name: "目印(建物など)を追加" }));
  await user.click(screen.getByRole("button", { name: "配置を保存" }));
  expect(await slot(/^5番 空き$/)).toBeInTheDocument();
  expect(files[0].data.spaces.map((s) => [s.label, s.x])).toEqual([["1", 0], ["2", 60], ["5", 120]]);
  expect(files[0].data.landmarks).toHaveLength(1);
});

it("契約の記録がある区画は、配置の編集でも消せない", async () => {
  serve(lot({ spaces: [s1], contracts: [used] }));
  const user = userEvent.setup();
  render(<ParkingApp />);
  await user.click(await screen.findByRole("button", { name: "配置を編集" }));
  await user.click(screen.getByRole("button", { name: "1" }));
  await user.click(screen.getByRole("button", { name: "この区画を消す" }));
  expect(screen.getByRole("alert")).toHaveTextContent("消せません");
});
