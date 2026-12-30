import { useState } from "react";
import { validateLease, type LeaseErrors } from "@/lib/apartment";
import type { Apartment, Lease } from "@/types/apartment";
import { DeleteContract } from "./tenancy";
import { Field, inputClass, parseFee, primaryButton, RequiredNote, secondaryButton, textareaClass } from "./ui";

interface Props {
  title: string;
  initial: Lease;
  apartment: Apartment;
  onDelete?: () => void;
  onDirty: () => void;
  onSave: (c: Lease) => Promise<unknown>;
  onCancel: () => void;
}

const digits = (n: number | null) => (n === null ? "" : String(n));

export function LeaseForm({ title, initial, apartment, onDelete, onDirty, onSave, onCancel }: Props) {
  const [c, setC] = useState(initial);
  const [money, setMoney] = useState({ rent: digits(initial.rent), commonFee: digits(initial.commonFee) });
  const [errors, setErrors] = useState<LeaseErrors>({});
  const [saving, setSaving] = useState(false);

  const input = (key: "name" | "phone" | "email" | "startDate" | "termEndDate" | "endDate", type = "text") => (
    <input
      type={type}
      required={key === "name" || key === "startDate"}
      max={type === "date" ? "9999-12-31" : undefined}
      className={inputClass}
      value={c[key]}
      onChange={(e) => {
        setC((v) => ({ ...v, [key]: e.target.value }));
        onDirty();
      }}
    />
  );
  const moneyInput = (key: "rent" | "commonFee") => (
    <input
      inputMode="numeric"
      className={inputClass}
      value={money[key]}
      onChange={(e) => {
        setMoney((v) => ({ ...v, [key]: e.target.value }));
        onDirty();
      }}
    />
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Lease = { ...c, name: c.name.trim(), rent: parseFee(money.rent), commonFee: parseFee(money.commonFee) };
    const found = validateLease(next, apartment);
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
        {input("name")}
      </Field>
      <Field label="電話">{input("phone", "tel")}</Field>
      <Field label="メール">{input("email", "email")}</Field>
      <Field label="入居日" required error={errors.startDate}>
        {input("startDate", "date")}
      </Field>
      <Field label="契約満了日(更新を確認する目安)" error={errors.termEndDate}>
        {input("termEndDate", "date")}
      </Field>
      <Field label="退去日(決まっていれば。この日まで入居中)" error={errors.endDate}>
        {input("endDate", "date")}
      </Field>
      <Field label="賃料(円・月額)" error={errors.rent}>
        {moneyInput("rent")}
      </Field>
      <Field label="管理費(円・月額)" error={errors.commonFee}>
        {moneyInput("commonFee")}
      </Field>
      <Field label="メモ">
        <textarea
          rows={2}
          className={textareaClass}
          value={c.memo}
          onChange={(e) => {
            setC((v) => ({ ...v, memo: e.target.value }));
            onDirty();
          }}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton} disabled={saving}>
          保存
        </button>
        <button type="button" className={secondaryButton} onClick={onCancel}>
          やめる
        </button>
      </div>
      {onDelete && <DeleteContract endWord="退去日" onDelete={onDelete} />}
    </form>
  );
}
