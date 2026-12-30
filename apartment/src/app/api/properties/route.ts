import { handle, readJson } from "@/lib/server/api";
import { createProperty, listProperties, saveProperty } from "@/lib/server/storage";

const str = (v: unknown) => (typeof v === "string" ? v : "");

export async function GET(request: Request) {
  return handle(request, () => listProperties());
}

/** 新しい物件のファイルを作る */
export async function POST(request: Request) {
  return handle(request, async () => {
    const { kind, name } = await readJson(request);
    return createProperty(kind === "apartment" ? "apartment" : "parking", str(name));
  });
}

/** 物件1つをまるごと保存する(file は URL に入れず、本文で受け取る) */
export async function PUT(request: Request) {
  return handle(request, async () => {
    const { file, revision, data } = await readJson(request);
    return saveProperty(str(file), str(revision), data);
  });
}
