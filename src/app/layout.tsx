import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "QueueUp — Shared Sign-Up Lists",
  description: "Real-time shared sign-up lists with automatic waitlist promotion.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
