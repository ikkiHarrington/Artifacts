import type { Holding } from "@/types/portfolio";

export interface JpStockQuote {
  price: number;
  /** 過去1年の配当の合計(1株あたり・税引前)。配当がなければ 0 */
  annualDividend: number;
}

const DAY = 24 * 60 * 60;

/**
 * 配当の履歴から1年分の合計を出す。
 * 権利落ち日は年によって数日ずれるため、「今日から365日前まで」で区切ると、同じ期の配当を2回数えたり
 * 1回も数えなかったりする。そこで最新の配当を起点に、1年より少し短い期間(345日)をさかのぼって合計する。
 * 最新の配当が 400 日より前なら、無配になったとみなして 0 にする。
 */
export function annualDividendFrom(events: unknown, now: Date): number {
  if (typeof events !== "object" || events === null) return 0;
  const dividends = Object.values(events).flatMap((e: unknown) => {
    const { amount, date } = (e ?? {}) as { amount?: unknown; date?: unknown };
    return typeof amount === "number" && Number.isFinite(amount) && amount > 0 && typeof date === "number"
      ? [{ amount, date }]
      : [];
  });
  if (dividends.length === 0) return 0;
  const latest = Math.max(...dividends.map((d) => d.date));
  if (latest < now.getTime() / 1000 - 400 * DAY) return 0;
  const total = dividends.filter((d) => d.date > latest - 345 * DAY).reduce((sum, d) => sum + d.amount, 0);
  // 小数の配当を足したときの誤差(0.1 + 0.2 など)を落とす
  return Math.round(total * 10000) / 10000;
}

/**
 * 日本株の現在値と配当の実績を Yahoo Finance のチャート API(非公式)から取得する。
 * 個人利用の範囲で、銘柄ごとに1リクエストだけ送る。
 */
export async function fetchJpStockQuote(
  code: string,
  now: Date,
  fetchImpl: typeof fetch = fetch,
): Promise<JpStockQuote> {
  if (!/^[0-9A-Z]{4}$/.test(code)) throw new Error(`銘柄コードの形式が不正です: ${code}`);

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${code}.T?range=2y&interval=1mo&events=div`;
  const res = await fetchImpl(url, { headers: { "User-Agent": "Mozilla/5.0 (portfolio-local)" } });
  if (!res.ok) throw new Error(`価格の取得に失敗しました (${code}): HTTP ${res.status}`);

  const body: unknown = await res.json();
  const result = (
    body as {
      chart?: { result?: { meta?: { regularMarketPrice?: unknown }; events?: { dividends?: unknown } }[] };
    }
  )?.chart?.result?.[0];
  const price = result?.meta?.regularMarketPrice;
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
    throw new Error(`価格がレスポンスに含まれていません (${code})`);
  }
  return { price, annualDividend: annualDividendFrom(result?.events?.dividends, now) };
}

export interface RefreshResult {
  holdings: Holding[];
  /** 取得に失敗した銘柄のメッセージ。失敗した銘柄は前回の価格のまま */
  errors: string[];
}

/** 日本株の現在値と配当の実績を更新する。投資信託・現金・その他は手入力のため対象外 */
export async function refreshPrices(
  holdings: Holding[],
  now: Date,
  fetchQuote: (code: string) => Promise<JpStockQuote> = (code) => fetchJpStockQuote(code, now),
): Promise<RefreshResult> {
  const errors: string[] = [];
  const updated = await Promise.all(
    holdings.map(async (h) => {
      if (h.assetClass !== "jp_stock") return h;
      try {
        const { price, annualDividend } = await fetchQuote(h.code);
        return { ...h, currentPrice: price, annualDividend, priceUpdatedAt: now.toISOString() };
      } catch (e) {
        errors.push(`${h.name}: ${e instanceof Error ? e.message : String(e)}`);
        return h;
      }
    }),
  );
  return { holdings: updated, errors };
}
