import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { localDate } from "@/lib/date";
import { checkLot, emptyLot, parseParking } from "@/lib/parking";
import type { LoadedLot, ParkingList, ParkingLot } from "@/types/parking";

const SUFFIX = ".parking.json";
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

/** データのフォルダの直下にある駐車場ファイルの名前だけを受け付ける(ほかの場所を読み書きさせない) */
function resolveFile(file: string, dir: string): string {
  if (!file.endsWith(SUFFIX) || file.length <= SUFFIX.length || file.startsWith(".") || /[\\/:*?"<>|\u0000-\u001f]/.test(file)) {
    throw new StorageError("invalid", "ファイル名が正しくありません");
  }
  return path.join(/*turbopackIgnore: true*/ dir, file);
}

function revisionOf(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

function decode(content: string): ParkingLot {
  let raw: unknown;
  try {
    raw = JSON.parse(content.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("JSON として読めません(ファイルが壊れている可能性があります)");
  }
  return parseParking(raw);
}

function encode(lot: ParkingLot): string {
  return `${JSON.stringify(lot, null, 2)}\n`;
}

/** フォルダにある駐車場をすべて読む。読めないファイルは errors に入れ、ほかの駐車場はそのまま返す */
export async function listParkings(dir = dataDir()): Promise<ParkingList> {
  let names: string[];
  try {
    const entries = await readdir(/*turbopackIgnore: true*/ dir, { withFileTypes: true });
    names = entries.filter((e) => e.isFile() && e.name.endsWith(SUFFIX) && !e.name.startsWith(".")).map((e) => e.name);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { lots: [], errors: [] };
    throw e;
  }
  const result: ParkingList = { lots: [], errors: [] };
  for (const file of names.sort((a, b) => a.localeCompare(b, "ja"))) {
    try {
      const content = await readFile(path.join(/*turbopackIgnore: true*/ dir, file), "utf8");
      result.lots.push({ file, revision: revisionOf(content), data: decode(content) });
    } catch (e) {
      result.errors.push({ file, message: e instanceof Error ? e.message : String(e) });
    }
  }
  return result;
}

/** 名前からファイルを作る。同じ名前のファイルがあれば番号を付け、上書きしない */
export async function createParking(name: string, dir = dataDir()): Promise<LoadedLot> {
  if (!name.trim()) throw new StorageError("invalid", "駐車場の名前を入力してください");
  await mkdir(/*turbopackIgnore: true*/ dir, { recursive: true });
  const base =
    name
      .trim()
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
      .replace(/^\.+/, "")
      .slice(0, 60)
      .trim() || "駐車場";
  const data = emptyLot(name);
  const content = encode(data);
  for (let n = 1; ; n++) {
    const file = `${base}${n === 1 ? "" : `(${n})`}${SUFFIX}`;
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
export function saveParking(file: string, revision: string, data: unknown, dir = dataDir(), now = new Date()): Promise<LoadedLot> {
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

async function save(file: string, revision: string, data: unknown, dir: string, now: Date): Promise<LoadedLot> {
  const target = resolveFile(file, dir);
  let lot: ParkingLot;
  try {
    lot = parseParking(data);
  } catch (e) {
    throw new StorageError("invalid", e instanceof Error ? e.message : String(e));
  }
  const problem = checkLot(lot);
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

  const content = encode(lot);
  if (content !== current) {
    await backup(file, dir, localDate(now));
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
  return { file, revision: revisionOf(content), data: lot };
}

/** その日の最初の保存の前に、変更前のファイルを残す。古いものは BACKUP_KEEP 日分を超えたら消す */
async function backup(file: string, dir: string, day: string): Promise<void> {
  const folder = path.join(/*turbopackIgnore: true*/ dir, BACKUP_DIR);
  await mkdir(/*turbopackIgnore: true*/ folder, { recursive: true });
  const base = file.slice(0, -SUFFIX.length);
  try {
    await copyFile(
      path.join(/*turbopackIgnore: true*/ dir, file),
      path.join(/*turbopackIgnore: true*/ folder, `${base}.${day}${SUFFIX}`),
      constants.COPYFILE_EXCL,
    );
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") return;
    throw e;
  }
  const isOwn = (n: string) => n.startsWith(`${base}.`) && /^\d{4}-\d{2}-\d{2}\.parking\.json$/.test(n.slice(base.length + 1));
  const own = (await readdir(/*turbopackIgnore: true*/ folder)).filter(isOwn).sort();
  for (const old of own.slice(0, -BACKUP_KEEP)) await rm(path.join(/*turbopackIgnore: true*/ folder, old), { force: true });
}
