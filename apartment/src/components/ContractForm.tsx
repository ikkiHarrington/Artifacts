import { useState } from "react";
import { validateContract, type ContractErrors } from "@/lib/parking";
import type { Contract, ParkingLot } from "@/types/parking";
import { CarPicker } from "./CarPicker";
import { dangerButton, Field, inputClass, parseFee, primaryButton, RequiredNote, secondaryButton, textareaClass } from "./ui";

interface Props {
  title: string;
  initial: Contract;
  lot: ParkingLot;
  /** 登録済みの契約の編集なら渡す。登録まちがいを消すために使う */
  onDelete?: () => void;
  onDirty: () => void;
  onSave: (c: Contract) => Promise<unknown>;
  onCancel: () => void;
}

export function ContractForm({ title, initial, lot, onDelete, onDirty, onSave, onCancel }: Props) {
  const [c, setC] = useState(initial);
  const [fee, setFee] = useState(initial.fee === null ? "" : String(initial.fee));
  const [errors, setErrors] = useState<ContractErrors>({});
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const set = (patch: Partial<Contract>) => {
    setC((v) => ({ ...v, ...patch }));
    onDirty();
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
    const next: Contract = { ...c, name: c.name.trim(), room: c.renter === "resident" ? c.room.trim() : "", fee: parseFee(fee) };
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
      <Field label="契約者名" required error={errors.name}>
        {field("name")}
      </Field>
      <fieldset className="flex flex-wrap gap-x-5 text-[15px]">
        <legend className="text-sm text-muted">区分</legend>
        {(["external", "resident"] as const).map((r) => (
          <label key={r} className="flex min-h-11 items-center gap-2">
            <input type="radio" name="renter" className="size-4 accent-accent" checked={c.renter === r} onChange={() => set({ renter: r })} />
            {r === "external" ? "外部の人" : "アパートの住人"}
          </label>
        ))}
      </fieldset>
      {c.renter === "resident" && <Field label="部屋番号">{field("room")}</Field>}
      <Field label="電話">{field("phone", "tel")}</Field>
      <Field label="メール">{field("email", "email")}</Field>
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
      {onDelete &&
        (confirming ? (
          <div className="flex flex-col gap-2 bg-notice-soft p-3 text-sm">
            <p>この契約の記録を消します。履歴にも残りません。使い終わっただけなら、消さずに解約日を入れてください。</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={dangerButton} onClick={onDelete}>
                記録を消す
              </button>
              <button type="button" className={secondaryButton} onClick={() => setConfirming(false)}>
                消さない
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="min-h-9 self-start text-sm underline" onClick={() => setConfirming(true)}>
            まちがえて登録した契約を消す
          </button>
        ))}
    </form>
  );
}
