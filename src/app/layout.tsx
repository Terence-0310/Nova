import type { Metadata, Viewport } from "next";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "@fontsource/lexend/500.css";
import "@fontsource/lexend/600.css";
import "@fontsource/lexend/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "./globals.css";
import { ToastProvider } from "@/components/toast";
import { getOptionalUser } from "@/features/user";

export const metadata: Metadata = {
  title: { default: "Nova Academy", template: "%s · Nova Academy" },
  description: "Nền tảng học IT – học từ gốc, nhẹ nhàng, có tiến bộ rõ ràng. Lộ trình lập trình nền tảng và đồ án Nova.",
};

export const viewport: Viewport = { themeColor: "#272343", width: "device-width", initialScale: 1 };

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getOptionalUser();
  const theme = user?.settings.theme ?? "light";
  const size = user?.settings.readingFontSize ?? "md";
  return (
    <html lang="vi" className={`${theme === "dark" ? "dark" : ""} text-size-${size}`} suppressHydrationWarning>
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
