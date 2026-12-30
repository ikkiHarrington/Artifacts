import type { Metadata } from "next";
import { Zen_Kaku_Gothic_New } from "next/font/google";
import "./globals.css";

// ビルド時に取り込み、自分の PC から配信する(画面の表示時に外部へは接続しない)
const zen = Zen_Kaku_Gothic_New({ weight: ["400", "700"], preload: false, variable: "--font-zen" });

export const metadata: Metadata = {
  title: "駐車場・アパート管理",
  description: "駐車場のどこを誰が使っているかを管理する",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className={`${zen.variable} h-full antialiased`}>
      <body className="min-h-full bg-white text-ink">{children}</body>
    </html>
  );
}
