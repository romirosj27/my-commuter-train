import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { RegisterServiceWorker } from "@/components/RegisterServiceWorker";
import "./globals.css";

const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

export const metadata: Metadata = {
  title: "My Commuter Train",
  description: "Live times, platforms and delays for your train.",
  appleWebApp: { capable: true, title: "My Train", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon-v2.png" },
};

export const viewport: Viewport = {
  themeColor: "#ffd21f",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-GB" className={archivo.variable}>
      <body className="antialiased">
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
