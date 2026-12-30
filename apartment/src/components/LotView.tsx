import { useState } from "react";
import type { ParkingLot } from "@/types/parking";
import { LayoutEditor } from "./LayoutEditor";
import { LotMap } from "./LotMap";
import { LotTable } from "./LotTable";
import { SpaceDetail } from "./SpaceDetail";
import { primaryButton, secondaryButton } from "./ui";
import { viewSpaces } from "./view";

interface Props {
  lot: ParkingLot;
  today: string;
  onChange: (change: (lot: ParkingLot) => ParkingLot) => Promise<boolean>;
  onDirty: (dirty: boolean) => void;
  /** 保存していない入力があれば、捨ててよいか確かめる */
  canLeave: () => boolean;
}

export function LotView({ lot, today, onChange, onDirty, canLeave }: Props) {
  const [tab, setTab] = useState<"map" | "list">("map");
  const [editing, setEditing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (editing) {
    const close = () => {
      setEditing(false);
      onDirty(false);
    };
    return (
      <LayoutEditor
        lot={lot}
        today={today}
        onDirty={() => onDirty(true)}
        onSave={async (change) => {
          if (await onChange(change)) close();
        }}
        onCancel={() => canLeave() && close()}
      />
    );
  }

  const views = viewSpaces(lot, today);
  const count = (...s: string[]) => views.filter((v) => s.includes(v.status)).length;
  const stats: [string, number][] = [
    ["空き", count("free")],
    ["使用中", count("used")],
    ["予約あり", count("reserved")],
    ["貸出なし", count("visitor", "closed")],
    ["要更新", views.filter((v) => v.notice === "要更新").length],
  ];
  const selected = views.find((v) => v.space.id === selectedId);
  const select = (id: string) => {
    if (id === selectedId || canLeave()) setSelectedId(id);
  };
  const startEditing = () => canLeave() && setEditing(true);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-center gap-x-10 gap-y-2">
          <h1 className="text-[34px] leading-tight font-bold break-all">{lot.name}</h1>
          <dl className="flex flex-wrap gap-x-7">
            {stats.map(([label, n], i) => (
              <div key={label}>
                <dt className="text-[13px] text-muted">{label}</dt>
                <dd className={`text-[32px] leading-tight font-bold ${i === 0 ? "text-accent" : ""}`}>{n}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex flex-wrap gap-4">
          <div role="group" aria-label="見せ方" className="flex gap-1.5">
            <button type="button" aria-pressed={tab === "map"} className={tab === "map" ? primaryButton : secondaryButton} onClick={() => setTab("map")}>
              配置図
            </button>
            <button type="button" aria-pressed={tab === "list"} className={tab === "list" ? primaryButton : secondaryButton} onClick={() => setTab("list")}>
              一覧表
            </button>
          </div>
          <button type="button" className={secondaryButton} onClick={startEditing}>
            配置を編集
          </button>
        </div>
      </div>

      {lot.spaces.length === 0 && lot.landmarks.length === 0 ? (
        <div className="flex flex-col items-start gap-4 bg-ground p-8">
          <p>まだ区画がありません。図面に合わせて区画を置いてください。</p>
          <button type="button" className={primaryButton} onClick={startEditing}>
            区画を置く
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-start gap-6">
          <div className="min-w-0 flex-[999_1_560px]">
            {tab === "map" ? (
              <LotMap views={views} landmarks={lot.landmarks} selectedId={selectedId} onSelect={select} />
            ) : (
              <LotTable views={views} selectedId={selectedId} onSelect={select} />
            )}
          </div>
          <div className="min-w-0 flex-[1_1_340px]">
            {selected ? (
              <SpaceDetail key={selected.space.id} view={selected} lot={lot} today={today} onChange={onChange} onDirty={onDirty} />
            ) : (
              <p className="border border-line p-5 text-muted">区画を選ぶと、使っている人や車がここに出ます。</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
