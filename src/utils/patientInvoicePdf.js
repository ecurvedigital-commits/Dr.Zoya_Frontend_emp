import clinicLogoUrl from "../assets/clinic-logo.png";

function pdfMoney(val) {
  if (val == null || Number.isNaN(Number(val))) return "—";
  return `Rs. ${Number(val).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtInr(val) {
  return `₹${Number(val || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtDate(d) {
  if (!d) return "—";
  const parsed = new Date(`${String(d).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return String(d);
  return parsed.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatInvoiceMethodLabel(p, useSymbol = false) {
  const sym = useSymbol ? "₹" : "Rs. ";
  if (p?.paymentMethod === "split" && p.paymentSplit) {
    const parts = [];
    if (Number(p.paymentSplit.cash) > 0) parts.push(`Cash ${sym}${Number(p.paymentSplit.cash).toLocaleString("en-IN")}`);
    if (Number(p.paymentSplit.upi_qr) > 0) parts.push(`UPI ${sym}${Number(p.paymentSplit.upi_qr).toLocaleString("en-IN")}`);
    if (Number(p.paymentSplit.card) > 0) parts.push(`Card ${sym}${Number(p.paymentSplit.card).toLocaleString("en-IN")}`);
    if (parts.length) return `Split (${parts.join(" + ")})`;
  }
  return p?.paymentMethod === "upi_qr" ? "UPI / QR" : String(p?.paymentMethod || "").toUpperCase();
}

let cachedLogoDataUrl = null;
async function loadLogoPng() {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = clinicLogoUrl;
    });
    const w = img.naturalWidth || 1024;
    const h = img.naturalHeight || 341;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    cachedLogoDataUrl = canvas.toDataURL("image/png");
    return cachedLogoDataUrl;
  } catch {
    return null;
  }
}

export async function exportPatientInvoicePdf({
  clinicName = "DNA Skin & Dental Clinic",
  preparedBy = "Clinic Staff",
  patient,
  invoice,
  returnBlob = false,
}) {
  const [{ jsPDF }, { default: autoTable }, logoPng] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    loadLogoPng(),
  ]);

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 11;
  const contentW = pageWidth - margin * 2;
  const docRef = invoice.invoiceNumber || "INVOICE";

  if (logoPng) {
    doc.addImage(logoPng, "PNG", margin, 10.5, 48, 16);
  } else {
    doc.setFont("times", "bold");
    doc.setFontSize(15.5);
    doc.setTextColor(15, 23, 42);
    doc.text(clinicName.toUpperCase(), margin, 19.2);
  }

  const metaW = 68;
  const metaX = pageWidth - margin - metaW;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.rect(metaX, 11, metaW, 15, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text("INVOICE NO.", metaX + 2.5, 15);
  doc.text("INVOICE DATE", metaX + 2.5, 19.3);
  doc.text("STATUS", metaX + 2.5, 23.6);

  doc.setFont("helvetica", "normal");
  doc.setTextColor(15, 23, 42);
  doc.text(docRef, metaX + metaW - 2.5, 15, { align: "right" });
  doc.text(fmtDate(invoice.invoiceDate), metaX + metaW - 2.5, 19.3, { align: "right" });
  doc.text(String(invoice.paymentStatus || "UNPAID").toUpperCase(), metaX + metaW - 2.5, 23.6, { align: "right" });

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.line(margin, 29, pageWidth - margin, 29);

  doc.setFont("times", "bold");
  doc.setFontSize(13);
  doc.text("PATIENT TREATMENT INVOICE & PAYMENT RECEIPT", margin, 36.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.text(`Patient: ${patient.fullName} (${patient.patientCode})   |   Phone: ${patient.phone || "—"}`, margin, 42);
  if (invoice.doctorName) doc.text(`Doctor / Department: ${invoice.doctorName} (${invoice.department || "Dental"})`, margin, 46.5);

  const itemRows = (invoice.items || []).map((it, idx) => [
    String(idx + 1),
    it.name,
    it.category || "Procedure",
    String(it.quantity),
    pdfMoney(it.unitPrice),
    pdfMoney(it.lineTotal),
  ]);
  itemRows.push(["", "Subtotal", "", "", "", pdfMoney(invoice.subtotal)]);
  if ((invoice.discountAmount || 0) > 0) {
    itemRows.push(["", `Discount (${invoice.discountPercent}%)`, "", "", "", `- ${pdfMoney(invoice.discountAmount)}`]);
  }
  itemRows.push(["", "GRAND TOTAL", "", "", "", pdfMoney(invoice.grandTotal)]);
  itemRows.push(["", "TOTAL PAID TO DATE", "", "", "", pdfMoney(invoice.paidAmount)]);
  itemRows.push(["", "PENDING BALANCE DUE", "", "", "", pdfMoney(invoice.balanceDue)]);

  autoTable(doc, {
    startY: 51,
    head: [["#", "Procedure / Service", "Category", "Qty", "Rate", "Amount"]],
    body: itemRows,
    tableWidth: contentW,
    margin: { left: margin, right: margin, bottom: 40 },
    theme: "grid",
    styles: { fontSize: 7.8, cellPadding: 2.2, lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 10 }, 3: { halign: "right", cellWidth: 14 }, 4: { halign: "right", cellWidth: 28 }, 5: { halign: "right", cellWidth: 32 } },
  });

  if ((invoice.payments || []).length > 0) {
    autoTable(doc, {
      startY: (doc.lastAutoTable?.finalY || 110) + 6,
      head: [["Receipt #", "Paid Date", "Method", "Reference / Note", "Collected By", "Amount Paid"]],
      body: invoice.payments.map((p) => [
        p.paymentNumber,
        fmtDate(p.paidDate),
        formatInvoiceMethodLabel(p, false),
        [p.note, p.paymentReference].filter(Boolean).join(" · ") || "—",
        p.collectedBy?.name || "—",
        pdfMoney(p.amount),
      ]),
      tableWidth: contentW,
      margin: { left: margin, right: margin, bottom: 40 },
      theme: "grid",
      styles: { fontSize: 7.4, cellPadding: 2, lineColor: [203, 213, 225], lineWidth: 0.2 },
      headStyles: { fillColor: [4, 120, 87], textColor: [255, 255, 255], fontStyle: "bold" },
      columnStyles: { 5: { halign: "right", fontStyle: "bold" } },
    });
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(`${clinicName} · ${docRef} · Prepared by ${preparedBy}`, margin, pageHeight - 9.2);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 9.2, { align: "right" });
  }

  const filename = `${docRef}-${patient.patientCode}.pdf`;
  if (returnBlob) {
    return { blob: doc.output("blob"), filename };
  }
  doc.save(filename);
  return { filename };
}

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function printPatientInvoiceReceipt({
  clinicName = "DNA Skin & Dental Clinic",
  preparedBy = "Clinic Staff",
  patient,
  invoice,
}) {
  if (!invoice || !patient) return;
  const logoPng = await loadLogoPng();

  const itemRows = (invoice.items || [])
    .map(
      (it, idx) => `
      <tr>
        <td class="num">${idx + 1}</td>
        <td><b>${esc(it.name)}</b><div class="sub">${esc(it.category || "Procedure")}</div></td>
        <td class="num">${esc(it.quantity)}</td>
        <td class="num">${fmtInr(it.unitPrice)}</td>
        <td class="num"><b>${fmtInr(it.lineTotal)}</b></td>
      </tr>`,
    )
    .join("");

  const payRows = (invoice.payments || [])
    .map(
      (p) => `
      <tr>
        <td class="mono">${esc(p.paymentNumber)}</td>
        <td>${esc(fmtDate(p.paidDate))}</td>
        <td>${esc(formatInvoiceMethodLabel(p, true))}</td>
        <td>${esc(p.collectedBy?.name || "—")}</td>
        <td>${esc([p.note, p.paymentReference].filter(Boolean).join(" · ") || "—")}</td>
        <td class="num"><b>${fmtInr(p.amount)}</b></td>
      </tr>`,
    )
    .join("");

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Invoice - ${esc(invoice.invoiceNumber)}</title>
  <style>
    @page { margin: 8mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif; color: #0f172a; background: #fff; font-size: 12px; }
    .sheet { max-width: 720px; margin: 0 auto; padding: 6px; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; border-bottom: 2px solid #0f172a; padding-bottom: 8px; }
    .logo { height: 46px; width: auto; object-fit: contain; }
    .meta { text-align: right; font-size: 11px; color: #475569; }
    .meta b { color: #0f172a; }
    .title { font-size: 14px; font-weight: 800; margin: 10px 0 6px; }
    .pat-box { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 12px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; font-size: 11px; margin-bottom: 8px; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 11px; }
    th { background: #0f172a; color: #fff; text-align: left; padding: 6px 7px; font-size: 10px; text-transform: uppercase; }
    td { padding: 6px 7px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .mono { font-family: ui-monospace, monospace; font-size: 10.5px; }
    .sub { font-size: 10px; color: #64748b; }
    .totals { width: 270px; margin-left: auto; margin-top: 8px; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; font-size: 11.5px; }
    .trow { display: flex; justify-content: space-between; margin: 3px 0; }
    .trow.grand { border-top: 1px dashed #94a3b8; padding-top: 5px; margin-top: 5px; font-weight: 800; font-size: 13px; }
    .trow.due { color: #be123c; font-weight: 800; }
    .trow.paid { color: #047857; font-weight: 700; }
    .sec-h { margin-top: 12px; font-size: 11px; font-weight: 800; text-transform: uppercase; color: #334155; }
    .foot { margin-top: 16px; border-top: 1px solid #cbd5e1; padding-top: 8px; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div>${logoPng ? `<img src="${logoPng}" class="logo" alt="${esc(clinicName)}" />` : `<b>${esc(clinicName)}</b>`}</div>
      <div class="meta">
        <div>Invoice #: <b>${esc(invoice.invoiceNumber)}</b></div>
        <div>Date: <b>${esc(fmtDate(invoice.invoiceDate))}</b></div>
        <div>Status: <b>${esc(String(invoice.paymentStatus || "UNPAID").toUpperCase())}</b></div>
      </div>
    </div>
    <div class="title">PATIENT TREATMENT INVOICE &amp; RECEIPT</div>
    <div class="pat-box">
      <div><b>Patient:</b> ${esc(patient.fullName)} (${esc(patient.patientCode)})</div>
      <div><b>Phone:</b> ${esc(patient.phone || "—")}</div>
      <div><b>Doctor:</b> ${esc(invoice.doctorName || "Clinic")}</div>
      <div><b>Department:</b> ${esc(invoice.department || "Dental")}</div>
    </div>
    <table>
      <thead><tr><th class="num">#</th><th>Procedure / Service</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead>
      <tbody>${itemRows}</tbody>
    </table>
    <div class="totals">
      <div class="trow"><span>Subtotal</span><span>${fmtInr(invoice.subtotal)}</span></div>
      ${(invoice.discountAmount || 0) > 0 ? `<div class="trow"><span>Discount (${esc(invoice.discountPercent)}%)</span><span>- ${fmtInr(invoice.discountAmount)}</span></div>` : ""}
      <div class="trow grand"><span>Grand Total</span><span>${fmtInr(invoice.grandTotal)}</span></div>
      <div class="trow paid"><span>Total Paid</span><span>${fmtInr(invoice.paidAmount)}</span></div>
      <div class="trow due"><span>Balance Due</span><span>${fmtInr(invoice.balanceDue)}</span></div>
    </div>
    ${
      payRows
        ? `<div class="sec-h">Date-Wise Payment History</div>
           <table><thead><tr><th>Receipt #</th><th>Paid Date</th><th>Method / Split</th><th>Collected By</th><th>Note / Ref</th><th class="num">Amount</th></tr></thead><tbody>${payRows}</tbody></table>`
        : ""
    }
    <div class="foot">
      <span>Prepared by: ${esc(preparedBy)}</span>
      <span>${esc(clinicName)} · Thank you!</span>
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 500);
  };
  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    cleanup();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  const triggerPrint = () => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.onafterprint = cleanup;
      iframe.contentWindow.print();
    } finally {
      window.setTimeout(cleanup, 60000);
    }
  };
  const images = doc.images;
  if (images && images.length > 0 && !images[0].complete) {
    images[0].onload = triggerPrint;
    images[0].onerror = triggerPrint;
  } else {
    window.setTimeout(triggerPrint, 80);
  }
}
