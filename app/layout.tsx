import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "FlagTech Wage Calculator",
  description: "Track workers, hours, and weekly payroll for FlagTech.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-neutral-50 text-neutral-900 font-sans">{children}</body>
    </html>
  );
}
