import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Outfit } from "next/font/google";
import { parseTheme, THEME_BOOT_SCRIPT, THEME_COOKIE } from "@/lib/theme";
import "./globals.css";

const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"], weight: ["300", "400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "EventMart Admin", template: "%s · EventMart Admin" },
  description: "EventMart internal administration.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const pref = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  // light/dark are known on the server; "system" is resolved by the boot script before paint.
  return (
    <html
      lang="en"
      className={`${outfit.variable} h-full antialiased`}
      data-theme={pref === "system" ? undefined : pref}
      data-theme-pref={pref}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
