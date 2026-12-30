import { CAR_COLOR_HEX, CAR_SHAPES, type CarColor, type CarType } from "@/lib/car";

/** 横から見た車の絵。種類と色の名前は必ず文字でも添えて使う */
export function CarIcon({ type, color, width }: { type: CarType; color: CarColor; width: number }) {
  const s = CAR_SHAPES[type];
  return (
    <svg aria-hidden="true" viewBox="0 0 64 32" width={width} height={width / 2} className="max-w-full shrink-0" data-car={`${color} ${type}`}>
      <path d={s.body} fill={CAR_COLOR_HEX[color]} stroke="#494d57" strokeWidth="1.3" strokeLinejoin="round" />
      <path d={s.glass} fill="#cbd8e4" stroke="#494d57" strokeWidth="0.8" />
      <path d={s.line} fill="none" stroke="#8b8f99" />
      {s.wheels.map((cx) => (
        <circle key={cx} cx={cx} cy="25" r={s.radius} fill="#22262d" stroke="#fff" />
      ))}
    </svg>
  );
}
