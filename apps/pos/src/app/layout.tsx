import type { Metadata } from "next";
import { CartProvider } from "@merch/ui";
import { Prompt, Sarabun } from "next/font/google";
import { copy } from "../lib/copy";
import "./globals.css";

// docs/FRONTEND.md "Type": Prompt for headings, Sarabun for everything else, as on the other TCOS sites.
// On <html>: the tokens in styles.css read these variables on :root, so they must be set there.
const prompt = Prompt({ weight: ["500", "600"], subsets: ["thai", "latin"], variable: "--font-prompt" });
const sarabun = Sarabun({ weight: ["400", "500", "600"], subsets: ["thai", "latin"], variable: "--font-sarabun" });

export const metadata: Metadata = {
  title: "TCOS merch: POS",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="th" className={`${prompt.variable} ${sarabun.variable}`}>
      <body className="antialiased">
        <CartProvider storageKey="pos-cart">{children}</CartProvider>
        {/* The POS is for tablets held sideways: in portrait this covers the screen. */}
        <div role="alert" className="fixed inset-0 z-50 hidden flex-col items-center justify-center gap-4 bg-canvas p-8 text-center portrait:flex">
          <span aria-hidden="true" className="text-h1">⟲</span>
          <p className="font-display text-h3">{copy.rotate}</p>
        </div>
      </body>
    </html>
  );
}
