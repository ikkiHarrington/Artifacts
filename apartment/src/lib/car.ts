export const CAR_TYPES = ["軽自動車", "小型車", "セダン", "ワゴン", "ミニバン", "SUV", "バン", "トラック"] as const;
export type CarType = (typeof CAR_TYPES)[number];

export const CAR_COLORS = ["白", "黒", "銀", "灰", "赤", "青", "緑", "黄", "茶", "ピンク"] as const;
export type CarColor = (typeof CAR_COLORS)[number];

export const CAR_COLOR_HEX: Record<CarColor, string> = {
  白: "#ffffff",
  黒: "#30353c",
  銀: "#c3c9cf",
  灰: "#7d858e",
  赤: "#d2493f",
  青: "#3f78c2",
  緑: "#4c9566",
  黄: "#ebc53c",
  茶: "#8a6246",
  ピンク: "#eba3b7",
};

/** 横から見た車の形(viewBox 0 0 64 32)。wheels は車輪の横位置、radius はその大きさ */
export interface CarShape {
  body: string;
  glass: string;
  line: string;
  wheels: [number, number];
  radius: number;
}

export const CAR_SHAPES: Record<CarType, CarShape> = {
  軽自動車: {
    body: "M12 25 V16 L17 7 Q18 5 20 5 H48 Q51 5 51 8 V25 Z",
    glass: "M20 8 H32 V15 H16.5 Z M34 8 H48 V15 H34 Z",
    line: "M33 16 V24",
    wheels: [20, 44],
    radius: 4.5,
  },
  小型車: {
    body: "M8 25 V18 Q8 16 11 15.5 L20 14 L27 7 H45 Q50 7 53 14 L54 17 V25 Z",
    glass: "M28 9 H36 V14.5 H22.5 Z M38 9 H45 Q48 9 50 14.5 H38 Z",
    line: "M37 15 V24",
    wheels: [18, 45],
    radius: 4.5,
  },
  セダン: {
    body: "M3 25 V19 Q3 17 6 16.5 L17 15 L25 8 H40 L49 15 L59 16 Q61 16.5 61 19 V25 Z",
    glass: "M26 10 H32.5 V15 H20.5 Z M34.5 10 H39.5 L45.5 15 H34.5 Z",
    line: "M33.5 16 V24",
    wheels: [15, 49],
    radius: 4.5,
  },
  ワゴン: {
    body: "M3 25 V19 Q3 17 6 16.5 L17 15 L25 8 H54 Q58 8 60 15 L61 18 V25 Z",
    glass: "M26 10 H33 V15 H20.5 Z M35 10 H44 V15 H35 Z M46 10 H54 L57 15 H46 Z",
    line: "M34 16 V24",
    wheels: [15, 49],
    radius: 4.5,
  },
  ミニバン: {
    body: "M4 25 V17 Q4 15 7 14 L18 5 Q19 4 21 4 H56 Q60 4 60 8 V25 Z",
    glass: "M20 7 H29 V14 H12.5 Z M31 7 H43 V14 H31 Z M45 7 H57 V14 H45 Z",
    line: "M30 15 V24 M44 15 V24",
    wheels: [15, 49],
    radius: 4.5,
  },
  SUV: {
    body: "M4 23 V15 Q4 13 7 12.5 L17 12 L23 5 H52 L58 12 L60 13 V23 Z",
    glass: "M24.5 7 H34 V12 H20 Z M36 7 H51 L55 12 H36 Z",
    line: "M27 2.5 H50 M35 13 V22",
    wheels: [16, 48],
    radius: 6,
  },
  バン: {
    body: "M4 25 V15 L11 5 Q12 4 14 4 H58 Q60 4 60 6 V25 Z",
    glass: "M14 7 H22 V14 H9 Z",
    line: "M25 5 V24 M43 5 V24",
    wheels: [15, 49],
    radius: 4.5,
  },
  トラック: {
    body: "M4 25 V14 L8 5 H20 V16 H61 V25 Z",
    glass: "M10 8 H17.5 V14 H7.5 Z",
    line: "M22 20 H60",
    wheels: [14, 49],
    radius: 4.5,
  },
};
