import type { Metadata } from "next";
import { Instrument_Sans } from "next/font/google";

import "./globals.css";

const font = Instrument_Sans({ subsets: ["latin"], variable: "--font" });

export const metadata: Metadata = { title: "Apex", description: "Tickets and issues for Shahkar Prep", robots: { index: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={font.variable}>
      <body>{children}</body>
    </html>
  );
}
