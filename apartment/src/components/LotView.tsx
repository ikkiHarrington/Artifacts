import { useState } from "react";
import type { Resident } from "@/lib/link";
import type { ParkingLot } from "@/types/parking";
import { LayoutEditor } from "./LayoutEditor";
import { LotMap } from "./LotMap";
import { LotTable } from "./LotTable";
import { SpaceDetail } from "./SpaceDetail";
import { PropertyHeading, ViewTabs } from "./tenancy";
import { primaryButton, secondaryButton } from "./ui";
import { viewSpaces } from "./view";

interface Props {
  lot: ParkingLot;
  residents: Map<string, Resident>;
  today: string;
  /** 最初に選んでおく区画 */
  initialId: string | null;
  onChange: (change: (lot: ParkingLot) => ParkingLot) => Promise<boolean>;
  onDirty: (dirty: boolean) => void;
  /** 保存していない入力があれば、捨ててよいか確かめる */
  canLeave: () => boolean;
}

export function LotView({ lot, residents, today, initialId, onChange, onDirty, canLeave }: Props) {
  const [tab, setTab] = useState<"map" | "list">("map");
  const [editing, setEditing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(initialId);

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

  const views = viewSpaces(lot, residents, today);
  const count = (...s: string[]) => views.filter((v) => s.includes(v.status)).length;
  const stats: [string, number][] = [
    ["空き", count("free")],
    ["使用中", count("used")],
    ["予約あり", count("reserved")],
    ["貸出なし", count("visitor", "closed")],
    ["要確認", views.filter((v) => v.notice === "要更新" || v.notice === "退去済").length],
  ];
  const selected = views.find((v) => v.space.id === selectedId);
  const select = (id: string) => {
    if (id === selectedId || canLeave()) setSelectedId(id);
  };
  const startEditing = () => canLeave() && setEditing(true);

  return (
    <div className="flex flex-col gap-4">
      <PropertyHeading name={lot.name} stats={stats}>
        <ViewTabs figure="配置図" tab={tab} onChange={setTab} />
        <button type="button" className={secondaryButton} onClick={startEditing}>
          配置を編集
        </button>
      </PropertyHeading>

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
              <SpaceDetail key={selected.space.id} view={selected} lot={lot} residents={residents} today={today} onChange={onChange} onDirty={onDirty} />
            ) : (
              <p className="border border-line p-5 text-muted">区画を選ぶと、使っている人や車がここに出ます。</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
