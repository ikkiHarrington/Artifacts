"use client";

import { useEffect, useRef, useState } from "react";
import { useParkings } from "@/hooks/useParkings";
import { LotView } from "./LotView";
import { Field, inputClass, primaryButton, secondaryButton } from "./ui";

export function ParkingApp() {
  const { list, error, reload, update, create } = useParkings();
  const [file, setFile] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const dirty = useRef(false);

  // 入力中に画面を閉じようとしたら、ブラウザに確かめてもらう
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const setDirty = (v: boolean) => {
    dirty.current = v;
  };
  const canLeave = () => {
    if (dirty.current && !window.confirm("保存していない入力があります。捨ててもよいですか?")) return false;
    dirty.current = false;
    return true;
  };

  const lots = list?.lots ?? [];
  const current = lots.find((l) => l.file === file) ?? lots[0];
  const showForm = list !== null && (adding || lots.length === 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const made = await create(name);
    if (!made) return;
    setFile(made);
    setName("");
    setAdding(false);
  }

  const tab = (on: boolean) => `min-h-15 border-b-4 px-4 text-[15px] ${on ? "border-accent font-bold" : "border-transparent hover:bg-ground"}`;

  return (
    <>
      <header className="border-b border-line px-4 sm:px-8">
        <nav aria-label="駐車場" className="flex flex-wrap">
          {lots.map((l) => {
            const on = !showForm && l === current;
            return (
              <button
                key={l.file}
                type="button"
                aria-current={on ? "page" : undefined}
                className={tab(on)}
                onClick={() => {
                  if (on || !canLeave()) return;
                  setFile(l.file);
                  setAdding(false);
                }}
              >
                {l.data.name}
              </button>
            );
          })}
          {list && (
            <button type="button" className={tab(showForm)} onClick={() => !showForm && canLeave() && setAdding(true)}>
              + 駐車場を追加
            </button>
          )}
        </nav>
      </header>
      <main className="flex flex-col gap-4 px-4 pt-6 pb-8 sm:px-8">
        {error && (
          <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-notice-soft px-4 py-3">
            <p className="flex-1 font-bold text-danger">{error}</p>
            <button type="button" className={secondaryButton} onClick={() => void reload()}>
              読み直す
            </button>
          </div>
        )}
        {list && list.errors.length > 0 && (
          <div role="alert" className="bg-notice-soft px-4 py-3 text-sm">
            <p className="font-bold">読み込めないファイルがあります(ファイルは変更していません)。</p>
            <ul className="list-disc pl-5">
              {list.errors.map((e) => (
                <li key={e.file}>
                  {e.file}: {e.message}
                </li>
              ))}
            </ul>
          </div>
        )}
        {!list && !error && <p className="text-muted">読み込んでいます…</p>}
        {showForm ? (
          <form onSubmit={submit} className="flex max-w-md flex-col gap-4">
            <h1 className="text-2xl font-bold">駐車場を追加</h1>
            <Field label="駐車場の名前" required>
              <input required className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <div className="flex gap-2">
              <button type="submit" className={primaryButton} disabled={!name.trim()}>
                追加
              </button>
              {lots.length > 0 && (
                <button type="button" className={secondaryButton} onClick={() => setAdding(false)}>
                  やめる
                </button>
              )}
            </div>
          </form>
        ) : (
          list &&
          current && (
            <LotView
              key={current.file}
              lot={current.data}
              today={list.today}
              onChange={(change) => update(current.file, change)}
              onDirty={setDirty}
              canLeave={canLeave}
            />
          )
        )}
      </main>
    </>
  );
}
