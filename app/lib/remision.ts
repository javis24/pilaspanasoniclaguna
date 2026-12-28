import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { formatMx } from "./pos-types";
import { salesReportTimeZone } from "./sales-report";
import type { getMyOrder } from "@/app/ventas/historial/data";

type Order = Awaited<ReturnType<typeof getMyOrder>>["order"];
const width = 612;
const height = 792;
const left = 36;
const right = width - left;
const ink = rgb(0.09, 0.12, 0.17);
const red = rgb(0.61, 0.09, 0.13);
const gray = rgb(0.93, 0.94, 0.95);
const dateFormat = new Intl.DateTimeFormat("es-MX", {
  timeZone: salesReportTimeZone, day: "2-digit", month: "2-digit", year: "numeric",
});

// The standard PDF fonts use WinAnsi. Keep Spanish accents and handle unsupported glyphs.
function printable(value: string) {
  return value.normalize("NFC").replace(/\s+/g, " ").trim().replace(/[^ -~\u00a0-\u00ff]/gu, "?");
}

function wrap(value: string, font: PDFFont, size: number, maxWidth: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of printable(value).split(" ")) {
    const candidate = line ? line + " " + word : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const char of word) {
      if (font.widthOfTextAtSize(line + char, size) > maxWidth) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
  }
  lines.push(line);
  return lines;
}

export async function buildRemision(order: Order) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Nota de remisión #" + order.id);
  pdf.setAuthor("Pilas Panasonic Laguna");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([width, height]);
  let top = 0;

  function text(value: string, x: number, y: number, size = 10, font = regular, color = ink) {
    page.drawText(value, { x, y: height - y - size, size, font, color });
  }

  function aligned(value: string, end: number, y: number, size = 10, font = regular) {
    text(value, end - font.widthOfTextAtSize(value, size), y, size, font);
  }

  function box(x: number, y: number, w: number, h: number, fill = false) {
    page.drawRectangle({
      x, y: height - y - h, width: w, height: h, borderColor: ink, borderWidth: 0.75,
      ...(fill && { color: gray }),
    });
  }

  function field(label: string, value: string) {
    const lines = wrap(value, regular, 10, right - left - 105);
    const rowHeight = 10 + lines.length * 13;
    box(left, top, right - left, rowHeight);
    text(label, left + 7, top + 5, 10, bold);
    lines.forEach((line, index) => text(line, left + 94, top + 5 + index * 13));
    top += rowHeight;
  }

  const grid = [left, 92, 355, 464, right];
  function row(h: number, fill = false) {
    for (let col = 0; col < grid.length - 1; col++) {
      box(grid[col], top, grid[col + 1] - grid[col], h, fill);
    }
  }

  function drawHeader() {
    text("ELECTRÓNICA PAMA", left, 32, 19, bold, red);
    text("Pilas Panasonic Laguna", left, 57, 11, bold);
    aligned("NOTA DE REMISIÓN", right, 33, 17, bold);
    aligned("www.pilaspanasoniclaguna.com", right, 57, 10);

    box(left, 83, 276, 45);
    text("PEDIDO", left + 9, 98, 10, bold);
    text("N.º " + order.id, left + 82, 94, 18, bold, red);
    box(322, 83, right - 322, 45);
    text("FECHA", 332, 98, 10, bold);
    aligned(dateFormat.format(order.createdAt), right - 10, 94, 16, bold);
    top = 137;
    field("Nombre", order.customerName);
    field("Dirección", order.shippingAddress ?? "");
    field("Teléfono", order.customerPhone ?? "");
    box(left, top, 276, 24);
    text("Ciudad", left + 7, top + 6, 10, bold);
    box(312, top, right - 312, 24);
    text("R.F.C.", 319, top + 6, 10, bold);
    top += 33;
    row(23, true);
    ["CANT.", "CONCEPTO", "P. UNITARIO", "IMPORTE"].forEach((label, column) =>
      text(label, grid[column] + 7, top + 6, 9, bold));
    top += 23;
  }

  drawHeader();
  for (const item of order.order_items) {
    const concept = [item.products.name, item.products.sku].filter(Boolean).join(" / ");
    const lines = wrap(concept, regular, 10, grid[2] - grid[1] - 14);
    const rowHeight = Math.max(25, 10 + lines.length * 13);
    if (top + rowHeight > 670) {
      page = pdf.addPage([width, height]);
      drawHeader();
    }
    row(rowHeight);
    aligned(String(item.quantity), grid[1] - 7, top + 6);
    lines.forEach((line, index) => text(line, grid[1] + 7, top + 6 + index * 13));
    aligned(formatMx(Number(item.price)), grid[3] - 7, top + 6);
    aligned(formatMx(Number(item.subtotal)), right - 7, top + 6);
    top += rowHeight;
  }
  while (top + 25 <= 670) {
    row(25);
    top += 25;
  }
  box(grid[2], top, grid[3] - grid[2], 29, true);
  box(grid[3], top, right - grid[3], 29);
  text("TOTAL MXN", grid[2] + 7, top + 8, 10, bold);
  aligned(formatMx(Number(order.total)), right - 7, top + 7, 12, bold);
  const status = order.status === "cancelado" ? "PEDIDO CANCELADO" : "Pago: " + (order.paymentStatus ?? "pendiente");
  text(status, left, top + 8, 10, bold, order.status === "cancelado" ? red : ink);
  for (const [x, label] of [[left + 18, "Firma de conformidad"], [342, "Recibido"]] as const) {
    page.drawLine({ start: { x, y: 63 }, end: { x: x + 202, y: 63 }, color: ink, thickness: 0.8 });
    text(label, x + (202 - bold.widthOfTextAtSize(label, 9)) / 2, 736, 9, bold);
  }
  const pages = pdf.getPages();
  pages.forEach((sheet, index) => {
    sheet.drawText(`Pedido #${order.id}  /  Página ${index + 1} de ${pages.length}`, {
      x: left, y: 23, size: 8, font: regular, color: ink,
    });
  });
  return pdf.save();
}

export async function remisionResponse(order: Order, download: boolean) {
  const data = await buildRemision(order);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="remision-${order.id}.pdf"`,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
