import { formatDate } from "@/lib/date";
import { STATUS_LABELS } from "@/lib/parking";
import { Notice } from "./ui";
import { spaceName, type SpaceView } from "./view";

const HEADS = ["番号", "状態", "利用者", "区分", "車", "ナンバー", "満了日", "確認"];

export function LotTable({ views, selectedId, onSelect }: { views: SpaceView[]; selectedId: string | null; onSelect: (id: string) => void }) {
  const rows = [...views].sort((a, b) => a.space.label.localeCompare(b.space.label, "ja", { numeric: true }));
  return (
    <div tabIndex={0} role="region" aria-label="区画の一覧" className="max-h-[75vh] overflow-auto border border-line">
      <table className="w-full min-w-[760px] border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            {HEADS.map((h) => (
              <th key={h} scope="col" className="sticky top-0 border-b border-line bg-ground px-2.5 py-2 text-left text-[13px]">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&_td]:border-b [&_td]:border-line [&_td]:px-2.5 [&_th]:border-b [&_th]:border-line">
          {rows.map((v) => {
            const c = v.status === "used" ? v.current : null;
            const vacant = v.status === "free" || v.status === "reserved";
            return (
              <tr key={v.space.id} className={v.space.id === selectedId ? "bg-picked" : "bg-white"}>
                <th scope="row" className="text-left">
                  <button
                    type="button"
                    className="min-h-11 w-full px-2.5 text-left font-bold text-accent underline"
                    aria-label={`${spaceName(v.space.label)}の詳細`}
                    aria-pressed={v.space.id === selectedId}
                    onClick={() => onSelect(v.space.id)}
                  >
                    {v.space.label}
                  </button>
                </th>
                <td className={`font-bold ${vacant ? "text-accent" : c ? "" : "text-muted"}`}>{STATUS_LABELS[v.status]}</td>
                <td>{c?.name}</td>
                <td>{v.sub}</td>
                <td>{v.car}</td>
                <td>{c?.car.plate}</td>
                <td>{c?.termEndDate && formatDate(c.termEndDate)}</td>
                <td>{v.notice && <Notice>{v.notice}</Notice>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
