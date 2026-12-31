import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "R1 Car Wash",
  description: "R1 Car Wash billing and loyalty",
  applicationName: "R1 Car Wash",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "R1 Car Wash", statusBarStyle: "default" },
  icons: {
    icon: "/r1-carwash-icon-192.png",
    shortcut: "/r1-carwash-icon-192.png",
    apple: { url: "/r1-apple-icon-180.png", sizes: "180x180" },
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function () {
              try {
                var theme = window.localStorage.getItem("r1-theme") === "dark" ? "dark" : "light";
                document.documentElement.dataset.theme = theme;
              } catch (_) {
                document.documentElement.dataset.theme = "light";
              }
            })();`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
