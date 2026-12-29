import { render, screen, within } from "@testing-library/react";
import { Dashboard } from "./Dashboard";
import type { Holding } from "@/types/portfolio";

const stock: Holding = {
  id: "a", assetClass: "jp_stock", code: "9999", name: "テスト工業", sector: "",
  quantity: 100, costPrice: 2000, currentPrice: 2500, priceUpdatedAt: "",
};

function stubPortfolio(holdings: Holding[]) {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ holdings, snapshots: [], reviews: [] })));
}

describe("Dashboard の予想配当", () => {
  it("要約に合計・利回り・未取得の件数、一覧に銘柄ごとの金額と根拠を表示する", async () => {
    stubPortfolio([
      { ...stock, annualDividend: 100 },
      { ...stock, id: "b", name: "テスト商事", dividendForecast: 50 },
      { ...stock, id: "c", name: "テスト電機" },
    ]);
    render(<Dashboard />);

    const summary = within(await screen.findByRole("region", { name: "要約" }));
    expect(summary.getByText(/^\D15,000$/)).toBeInTheDocument();
    expect(summary.getByText("利回り 3.0% · 未取得 1 件")).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /テスト工業/ })).toHaveTextContent(/10,000\s*4\.0% · 実績/);
    expect(screen.getByRole("row", { name: /テスト商事/ })).toHaveTextContent(/5,000\s*2\.0% · 手入力/);
  });

  it("配当が1件も分からなければ、0円ではなく取得方法を案内する", async () => {
    stubPortfolio([stock]);
    render(<Dashboard />);
    expect(await screen.findByText("日本株の価格を更新すると表示")).toBeInTheDocument();
  });
});
