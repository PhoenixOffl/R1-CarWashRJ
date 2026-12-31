import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "R1 Car Wash",
  description: "R1 Car Wash billing and loyalty",
  applicationName: "R1 Car Wash",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "R1 Car Wash", statusBarStyle: "default" },
  icons: {
    icon: "/r1-logo-cropped.png",
    shortcut: "/r1-logo-cropped.png",
    apple: "/r1-logo-cropped.png",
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
