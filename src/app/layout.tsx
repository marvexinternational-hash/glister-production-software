import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#15803d",
};

export const metadata: Metadata = {
  title: "GLISTER — Production & Rejection Management System",
  description:
    "Simple, centralized digital production tracking for Glister Food Company: Production Lots, Roasting, Butter, Filling, Labeling & Reports.",
  icons: {
    icon: "/glister-logo.png",
    apple: "/glister-logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-[#f6f8f6] text-[#142218] font-sans">
        {children}
      </body>
    </html>
  );
}
