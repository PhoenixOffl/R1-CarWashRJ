import type { Metadata, Viewport } from "next";
import "./globals.css";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";

export const viewport: Viewport = {
  themeColor: "#0b0b0d",
};

export const metadata: Metadata = {
  title: "R1 Car Wash",
  applicationName: "R1 Car Wash",
  description: "R1 Car Wash billing and loyalty",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/r1-carwash-icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/r1-carwash-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/r1-carwash-icon-512.png", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "R1 Car Wash",
    statusBarStyle: "default",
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
      <body className="min-h-full flex flex-col">
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
