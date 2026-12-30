import { useState } from "react";
import { checkRooms, floorOf, roomsByFloor } from "@/lib/apartment";
import { parseLabels } from "@/lib/layout";
import type { Apartment, Room } from "@/types/apartment";
import { dangerButton, Field, inputClass, parseFee, primaryButton, RequiredNote, secondaryButton, textareaClass } from "./ui";

interface Props {
  apartment: Apartment;
  onDirty: () => void;
  onSave: (change: (a: Apartment) => Apartment) => Promise<unknown>;
  onCancel: () => void;
}

/** 入力欄の文字のまま持つ部屋の情報。数でない入力は保存のときに知らせる */
type RoomText = Record<"floor" | "layout" | "area" | "rent" | "commonFee", string>;
const toText = (r: Room): RoomText => ({
  floor: r.floor?.toString() ?? "",
  layout: r.layout,
  area: r.area?.toString() ?? "",
  rent: r.rent?.toString() ?? "",
  commonFee: r.commonFee?.toString() ?? "",
});

/** 文字を部屋の値にする。読めない項目があれば、その名前を返す */
function fromText(t: RoomText): Omit<Room, "id" | "label" | "memo"> | string {
  const half = (v: string) => v.normalize("NFKC").trim();
  const floor = half(t.floor);
  const area = half(t.area).replace(/(m2|㎡)$/i, "");
  const [rent, commonFee] = [parseFee(t.rent), parseFee(t.commonFee)];
  if (floor && !/^-?\d{1,2}$/.test(floor)) return "階";
  if (floor && (Number(floor) < -9 || Number(floor) > 99)) return "階";
  if (area && !(/^\d{1,4}(\.\d{1,2})?$/.test(area) && Number(area) > 0)) return "面積";
  if (Number.isNaN(rent)) return "賃料";
  if (Number.isNaN(commonFee)) return "管理費";
  return { floor: floor ? Number(floor) : null, layout: t.layout.trim(), area: area ? Number(area) : null, rent, commonFee };
}

