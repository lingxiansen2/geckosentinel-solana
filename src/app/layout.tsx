import type { Metadata } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  weight: ['400', '500', '600', '700', '800'],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  weight: ['400', '500', '600'],
});

export const metadata: Metadata = {
  title: 'GeckoSentinel — Verifiable Solana AI Risk Agent & MCP Server',
  description:
    'Zero-hallucination Solana token due-diligence, autonomous new-pool scout, and Jupiter pre-trade price-check guard powered by CoinGecko API and Solana Mainnet RPC.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[#f6f7f9] text-[#0f172a] antialiased">
        {children}
      </body>
    </html>
  );
}
