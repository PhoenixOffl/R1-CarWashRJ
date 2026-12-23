import { NextRequest, NextResponse } from "next/server";
import chromium from "@sparticuz/chromium";
import { chromium as playwrightChromium } from "playwright-core";
import { getSession } from "@/lib/auth/session";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ number: string }> },
) {
  let browser: Awaited<ReturnType<typeof playwrightChromium.launch>> | undefined;
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: "Your session has expired. Please sign in again." }, { status: 401 });
    const { number } = await params;
    if (!number || number.length > 100 || !/^[A-Za-z0-9_-]+$/.test(number)) {
      return NextResponse.json({ error: "Invalid invoice reference" }, { status: 400 });
    }

    const mode = request.nextUrl.searchParams.get("mode") === "a4" ? "a4" : "mobile";
    // Render terminates public HTTPS at its proxy; the app process itself
    // listens on plain HTTP (localhost:10000). Never build the browser URL
    // from request.nextUrl.origin, which can expose that internal origin.
    const publicOrigin = process.env.RENDER_EXTERNAL_URL;
    const forwardedHost = request.headers.get("x-forwarded-host");
    const host = forwardedHost || request.headers.get("host");
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
    const origin = publicOrigin || (host ? `${forwardedProto}://${host}` : "");
    if (!origin || new URL(origin).hostname === "localhost") {
      return NextResponse.json({ error: "Could not determine the public website URL for PDF generation." }, { status: 500 });
    }
    const cookie = request.headers.get("cookie");
    if (!cookie) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    browser = await playwrightChromium.launch({
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: true,
    });

    const page = await browser.newPage({
      viewport: { width: mode === "a4" ? 900 : 430, height: 1100 },
      deviceScaleFactor: 1,
    });
    await page.setExtraHTTPHeaders({ cookie });
    await page.emulateMedia({ media: "print" });

    const invoiceUrl = new URL(`/invoices/${encodeURIComponent(number)}`, origin).toString();
    const response = await page.goto(invoiceUrl, { waitUntil: "networkidle", timeout: 45000 });
    if (!response || !response.ok()) {
      return NextResponse.json({ error: "Could not load invoice for PDF export" }, { status: 502 });
    }

    await page.locator(".inv").waitFor({ state: "visible", timeout: 15000 });
    await page.evaluate(async () => {
      await document.fonts.ready;
      const images = Array.from(document.querySelectorAll<HTMLImageElement>(".inv img"));
      await Promise.all(images.map((image) => image.decode().catch(() => undefined)));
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
      const pageHeightMm = Math.max(145, dimensions.height * 25.4 / 96 * pageWidthMm / dimensions.width);
      pdf = await page.pdf({
        width: `${pageWidthMm}mm`,
        height: `${pageHeightMm}mm`,
        printBackground: true,
        preferCSSPageSize: false,
        margin: { top: "0mm", right: "0mm", bottom: "0mm", left: "0mm" },
        scale: 1,
      });
    }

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
    if (browser) await browser.close().catch(() => undefined);
  }
}
