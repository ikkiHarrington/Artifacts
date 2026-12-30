import type { Apartment } from "./apartment";
import type { ParkingLot } from "./parking";

export type Property = ParkingLot | Apartment;
export type PropertyKind = Property["format"];
export const PROPERTY_KIND_LABELS: Record<PropertyKind, string> = { parking: "駐車場", apartment: "アパート" };

/** 読み込んだファイル。revision は保存時に、ほかで書き換えられていないかを確かめるために使う */
export interface Loaded<T extends Property = Property> {
  file: string;
  revision: string;
  data: T;
}

export interface PropertyList {
  files: Loaded[];
  errors: { file: string; message: string }[];
}

export const isParking = (f: Loaded): f is Loaded<ParkingLot> => f.data.format === "parking";
export const isApartment = (f: Loaded): f is Loaded<Apartment> => f.data.format === "apartment";
