import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "littlelist — thoughtful task drafts",
  description:
    "Turn a plain-language thought into clear, editable to-dos. Review every task before it is saved.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}