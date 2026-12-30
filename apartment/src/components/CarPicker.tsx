import { CAR_COLORS, CAR_COLOR_HEX, CAR_TYPES } from "@/lib/car";
import type { Car } from "@/types/parking";
import { CarIcon } from "./CarIcon";

type Look = Pick<Car, "type" | "color">;

const cell = (on: boolean) =>
  `flex min-h-13 flex-col items-center justify-center gap-0.5 border bg-white py-1 text-xs hover:bg-ground ${on ? "border-accent font-bold ring-1 ring-accent" : "border-slot"}`;

/** 車の種類と色を選ぶ。選ぶたびに onChange を呼ぶ */
export function CarPicker({ value, onChange }: { value: Look; onChange: (look: Look) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="車の種類" className="grid grid-cols-4 gap-1.5">
        {CAR_TYPES.map((type) => (
          <button key={type} type="button" aria-pressed={value.type === type} className={cell(value.type === type)} onClick={() => onChange({ ...value, type })}>
            <CarIcon type={type} color={value.color || "白"} width={48} />
            {type}
          </button>
        ))}
      </div>
      <div role="group" aria-label="車の色" className="grid grid-cols-5 gap-1.5">
        {CAR_COLORS.map((color) => (
          <button key={color} type="button" aria-pressed={value.color === color} className={cell(value.color === color)} onClick={() => onChange({ ...value, color })}>
            <span className="size-5 rounded-full border border-line-strong" style={{ background: CAR_COLOR_HEX[color] }} />
            {color}
          </button>
        ))}
      </div>
      {(value.type || value.color) && (
        <button type="button" className="min-h-9 self-start text-sm underline" onClick={() => onChange({ type: "", color: "" })}>
          種類と色を未登録に戻す
        </button>
      )}
    </div>
  );
}
