export interface Room {
  id: string;
  /** 部屋番号 */
  label: string;
  floor: number | null;
  /** 間取り(例: 2DK) */
  layout: string;
  /** 専有面積(m²) */
  area: number | null;
  /** 標準の賃料と管理費(円)。未設定は null */
  rent: number | null;
  commonFee: number | null;
  memo: string;
}

/** 入居の契約。日付はすべて YYYY-MM-DD で、未設定は空文字 */
export interface Lease {
  id: string;
  roomId: string;
  name: string;
  phone: string;
  email: string;
  startDate: string;
  termEndDate: string;
  /** 退去日(この日までは入居中) */
  endDate: string;
  rent: number | null;
  commonFee: number | null;
  memo: string;
}

export interface Apartment {
  format: "apartment";
  version: 1;
  name: string;
  address: string;
  /** 築年月(YYYY-MM)。未設定は空文字 */
  builtOn: string;
  /** 構造(例: 木造、ALC造) */
  structure: string;
  floors: number | null;
  memo: string;
  rooms: Room[];
  contracts: Lease[];
}
