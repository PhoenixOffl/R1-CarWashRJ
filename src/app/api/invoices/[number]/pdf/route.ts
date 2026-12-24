import { NextRequest, NextResponse } from "next/server";
import chromium from "@sparticuz/chromium";
import { chromium as playwrightChromium } from "playwright-core";
import { getSession } from "@/lib/auth/session";

export const runtime = "nodejs";
export const maxDuration = 60;

type PdfBrowser = Awaited<ReturnType<typeof playwrightChromium.launch>>;
let sharedBrowserPromise: Promise<PdfBrowser> | null = null;

async function getSharedBrowser(): Promise<PdfBrowser> {
  if (!sharedBrowserPromise) {
    sharedBrowserPromise = playwrightChromium.launch({
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: true,
    }).catch((error) => {
      sharedBrowserPromise = null;
      throw error;
    });
  }
  return sharedBrowserPromise;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ number: string }> },
) {
  let page: Awaited<ReturnType<PdfBrowser["newPage"]>> | undefined;
  const startedAt = Date.now();
  const timings: Record<string, number> = {};
  let stageAt = startedAt;
  const mark = (stage: string) => { const now = Date.now(); timings[stage] = now - stageAt; stageAt = now; };
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: "Your session has expired. Please sign in again." }, { status: 401 });
    const { number } = await params;
    if (!number || number.length > 100 || !/^[A-Za-z0-9_-]+$/.test(number)) {
      return NextResponse.json({ error: "Invalid invoice reference" }, { status: 400 });
    }

    const mode = request.nextUrl.searchParams.get("mode") === "a4" ? "a4" : "mobile";
    // Render's app server listens on plain HTTP internally. Calling it directly
    // avoids a public HTTPS round-trip and proxy overhead for every PDF.
    const port = process.env.PORT || "10000";
    const origin = `http://127.0.0.1:${port}`;
    const cookie = request.headers.get("cookie");
    if (!cookie) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    const browser = await getSharedBrowser();
    mark("browser-ready");
    page = await browser.newPage({
      viewport: { width: mode === "a4" ? 900 : 430, height: 1100 },
      deviceScaleFactor: 1,
    });
    page.setDefaultTimeout(10000);
    await page.setExtraHTTPHeaders({ cookie });
    await page.emulateMedia({ media: "screen" });

    const invoiceUrl = new URL(`/invoices/${encodeURIComponent(number)}`, origin).toString();
    const response = await page.goto(invoiceUrl, { waitUntil: "domcontentloaded", timeout: 12000 });
    mark("invoice-navigation");
    if (!response || !response.ok()) {
      return NextResponse.json({ error: "Could not load invoice for PDF export" }, { status: 502 });
    }

    await page.locator(".inv").waitFor({ state: "visible", timeout: 10000 });
    await page.evaluate(async () => {
      const fonts = document.fonts.ready.catch(() => undefined);
      const images = Array.from(document.querySelectorAll<HTMLImageElement>(".inv img"));
      const decoded = Promise.all(images.map((image) => image.decode().catch(() => undefined)));
      await Promise.race([Promise.all([fonts, decoded]), new Promise((resolve) => setTimeout(resolve, 5000))]);
    });

    mark("invoice-assets");
    await page.evaluate(async () => {
      const invoice = document.querySelector<HTMLElement>(".inv");
      if (!invoice) throw new Error("Invoice element not found");
      document.body.replaceChildren(invoice);
      const style = document.createElement("style");
      style.textContent = `
        @page { margin: 0 !important; }
        html, body { margin: 0 !important; padding: 0 !important; min-height: 0 !important; background: #fff !important; }
        .inv { display: flow-root !important; width: 430px !important; max-width: none !important; height: auto !important; min-height: 0 !important; margin: 0 auto !important; box-shadow: none !important; overflow: visible !important; }
        .inv, .inv * { break-inside: auto !important; }
      `;
      document.head.appendChild(style);
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });
    await page.addStyleTag({
      content: `
        @page { margin: 0; }
        html, body { width: 100% !important; height: auto !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; background: #fff !important; overflow: visible !important; }
        body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        .r-mobile-nav, .r-desktop-nav, .r-page-header, .inv-actions, .inv-action-layout, .no-print { display: none !important; }
        .r-container { width: 100% !important; max-width: none !important; height: auto !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; border: 0 !important; box-shadow: none !important; overflow: visible !important; }
        .inv { display: block !important; width: 100% !important; max-width: none !important; height: auto !important; min-height: 0 !important; max-height: none !important; margin: 0 !important; padding-bottom: 4mm !important; box-shadow: none !important; overflow: visible !important; break-inside: auto !important; page-break-inside: auto !important; }
        .inv-header, .inv-business-info, .inv-info-line, .inv-address-text, .inv-footer { height: auto !important; min-height: 0 !important; max-height: none !important; overflow: visible !important; }
        .inv-address-text { display: block !important; -webkit-line-clamp: unset !important; -webkit-box-orient: initial !important; white-space: normal !important; }
        .inv-header, .inv-details, .inv-table-wrap, .inv-bottom, .inv-customer-profile, .inv-services, .inv-services-panel, .inv-payment-overview, .inv-notes-after-payment, .inv-footer { break-inside: auto !important; page-break-inside: auto !important; }
        .inv-table, .inv-table tr, .inv-service-card { break-inside: avoid !important; page-break-inside: avoid !important; }
        .inv-footer { min-height: 48px !important; margin-bottom: 4mm !important; box-sizing: border-box !important; }
      `,
    });

    const invoice = page.locator(".inv");
    const dimensions = await invoice.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const documentHeight = Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight,
        Math.ceil(rect.bottom + window.scrollY),
      );
      return { width: rect.width, height: documentHeight };
    });

    let pdf: Buffer;
    if (mode === "a4") {
      pdf = await page.pdf({
        format: "A4",
        printBackground: true,
        preferCSSPageSize: false,
        margin: { top: "8mm", right: "8mm", bottom: "8mm", left: "8mm" },
        scale: 1,
      });
    } else {
      const pageWidthMm = 100;
      // Measure after print media is active; use the whole document height so
      // Chromium cannot silently split the receipt into an extra page.
      const pageHeightMm = Math.max(145, (dimensions.height + 16) * 25.4 / 96 * pageWidthMm / dimensions.width);
      pdf = await page.pdf({
        width: `${pageWidthMm}mm`,
        height: `${pageHeightMm}mm`,
        printBackground: true,
        preferCSSPageSize: false,
        margin: { top: "0mm", right: "0mm", bottom: "0mm", left: "0mm" },
        scale: 1,
      });
    }

    mark("pdf-render");
    console.info(`Invoice PDF timings (mode=${mode}): ${JSON.stringify({ ...timings, total: Date.now() - startedAt })}`);
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${number}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error("Chromium invoice PDF export failed:", error);
    return NextResponse.json(
      { error: "PDF generation failed", detail: detail.slice(0, 500) },
      { status: 500 },
    );
  } finally {
    if (page) await page.close().catch(() => undefined);
  }
}
