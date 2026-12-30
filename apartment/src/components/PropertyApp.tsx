"use client";

import { useEffect, useRef, useState } from "react";
import { useProperties } from "@/hooks/useProperties";
import { parkingsOf, residentsById } from "@/lib/link";
import type { Apartment } from "@/types/apartment";
import type { ParkingLot } from "@/types/parking";
import { PROPERTY_KIND_LABELS, type PropertyKind } from "@/types/property";
import { ApartmentView } from "./ApartmentView";
import { LotView } from "./LotView";
import { Field, inputClass, primaryButton, secondaryButton } from "./ui";

export function PropertyApp() {
  const { list, error, reload, update, create } = useProperties();
  const [open, setOpen] = useState<{ file: string; spaceId: string | null } | null>(null);
  const [kind, setKind] = useState<PropertyKind>("parking");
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

  const files = list?.files ?? [];
  const residents = residentsById(files);
  const current = files.find((f) => f.file === open?.file) ?? files[0];
  const showForm = list !== null && (adding || files.length === 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const made = await create(kind, name);
    if (!made) return;
    setOpen({ file: made, spaceId: null });
    setName("");
    setAdding(false);
  }

  const tab = (on: boolean) => `min-h-15 border-b-4 px-4 text-[15px] ${on ? "border-accent font-bold" : "border-transparent hover:bg-ground"}`;

  return (
    <>
      <header className="border-b border-line px-4 sm:px-8">
        <nav aria-label="物件" className="flex flex-wrap">
          {files.map((l) => {
            const on = !showForm && l === current;
            return (
              <button
                key={l.file}
                type="button"
                aria-current={on ? "page" : undefined}
                className={tab(on)}
                onClick={() => {
                  if (on || !canLeave()) return;
                  setOpen({ file: l.file, spaceId: null });
                  setAdding(false);
                }}
              >
                {l.data.name}
              </button>
            );
          })}
          {list && (
            <button type="button" className={tab(showForm)} onClick={() => !showForm && canLeave() && setAdding(true)}>
              + 物件を追加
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
            <h1 className="text-2xl font-bold">物件を追加</h1>
            <fieldset className="flex gap-x-5 text-[15px]">
              <legend className="text-sm text-muted">種類</legend>
              {(["parking", "apartment"] as const).map((k) => (
                <label key={k} className="flex min-h-11 items-center gap-2">
                  <input type="radio" name="kind" className="size-4 accent-accent" checked={kind === k} onChange={() => setKind(k)} />
                  {PROPERTY_KIND_LABELS[k]}
                </label>
              ))}
            </fieldset>
            <Field label={`${PROPERTY_KIND_LABELS[kind]}の名前`} required>
              <input required className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <div className="flex gap-2">
              <button type="submit" className={primaryButton} disabled={!name.trim()}>
                追加
              </button>
              {files.length > 0 && (
                <button type="button" className={secondaryButton} onClick={() => setAdding(false)}>
                  やめる
                </button>
              )}
            </div>
          </form>
        ) : (
          list &&
          current &&
          (current.data.format === "parking" ? (
            <LotView
              key={`${current.file} ${open?.spaceId ?? ""}`}
              lot={current.data}
              residents={residents}
              today={list.today}
              initialId={open?.spaceId ?? null}
              onChange={(change) => update<ParkingLot>(current.file, change)}
              onDirty={setDirty}
              canLeave={canLeave}
            />
          ) : (
            <ApartmentView
              key={current.file}
              apartment={current.data}
              today={list.today}
              parkingsOf={(leaseId) => parkingsOf(leaseId, files)}
              onChange={(change) => update<Apartment>(current.file, change)}
              onDirty={setDirty}
              canLeave={canLeave}
              onOpenParking={(file, spaceId) => canLeave() && setOpen({ file, spaceId })}
            />
          ))
        )}
      </main>
    </>
  );
}
