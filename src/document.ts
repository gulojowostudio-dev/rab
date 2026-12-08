import type {RowInput} from "jspdf-autotable";
import {documentRows, groupSubtotalLabel, numberValue, rupiah, summaryRows, unitPrice, volumeText, workDetails} from "./model";
import type {Project} from "./model";

export function filename(project: Project, extension: string) {
  const name = project.name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").trim().slice(0, 60).replace(/[. ]+$/, "");
  return `RAB-${name || "Proyek"}.${extension}`;
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function pdfBlob(project: Project) {
  const [{jsPDF}, {autoTable}] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const pdf = new jsPDF({orientation: project.document.orientation, format: "a4", compress: true, putOnlyUsedFonts: true});
  pdf.setProperties({title: `Rencana Anggaran Biaya - ${project.name}`});
  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();
  const margin = 13;
  const priceWidth = project.document.orientation === "landscape" ? 26 : 22;
  const descriptionWidth = width - 2 * margin - 39 - 4 * priceWidth;
  const body = documentRows(project).flatMap<RowInput>(entry => {
    if (entry.kind === "group") {
      const {group, number} = entry;
      const heading = {fillColor: group.parentId ? "#f0f5f1" : "#e2f0e7", fontStyle: "bold" as const};
      return [
        [{content: number, styles: heading}, {content: group.name, colSpan: 7, styles: heading}],
        ...(group.description.trim() ? [["", {content: group.description, colSpan: 7, styles: {fillColor: "#f5f8f6"}}]] : []),
      ];
    }
    if (entry.kind === "subtotal") return [[
      {content: groupSubtotalLabel(entry.group), colSpan: 7, styles: {fontStyle: "bold" as const}},
      {content: rupiah(entry.amount), styles: {fontStyle: "bold" as const, halign: "right" as const}},
    ]];
    const {item, number, childCount, amount} = entry.row;
    if (item.kind) return [["", {content: item.description, colSpan: 7, styles: {fontStyle: item.kind === "heading" ? "bold" as const : "normal" as const}}]];
    const label = [item.description || "—", ...workDetails(item).map(detail => `• ${detail.replace(/\r?\n/g, "\n  ")}`)].join("\n");
    if (childCount) return [[number, {content: label, colSpan: 6}, rupiah(amount)]];
    return [[number, item.parentItemId ? `  ${label}` : label, item.unit, volumeText(item.volume),
      rupiah(numberValue(item.material)), rupiah(numberValue(item.labor)), rupiah(unitPrice(item)), rupiah(amount)]];
  });
  const metadata = [
    ["Proyek", project.name], ["Client", project.client], ["Informasi client", project.clientDetails],
    ["Pekerjaan", project.workDetails], ["Tanggal dokumen", project.document.date],
  ].filter(([, value]) => value);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(17);
  pdf.setTextColor("#176447");
  pdf.text("RENCANA ANGGARAN BIAYA", margin, 18);
  autoTable(pdf, {
    startY: 23, margin: {left: margin, right: margin, top: 13, bottom: 15},
    theme: "plain", body: metadata, styles: {fontSize: 9, overflow: "linebreak"},
    columnStyles: {0: {cellWidth: 34, fontStyle: "bold"}},
  });
  autoTable(pdf, {
    margin: {left: margin, right: margin, top: 13, bottom: 15}, showHead: "everyPage",
    head: [
      [
        {content: "No", rowSpan: 2}, {content: "Item pekerjaan", rowSpan: 2},
        {content: "Sat", rowSpan: 2}, {content: "Volume", rowSpan: 2},
        {content: "Harga Satuan", colSpan: 3, styles: {halign: "center"}},
        {content: "Jumlah harga", rowSpan: 2},
      ],
      ["Material", "Upah & Alat", "Jumlah"],
    ],
    body, theme: "grid", rowPageBreak: "avoid",
    styles: {fontSize: 8, overflow: "linebreak", cellPadding: 2},
    headStyles: {fillColor: "#176447"},
    columnStyles: {
      0: {cellWidth: 12}, 1: {cellWidth: descriptionWidth}, 2: {cellWidth: 12},
      3: {cellWidth: 15, halign: "right"}, 4: {cellWidth: priceWidth, halign: "right"},
      5: {cellWidth: priceWidth, halign: "right"}, 6: {cellWidth: priceWidth, halign: "right"},
      7: {cellWidth: priceWidth, halign: "right"},
    },
  });
  autoTable(pdf, {
    margin: {left: Math.max(margin, width - margin - 105), right: margin, top: 13, bottom: 15},
    tableWidth: Math.min(105, width - 2 * margin),
    body: summaryRows(project).map(([label, amount]) => [label, rupiah(amount)]),
    theme: "plain", styles: {fontSize: 9}, columnStyles: {1: {halign: "right"}},
    didParseCell: ({cell, row, table}) => {
      if (row.index === table.body.length - 1) {
        cell.styles.fillColor = "#176447";
        cell.styles.textColor = "#ffffff";
        cell.styles.fontStyle = "bold";
      }
    },
  });
  if (project.document.notes) {
    autoTable(pdf, {
      margin: {left: margin, right: margin, top: 13, bottom: 15},
      head: [["Catatan"]], body: [[project.document.notes]],
      headStyles: {fillColor: "#176447"}, styles: {fontSize: 9, overflow: "linebreak"},
    });
  }
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor("#50675c");
    pdf.text(`RABGo  |  ${page} / ${pages}`, width - margin, height - 7, {align: "right"});
  }
  return pdf.output("blob");
}
