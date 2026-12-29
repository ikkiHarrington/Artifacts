import { annualDividendFrom, fetchJpStockQuote, refreshPrices } from "./prices";
import type { Holding } from "@/types/portfolio";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const at = (date: string) => Date.parse(date) / 1000;
const div = (date: string, amount: number) => ({ date: at(date), amount });
const NOW = new Date("2026-11-23T06:00:00Z");

describe("annualDividendFrom", () => {
  const history = [
    div("2024-09-27", 40),
    div("2025-03-28", 50),
    div("2025-09-29", 45),
    div("2026-03-30", 50),
    div("2026-09-29", 55),
  ];
  const until = (date: string) => Object.fromEntries(history.filter((d) => d.date <= at(date)).map((d) => [d.date, d]));

  it("直近1年分(中間+期末)を合計する", () => {
    expect(annualDividendFrom(until("2026-11-23"), NOW)).toBe(105);
  });

  it.each([
    ["2026-03-29", 95], // 前年の期末(3/28)から365日を過ぎても、今年の期末が出るまでは前年分を数える
    ["2026-03-30", 95], // 今年の期末が出たら前年の期末は数えない
  ])("権利落ち日が年によってずれても二重・欠落なく数える(%s)", (date, expected) => {
    expect(annualDividendFrom(until(date), new Date(date))).toBe(expected);
  });

  it("配当がない、または1年以上途絶えていれば 0", () => {
    expect(annualDividendFrom(undefined, NOW)).toBe(0);
    expect(annualDividendFrom({ a: div("2025-03-28", 50) }, NOW)).toBe(0);
  });

  it("小数の誤差を残さず、壊れた要素は無視する", () => {
    expect(annualDividendFrom({ a: div("2026-03-30", 0.1), b: div("2026-09-29", 0.2), c: null, d: { amount: "x" } }, NOW)).toBe(0.3);
  });
});

describe("fetchJpStockQuote", () => {
  it("東証の銘柄コードに .T を付けて1回だけ取得し、現在値と配当を返す", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        chart: {
          result: [{ meta: { regularMarketPrice: 2512.5 }, events: { dividends: { a: div("2026-09-29", 50) } } }],
        },
      }),
    );
    await expect(fetchJpStockQuote("7203", NOW, fetchMock as unknown as typeof fetch)).resolves.toEqual({
      price: 2512.5,
      annualDividend: 50,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain("/chart/7203.T?");
  });

  it("HTTP エラーや価格なしは例外にする", async () => {
    const notFound = vi.fn(async () => jsonResponse({}, 404)) as unknown as typeof fetch;
    await expect(fetchJpStockQuote("7203", NOW, notFound)).rejects.toThrow("HTTP 404");
    const empty = vi.fn(async () => jsonResponse({ chart: { result: [] } })) as unknown as typeof fetch;
    await expect(fetchJpStockQuote("7203", NOW, empty)).rejects.toThrow("含まれていません");
  });

  it("不正なコードはリクエストせずに例外にする", async () => {
    const fetchMock = vi.fn();
    await expect(fetchJpStockQuote("../x", NOW, fetchMock as unknown as typeof fetch)).rejects.toThrow("不正");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("refreshPrices", () => {
  const base: Holding = {
    id: "a",
    assetClass: "jp_stock",
    code: "7203",
    name: "トヨタ",
    sector: "",
    quantity: 100,
    costPrice: 2000,
    currentPrice: 2100,
    priceUpdatedAt: "",
  };
  const now = new Date("2026-11-23T06:00:00Z");

  it("日本株だけ更新し、失敗した銘柄は前回値のままエラーを返す", async () => {
    const holdings: Holding[] = [
      base,
      { ...base, id: "b", code: "9999", name: "失敗銘柄" },
      { ...base, id: "c", assetClass: "fund", code: "", name: "投信" },
    ];
    const fetchQuote = vi.fn(async (code: string) => {
      if (code === "9999") throw new Error("HTTP 404");
      return { price: 2600, annualDividend: 95 };
    });

    const result = await refreshPrices(holdings, now, fetchQuote);

    expect(result.holdings[0]).toMatchObject({ currentPrice: 2600, annualDividend: 95, priceUpdatedAt: now.toISOString() });
    expect(result.holdings[1]).toEqual(holdings[1]);
    expect(result.holdings[2]).toEqual(holdings[2]);
    expect(result.errors).toEqual(["失敗銘柄: HTTP 404"]);
    expect(fetchQuote).toHaveBeenCalledTimes(2);
  });
});
