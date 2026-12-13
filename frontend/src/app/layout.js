import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import RouteProgressBar from "../components/RouteProgressBar";
import { ToastProvider } from "../components/ui/ToastProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "AdiCinemas — Streaming Platform",
  description: "Curated movies, multi-season TV series, cross-device sync, and multi-profile streaming.",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ToastProvider>
          <Suspense fallback={null}>
            <RouteProgressBar />
          </Suspense>
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
