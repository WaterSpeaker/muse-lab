import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Muse Lab — Vibe Coding 灵感生成器",
  description: "6 道题，帮你找到今晚就能开始的 Vibe Coding 选题",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">{children}</body>
    </html>
  );
}
