import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const importMap = {
  imports: {
    "@linera/client": "/linera-client/linera_web.js",
  },
};

export const metadata: Metadata = {
  title: "OracleFlow – Prediction Markets on Linera",
  description:
    "OracleFlow is a decentralized prediction market on Linera. Trade event outcomes with liquidity-sensitive pricing and real-time settlement on microchains.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <script
          type="importmap"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(importMap),
          }}
        />
        {/* CORS/COEP headers for Linera WASM - using credentialless for cross-origin support */}
        <meta httpEquiv="Cross-Origin-Embedder-Policy" content="credentialless" />
        <meta httpEquiv="Cross-Origin-Opener-Policy" content="same-origin" />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
