import { useRef, useState } from "react";
import { boxesOverlap, checkLayout, extent, GRID, MIN_SIZE, parseLabels, rowOfSpaces, snap } from "@/lib/layout";
import { SPACE_KIND_LABELS, SPACE_KINDS } from "@/types/parking";
import type { Box, Landmark, ParkingLot, Space, SpaceKind } from "@/types/parking";
import { dangerButton, Field, inputClass, parseFee, primaryButton, RequiredNote, secondaryButton, textareaClass } from "./ui";

interface Props {
  lot: ParkingLot;
  today: string;
  onDirty: () => void;
  onSave: (change: (lot: ParkingLot) => ParkingLot) => Promise<unknown>;
  onCancel: () => void;
}

type Drag = { id: string; mode: "move" | "resize"; startX: number; startY: number; box: Box };

const newId = () => crypto.randomUUID();
const SIZES = { right: { w: 60, h: 200 }, down: { w: 220, h: 60 } };

export function LayoutEditor({ lot, today, onDirty, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState(lot);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const drag = useRef<Drag | null>(null);

  const boxes = [...draft.spaces, ...draft.landmarks];
  const size = extent(boxes);
  const space = draft.spaces.find((s) => s.id === selectedId);
  const landmark = draft.landmarks.find((l) => l.id === selectedId);
  const selected = space ?? landmark;
  const hasOverlap = boxes.some((a, i) => boxes.slice(i + 1).some((b) => boxesOverlap(a, b)));

  function edit(patch: Partial<ParkingLot>) {
    setDraft((d) => ({ ...d, ...patch }));
    setError("");
    onDirty();
  }
  function patchItem(id: string, patch: Partial<Space> & Partial<Landmark>) {
    setDraft((d) => ({
      ...d,
      spaces: d.spaces.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      landmarks: d.landmarks.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
    setError("");
    onDirty();
  }
  /** 今あるものの下の、空いている場所 */
  const nextY = boxes.length ? snap(size.h) + 20 : 0;

  function start(e: React.PointerEvent, item: Box & { id: string }, mode: Drag["mode"]) {
    if (e.button !== 0) return;
    e.stopPropagation();
    setSelectedId(item.id);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { id: item.id, mode, startX: e.clientX, startY: e.clientY, box: { x: item.x, y: item.y, w: item.w, h: item.h } };
  }
  function move(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const [dx, dy] = [e.clientX - d.startX, e.clientY - d.startY];
    if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
    patchItem(
      d.id,
      d.mode === "move" ? { x: snap(d.box.x + dx), y: snap(d.box.y + dy) } : { w: snap(d.box.w + dx, MIN_SIZE), h: snap(d.box.h + dy, MIN_SIZE) },
    );
  }
  const end = () => {
    drag.current = null;
  };
  function onKey(e: React.KeyboardEvent, item: Box & { id: string }) {
    const step = { ArrowLeft: [-GRID, 0], ArrowRight: [GRID, 0], ArrowUp: [0, -GRID], ArrowDown: [0, GRID] }[e.key];
    if (!step) return;
    e.preventDefault();
    patchItem(
      item.id,
      e.shiftKey
        ? { w: Math.max(MIN_SIZE, item.w + step[0]), h: Math.max(MIN_SIZE, item.h + step[1]) }
        : { x: Math.max(0, item.x + step[0]), y: Math.max(0, item.y + step[1]) },
    );
  }

  async function save() {
    const next: ParkingLot = {
      ...draft,
      name: draft.name.trim(),
      spaces: draft.spaces.map((s) => ({ ...s, label: s.label.trim() })),
      landmarks: draft.landmarks.map((l) => ({ ...l, name: l.name.trim() })),
    };
    const problem = checkLayout(lot, next, today);
    if (problem) return setError(problem);
    setSaving(true);
    // 契約は編集していないので、保存する時点の最新のものを残す
    await onSave((now) => ({ ...next, contracts: now.contracts }));
    setSaving(false);
  }

  function remove() {
    if (!selected) return;
    if (space && lot.contracts.some((c) => c.spaceId === space.id)) {
      return setError(`区画「${space.label}」には契約の記録があるため、消せません。使わないなら、種類を「使用停止」にしてください。`);
    }
    edit({ spaces: draft.spaces.filter((s) => s.id !== selected.id), landmarks: draft.landmarks.filter((l) => l.id !== selected.id) });
    setSelectedId(null);
  }

  const item = (b: Box & { id: string }, name: string, className: string) => (
    <div key={b.id} className="absolute" style={{ left: b.x, top: b.y, width: b.w, height: b.h }}>
      <button
        type="button"
        aria-pressed={b.id === selectedId}
        className={`size-full cursor-move touch-none overflow-hidden border border-line-strong font-bold break-all select-none ${className} ${b.id === selectedId ? "inset-ring-4 inset-ring-accent" : ""}`}
        onPointerDown={(e) => start(e, b, "move")}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onKeyDown={(e) => onKey(e, b)}
        onClick={() => setSelectedId(b.id)}
      >
        {name}
      </button>
      {b.id === selectedId && (
        <span
          aria-hidden="true"
          title="ドラッグして大きさを変える"
          className="absolute -right-1 -bottom-1 size-5 cursor-nwse-resize touch-none border-2 border-white bg-accent"
          onPointerDown={(e) => start(e, b, "resize")}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
        />
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold">配置を編集</h2>
        <button type="button" className={primaryButton} disabled={saving} onClick={save}>
          配置を保存
        </button>
        <button type="button" className={secondaryButton} onClick={onCancel}>
          やめる
        </button>
        <p className="text-sm text-muted">ドラッグで移動、右下の角で大きさを変更。矢印キーでも動かせます(Shift+矢印で大きさ)。</p>
        <RequiredNote />
      </div>
      {error && (
        <p role="alert" className="bg-notice-soft px-3 py-2.5 font-bold text-danger">
          {error}
        </p>
      )}
      {hasOverlap && <p className="text-sm text-danger">重なっている区画や目印があります。</p>}
      <div className="flex flex-wrap items-start gap-6">
        <div className="max-h-[80vh] min-w-0 flex-[999_1_560px] overflow-auto bg-ground p-4">
          <div
            className="relative bg-[radial-gradient(#c3c6cd_1px,transparent_1px)] bg-size-[20px_20px]"
            style={{ width: Math.max(860, size.w + 200), height: Math.max(560, size.h + 200) }}
          >
            {draft.landmarks.map((l) => item(l, l.name || "(名前なし)", "bg-block font-normal"))}
            {draft.spaces.map((s) => item(s, s.label || "(番号なし)", s.kind === "rent" ? "bg-white" : "hatched"))}
          </div>
        </div>
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-5">
          {selected && (
            <section aria-label="選んだもの" className="flex flex-col gap-3 border border-line p-4">
              <h3 className="font-bold">{space ? "選んだ区画" : "選んだ目印"}</h3>
              {space ? (
                <SpaceFields key={space.id} space={space} onPatch={(p) => patchItem(space.id, p)} />
              ) : (
                <Field label="名前" required>
                  <input required className={inputClass} value={landmark!.name} onChange={(e) => patchItem(selected.id, { name: e.target.value })} />
                </Field>
              )}
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["x", "左から", 0],
                    ["y", "上から", 0],
                    ["w", "幅", MIN_SIZE],
                    ["h", "高さ", MIN_SIZE],
                  ] as const
                ).map(([key, label, min]) => (
                  <Field key={key} label={label}>
                    <input
                      type="number"
                      step={GRID}
                      min={min}
                      className={`${inputClass} px-1.5`}
                      value={selected[key]}
                      onChange={(e) => {
                        const n = e.target.valueAsNumber;
                        if (n >= min && n <= 10000) patchItem(selected.id, { [key]: n });
                      }}
                    />
                  </Field>
                ))}
              </div>
              <button type="button" className={dangerButton} onClick={remove}>
                {space ? "この区画を消す" : "この目印を消す"}
              </button>
            </section>
          )}
          <BulkAdd
            onAdd={(labels, direction, fee) => {
              const added = rowOfSpaces(labels, { direction, x: 0, y: nextY, ...SIZES[direction], fee }, newId);
              edit({ spaces: [...draft.spaces, ...added] });
              setSelectedId(added[0]?.id ?? null);
            }}
          />
          <button
            type="button"
            className={secondaryButton}
            onClick={() => {
              const l: Landmark = { id: newId(), name: "建物", x: 0, y: nextY, w: 300, h: 120 };
              edit({ landmarks: [...draft.landmarks, l] });
              setSelectedId(l.id);
            }}
          >
            目印(建物など)を追加
          </button>
          <section aria-label="駐車場の情報" className="flex flex-col gap-3 border-t border-line pt-4">
            <h3 className="font-bold">駐車場の情報</h3>
            <Field label="名前" required>
              <input required className={inputClass} value={draft.name} onChange={(e) => edit({ name: e.target.value })} />
            </Field>
            <Field label="住所">
              <textarea rows={1} className={textareaClass} value={draft.address} onChange={(e) => edit({ address: e.target.value })} />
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

function SpaceFields({ space, onPatch }: { space: Space; onPatch: (p: Partial<Space>) => void }) {
  const [fee, setFee] = useState(space.fee === null ? "" : String(space.fee));
  const parsed = parseFee(fee);
  return (
    <>
      <Field label="番号または名前" required>
        <input required className={inputClass} value={space.label} onChange={(e) => onPatch({ label: e.target.value })} />
      </Field>
      <Field label="種類">
        <select className={inputClass} value={space.kind} onChange={(e) => onPatch({ kind: e.target.value as SpaceKind })}>
          {SPACE_KINDS.map((k) => (
            <option key={k} value={k}>
              {SPACE_KIND_LABELS[k]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="標準の賃料(円)" error={Number.isNaN(parsed) ? "数字で入力してください(このままでは反映されません)" : undefined}>
        <input
          inputMode="numeric"
          className={inputClass}
          value={fee}
          onChange={(e) => {
            setFee(e.target.value);
            const n = parseFee(e.target.value);
            if (!Number.isNaN(n)) onPatch({ fee: n });
          }}
        />
      </Field>
      <Field label="メモ">
        <textarea rows={1} className={textareaClass} value={space.memo} onChange={(e) => onPatch({ memo: e.target.value })} />
      </Field>
    </>
  );
}

function BulkAdd({ onAdd }: { onAdd: (labels: string[], direction: "right" | "down", fee: number | null) => void }) {
  const [text, setText] = useState("");
  const [direction, setDirection] = useState<"right" | "down">("right");
  const [fee, setFee] = useState("");
  const [error, setError] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = parseFee(fee);
    if (Number.isNaN(n)) return setError("賃料は数字で入力してください");
    try {
      const labels = parseLabels(text);
      if (!labels.length) return setError("番号を入力してください");
      onAdd(labels, direction, n);
      setText("");
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <form aria-label="区画を追加" noValidate onSubmit={submit} className="flex flex-col gap-3 border border-line p-4">
      <h3 className="font-bold">区画をまとめて追加</h3>
      <Field label="番号(例: 1-5, 7, 10-8)" required error={error}>
        <textarea required rows={1} className={textareaClass} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <Field label="並べる向き">
        <select className={inputClass} value={direction} onChange={(e) => setDirection(e.target.value as "right" | "down")}>
          <option value="right">横に並べる(縦長の区画)</option>
          <option value="down">縦に並べる(横長の区画)</option>
        </select>
      </Field>
      <Field label="標準の賃料(円・空でもよい)">
        <input inputMode="numeric" className={inputClass} value={fee} onChange={(e) => setFee(e.target.value)} />
      </Field>
      <button type="submit" className={secondaryButton}>
        追加
      </button>
    </form>
  );
}
