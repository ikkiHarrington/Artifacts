import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { localDate } from "@/lib/date";
import { checkApartment, emptyApartment, parseApartment } from "@/lib/apartment";
import { checkLot, emptyLot, parseParking } from "@/lib/parking";
import { PROPERTY_KIND_LABELS, type Loaded, type Property, type PropertyKind, type PropertyList } from "@/types/property";

const KINDS: Record<PropertyKind, { suffix: string; empty: (name: string) => Property; parse: (raw: unknown) => Property }> = {
  parking: { suffix: ".parking.json", empty: emptyLot, parse: parseParking },
  apartment: { suffix: ".apartment.json", empty: emptyApartment, parse: parseApartment },
};
const check = (p: Property) => (p.format === "parking" ? checkLot(p) : checkApartment(p));

/** ファイル名の終わりから物件の種類を決める。どちらでもなければ null */
function kindOf(file: string): PropertyKind | null {
  return (Object.keys(KINDS) as PropertyKind[]).find((k) => file.endsWith(KINDS[k].suffix) && file.length > KINDS[k].suffix.length) ?? null;
}

const BACKUP_DIR = "backup";
export const BACKUP_KEEP = 30;

export type StorageErrorCode = "invalid" | "not-found" | "conflict";

export class StorageError extends Error {
  constructor(
    readonly code: StorageErrorCode,
    message: string,
  ) {
    super(message);
  }
}

/** データのフォルダ。APARTMENT_DATA_DIR で変更できる(既定は data/。.gitignore 済み) */
export function dataDir(): string {
  return process.env.APARTMENT_DATA_DIR || path.join(process.cwd(), "data");
}

