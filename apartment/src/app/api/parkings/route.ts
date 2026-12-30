import { handle, readJson } from "@/lib/server/api";
import { createParking, listParkings, saveParking } from "@/lib/server/storage";

const str = (v: unknown) => (typeof v === "string" ? v : "");

export async function GET(request: Request) {
  return handle(request, () => listParkings());
}

/** 新しい駐車場のファイルを作る */
export async function POST(request: Request) {
  return handle(request, async () => createParking(str((await readJson(request)).name)));
}

/** 駐車場1つをまるごと保存する(file は URL に入れず、本文で受け取る) */
export async function PUT(request: Request) {
  return handle(request, async () => {
    const { file, revision, data } = await readJson(request);
    return saveParking(str(file), str(revision), data);
  });
}
