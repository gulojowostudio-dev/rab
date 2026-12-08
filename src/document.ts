import {orderedGroups, rowTotal, rupiah, summaryRows, unitPrice, volumeText, workDetails} from "./model";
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
  const descriptionWidth = width - 2 * margin - 100;
  const body = orderedGroups(project).flatMap(group => [
    [{content: (group.parentId ? "    " : "") + group.name, colSpan: 6, styles: {fillColor: "#eaf3ee", fontStyle: "bold" as const}}],
    ...(group.description.trim() ? [[{content: group.description, colSpan: 6, styles: {fillColor: "#f5f8f6"}}]] : []),
    ...project.items.filter(item => item.groupId === group.id).map((item, index) => [
      item.number || String(index + 1), [item.description || "—", ...workDetails(item).map(detail => `• ${detail.replace(/\r?\n/g, "\n  ")}`)].join("\n"), volumeText(item.volume), item.unit,
      rupiah(unitPrice(item)), rupiah(rowTotal(item)),
    ]),
  ]);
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
    head: [["No", "Uraian Pekerjaan", "Vol.", "Sat.", "Harga Satuan", "Jumlah Harga"]],
    body, theme: "grid", rowPageBreak: "avoid",
    styles: {fontSize: 8, overflow: "linebreak", cellPadding: 2},
    headStyles: {fillColor: "#176447"},
    columnStyles: {
      0: {cellWidth: 13}, 1: {cellWidth: descriptionWidth}, 2: {cellWidth: 13, halign: "right"},
      3: {cellWidth: 12}, 4: {cellWidth: 30, halign: "right"}, 5: {cellWidth: 32, halign: "right"},
    },
  });
  autoTable(pdf, {
    margin: {left: margin, right: margin, top: 13, bottom: 15},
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
