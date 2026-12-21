import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { degrees, PDFDocument, type PDFFont, type PDFImage, type PDFPage, rgb, StandardFonts } from "pdf-lib";
import { isSafeImageName } from "@/lib/property-images";
import { formatSqFt, formatYield, incomeLabel, priceLabel, SQ_M_PER_SQ_FT, tenureLabel } from "./format";
import { convert, type CurrencyTable, formatMoney } from "./money";
import type { PropertyDetail } from "./property-detail";

// A one-to-two page Investment Memorandum built on request, watermarked with the investor's
// name and company on every page so a forwarded copy can be traced.

const A4: [number, number] = [595.28, 841.89];
const MARGIN = 48;
const FOOTER_HEIGHT = 58;
const CHARCOAL = rgb(0x21 / 255, 0x23 / 255, 0x20 / 255);
const MUTED = rgb(0x5c / 255, 0x5f / 255, 0x5a / 255);
const RED = rgb(0xbf / 255, 0x2d / 255, 0x3f / 255);
const STONE = rgb(0xef / 255, 0xef / 255, 0xeb / 255);
const LINE = rgb(0xd9 / 255, 0xd9 / 255, 0xd3 / 255);
const WHITE = rgb(1, 1, 1);

const IMAGE_DIR = path.join(process.cwd(), "data/images/properties");
const LOGO_FILE = path.join(process.cwd(), "public/brand/knight-frank-logo-white.png");

export type MemorandumRecipient = { name: string; company: string | null; preparedAt: Date; ndaSignedAt: Date };

const OCCUPANCY_LABELS: Record<string, string> = {
  vacant: "Vacant",
  single_let: "Single let",
  multi_let: "Multi-let",
  part_let: "Part let",
  owner_operated: "Owner operated",
};
const SALE_METHOD_LABELS: Record<string, string> = {
  private_treaty: "Private treaty",
  auction: "Auction",
  share_sale: "Share sale",
};

