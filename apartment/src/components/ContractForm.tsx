import { useState } from "react";
import type { Resident } from "@/lib/link";
import { validateContract, type ContractErrors } from "@/lib/parking";
import { hasEnded } from "@/lib/tenancy";
import type { Contract, ParkingLot } from "@/types/parking";
import { CarPicker } from "./CarPicker";
import { DeleteContract, DetailRows } from "./tenancy";
import { Field, inputClass, parseFee, primaryButton, RequiredNote, secondaryButton, textareaClass } from "./ui";
import { roomName } from "./view";

interface Props {
  title: string;
  initial: Contract;
  lot: ParkingLot;
  residents: Map<string, Resident>;
  today: string;
  /** 登録済みの契約の編集なら渡す。登録まちがいを消すために使う */
  onDelete?: () => void;
  onDirty: () => void;
  onSave: (c: Contract) => Promise<unknown>;
  onCancel: () => void;
}

export function ContractForm({ title, initial, lot, residents, today, onDelete, onDirty, onSave, onCancel }: Props) {
  const [c, setC] = useState(initial);
  const [fee, setFee] = useState(initial.fee === null ? "" : String(initial.fee));
  const [errors, setErrors] = useState<ContractErrors>({});
  const [saving, setSaving] = useState(false);

  // 選べるのは、退去していない入居者と、すでに結び付けてある入居者
  const choices = [...residents.values()].filter((r) => !hasEnded(r.lease, today) || r.lease.id === initial.leaseId);
  const resident = c.renter === "resident" ? residents.get(c.leaseId) : undefined;

  const set = (patch: Partial<Contract>) => {
    setC((v) => ({ ...v, ...patch }));
    onDirty();
  };
  const link = (leaseId: string) => {
    const r = residents.get(leaseId);
    set(r ? { leaseId, name: r.lease.name, phone: r.lease.phone, email: r.lease.email, room: r.room.label } : { leaseId: "" });
  };
  const setCar = (patch: Partial<Contract["car"]>) => set({ car: { ...c.car, ...patch } });
  const field = (key: "name" | "room" | "phone" | "email", type = "text") => (
    <input type={type} required={key === "name"} className={inputClass} value={c[key]} onChange={(e) => set({ [key]: e.target.value })} />
  );
  const day = (key: "startDate" | "termEndDate" | "endDate") => (
    <input type="date" required={key === "startDate"} max="9999-12-31" className={inputClass} value={c[key]} onChange={(e) => set({ [key]: e.target.value })} />
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Contract = { ...c, name: c.name.trim(), room: c.renter === "resident" ? c.room.trim() : "", leaseId: c.renter === "resident" ? c.leaseId : "", fee: parseFee(fee) };
    const found = validateContract(next, lot);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    await onSave(next);
    setSaving(false);
  }

  return (
    <form aria-label={title} noValidate onSubmit={submit} className="flex flex-col gap-4">
      <h3 className="text-lg font-bold">{title}</h3>
      <RequiredNote />
      <fieldset className="flex flex-wrap gap-x-5 text-[15px]">
        <legend className="text-sm text-muted">区分</legend>
        {(["external", "resident"] as const).map((r) => (
          <label key={r} className="flex min-h-11 items-center gap-2">
            <input type="radio" name="renter" className="size-4 accent-accent" checked={c.renter === r} onChange={() => set({ renter: r })} />
            {r === "external" ? "外部の人" : "アパートの住人"}
          </label>
        ))}
      </fieldset>
      {c.renter === "resident" && choices.length > 0 && (
        <Field label="入居者">
          <select className={inputClass} value={resident ? c.leaseId : ""} onChange={(e) => link(e.target.value)}>
            <option value="">一覧から選ばない(下に入力する)</option>
            {choices.map(({ lease, room, apartment }) => (
              <option key={lease.id} value={lease.id}>
                {apartment.name} {roomName(room.label)} {lease.name}
                {hasEnded(lease, today) ? "(退去済)" : ""}
              </option>
            ))}
          </select>
        </Field>
      )}
      {resident ? (
        <div className="flex flex-col gap-2">
          <DetailRows
            rows={[
              ["契約者名", resident.lease.name],
              ["部屋", roomName(resident.room.label)],
              ["電話", resident.lease.phone],
              ["メール", resident.lease.email],
            ]}
          />
          <p className="text-sm text-muted">名前と連絡先は、アパートの契約と同じになります。直すときはアパートの画面で直します。</p>
        </div>
      ) : (
        <>
          <Field label="契約者名" required error={errors.name}>
            {field("name")}
          </Field>
          {c.renter === "resident" && <Field label="部屋番号">{field("room")}</Field>}
          <Field label="電話">{field("phone", "tel")}</Field>
          <Field label="メール">{field("email", "email")}</Field>
        </>
      )}
      <Field label="開始日" required error={errors.startDate}>
        {day("startDate")}
      </Field>
      <Field label="契約満了日(更新を確認する目安)" error={errors.termEndDate}>
        {day("termEndDate")}
      </Field>
      <Field label="解約日(決まっていれば。この日まで使用中)" error={errors.endDate}>
        {day("endDate")}
      </Field>
      <Field label="月額(円)" error={errors.fee}>
        <input
          inputMode="numeric"
          className={inputClass}
          value={fee}
          onChange={(e) => {
            setFee(e.target.value);
            onDirty();
          }}
        />
      </Field>
      <h4 className="border-t border-line pt-4 font-bold">車</h4>
      <Field label="ナンバー">
        <input className={inputClass} value={c.car.plate} onChange={(e) => setCar({ plate: e.target.value })} />
      </Field>
      <CarPicker value={c.car} onChange={setCar} />
      <Field label="車種名(例: プリウス)">
        <input className={inputClass} value={c.car.model} onChange={(e) => setCar({ model: e.target.value })} />
      </Field>
      <Field label="メモ">
        <textarea rows={2} className={textareaClass} value={c.memo} onChange={(e) => set({ memo: e.target.value })} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton} disabled={saving}>
          保存
        </button>
        <button type="button" className={secondaryButton} onClick={onCancel}>
          やめる
        </button>
      </div>
      {onDelete && <DeleteContract endWord="解約日" onDelete={onDelete} />}
    </form>
  );
}
