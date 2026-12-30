import { useState } from "react";
import { formatDate } from "@/lib/date";
import type { Tenancy } from "@/lib/tenancy";
import { dangerButton, Field, inputClass, primaryButton, secondaryButton } from "./ui";

// 駐車場の契約と入居の契約で共通に使う部品

/** 値のある項目だけを並べる */
export function DetailRows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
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
  );
}

export function Remark({ children }: { children: React.ReactNode }) {
  return <p className="bg-notice-soft px-3 py-2.5 text-sm">{children}</p>;
}

export function RenewalRemark({ termEndDate, today }: { termEndDate: string; today: string }) {
  return (
    <Remark>
      {termEndDate < today ? "契約満了日を過ぎています。" : "契約満了まで60日以内です。"}更新するときは、契約を編集して満了日を新しくしてください。
    </Remark>
  );
}

interface EndFormProps {
  /** 解約 または 退去 */
  word: string;
  /** この日まで使用中・入居中 */
  until: string;
  initial: string;
  validate: (date: string) => string;
  onDirty: () => void;
  onSave: (date: string) => void;
  onCancel: () => void;
}

export function EndForm({ word, until, initial, validate, onDirty, onSave, onCancel }: EndFormProps) {
  const [date, setDate] = useState(initial);
  const [error, setError] = useState("");
  return (
    <form
      noValidate
      aria-label={`${word}を登録`}
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const problem = date ? validate(date) : `${word}日を入力してください`;
        setError(problem);
        if (!problem) onSave(date);
      }}
    >
      <Field label={`${word}日(この日まで${until})`} required error={error}>
        <input
          type="date"
          required
          max="9999-12-31"
          className={inputClass}
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            onDirty();
          }}
        />
      </Field>
      <div className="flex gap-2">
        <button type="submit" className={primaryButton}>
          {word}日を保存
        </button>
        <button type="button" className={secondaryButton} onClick={onCancel}>
          やめる
        </button>
      </div>
    </form>
  );
}

export function TenancyList<T extends Tenancy>({ items, note, onEdit }: { items: T[]; note: (c: T) => string; onEdit: (c: T) => void }) {
  return (
    <ul>
      {items.map((c) => (
        <li key={c.id} className="flex items-center justify-between gap-3 border-b border-line py-1.5">
          <span className="min-w-0 break-words">
            <b>{c.name}</b>
            <span className="block text-sm text-muted">
              {formatDate(c.startDate)}〜{c.endDate && formatDate(c.endDate)}
              {note(c) && ` / ${note(c)}`}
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

/** まちがえて登録した契約を消す。押しただけでは消さず、もう一度確かめる */
export function DeleteContract({ endWord, onDelete }: { endWord: string; onDelete: () => void }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button type="button" className="min-h-9 self-start text-sm underline" onClick={() => setConfirming(true)}>
        まちがえて登録した契約を消す
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-2 bg-notice-soft p-3 text-sm">
      <p>この契約の記録を消します。履歴にも残りません。使い終わっただけなら、消さずに{endWord}を入れてください。</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={dangerButton} onClick={onDelete}>
          記録を消す
        </button>
        <button type="button" className={secondaryButton} onClick={() => setConfirming(false)}>
          消さない
        </button>
      </div>
    </div>
  );
}

/** 物件の画面の上にある、名前と数 */
export function PropertyHeading({ name, stats, children }: { name: string; stats: [string, number][]; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="flex flex-wrap items-center gap-x-10 gap-y-2">
        <h1 className="text-[34px] leading-tight font-bold break-all">{name}</h1>
        <dl className="flex flex-wrap gap-x-7">
          {stats.map(([label, n], i) => (
            <div key={label}>
              <dt className="text-[13px] text-muted">{label}</dt>
              <dd className={`text-[32px] leading-tight font-bold ${i === 0 ? "text-accent" : ""}`}>{n}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="flex flex-wrap gap-4">{children}</div>
    </div>
  );
}

/** 図と一覧表の切り替え */
export function ViewTabs({ figure, tab, onChange }: { figure: string; tab: "map" | "list"; onChange: (tab: "map" | "list") => void }) {
  return (
    <div role="group" aria-label="見せ方" className="flex gap-1.5">
      {(["map", "list"] as const).map((t) => (
        <button key={t} type="button" aria-pressed={tab === t} className={tab === t ? primaryButton : secondaryButton} onClick={() => onChange(t)}>
          {t === "map" ? figure : "一覧表"}
        </button>
      ))}
    </div>
  );
}
