import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { AsOfPicker } from '@/components/AsOfPicker';
import { NavLinks } from '@/components/NavLinks';
import { todayInIndia } from '@/lib/asof';
import { SELLER } from '@/lib/seller';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'AR Manager · Brightwater Advisory',
  description: 'Accounts receivable: balances, ageing, payments and statements.',
};

/** Today in India is worked out per request, never at build time. */
async function HeaderDate() {
  await connection();
  return <AsOfPicker today={todayInIndia()} />;
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white print:hidden">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <div className="text-base font-semibold leading-tight">AR Manager</div>
                <div className="text-xs text-slate-500">{SELLER.name}</div>
              </div>
              <Suspense fallback={<nav className="h-8" />}>
                <NavLinks />
              </Suspense>
            </div>
            <Suspense fallback={<div className="h-8 w-48" />}>
              <HeaderDate />
            </Suspense>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 print:max-w-none print:p-0">{children}</main>
      </body>
    </html>
  );
}
