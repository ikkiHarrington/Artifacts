import { useCallback, useEffect, useRef, useState } from "react";
import { localDate } from "@/lib/date";
import { syncResidents } from "@/lib/link";
import type { Loaded, Property, PropertyKind, PropertyList } from "@/types/property";

const URL = "/api/properties";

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
const put = ({ file, revision, data }: Loaded) => call<Loaded>(send("PUT", { file, revision, data }));

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** 物件(駐車場・アパート)のファイルを読み込み、変更を保存する */
export function useProperties() {
  const [list, setList] = useState<(PropertyList & { today: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 保存のたびに変わる revision を、続けて行う保存から参照する
  const files = useRef<Loaded[]>([]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const show = useCallback((next: Loaded[], errors?: PropertyList["errors"]) => {
    files.current = syncResidents(next);
    setList((prev) => ({ files: files.current, errors: errors ?? prev?.errors ?? [], today: localDate(new Date()) }));
  }, []);

  const reload = useCallback(async () => {
    try {
      const r = await call<PropertyList>();
      show(r.files, r.errors);
      setError(null);
    } catch (e) {
      setError(message(e));
    }
  }, [show]);

  useEffect(() => {
    let active = true;
    call<PropertyList>().then(
      (r) => active && show(r.files, r.errors),
      (e) => active && setError(message(e)),
    );
    return () => {
      active = false;
    };
  }, [show]);

  /** 今の内容に change を適用して保存する。保存は順番に行う。成功したら true */
  const update = useCallback(
    <T extends Property>(file: string, change: (data: T) => T): Promise<boolean> => {
      const run = async () => {
        try {
          const now = files.current.find((f) => f.file === file);
          if (!now) throw new Error(`ファイルが見つかりません: ${file}`);
          const saved = await put({ ...now, data: change(now.data as T) });
          const next = files.current.map((f) => (f.file === file ? saved : f));
          show(next);
          setError(null);
          // 入居者の名前などが変わったら、結び付いた駐車場のファイルにも書いておく
          for (const f of files.current.filter((f, i) => f !== next[i])) {
            try {
              const synced = await put(f);
              show(files.current.map((v) => (v.file === f.file ? synced : v)));
            } catch (e) {
              setError(`${now.data.name}は保存しましたが、${f.data.name}の利用者名を合わせられませんでした。${message(e)}`);
            }
          }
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

  /** 新しい物件を作る。成功したらファイル名を返す */
  const create = useCallback(
    async (kind: PropertyKind, name: string): Promise<string | null> => {
      try {
        const made = await call<Loaded>(send("POST", { kind, name }));
        show([...files.current, made]);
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
