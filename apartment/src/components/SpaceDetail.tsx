import { useState } from "react";
import { addDays, formatDate } from "@/lib/date";
import { putContract, removeContract, validateContract } from "@/lib/parking";
import type { Contract, ParkingLot } from "@/types/parking";
import { CarIcon } from "./CarIcon";
import { CarPicker } from "./CarPicker";
import { ContractForm } from "./ContractForm";
import { Field, formatYen, inputClass, primaryButton, secondaryButton } from "./ui";
import { carLabel, renterLabel, spaceName, type SpaceView } from "./view";

type Mode = { kind: "view" } | { kind: "form"; contract: Contract; isNew: boolean } | { kind: "end"; date: string; error: string } | { kind: "car" };

interface Props {
  view: SpaceView;
  lot: ParkingLot;
  today: string;
  onChange: (change: (lot: ParkingLot) => ParkingLot) => Promise<boolean>;
  /** 保存していない入力があるかを知らせる */
  onDirty: (dirty: boolean) => void;
}

const period = (c: Contract) => `${formatDate(c.startDate)}〜${c.endDate && formatDate(c.endDate)}`;

export function SpaceDetail({ view, lot, today, onChange, onDirty }: Props) {
  const { space, status, current, upcoming, past } = view;
  const [mode, setMode] = useState<Mode>({ kind: "view" });

  const close = () => {
    setMode({ kind: "view" });
    onDirty(false);
  };
  const save = async (change: (l: ParkingLot) => ParkingLot) => {
    if (await onChange(change)) close();
  };
  const edit = (contract: Contract) => setMode({ kind: "form", contract, isNew: false });
  const add = () => {
    const after = current?.endDate ? addDays(current.endDate, 1) : today;
    const contract: Contract = {
      id: crypto.randomUUID(),
      spaceId: space.id,
      name: "",
      renter: "external",
      room: "",
      phone: "",
      email: "",
      startDate: after,
      termEndDate: "",
      endDate: "",
      fee: space.fee,
      car: { plate: "", type: "", color: "", model: "" },
      memo: "",
    };
    setMode({ kind: "form", contract, isNew: true });
  };

  function submitEnd(e: React.FormEvent) {
    e.preventDefault();
    if (mode.kind !== "end" || !current) return;
    const next = { ...current, endDate: mode.date };
    const errors = validateContract(next, lot);
    const error = !mode.date ? "解約日を入力してください" : (errors.endDate ?? errors.startDate ?? "");
    if (error) setMode({ ...mode, error });
    else void save((l) => putContract(l, next));
  }

  const rows: [string, React.ReactNode][] = current
    ? [
        ["区分", renterLabel(current)],
        ["電話", current.phone],
        ["メール", current.email],
        ["契約", `${formatDate(current.startDate)} から`],
        ["満了日", current.termEndDate && formatDate(current.termEndDate)],
        ["解約日", current.endDate && formatDate(current.endDate)],
        ["月額", formatYen(current.fee)],
        ["ナンバー", current.car.plate],
        ["車種名", current.car.model],
        ["メモ", current.memo],
      ]
    : [];

  return (
    <section aria-label={`${spaceName(space.label)}の詳細`} className="flex flex-col gap-4 border border-line bg-white p-5">
      <div className="flex flex-wrap items-baseline gap-x-3.5">
        <span className="text-3xl font-bold break-all">{spaceName(space.label)}</span>
        <h2 className="text-xl font-bold break-all">{view.title}</h2>
      </div>

      {mode.kind === "form" ? (
        <ContractForm
          key={mode.contract.id}
          title={mode.isNew ? "契約を登録" : "契約を編集"}
          initial={mode.contract}
          lot={lot}
          onDirty={() => onDirty(true)}
          onSave={(c) => save((l) => putContract(l, c))}
          onDelete={mode.isNew ? undefined : () => void save((l) => removeContract(l, mode.contract.id))}
          onCancel={close}
        />
      ) : (
        <>
          {space.memo && <p className="text-[15px] whitespace-pre-wrap">{space.memo}</p>}
          {view.notice === "要更新" && current && (
            <p className="bg-notice-soft px-3 py-2.5 text-sm">
              {current.termEndDate < today ? "契約満了日を過ぎています。" : "契約満了まで60日以内です。"}更新するときは、契約を編集して満了日を新しくしてください。
            </p>
          )}

          {status === "used" && current && (
            <>
              <dl className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[15px]">
                {rows
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="text-muted">{k}</dt>
                      <dd className="break-words whitespace-pre-wrap">{v}</dd>
                    </div>
                  ))}
              </dl>
              <div className="flex flex-col gap-3 border-y border-line py-3.5">
                <div className="flex items-center gap-3.5">
                  {current.car.type && current.car.color && <CarIcon type={current.car.type} color={current.car.color} width={96} />}
                  <span className="flex-1 text-[15px]">{carLabel(current) || "車は未登録"}</span>
                  <button
                    type="button"
                    className={secondaryButton}
                    aria-expanded={mode.kind === "car"}
                    onClick={() => setMode(mode.kind === "car" ? { kind: "view" } : { kind: "car" })}
                  >
                    {mode.kind === "car" ? "選び終わる" : "車を変える"}
                  </button>
                </div>
                {mode.kind === "car" && (
                  <CarPicker
                    value={current.car}
                    onChange={(look) =>
                      void onChange((l) => ({
                        ...l,
                        contracts: l.contracts.map((c) => (c.id === current.id ? { ...c, car: { ...c.car, ...look } } : c)),
                      }))
                    }
                  />
                )}
              </div>
              {mode.kind === "end" ? (
                <form noValidate onSubmit={submitEnd} className="flex flex-col gap-3" aria-label="解約を登録">
                  <Field label="解約日(この日まで使用中)" required error={mode.error}>
                    <input
                      type="date"
                      required
                      max="9999-12-31"
                      className={inputClass}
                      value={mode.date}
                      onChange={(e) => {
                        setMode({ kind: "end", date: e.target.value, error: "" });
                        onDirty(true);
                      }}
                    />
                  </Field>
                  <div className="flex gap-2">
                    <button type="submit" className={primaryButton}>
                      解約日を保存
                    </button>
                    <button type="button" className={secondaryButton} onClick={close}>
                      やめる
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={secondaryButton} onClick={() => edit(current)}>
                    契約を編集
                  </button>
                  <button type="button" className={secondaryButton} onClick={() => setMode({ kind: "end", date: current.endDate || today, error: "" })}>
                    {current.endDate ? "解約日を変える" : "解約を登録"}
                  </button>
                </div>
              )}
            </>
          )}

          {(status === "free" || status === "reserved") && (
            <p className="text-[15px]">
              <span className="text-muted">標準の賃料</span> {formatYen(space.fee)}
            </p>
          )}
          {(status === "visitor" || status === "closed") && <p className="text-[15px]">この区画は貸し出しません。種類は「配置を編集」で変えられます。</p>}

          {upcoming.length > 0 && (
            <div className="text-[15px]">
              <h3 className="font-bold">これからの契約</h3>
              <ContractList items={upcoming} onEdit={edit} />
            </div>
          )}
          {space.kind === "rent" && upcoming.length === 0 && (!current || current.endDate) && (
            <button type="button" className={primaryButton} onClick={add}>
              {current ? "次の契約を登録" : "契約を登録"}
            </button>
          )}
          <div className="text-[15px]">
            <h3 className="font-bold">過去の利用者</h3>
            {past.length ? <ContractList items={past} onEdit={edit} /> : <p className="text-muted">なし</p>}
          </div>
        </>
      )}
    </section>
  );
}

function ContractList({ items, onEdit }: { items: Contract[]; onEdit: (c: Contract) => void }) {
  return (
    <ul>
      {items.map((c) => (
        <li key={c.id} className="flex items-center justify-between gap-3 border-b border-line py-1.5">
          <span className="min-w-0 break-words">
            <b>{c.name}</b>({renterLabel(c)})
            <span className="block text-sm text-muted">
              {period(c)}
              {carLabel(c) && ` / ${carLabel(c)}`}
            </span>
          </span>
          <button type="button" className="min-h-11 shrink-0 text-sm underline" aria-label={`${c.name}さんの契約を見る・直す`} onClick={() => onEdit(c)}>
            見る・直す
          </button>
        </li>
      ))}
    </ul>
  );
}
