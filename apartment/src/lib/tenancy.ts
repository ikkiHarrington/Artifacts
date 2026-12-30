import { addDays, formatDate, isDate } from "./date";

export const RENEWAL_NOTICE_DAYS = 60;

/** 駐車場の契約と入居の契約に共通する部分 */
export interface Tenancy {
  id: string;
  name: string;
  startDate: string;
  /** 契約満了日(更新を確認する目安) */
  termEndDate: string;
  /** 解約日・退去日(実際に使い終わる日。この日までは使用中) */
  endDate: string;
}

type Period = Pick<Tenancy, "startDate" | "endDate">;

/** 期間が1日でも重なるか。終わる日が空なら、ずっと続くとみなす */
export function overlaps(a: Period, b: Period): boolean {
  return (!b.endDate || a.startDate <= b.endDate) && (!a.endDate || b.startDate <= a.endDate);
}

export interface TenancyState<T> {
  current: T | null;
  /** これから始まる契約(早い順) */
  upcoming: T[];
  /** 終わった契約(新しい順) */
  past: T[];
}

export const hasEnded = (c: Period, today: string) => !!c.endDate && c.endDate < today;

/** 1つの区画・部屋の契約を、今・これから・過去に分ける */
export function tenancyState<T extends Tenancy>(own: T[], today: string): TenancyState<T> {
  return {
    current: own.find((c) => c.startDate <= today && !hasEnded(c, today)) ?? null,
    upcoming: own.filter((c) => c.startDate > today).sort((a, b) => a.startDate.localeCompare(b.startDate)),
    past: own.filter((c) => hasEnded(c, today)).sort((a, b) => b.endDate.localeCompare(a.endDate)),
  };
}

/** 満了日が近い(60日以内)か過ぎていて、終わる日が決まっていない契約 */
export function needsRenewal(c: Tenancy, today: string): boolean {
  return !!c.termEndDate && !c.endDate && c.termEndDate <= addDays(today, RENEWAL_NOTICE_DAYS);
}

export type TenancyErrors = Partial<Record<"name" | "startDate" | "termEndDate" | "endDate", string>>;

/** 登録・編集する契約を確かめる。siblings は同じ区画・部屋の契約。問題がなければ空のオブジェクト */
export function validateTenancy(c: Tenancy, siblings: Tenancy[], words = { start: "開始日", end: "解約日" }): TenancyErrors {
  const e: TenancyErrors = {};
  if (!c.name.trim()) e.name = "契約者名を入力してください";
  if (!isDate(c.startDate)) e.startDate = `${words.start}を入力してください`;
  if (c.termEndDate && !isDate(c.termEndDate)) e.termEndDate = "日付が正しくありません";
  else if (c.termEndDate && c.termEndDate < c.startDate) e.termEndDate = `${words.start}より後の日付にしてください`;
  if (c.endDate && !isDate(c.endDate)) e.endDate = "日付が正しくありません";
  else if (c.endDate && c.endDate < c.startDate) e.endDate = `${words.start}より後の日付にしてください`;
  if (!e.startDate && !e.endDate) {
    const other = siblings.find((d) => d.id !== c.id && overlaps(c, d));
    if (other) {
      const until = other.endDate ? `〜${formatDate(other.endDate)}` : `から(${words.end}なし)`;
      e.startDate = `${other.name}さんの契約(${formatDate(other.startDate)}${until})と期間が重なります`;
    }
  }
  return e;
}

/** 保存してよい契約の一覧か。placeOf は区画・部屋の id を返す。だめなら理由を返す */
export function checkTenancies<T extends Tenancy>(contracts: T[], placeOf: (c: T) => string): string | null {
  for (const [i, c] of contracts.entries()) {
    if (c.endDate && c.endDate < c.startDate) return `${c.name}さんの契約の終わる日が、始まる日より前です`;
    const other = contracts.slice(i + 1).find((d) => placeOf(d) === placeOf(c) && overlaps(c, d));
    if (other) return `${c.name}さんと${other.name}さんの契約期間が重なっています`;
  }
  return null;
}

export const isMoney = (v: number | null) => v === null || (Number.isInteger(v) && v >= 0);
export const MONEY_ERROR = "0以上の整数で入力してください";

/** 同じ id があれば置き換え、なければ足す */
export function putContract<C extends { id: string }, P extends { contracts: C[] }>(property: P, c: C): P {
  const exists = property.contracts.some((d) => d.id === c.id);
  return { ...property, contracts: exists ? property.contracts.map((d) => (d.id === c.id ? c : d)) : [...property.contracts, c] };
}

export function removeContract<P extends { contracts: { id: string }[] }>(property: P, id: string): P {
  return { ...property, contracts: property.contracts.filter((c) => c.id !== id) };
}

/** 同じ番号が2つあれば、その番号を返す */
export function duplicateLabel(items: { label: string }[]): string | undefined {
  const labels = items.map((s) => s.label.trim());
  return labels.find((l, i) => labels.indexOf(l) !== i);
}
