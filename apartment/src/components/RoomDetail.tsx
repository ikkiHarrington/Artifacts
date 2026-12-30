import { useState } from "react";
import { validateLease } from "@/lib/apartment";
import { addDays, formatDate } from "@/lib/date";
import type { LinkedParking } from "@/lib/link";
import { hasEnded, putContract, removeContract } from "@/lib/tenancy";
import type { Apartment, Lease } from "@/types/apartment";
import { LeaseForm } from "./LeaseForm";
import type { RoomView } from "./roomView";
import { DetailRows, EndForm, Remark, RenewalRemark, TenancyList } from "./tenancy";
import { formatYen, primaryButton, secondaryButton } from "./ui";
import { carLabel, roomName, spaceName } from "./view";

type Mode = { kind: "view" } | { kind: "form"; lease: Lease; isNew: boolean } | { kind: "end" };

interface Props {
  view: RoomView;
  apartment: Apartment;
  today: string;
  /** 入居の契約に結び付いた駐車場の契約を返す */
  parkingsOf: (leaseId: string) => LinkedParking[];
  onChange: (change: (a: Apartment) => Apartment) => Promise<boolean>;
  onDirty: (dirty: boolean) => void;
  onOpenParking: (file: string, spaceId: string) => void;
}

const rentNote = (c: Lease) => (c.rent === null ? "" : `賃料 ${formatYen(c.rent)}`);

export function RoomDetail({ view, apartment, today, parkingsOf, onChange, onDirty, onOpenParking }: Props) {
  const { room, current, upcoming, past } = view;
  const [mode, setMode] = useState<Mode>({ kind: "view" });
  const [deleteError, setDeleteError] = useState("");
  const parkings = current ? parkingsOf(current.id).filter((p) => !hasEnded(p.contract, today)) : [];

  const close = () => {
    setMode({ kind: "view" });
    setDeleteError("");
    onDirty(false);
  };
  const save = async (change: (a: Apartment) => Apartment) => {
    if (await onChange(change)) close();
  };
  const edit = (lease: Lease) => setMode({ kind: "form", lease, isNew: false });
  const add = () =>
    setMode({
      kind: "form",
      isNew: true,
      lease: {
        id: crypto.randomUUID(),
        roomId: room.id,
        name: "",
        phone: "",
        email: "",
        startDate: current?.endDate ? addDays(current.endDate, 1) : today,
        termEndDate: "",
        endDate: "",
        rent: room.rent,
        commonFee: room.commonFee,
        memo: "",
      },
    });
  const remove = (lease: Lease) => {
    const linked = parkingsOf(lease.id);
    if (linked.length) {
      setDeleteError(`駐車場(${linked.map((p) => `${p.lot.name} ${spaceName(p.spaceLabel)}`).join("、")})の契約と結び付いているため、消せません。先に駐車場の契約で、入居者の選択を外してください。`);
    } else void save((a) => removeContract(a, lease.id));
  };

  return (
    <section aria-label={`${roomName(room.label)}の詳細`} className="flex flex-col gap-4 border border-line bg-white p-5">
      <div className="flex flex-wrap items-baseline gap-x-3.5">
        <span className="text-3xl font-bold break-all">{roomName(room.label)}</span>
        <h2 className="text-xl font-bold break-all">{view.title}</h2>
      </div>
      <p className="text-[15px]">
        {[room.floor !== null && `${room.floor}階`, room.layout, room.area !== null && `${room.area}m²`].filter(Boolean).join(" / ")}
      </p>

      {mode.kind === "form" ? (
        <>
          <LeaseForm
            key={mode.lease.id}
            title={mode.isNew ? "入居の契約を登録" : "契約を編集"}
            initial={mode.lease}
            apartment={apartment}
            onDirty={() => onDirty(true)}
            onSave={(c) => save((a) => putContract(a, c))}
            onDelete={mode.isNew ? undefined : () => remove(mode.lease)}
            onCancel={close}
          />
          {deleteError && (
            <p role="alert" className="text-sm font-bold text-danger">
              {deleteError}
            </p>
          )}
        </>
      ) : (
        <>
          {room.memo && <p className="text-[15px] whitespace-pre-wrap">{room.memo}</p>}
          {view.notice === "要更新" && current && <RenewalRemark termEndDate={current.termEndDate} today={today} />}
          {current ? (
            <>
              <DetailRows
                rows={[
                  ["電話", current.phone],
                  ["メール", current.email],
                  ["入居日", formatDate(current.startDate)],
                  ["満了日", current.termEndDate && formatDate(current.termEndDate)],
                  ["退去日", current.endDate && formatDate(current.endDate)],
                  ["賃料", formatYen(current.rent)],
                  ["管理費", formatYen(current.commonFee)],
                  ["メモ", current.memo],
                ]}
              />
              <div className="border-y border-line py-3.5 text-[15px]">
                <h3 className="font-bold">借りている駐車場</h3>
                {parkings.length ? (
                  <ul>
                    {parkings.map((p) => (
                      <li key={p.contract.id} className="flex items-center justify-between gap-3">
                        <span className="min-w-0 break-words">
                          {p.lot.name} {spaceName(p.spaceLabel)}
                          {carLabel(p.contract) && ` / ${carLabel(p.contract)}`}
                        </span>
                        <button
                          type="button"
                          className="min-h-11 shrink-0 text-sm underline"
                          aria-label={`${p.lot.name} ${spaceName(p.spaceLabel)}を開く`}
                          onClick={() => onOpenParking(p.file, p.spaceId)}
                        >
                          開く
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted">なし(駐車場の契約で「アパートの住人」を選ぶと、ここに出ます)</p>
                )}
              </div>
              {parkings.length > 0 && current.endDate && parkings.some((p) => !p.contract.endDate) && (
                <Remark>退去日が決まっています。駐車場も終わるなら、駐車場の解約も登録してください。</Remark>
              )}
              {mode.kind === "end" ? (
                <EndForm
                  word="退去"
                  until="入居中"
                  initial={current.endDate || today}
                  validate={(endDate) => {
                    const e = validateLease({ ...current, endDate }, apartment);
                    return e.endDate ?? e.startDate ?? "";
                  }}
                  onDirty={() => onDirty(true)}
                  onSave={(endDate) => void save((a) => putContract(a, { ...current, endDate }))}
                  onCancel={close}
                />
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={secondaryButton} onClick={() => edit(current)}>
                    契約を編集
                  </button>
                  <button type="button" className={secondaryButton} onClick={() => setMode({ kind: "end" })}>
                    {current.endDate ? "退去日を変える" : "退去を登録"}
                  </button>
                </div>
              )}
            </>
          ) : (
            <DetailRows
              rows={[
                ["賃料", formatYen(room.rent)],
                ["管理費", formatYen(room.commonFee)],
              ]}
            />
          )}
          {upcoming.length > 0 && (
            <div className="text-[15px]">
              <h3 className="font-bold">これからの入居</h3>
              <TenancyList items={upcoming} note={rentNote} onEdit={edit} />
            </div>
          )}
          {upcoming.length === 0 && (!current || current.endDate) && (
            <button type="button" className={primaryButton} onClick={add}>
              {current ? "次の入居を登録" : "入居を登録"}
            </button>
          )}
          <div className="text-[15px]">
            <h3 className="font-bold">過去の入居者</h3>
            {past.length ? <TenancyList items={past} note={rentNote} onEdit={edit} /> : <p className="text-muted">なし</p>}
          </div>
        </>
      )}
    </section>
  );
}
