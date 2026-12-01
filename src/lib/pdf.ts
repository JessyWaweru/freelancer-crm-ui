/**
 * Turns a fixed-width layout (see InvoicePdf) into a real A4 PDF file, in the browser.
 * Page breaks fall between elements marked data-pdf-row, never through them.
 * The libraries are loaded on first use so they don't slow down the rest of the app.
 */
export async function renderPdf(el: HTMLElement, filename: string): Promise<File> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
  await document.fonts?.ready;

  const root = el.getBoundingClientRect();
  const cssW = root.width;
  const rows = Array.from(el.querySelectorAll<HTMLElement>("[data-pdf-row]")).map((r) => {
    const b = r.getBoundingClientRect();
    return { top: b.top - root.top, bottom: b.bottom - root.top };
  });

  const canvas = await html2canvas(el, { scale: 2, backgroundColor: "#ffffff", useCORS: true, windowWidth: 1100 });
  const k = canvas.width / cssW; // canvas pixels per CSS pixel
  const cssH = canvas.height / k;

  const pdf = new jsPDF({ unit: "pt", format: "a4", compress: true });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const pagePx = (cssW * pageH) / pageW; // CSS px that fit on one page
  const topPad = 36; // breathing room at the top of pages 2+

  let start = 0;
  for (let page = 0; start < cssH - 1; page++) {
    const room = pagePx - (page ? topPad : 0);
    let end = Math.min(cssH, start + room);
    if (end < cssH) {
      // Move the break up to the top of any row it would cut through.
      const cut = rows.find((r) => r.top > start + 40 && r.top < end && r.bottom > end);
      if (cut) end = cut.top;
    }
    const sy = Math.round(start * k);
    const sh = Math.round(end * k) - sy;
    const slice = document.createElement("canvas");
    slice.width = canvas.width;
    slice.height = sh;
    slice.getContext("2d")!.drawImage(canvas, 0, sy, canvas.width, sh, 0, 0, canvas.width, sh);
    if (page > 0) pdf.addPage();
    const y = page ? (topPad * pageW) / cssW : 0;
    pdf.addImage(slice.toDataURL("image/jpeg", 0.94), "JPEG", 0, y, pageW, (sh * pageW) / canvas.width);
    start = end;
  }

  return new File([pdf.output("blob")], filename, { type: "application/pdf" });
}

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** True on phones (and some desktops) that can share a file to WhatsApp, Mail, etc. */
export function canShareFiles() {
  try {
    const probe = new File([""], "x.pdf", { type: "application/pdf" });
    return typeof navigator.share === "function" && !!navigator.canShare?.({ files: [probe] });
  } catch {
    return false;
  }
}