export function RoomEditor({ apartment, onDirty, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState(apartment);
  const [texts, setTexts] = useState<Record<string, RoomText>>(() => Object.fromEntries(apartment.rooms.map((r) => [r.id, toText(r)])));
  const [floors, setFloors] = useState(apartment.floors?.toString() ?? "");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const room = draft.rooms.find((r) => r.id === selectedId);

  const edit = (patch: Partial<Apartment>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setError("");
    onDirty();
  };
  const patchRoom = (id: string, patch: Partial<Room>) => edit({ rooms: draft.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  function add(labels: string[], text: RoomText, base: Omit<Room, "id" | "label" | "memo">) {
    const added = labels.map((label): Room => ({ ...base, id: crypto.randomUUID(), label, floor: base.floor ?? floorOf(label), memo: "" }));
    setTexts((t) => ({ ...t, ...Object.fromEntries(added.map((r) => [r.id, { ...text, floor: r.floor?.toString() ?? "" }])) }));
    edit({ rooms: [...draft.rooms, ...added] });
  }

  function remove(r: Room) {
    if (apartment.contracts.some((c) => c.roomId === r.id)) return setError(`部屋「${r.label}」には契約の記録があるため、消せません`);
    edit({ rooms: draft.rooms.filter((v) => v.id !== r.id) });
    setSelectedId(null);
  }

  async function save() {
    const rooms: Room[] = [];
    for (const r of draft.rooms) {
      const v = fromText(texts[r.id]);
      if (typeof v === "string") {
        setSelectedId(r.id);
        return setError(`部屋「${r.label}」の${v}が正しくありません`);
      }
      rooms.push({ ...r, ...v, label: r.label.trim() });
    }
    const floorText = floors.normalize("NFKC").trim();
    if (floorText && !/^[1-9]\d?$/.test(floorText)) return setError("建物の階数は、1〜99の数字で入力してください");
    const next = { ...draft, name: draft.name.trim(), floors: floorText ? Number(floorText) : null, rooms };
    const problem = checkRooms(apartment, next);
    if (problem) return setError(problem);
    setSaving(true);
    // 契約は編集していないので、保存する時点の最新のものを残す
    await onSave((now) => ({ ...next, contracts: now.contracts }));
    setSaving(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold">部屋を編集</h2>
        <button type="button" className={primaryButton} disabled={saving} onClick={save}>
          部屋を保存
        </button>
        <button type="button" className={secondaryButton} onClick={onCancel}>
          やめる
        </button>
        <RequiredNote />
      </div>
      {error && (
        <p role="alert" className="bg-notice-soft px-3 py-2.5 font-bold text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[2_1_480px] flex-col gap-5">
          <div className="flex flex-col gap-3 bg-ground p-4">
            {draft.rooms.length === 0 && <p>「部屋をまとめて追加」に部屋番号を入れてください。</p>}
            {roomsByFloor(draft.rooms).map(({ floor, rooms }) => (
              <div key={floor ?? "none"} className="flex flex-wrap items-center gap-2">
                <span className="w-12 text-sm font-bold text-muted">{floor === null ? "階なし" : `${floor}階`}</span>
                {rooms.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    aria-pressed={r.id === selectedId}
                    className={`min-h-11 min-w-16 border bg-white px-3 font-bold ${r.id === selectedId ? "border-accent ring-2 ring-accent" : "border-slot"}`}
                    onClick={() => setSelectedId(r.id)}
                  >
                    {r.label || "(番号なし)"}
                  </button>
                ))}
              </div>
            ))}
          </div>
          {room && (
            <section aria-label="選んだ部屋" className="flex flex-col gap-3 border border-line p-4">
              <h3 className="font-bold">選んだ部屋</h3>
              <Field label="部屋番号" required>
                <input required className={inputClass} value={room.label} onChange={(e) => patchRoom(room.id, { label: e.target.value })} />
              </Field>
              <RoomFields
                value={texts[room.id]}
                onChange={(t) => {
                  setTexts((v) => ({ ...v, [room.id]: t }));
                  const parsed = fromText(t);
                  patchRoom(room.id, typeof parsed === "string" ? {} : parsed);
                }}
              />
              <Field label="メモ">
                <textarea rows={1} className={textareaClass} value={room.memo} onChange={(e) => patchRoom(room.id, { memo: e.target.value })} />
              </Field>
              <button type="button" className={dangerButton} onClick={() => remove(room)}>
                この部屋を消す
              </button>
            </section>
          )}
        </div>
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-5">
          <BulkAdd onAdd={add} />
          <section aria-label="建物の情報" className="flex flex-col gap-3 border-t border-line pt-4">
            <h3 className="font-bold">建物の情報</h3>
            <Field label="名前" required>
              <input required className={inputClass} value={draft.name} onChange={(e) => edit({ name: e.target.value })} />
            </Field>
            <Field label="住所">
              <textarea rows={1} className={textareaClass} value={draft.address} onChange={(e) => edit({ address: e.target.value })} />
            </Field>
            <Field label="築年月">
              <input type="month" max="9999-12" className={inputClass} value={draft.builtOn} onChange={(e) => edit({ builtOn: e.target.value })} />
            </Field>
            <Field label="構造(例: 木造、ALC造)">
              <input className={inputClass} value={draft.structure} onChange={(e) => edit({ structure: e.target.value })} />
            </Field>
            <Field label="建物の階数">
              <input
                inputMode="numeric"
                className={inputClass}
                value={floors}
                onChange={(e) => {
                  setFloors(e.target.value);
                  edit({});
                }}
              />
            </Field>
            <Field label="メモ">
              <textarea rows={2} className={textareaClass} value={draft.memo} onChange={(e) => edit({ memo: e.target.value })} />
            </Field>
          </section>
        </div>
      </div>
    </div>
  );
}

function RoomFields({ value, onChange }: { value: RoomText; onChange: (t: RoomText) => void }) {
  const field = (key: keyof RoomText, label: string) => (
    <Field label={label}>
      <input className={inputClass} value={value[key]} onChange={(e) => onChange({ ...value, [key]: e.target.value })} />
    </Field>
  );
  return (
    <div className="grid grid-cols-2 gap-3">
      {field("layout", "間取り(例: 2DK)")}
      {field("area", "面積(m²)")}
      {field("rent", "賃料(円)")}
      {field("commonFee", "管理費(円)")}
      {field("floor", "階")}
    </div>
  );
}

const EMPTY: RoomText = { floor: "", layout: "", area: "", rent: "", commonFee: "" };

function BulkAdd({ onAdd }: { onAdd: (labels: string[], text: RoomText, base: Omit<Room, "id" | "label" | "memo">) => void }) {
  const [labels, setLabels] = useState("");
  const [text, setText] = useState(EMPTY);
  const [error, setError] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const names = parseLabels(labels);
      const base = fromText(text);
      if (!names.length) return setError("部屋番号を入力してください");
      if (typeof base === "string") return setError(`${base}が正しくありません`);
      onAdd(names, text, base);
      setLabels("");
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <form aria-label="部屋を追加" noValidate onSubmit={submit} className="flex flex-col gap-3 border border-line p-4">
      <h3 className="font-bold">部屋をまとめて追加</h3>
      <Field label="部屋番号(例: 101-104, 201-204)" required error={error}>
        <textarea required rows={1} className={textareaClass} value={labels} onChange={(e) => setLabels(e.target.value)} />
      </Field>
      <RoomFields value={text} onChange={setText} />
      <p className="text-sm text-muted">階が空なら、部屋番号から決めます(101 → 1階)。</p>
      <button type="submit" className={secondaryButton}>
        追加
      </button>
    </form>
  );
}
