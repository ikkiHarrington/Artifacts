import { useState } from "react";
import { addDays, formatDate } from "@/lib/date";
import type { Resident } from "@/lib/link";
import { validateContract } from "@/lib/parking";
import { putContract, removeContract } from "@/lib/tenancy";
import type { Contract, ParkingLot } from "@/types/parking";
import { CarIcon } from "./CarIcon";
import { CarPicker } from "./CarPicker";
import { ContractForm } from "./ContractForm";
import { DetailRows, EndForm, Remark, RenewalRemark, TenancyList } from "./tenancy";
import { formatYen, primaryButton, secondaryButton } from "./ui";
import { carLabel, renterLabel, spaceName, type SpaceView } from "./view";

type Mode = { kind: "view" } | { kind: "form"; contract: Contract; isNew: boolean } | { kind: "end" } | { kind: "car" };

interface Props {
  view: SpaceView;
  lot: ParkingLot;
  residents: Map<string, Resident>;
  today: string;
  onChange: (change: (lot: ParkingLot) => ParkingLot) => Promise<boolean>;
  /** 保存していない入力があるかを知らせる */
  onDirty: (dirty: boolean) => void;
}

const historyNote = (c: Contract) => [renterLabel(c), carLabel(c)].filter(Boolean).join(" / ");

export function SpaceDetail({ view, lot, residents, today, onChange, onDirty }: Props) {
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
      leaseId: "",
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
          residents={residents}
          today={today}
          onDirty={() => onDirty(true)}
          onSave={(c) => save((l) => putContract(l, c))}
          onDelete={mode.isNew ? undefined : () => void save((l) => removeContract(l, mode.contract.id))}
          onCancel={close}
        />
      ) : (
        <>
          {space.memo && <p className="text-[15px] whitespace-pre-wrap">{space.memo}</p>}
          {view.notice === "退去済" && <Remark>アパートは退去済みですが、駐車場の契約が続いています。駐車場も終わるなら、解約を登録してください。</Remark>}
          {view.notice === "要更新" && current && <RenewalRemark termEndDate={current.termEndDate} today={today} />}

          {status === "used" && current && (
            <>
              <DetailRows rows={rows} />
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
                <EndForm
                  word="解約"
                  until="使用中"
                  initial={current.endDate || today}
                  validate={(endDate) => {
                    const e = validateContract({ ...current, endDate }, lot);
                    return e.endDate ?? e.startDate ?? "";
                  }}
                  onDirty={() => onDirty(true)}
                  onSave={(endDate) => void save((l) => putContract(l, { ...current, endDate }))}
                  onCancel={close}
                />
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={secondaryButton} onClick={() => edit(current)}>
                    契約を編集
                  </button>
                  <button type="button" className={secondaryButton} onClick={() => setMode({ kind: "end" })}>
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
              <TenancyList items={upcoming} note={historyNote} onEdit={edit} />
            </div>
          )}
          {space.kind === "rent" && upcoming.length === 0 && (!current || current.endDate) && (
            <button type="button" className={primaryButton} onClick={add}>
              {current ? "次の契約を登録" : "契約を登録"}
            </button>
          )}
          <div className="text-[15px]">
            <h3 className="font-bold">過去の利用者</h3>
            {past.length ? <TenancyList items={past} note={historyNote} onEdit={edit} /> : <p className="text-muted">なし</p>}
          </div>
        </>
      )}
    </section>
  );
}
