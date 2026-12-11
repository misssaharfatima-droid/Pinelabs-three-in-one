import type { Metadata, Viewport } from "next";
import "./globals.css";
import "@fontsource-variable/inter";
import "@fontsource/noto-nastaliq-urdu";
import "@fontsource/noto-naskh-arabic";
import "@fontsource/noto-sans-arabic";
import { ThemeProvider, themeInitScript } from "@/lib/theme";
import { ToastProvider, BindToast } from "@/lib/toast";
import { AuthProvider } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Pinelabs — Word, Spreadsheets & WordPress in one suite",
  description: "PINELABS is a premium three-in-one office suite: a Microsoft Word-style processor with InPage-style Urdu Nastaliq writing, an Excel-style spreadsheet app, and a WordPress management workspace.",
  icons: { icon: "/brand/pinehills-logo.png", apple: "/brand/pinehills-logo.png" },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#0e7a54",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <BindToast>{children}</BindToast>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
