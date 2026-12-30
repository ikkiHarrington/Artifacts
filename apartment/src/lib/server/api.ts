import { StorageError } from "./storage";

const STATUS = { invalid: 400, "not-found": 404, conflict: 409 } as const;

/**
 * 自分の PC で開いたこのアプリの画面からの呼び出しだけを通す。
 * ほかの Web サイトが、ブラウザ経由でデータを読んだり書き換えたりするのを防ぐ。
 */
export function isLocalRequest(request: Request): boolean {
  const host = request.headers.get("host") ?? "";
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) return false;
  const origin = request.headers.get("origin");
  if (origin !== null) return origin === `http://${host}`;
  // origin が付かないのは同じ画面からの GET か、ブラウザ以外からの呼び出し
  return request.method === "GET" && request.headers.get("sec-fetch-site") !== "cross-site";
}

/** 呼び出し元の確認と、エラーの返し方をそろえる */
export async function handle(request: Request, run: () => Promise<unknown>): Promise<Response> {
  if (!isLocalRequest(request)) return Response.json({ error: "この画面からは使えません", code: "forbidden" }, { status: 403 });
  try {
    return Response.json(await run());
  } catch (e) {
    if (e instanceof StorageError) return Response.json({ error: e.message, code: e.code }, { status: STATUS[e.code] });
    return Response.json({ error: e instanceof Error ? e.message : String(e), code: "failed" }, { status: 500 });
  }
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await request.json();
    if (typeof body === "object" && body !== null) return body as Record<string, unknown>;
  } catch {
    // 下でまとめてエラーにする
  }
  throw new StorageError("invalid", "送られた内容を読めません");
}