/** データのフォルダの直下にある物件ファイルの名前だけを受け付ける(ほかの場所を読み書きさせない) */
function resolveFile(file: string, dir: string): string {
  if (!kindOf(file) || file.startsWith(".") || /[\\/:*?"<>|\u0000-\u001f]/.test(file)) {
    throw new StorageError("invalid", "ファイル名が正しくありません");
  }
  return path.join(/*turbopackIgnore: true*/ dir, file);
}

function revisionOf(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

function decode(content: string, kind: PropertyKind): Property {
  let raw: unknown;
  try {
    raw = JSON.parse(content.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("JSON として読めません(ファイルが壊れている可能性があります)");
  }
  return KINDS[kind].parse(raw);
}

function encode(property: Property): string {
  return `${JSON.stringify(property, null, 2)}\n`;
}

/** フォルダにある物件をすべて読む(駐車場、アパートの順)。読めないファイルは errors に入れ、ほかはそのまま返す */
export async function listProperties(dir = dataDir()): Promise<PropertyList> {
  let names: { file: string; kind: PropertyKind }[];
  try {
    const entries = await readdir(/*turbopackIgnore: true*/ dir, { withFileTypes: true });
    names = entries.flatMap((e) => {
      const kind = kindOf(e.name);
      return e.isFile() && kind && !e.name.startsWith(".") ? [{ file: e.name, kind }] : [];
    });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { files: [], errors: [] };
    throw e;
  }
  const result: PropertyList = { files: [], errors: [] };
  names.sort((a, b) => b.kind.localeCompare(a.kind) || a.file.localeCompare(b.file, "ja"));
  for (const { file, kind } of names) {
    try {
      const content = await readFile(path.join(/*turbopackIgnore: true*/ dir, file), "utf8");
      result.files.push({ file, revision: revisionOf(content), data: decode(content, kind) });
    } catch (e) {
      result.errors.push({ file, message: e instanceof Error ? e.message : String(e) });
    }
  }
  return result;
}

/** 名前からファイルを作る。同じ名前のファイルがあれば番号を付け、上書きしない */
export async function createProperty(kind: PropertyKind, name: string, dir = dataDir()): Promise<Loaded> {
  if (!name.trim()) throw new StorageError("invalid", `${PROPERTY_KIND_LABELS[kind]}の名前を入力してください`);
  await mkdir(/*turbopackIgnore: true*/ dir, { recursive: true });
  const base =
    name
      .trim()
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
      .replace(/^\.+/, "")
      .slice(0, 60)
      .trim() || PROPERTY_KIND_LABELS[kind];
  const data = KINDS[kind].empty(name);
  const content = encode(data);
  for (let n = 1; ; n++) {
    const file = `${base}${n === 1 ? "" : `(${n})`}${KINDS[kind].suffix}`;
    try {
      await writeFile(/*turbopackIgnore: true*/ resolveFile(file, dir), content, { encoding: "utf8", flag: "wx" });
      return { file, revision: revisionOf(content), data };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST" || n >= 100) throw e;
    }
  }
}

// 同じファイルへの保存が重ならないよう、順番に処理する
const queues = new Map<string, Promise<unknown>>();

/** 読み込んだときの revision と今のファイルが同じときだけ保存する */
export function saveProperty(file: string, revision: string, data: unknown, dir = dataDir(), now = new Date()): Promise<Loaded> {
  const run = () => save(file, revision, data, dir, now);
  const key = path.join(/*turbopackIgnore: true*/ dir, file);
  const next = (queues.get(key) ?? Promise.resolve()).then(run, run);
  queues.set(key, next);
  const clear = () => {
    if (queues.get(key) === next) queues.delete(key);
  };
  next.then(clear, clear);
  return next;
}

async function save(file: string, revision: string, data: unknown, dir: string, now: Date): Promise<Loaded> {
  const target = resolveFile(file, dir);
  const kind = kindOf(file)!;
  let property: Property;
  try {
    property = KINDS[kind].parse(data);
  } catch (e) {
    throw new StorageError("invalid", e instanceof Error ? e.message : String(e));
  }
  const problem = check(property);
  if (problem) throw new StorageError("invalid", problem);

  let current: string;
  try {
    current = await readFile(/*turbopackIgnore: true*/ target, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") throw new StorageError("not-found", `ファイルが見つかりません: ${file}`);
    throw e;
  }
  if (revisionOf(current) !== revision) {
    throw new StorageError("conflict", "ほかの画面などでファイルが変わっていたため、保存しませんでした。読み直してから、もう一度入力してください。");
  }

  const content = encode(property);
  if (content !== current) {
    await backup(file, KINDS[kind].suffix, dir, localDate(now));
    // 一時ファイルに書いてから置き換え、書き込みの途中で元のファイルが壊れないようにする
    const tmp = `${target}.${process.pid}.tmp`;
    try {
      await writeFile(/*turbopackIgnore: true*/ tmp, content, "utf8");
      await rename(/*turbopackIgnore: true*/ tmp, target);
    } catch (e) {
      await rm(/*turbopackIgnore: true*/ tmp, { force: true });
      throw e;
    }
  }
  return { file, revision: revisionOf(content), data: property };
}

/** その日の最初の保存の前に、変更前のファイルを残す。古いものは BACKUP_KEEP 日分を超えたら消す */
async function backup(file: string, suffix: string, dir: string, day: string): Promise<void> {
  const folder = path.join(/*turbopackIgnore: true*/ dir, BACKUP_DIR);
  await mkdir(/*turbopackIgnore: true*/ folder, { recursive: true });
  const base = file.slice(0, -suffix.length);
  try {
    await copyFile(
      path.join(/*turbopackIgnore: true*/ dir, file),
      path.join(/*turbopackIgnore: true*/ folder, `${base}.${day}${suffix}`),
      constants.COPYFILE_EXCL,
    );
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") return;
    throw e;
  }
  const isOwn = (n: string) => n.startsWith(`${base}.`) && n.endsWith(suffix) && /^\d{4}-\d{2}-\d{2}$/.test(n.slice(base.length + 1, -suffix.length));
  const own = (await readdir(/*turbopackIgnore: true*/ folder)).filter(isOwn).sort();
  for (const old of own.slice(0, -BACKUP_KEEP)) await rm(path.join(/*turbopackIgnore: true*/ folder, old), { force: true });
}
