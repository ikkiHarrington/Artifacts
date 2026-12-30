import type { CarColor, CarType } from "@/lib/car";

export const SPACE_KINDS = ["rent", "visitor", "closed"] as const;
export type SpaceKind = (typeof SPACE_KINDS)[number];
export const SPACE_KIND_LABELS: Record<SpaceKind, string> = { rent: "貸出用", visitor: "来客用", closed: "使用停止" };

/** 配置図での位置と大きさ。単位は図の上だけのもの(実寸ではない) */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Space extends Box {
  id: string;
  /** 区画番号または名前 */
  label: string;
  kind: SpaceKind;
  /** 標準の賃料(円)。未設定は null */
  fee: number | null;
  memo: string;
}

/** 建物など、貸さない場所の目印 */
export interface Landmark extends Box {
  id: string;
  name: string;
}

export interface Car {
  plate: string;
  type: CarType | "";
  color: CarColor | "";
  /** 車種名(自由入力) */
  model: string;
}

export type Renter = "resident" | "external";

export interface Contract {
  id: string;
  spaceId: string;
  name: string;
  renter: Renter;
  /** 住人の部屋番号 */
  room: string;
  /** 住人の入居の契約の id。結び付けていなければ空文字。名前・連絡先・部屋番号は入居の契約に合わせる */
  leaseId: string;
  phone: string;
  email: string;
  /** 日付はすべて YYYY-MM-DD。未設定は空文字 */
  startDate: string;
  /** 契約満了日(更新を確認する目安) */
  termEndDate: string;
  /** 解約日(実際に使い終わる日。この日までは使用中) */
  endDate: string;
  fee: number | null;
  car: Car;
  memo: string;
}

export interface ParkingLot {
  format: "parking";
  version: 1;
  name: string;
  address: string;
  memo: string;
  spaces: Space[];
  landmarks: Landmark[];
  contracts: Contract[];
}
