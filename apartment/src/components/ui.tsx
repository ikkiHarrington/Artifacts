import type { ReactNode } from "react";

const base = "inline-flex min-h-11 items-center justify-center border px-4 text-[15px] disabled:opacity-50";
export const primaryButton = `${base} border-accent bg-accent font-bold text-white hover:bg-accent-hover`;
export const secondaryButton = `${base} border-line-strong bg-white hover:bg-ground`;
export const dangerButton = `${base} border-danger bg-white text-danger hover:bg-notice-soft`;
export const inputClass = "min-h-11 w-full border border-line-strong bg-white px-3 text-[15px]";
/** 長い文でも見切れないよう、内容に合わせて広がる */
export const textareaClass = `${inputClass} field-sizing-content py-2 leading-relaxed`;

/** 必須の項目は required を付けると、名前の横に * が出る。中の入力欄にも required を付ける */
export function Field({ label, required, error, children }: { label: string; required?: boolean; error?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-muted">
        {label}
        {required && <RequiredMark />}
      </span>
      {children}
      {error && <span className="font-bold text-danger">{error}</span>}
    </label>
  );
}

function RequiredMark() {
  return (
    <span aria-hidden="true" className="ml-1 font-bold text-danger">
      *
    </span>
  );
}

/** * の意味の説明。必須の項目があるフォームの先頭に置く */
export function RequiredNote() {
  return (
    <p className="text-sm text-muted">
      <span className="font-bold text-danger">*</span> は必須の項目です
    </p>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <span className="whitespace-nowrap bg-notice px-1.5 text-xs font-bold leading-relaxed text-notice-ink">{children}</span>;
}

export const formatYen = (fee: number | null) => (fee === null ? "未設定" : `${fee.toLocaleString("ja-JP")}円`);

/** 金額の入力欄の文字を数にする。空は null、数でなければ NaN */
export function parseFee(text: string): number | null {
  const t = text.normalize("NFKC").replace(/[,\s円]/g, "");
  if (!t) return null;
  return /^\d{1,9}$/.test(t) ? Number(t) : NaN;
}
