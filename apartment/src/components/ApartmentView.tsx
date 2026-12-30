import { useState } from "react";
import { ROOM_STATUS_LABELS, roomsByFloor } from "@/lib/apartment";
import { formatDate } from "@/lib/date";
import type { LinkedParking } from "@/lib/link";
import type { Apartment } from "@/types/apartment";
import { RoomDetail } from "./RoomDetail";
import { RoomEditor } from "./RoomEditor";
import { viewRooms, type RoomView } from "./roomView";
import { PropertyHeading, ViewTabs } from "./tenancy";
import { formatYen, Notice, primaryButton, secondaryButton } from "./ui";
import { roomName } from "./view";

interface Props {
  apartment: Apartment;
  today: string;
  parkingsOf: (leaseId: string) => LinkedParking[];
  onChange: (change: (a: Apartment) => Apartment) => Promise<boolean>;
  onDirty: (dirty: boolean) => void;
  canLeave: () => boolean;
  onOpenParking: (file: string, spaceId: string) => void;
}

interface RoomsProps {
  views: RoomView[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function ApartmentView({ apartment, today, parkingsOf, onChange, onDirty, canLeave, onOpenParking }: Props) {
  const [tab, setTab] = useState<"map" | "list">("map");
  const [editing, setEditing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (editing) {
    const close = () => {
      setEditing(false);
      onDirty(false);
    };
    return (
      <RoomEditor
        apartment={apartment}
        onDirty={() => onDirty(true)}
        onSave={async (change) => {
          if (await onChange(change)) close();
        }}
        onCancel={() => canLeave() && close()}
      />
    );
  }

  const views = viewRooms(apartment, today);
  const count = (s: string) => views.filter((v) => v.status === s).length;
  const selected = views.find((v) => v.room.id === selectedId);
  const select = (id: string) => {
    if (id === selectedId || canLeave()) setSelectedId(id);
  };
  const startEditing = () => canLeave() && setEditing(true);
  const [year, month] = apartment.builtOn.split("-");
  const about = [
    apartment.address,
    year && `${year}年${Number(month)}月築`,
    apartment.structure,
    apartment.floors !== null && `${apartment.floors}階建て`,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-4">
      <PropertyHeading
        name={apartment.name}
        stats={[
          ["空室", count("free")],
          ["入居中", count("used")],
          ["入居予定", count("reserved")],
          ["要更新", views.filter((v) => v.notice === "要更新").length],
        ]}
      >
        <ViewTabs figure="部屋の図" tab={tab} onChange={setTab} />
        <button type="button" className={secondaryButton} onClick={startEditing}>
          部屋を編集
        </button>
      </PropertyHeading>
      {about.length > 0 && <p className="text-[15px] text-muted">{about.join(" / ")}</p>}

      {apartment.rooms.length === 0 ? (
        <div className="flex flex-col items-start gap-4 bg-ground p-8">
          <p>まだ部屋がありません。部屋番号を入れて、まとめて追加できます。</p>
          <button type="button" className={primaryButton} onClick={startEditing}>
            部屋を追加
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-start gap-6">
          <div className="min-w-0 flex-[999_1_560px]">
            {tab === "map" ? (
              <RoomMap views={views} selectedId={selectedId} onSelect={select} />
            ) : (
              <RoomTable views={views} selectedId={selectedId} onSelect={select} />
            )}
          </div>
          <div className="min-w-0 flex-[1_1_340px]">
            {selected ? (
              <RoomDetail
                key={selected.room.id}
                view={selected}
                apartment={apartment}
                today={today}
                parkingsOf={parkingsOf}
                onChange={onChange}
                onDirty={onDirty}
                onOpenParking={onOpenParking}
              />
            ) : (
              <p className="border border-line p-5 text-muted">部屋を選ぶと、入居者や借りている駐車場がここに出ます。</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** 建物を正面から見たように、上の階から部屋を並べる */
function RoomMap({ views, selectedId, onSelect }: RoomsProps) {
  const byId = new Map(views.map((v) => [v.room.id, v]));
  return (
    <div className="flex flex-col gap-3 bg-ground p-4">
      {roomsByFloor(views.map((v) => v.room)).map(({ floor, rooms }) => (
        <section key={floor ?? "none"} aria-label={floor === null ? "階が未設定" : `${floor}階`} className="flex gap-3">
          <h2 className="w-9 shrink-0 pt-2 text-sm font-bold text-muted">{floor === null ? "階なし" : `${floor}階`}</h2>
          <div className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-px">
            {rooms.map((room) => {
              const v = byId.get(room.id)!;
              const on = room.id === selectedId;
              const look = on
                ? "bg-picked inset-ring-4 inset-ring-accent"
                : v.status === "used"
                  ? "bg-white hover:bg-ground"
                  : "bg-accent text-white hover:bg-accent-hover";
              return (
                <button
                  key={room.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={[roomName(room.label), ROOM_STATUS_LABELS[v.status], v.current?.name, v.notice].filter(Boolean).join(" ")}
                  className={`flex min-h-32 flex-col items-start gap-1 border border-slot p-3 text-left ${look}`}
                  onClick={() => onSelect(room.id)}
                >
                  <span className="text-[19px] font-bold break-all">{room.label}</span>
                  <span className="text-[15px] font-bold break-all">{v.title}</span>
                  {v.notice && <Notice>{v.notice}</Notice>}
                  <span className="mt-auto text-xs">{[room.layout, room.area !== null && `${room.area}m²`].filter(Boolean).join(" ")}</span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

const HEADS = ["部屋", "状態", "入居者", "間取り", "面積", "賃料", "管理費", "満了日", "確認"];

function RoomTable({ views, selectedId, onSelect }: RoomsProps) {
  const rows = [...views].sort((a, b) => a.room.label.localeCompare(b.room.label, "ja", { numeric: true }));
  return (
    <div tabIndex={0} role="region" aria-label="部屋の一覧" className="max-h-[75vh] overflow-auto border border-line">
      <table className="w-full min-w-[760px] border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            {HEADS.map((h) => (
              <th key={h} scope="col" className="sticky top-0 border-b border-line bg-ground px-2.5 py-2 text-left text-[13px]">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&_td]:border-b [&_td]:border-line [&_td]:px-2.5 [&_th]:border-b [&_th]:border-line">
          {rows.map(({ room, status, current, notice }) => (
            <tr key={room.id} className={room.id === selectedId ? "bg-picked" : "bg-white"}>
              <th scope="row" className="text-left">
                <button
                  type="button"
                  className="min-h-11 w-full px-2.5 text-left font-bold text-accent underline"
                  aria-label={`${roomName(room.label)}の詳細`}
                  aria-pressed={room.id === selectedId}
                  onClick={() => onSelect(room.id)}
                >
                  {room.label}
                </button>
              </th>
              <td className={`font-bold ${status === "used" ? "" : "text-accent"}`}>{ROOM_STATUS_LABELS[status]}</td>
              <td>{current?.name}</td>
              <td>{room.layout}</td>
              <td>{room.area !== null && `${room.area}m²`}</td>
              <td>{formatYen(current ? current.rent : room.rent)}</td>
              <td>{formatYen(current ? current.commonFee : room.commonFee)}</td>
              <td>{current?.termEndDate && formatDate(current.termEndDate)}</td>
              <td>{notice && <Notice>{notice}</Notice>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
