import { useCallback, useEffect, useRef, useState } from "react";
import { localDate } from "@/lib/date";
import type { LoadedLot, ParkingList, ParkingLot } from "@/types/parking";

const URL = "/api/parkings";

async function call<T>(init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(URL, { cache: "no-store", ...init });
  } catch {
    throw new Error("アプリのサーバーにつながりません。起動しているか確認してください。");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? "保存や読み込みに失敗しました");
  return body as T;
}

const send = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** 駐車場のファイルを読み込み、変更を保存する */
export function useParkings() {
  const [list, setList] = useState<(ParkingList & { today: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 保存のたびに変わる revision を、続けて行う保存から参照する
  const lots = useRef<LoadedLot[]>([]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const show = useCallback((next: LoadedLot[], errors?: ParkingList["errors"]) => {
    lots.current = next;
    setList((prev) => ({ lots: next, errors: errors ?? prev?.errors ?? [], today: localDate(new Date()) }));
  }, []);

  const reload = useCallback(async () => {
    try {
      const r = await call<ParkingList>();
      show(r.lots, r.errors);
      setError(null);
    } catch (e) {
      setError(message(e));
    }
  }, [show]);

  useEffect(() => {
    let active = true;
    call<ParkingList>().then(
      (r) => active && show(r.lots, r.errors),
      (e) => active && setError(message(e)),
    );
    return () => {
      active = false;
    };
  }, [show]);

  /** 今の内容に change を適用して保存する。保存は順番に行う。成功したら true */
  const update = useCallback(
    (file: string, change: (lot: ParkingLot) => ParkingLot): Promise<boolean> => {
      const run = async () => {
        try {
          const now = lots.current.find((l) => l.file === file);
          if (!now) throw new Error(`ファイルが見つかりません: ${file}`);
          const saved = await call<LoadedLot>(send("PUT", { file, revision: now.revision, data: change(now.data) }));
          show(lots.current.map((l) => (l.file === file ? saved : l)));
          setError(null);
          return true;
        } catch (e) {
          setError(message(e));
          return false;
        }
      };
      const next = queue.current.then(run);
      queue.current = next;
      return next;
    },
    [show],
  );

  /** 新しい駐車場を作る。成功したらファイル名を返す */
  const create = useCallback(
    async (name: string): Promise<string | null> => {
      try {
        const made = await call<LoadedLot>(send("POST", { name }));
        show([...lots.current, made]);
        setError(null);
        return made.file;
      } catch (e) {
        setError(message(e));
        return null;
      }
    },
    [show],
  );

  return { list, error, reload, update, create };
}