export async function buildMemorandum(detail: PropertyDetail, recipient: MemorandumRecipient, table: CurrencyTable) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Investment Memorandum: ${detail.listing.name}`);
  pdf.setAuthor("Knight Frank");
  pdf.setSubject(`Prepared for ${recipient.name}`);
  pdf.setCreator("Knight Frank Global Investment Portal (prototype)");

  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    serif: await pdf.embedFont(StandardFonts.TimesRoman),
  };
  const logo = await pdf.embedPng(await readFile(LOGO_FILE));
  const cover = detail.images[0] && isSafeImageName(detail.images[0].fileName) ? await loadPhoto(pdf, detail.images[0].fileName) : null;

  const l = detail.listing;
  const safe = sanitiser(fonts.regular);
  const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Asia/Dubai" });
  const date = dateFormat.format(recipient.preparedAt);
  const who = recipient.company ? `${recipient.name}, ${recipient.company}` : recipient.name;
  const local = (amount: number | null) => {
    if (amount == null) return null;
    const own = formatMoney(amount, l.currencyCode, table);
    return l.currencyCode === "GBP" ? own : `${own} (≈ ${formatMoney(convert(amount, l.currencyCode, "GBP", table), "GBP", table)})`;
  };

  const pages: PDFPage[] = [];
  let page!: PDFPage;
  let y = 0;
  const width = A4[0] - MARGIN * 2;

  const newPage = () => {
    page = pdf.addPage(A4);
    pages.push(page);
    // Header band
    page.drawRectangle({ x: 0, y: A4[1] - 78, width: A4[0], height: 78, color: CHARCOAL });
    page.drawRectangle({ x: 0, y: A4[1] - 81, width: A4[0], height: 3, color: RED });
    const logoHeight = 30;
    page.drawImage(logo, { x: MARGIN, y: A4[1] - 54, height: logoHeight, width: (logo.width / logo.height) * logoHeight });
    rightText(page, "INVESTMENT MEMORANDUM", A4[0] - MARGIN, A4[1] - 37, fonts.bold, 8.5, WHITE);
    rightText(page, "Strictly private and confidential", A4[0] - MARGIN, A4[1] - 51, fonts.regular, 8, rgb(0.8, 0.8, 0.78));
    y = A4[1] - 81 - 34;
  };
  const ensure = (height: number) => {
    if (y - height < MARGIN + FOOTER_HEIGHT) newPage();
  };
  const paragraph = (text: string, font: PDFFont, size: number, color = CHARCOAL, lineHeight = size * 1.45, indent = 0) => {
    for (const line of wrap(safe(text), font, size, width - indent)) {
      ensure(lineHeight);
      page.drawText(line, { x: MARGIN + indent, y: y - size, size, font, color });
      y -= lineHeight;
    }
  };
  const heading = (text: string) => {
    ensure(40);
    y -= 14;
    page.drawText(safe(text), { x: MARGIN, y: y - 15, size: 15, font: fonts.serif, color: CHARCOAL });
    y -= 26;
  };

  newPage();

  // Title block
  page.drawText(safe(`${l.city} · ${l.country}`.toUpperCase()), { x: MARGIN, y: y - 9, size: 8.5, font: fonts.regular, color: MUTED });
  y -= 18;
  for (const line of wrap(safe(l.name), fonts.serif, 26, width)) {
    page.drawText(line, { x: MARGIN, y: y - 24, size: 26, font: fonts.serif, color: CHARCOAL });
    y -= 31;
  }
  paragraph(`${l.assetClass} · ${l.propertyType}`, fonts.regular, 10, MUTED);
  y -= 12;

  // Photo, scaled to fit the text width
  if (cover) {
    const scale = Math.min(width / cover.width, 230 / cover.height);
    const w = cover.width * scale;
    const h = cover.height * scale;
    ensure(h);
    page.drawImage(cover, { x: MARGIN, y: y - h, width: w, height: h });
    y -= h + 18;
  }

  // Key figures: three columns, two rows
  const size =
    l.sizeSqFt != null
      ? `${formatSqFt(l.sizeSqFt)} (${Math.round(l.sizeSqFt * SQ_M_PER_SQ_FT).toLocaleString("en-GB")} sq m)`
      : null;
  const figures: [string, string | null][] = [
    [priceLabel(l.priceBasis), local(l.askingPrice) ?? "On application"],
    ["Net initial yield", formatYield(l.netInitialYieldPct)],
    [incomeLabel(l.incomeBasis), local(l.annualIncome)],
    ["Size", size],
    ["Tenure", tenureLabel(l.tenure)],
    ["WAULT", detail.waultYears != null ? `${detail.waultYears} years` : null],
  ];
  const cellWidth = (width - 16) / 3;
  const cellHeight = 52;
  ensure(cellHeight * 2 + 8);
  figures.forEach(([label, value], i) => {
    const x = MARGIN + (i % 3) * (cellWidth + 8);
    const top = y - Math.floor(i / 3) * (cellHeight + 8);
    page.drawRectangle({ x, y: top - cellHeight, width: cellWidth, height: cellHeight, color: STONE });
    page.drawText(safe(label.toUpperCase()), { x: x + 10, y: top - 17, size: 7, font: fonts.regular, color: MUTED });
    const text = fit(safe(value ?? "Not stated"), fonts.bold, 11, cellWidth - 20);
    page.drawText(text, { x: x + 10, y: top - 36, size: 11, font: fonts.bold, color: value ? CHARCOAL : MUTED });
  });
  y -= cellHeight * 2 + 8 + 6;

  heading("Investment summary");
  paragraph(l.summary ?? "", fonts.regular, 10);

  if (detail.highlights.length) {
    heading("Key investment highlights");
    for (const highlight of detail.highlights) {
      ensure(15);
      page.drawRectangle({ x: MARGIN, y: y - 8, width: 4, height: 4, color: RED });
      const lines = wrap(safe(highlight), fonts.regular, 10, width - 14);
      lines.forEach((line, i) => {
        if (i > 0) ensure(14.5);
        page.drawText(line, { x: MARGIN + 14, y: y - 10, size: 10, font: fonts.regular, color: CHARCOAL });
        y -= 14.5;
      });
      y -= 2;
    }
  }

  heading("Property details");
  const details: [string, string | null][] = [
    ["Address", [detail.address, detail.postcode].filter(Boolean).join(", ") || `${l.city}, ${l.country}`],
    ["Tenants", detail.tenants],
    ["Occupancy", OCCUPANCY_LABELS[detail.occupancy] ?? null],
    ["WAULT to break", detail.waultToBreakYears != null ? `${detail.waultToBreakYears} years` : null],
    ["Tenure notes", detail.tenureNote],
    ["Size notes", detail.sizeNote],
    ["Sale method", SALE_METHOD_LABELS[detail.saleMethod] ?? null],
    ["Reference", l.referenceCode],
  ];
  for (const [label, value] of details) {
    if (!value) continue;
    const lines = wrap(safe(value), fonts.regular, 9.5, width - 130);
    ensure(lines.length * 13.5 + 8);
    page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + width, y }, thickness: 0.5, color: LINE });
    page.drawText(safe(label), { x: MARGIN, y: y - 14, size: 9, font: fonts.bold, color: MUTED });
    lines.forEach((line, i) => page.drawText(line, { x: MARGIN + 130, y: y - 14 - i * 13.5, size: 9.5, font: fonts.regular, color: CHARCOAL }));
    y -= lines.length * 13.5 + 10;
  }

  heading("Next steps");
  paragraph(
    `To arrange a viewing, request access to the data room or discuss pricing and terms, use "Speak to Knight Frank" on this opportunity in the portal and quote reference ${l.referenceCode}.`,
    fonts.regular,
    10,
  );
  y -= 6;
  paragraph(
    `This memorandum was issued to ${who} under the confidentiality agreement signed on ${dateFormat.format(recipient.ndaSignedAt)}. Please do not forward it.`,
    fonts.regular,
    9,
    MUTED,
  );

  // Watermark and footer on every page, once the page count is known
  const source = l.isSampleData
    ? "Fictional sample listing created for this prototype."
    : `Figures from the ${detail.sourceDocument ?? "Knight Frank Private Office tracker"}${detail.sourcePage ? `, page ${detail.sourcePage}` : ""}.`;
  const watermark = safe(`CONFIDENTIAL · ${(recipient.company ?? recipient.name).toUpperCase()}`);
  pages.forEach((p, i) => {
    const size = Math.min(40, (A4[0] * 1.05) / Math.max(1, fonts.bold.widthOfTextAtSize(watermark, 1)));
    const textWidth = fonts.bold.widthOfTextAtSize(watermark, size);
    const angle = (35 * Math.PI) / 180;
    p.drawText(watermark, {
      x: A4[0] / 2 - (Math.cos(angle) * textWidth) / 2,
      y: A4[1] / 2 - (Math.sin(angle) * textWidth) / 2,
      size,
      font: fonts.bold,
      color: RED,
      opacity: 0.07,
      rotate: degrees(35),
    });
    p.drawLine({ start: { x: MARGIN, y: MARGIN + 36 }, end: { x: A4[0] - MARGIN, y: MARGIN + 36 }, thickness: 0.5, color: LINE });
    p.drawText(safe(`Prepared for ${who} on ${date}`), { x: MARGIN, y: MARGIN + 22, size: 8, font: fonts.bold, color: CHARCOAL });
    rightText(p, `Page ${i + 1} of ${pages.length}`, A4[0] - MARGIN, MARGIN + 22, fonts.regular, 8, MUTED);
    const disclaimer = safe(
      `Prototype document generated by the Knight Frank Global Investment Portal. ${source} For discussion only; not an offer or a valuation.`,
    );
    wrap(disclaimer, fonts.regular, 7, width).forEach((line, j) =>
      p.drawText(line, { x: MARGIN, y: MARGIN + 8 - j * 9, size: 7, font: fonts.regular, color: MUTED }),
    );
  });

  return pdf.save();
}

async function loadPhoto(pdf: PDFDocument, fileName: string): Promise<PDFImage | null> {
  try {
    return await pdf.embedJpg(await readFile(path.join(IMAGE_DIR, fileName)));
  } catch {
    return null;
  }
}

function rightText(page: PDFPage, text: string, right: number, y: number, font: PDFFont, size: number, color: ReturnType<typeof rgb>) {
  page.drawText(text, { x: right - font.widthOfTextAtSize(text, size), y, size, font, color });
}

/** Splits text into lines that fit a width. */
function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(next, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Shortens a single line with an ellipsis so it fits. */
function fit(text: string, font: PDFFont, size: number, maxWidth: number) {
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && font.widthOfTextAtSize(`${cut}…`, size) > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

// The standard PDF fonts cover Western European characters only; anything else is spelled out
const REPLACEMENTS: Record<string, string> = { "₹": "INR ", "≈": "~", "→": "->", "✓": "" };

function sanitiser(font: PDFFont) {
  const supported = new Set(font.getCharacterSet());
  return (text: string) =>
    [...text]
      .map((ch) => {
        if (supported.has(ch.codePointAt(0)!)) return ch;
        if (ch in REPLACEMENTS) return REPLACEMENTS[ch];
        const plain = ch.normalize("NFKD").replace(/\p{M}/gu, "");
        return [...plain].every((c) => supported.has(c.codePointAt(0)!)) ? plain : "?";
      })
      .join("");
}
