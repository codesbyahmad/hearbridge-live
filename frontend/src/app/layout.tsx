import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'HearBridge Live — Accessible Real-Time Voice Transcription & Translation',
  description:
    'Real-time speech-to-text captioning and multilingual translation designed for the hearing-impaired community.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
