import { extent } from "@/lib/layout";
import { STATUS_LABELS } from "@/lib/parking";
import type { Box, Landmark } from "@/types/parking";
import { CarIcon } from "./CarIcon";
import { Notice } from "./ui";
import { spaceName, type SpaceView } from "./view";

interface Props {
  views: SpaceView[];
  landmarks: Landmark[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

function look(v: SpaceView, selected: boolean): string {
  if (selected) return "bg-picked text-ink inset-ring-4 inset-ring-accent";
  if (v.status === "used") return "bg-white text-ink hover:bg-ground";
  if (v.status === "visitor" || v.status === "closed") return "hatched text-[#494d57]";
  return "bg-accent text-white hover:bg-accent-hover";
}

export function LotMap({ views, landmarks, selectedId, onSelect }: Props) {
  const size = extent([...views.map((v) => v.space), ...landmarks]);
  const place = (b: Box) => ({
    left: `${(b.x / size.w) * 100}%`,
    top: `${(b.y / size.h) * 100}%`,
    width: `${(b.w / size.w) * 100}%`,
    height: `${(b.h / size.h) * 100}%`,
  });
  return (
    <div className="overflow-x-auto bg-ground p-4">
      <div className="relative w-full" style={{ aspectRatio: `${size.w} / ${size.h}`, minWidth: size.w * 0.9, maxWidth: size.w * 1.4 }}>
        {landmarks.map((l) => (
          <div key={l.id} className="absolute flex items-center justify-center overflow-hidden bg-block text-center" style={place(l)}>
            {l.name}
          </div>
        ))}
        {views.map((v) => {
          const { space, current } = v;
          const wide = space.w > space.h;
          const selected = space.id === selectedId;
          const car = v.status === "used" && current?.car.type ? current.car : null;
          return (
            <button
              key={space.id}
              type="button"
              aria-pressed={selected}
              aria-label={[spaceName(space.label), STATUS_LABELS[v.status], current && v.title, v.sub, v.car, v.notice].filter(Boolean).join(" ")}
              onClick={() => onSelect(space.id)}
              className={`absolute flex items-center gap-1.5 overflow-hidden border border-slot leading-snug ${wide ? "px-3" : "flex-col px-px pt-2.5 pb-2"} ${look(v, selected)}`}
              style={place(space)}
            >
              <span className="max-w-full text-[19px] font-bold break-all">{space.label}</span>
              <span className="max-w-[4em] text-[15px] font-bold break-all">{v.title}</span>
              {v.sub && <span className="text-xs">{v.sub}</span>}
              {v.notice && <Notice>{v.notice}</Notice>}
              {car && car.type && (
                <span className={`flex flex-col items-center ${wide ? "ml-auto" : "mt-auto"}`}>
                  {car.color && <CarIcon type={car.type} color={car.color} width={52} />}
                  <span className="text-[11px]">{car.type}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
