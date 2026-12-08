import * as XLSX from "xlsx";
import type {Project, WorkGroup, WorkItem} from "./model.ts";
import {documentRows, groupSubtotalLabel, newProject, numberValue, numericInput, rupiah, summaryRows, uid, unitPrice, workDetails} from "./model.ts";

export function excelWorkbook(project: Project) {
  const rows: (string | number)[][] = [
    ["RENCANA ANGGARAN BIAYA"], ["Proyek", project.name], ["Client", project.client],
    ["Informasi client", project.clientDetails], ["Pekerjaan", project.workDetails],
    ["Tanggal", project.document.date], [],
    ["No", "Item pekerjaan", "Sat", "Volume", "Harga Satuan", "", "", "Jumlah harga", "Jenis Baris"],
    ["", "", "", "", "Material", "Upah & Alat", "Jumlah", "", ""],
  ];
  for (const entry of documentRows(project)) {
    if (entry.kind === "group") {
      const {group, number} = entry;
      rows.push([number, group.name, "", "", "", "", "", "", group.parentId ? "Subkelompok" : "Kelompok"]);
      if (group.description.trim()) {
        group.description.split(/\r?\n/).forEach(line => rows.push(["", line, "", "", "", "", "", "", "Deskripsi Kelompok"]));
      }
      continue;
    }
    if (entry.kind === "subtotal") {
      rows.push(["", groupSubtotalLabel(entry.group), "", "", "", "", "", rupiah(entry.amount), entry.group.parentId ? "Subtotal Kelompok" : "Total Kelompok"]);
      continue;
    }
    const {item, number, childCount, amount} = entry.row;
    if (item.kind) {
      item.description.split(/\r?\n/).forEach((line, index) => rows.push(["", line, "", "", "", "", "", "",
        index ? "Lanjutan Teks" : item.kind === "heading" ? "Judul Bagian" : "Deskripsi Pekerjaan"]));
      continue;
    }
    rows.push(childCount
      ? [number, item.description, "", "", "", "", "", rupiah(amount), "Induk"]
      : [number, item.description, item.unit, numberValue(item.volume), numberValue(item.material), numberValue(item.labor),
        unitPrice(item), amount, item.parentItemId ? "Sub-item" : "Item"]);
    for (const detail of workDetails(item)) {
      detail.split(/\r?\n/).forEach((line, part) => rows.push(["", part ? `    ${line}` : `• ${line}`, "", "", "", "", "", "", part ? "Lanjutan Rincian" : "Rincian Item"]));
    }
  }
  for (const [label, amount] of summaryRows(project)) rows.push(["", "", "", "", "", "", label, amount, "Ringkasan"]);
  if (project.document.notes) project.document.notes.split(/\r?\n/).forEach((note, index) => {
    rows.push([index ? "" : "Catatan", note, "", "", "", "", "", "", index ? "Lanjutan Catatan" : "Catatan"]);
  });
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const textRows = ["Deskripsi Kelompok", "Rincian Item", "Lanjutan Rincian", "Judul Bagian", "Deskripsi Pekerjaan", "Lanjutan Teks", "Catatan", "Lanjutan Catatan", "Kelompok", "Subkelompok"];
  sheet["!merges"] = [...["A8:A9", "B8:B9", "C8:C9", "D8:D9", "E8:G8", "H8:H9", "I8:I9"].map(XLSX.utils.decode_range),
    ...rows.flatMap((row, index) => textRows.includes(String(row[8]))
      ? [{s: {r: index, c: 1}, e: {r: index, c: 7}}]
      : ["Subtotal Kelompok", "Total Kelompok"].includes(String(row[8])) ? [{s: {r: index, c: 1}, e: {r: index, c: 6}}] : []),
  ];
  sheet["!cols"] = [10, 54, 11, 13, 19, 19, 19, 22, 18].map((wch, index) => ({wch, hidden: index === 8}));
  rows.forEach((row, r) => row.forEach((value, c) => {
    if (c >= 4 && c <= 7 && typeof value === "number") {
      sheet[XLSX.utils.encode_cell({r, c})].z = '"Rp" #,##0.00';
    }
  }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "RAB");
  return workbook;
}

export function excelBytes(project: Project): ArrayBuffer {
  return XLSX.write(excelWorkbook(project), {type: "array", bookType: "xlsx", compression: true});
}

const headers = {
  number: /^(no|nomor|kode|item|no item)$/,
  description: /^(uraian|deskripsi|pekerjaan|uraian pekerjaan|nama pekerjaan|deskripsi pekerjaan|description|item description)$/,
  volume: /^(volume|vol|qty|quantity|kuantitas)$/,
  unit: /^(sat|satuan|unit|uom)$/,
  material: /\b(material|bahan)\b/,
  labor: /\b(upah|alat|jasa|labou?r)\b/,
  price: /^(harga satuan|unit price|harga satuan rp)$/,
  kind: /^jenis baris$/,
};
const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
type Column = keyof typeof headers;
type Columns = Partial<Record<Column, number>>;
function readColumns(values: string[]) {
  const cols: Columns = {};
  for (const [key, test] of Object.entries(headers) as [Column, RegExp][]) {
    const index = values.findIndex(value => test.test(normalize(value)));
    if (index >= 0) cols[key] = index;
  }
  return cols;
}
const hasCore = (cols: Columns) => cols.description !== undefined && cols.volume !== undefined && cols.unit !== undefined;
const toDecimal = (value: string) => {
  const clean = value.trim().replace(/^rp\s*/i, "").replace(/\s/g, "");
  const decimal = /^\d{1,3}(?:\.\d{3})+,\d+$/.test(clean) ? clean.replace(/\./g, "") : clean;
  return decimal && numericInput.test(decimal) && Number.isFinite(Number(decimal.replace(",", "."))) ? decimal.replace(",", ".") : undefined;
};
const summary = /^(?:sub\s*total|(?:grand\s+)?total|jumlah(?:\s+harga)?|ppn|pajak|biaya tambahan|pembulatan)(?:\s|$)/i;

export function readExcel(buffer: ArrayBuffer, filename: string) {
  const workbook = XLSX.read(buffer, {type: "array", cellFormula: true, sheetStubs: true, cellStyles: true});
  const project = newProject(filename.replace(/\.xlsx?$/i, ""));
  project.groups = [];
  project.items = [];
  const warnings: string[] = [];
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    if (!sheet["!ref"]) continue;
    const range = XLSX.utils.decode_range(sheet["!ref"]);
    if ((range.e.r - range.s.r + 1) * (range.e.c - range.s.c + 1) > 500000) {
      warnings.push(`${name} — area lembar terlalu besar untuk diproses.`);
      continue;
    }
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {header: 1, defval: "", blankrows: true, raw: true});
    const matrix = rows.map(row => row.map(value => String(value ?? "").trim()));
    const merges = sheet["!merges"] ?? [];
    const standard = matrix.findIndex(row => row[0] === "No" && row[1] === "Item pekerjaan" && row[8] === "Jenis Baris");
    const index = standard >= 0 ? standard : matrix.findIndex((row, i) => {
      const combined = row.map((value, c) => {
        const merged = merges.find(m => m.e.r > m.s.r && m.s.r <= i + range.s.r && m.e.r >= i + range.s.r && m.s.c === c + range.s.c);
        return value || (merged ? matrix[merged.s.r - range.s.r]?.[c] ?? "" : "");
      });
      return hasCore(readColumns(combined));
    });
    if (index < 0) {
      warnings.push(`${name} — header uraian, volume, dan satuan tidak dikenali.`);
      continue;
    }
    const mergedHeader = matrix[index].map((value, c) => {
      const merged = merges.find(m => m.e.r > m.s.r && m.s.r <= index + range.s.r && m.e.r >= index + range.s.r && m.s.c === c + range.s.c);
      return value || (merged ? matrix[merged.s.r - range.s.r]?.[c] ?? "" : "");
    });
    let cols = standard >= 0 ? {number: 0, description: 1, unit: 2, volume: 3, material: 4, labor: 5, price: 6, kind: 8} : readColumns(mergedHeader);
    const next = readColumns(matrix[index + 1] || []);
    const secondPriceHeader = standard >= 0 || (next.description === undefined && (next.material !== undefined || next.labor !== undefined)
      && cols.material === undefined && cols.labor === undefined);
    if (secondPriceHeader && standard < 0) cols = {...cols, ...next};
    if (cols.material === undefined) warnings.push(`${name} — kolom harga material tidak dikenali.`);
    if (cols.labor === undefined) warnings.push(`${name} — kolom upah dan alat tidak dikenali.`);
    let root: WorkGroup | undefined;
    let group: WorkGroup | undefined;
    let lastItem: WorkItem | undefined;
    let lastParent: WorkItem | undefined;
    let hasGroupDescription = false;
    for (let rowIndex = 0; rowIndex < matrix.length; rowIndex++) {
      const row = matrix[rowIndex];
      const rowLabel = `${name}, baris ${rowIndex + range.s.r + 1}`;
      if (rowIndex < index) {
        const [key, value] = row;
        if (key === "Proyek" && value) project.name = value;
        else if (key === "Client" && value) project.client = value;
        else if (key === "Informasi client" && value) project.clientDetails = value;
        else if (key === "Pekerjaan" && value) project.workDetails = value;
        else if (key === "Tanggal" && /^\d{4}-\d{2}-\d{2}$/.test(value ?? "") && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value) project.document.date = value;
        else if (row.some(Boolean) && !/^(rencana|rincian) anggaran biaya$/i.test(key ?? "")) warnings.push(`${rowLabel} — data sebelum header tidak diimpor.`);
        continue;
      }
      if (rowIndex <= index + Number(secondPriceHeader)) continue;
      const formulas: number[] = [];
      for (let c = 0; c < row.length; c++) {
        const cell = sheet[XLSX.utils.encode_cell({r: rowIndex + range.s.r, c: c + range.s.c})];
        if (cell?.f && (cell.v == null || cell.t === "e")) formulas.push(c);
      }
      if (formulas.length) warnings.push(`${rowLabel} — formula tanpa hasil tersimpan atau dengan error.`);
      if (!row.some(Boolean)) continue;
      const get = (key: Column) => row[cols[key] ?? -1] || "";
      const description = get("description");
      const kind = get("kind");
      const itemNumber = get("number");
      const volume = get("volume");
      const unit = get("unit");
      // Only recognize detail rows explicitly marked by RABGo's standardized export.
      const detailColumn = cols.description === undefined ? "" : String(rows[rowIndex][cols.description] ?? "");
      if (standard >= 0 && (kind === "Subtotal Kelompok" || kind === "Total Kelompok")) {
        const subtotalGroup = kind === "Total Kelompok" ? root : group;
        if (subtotalGroup && detailColumn !== groupSubtotalLabel(subtotalGroup)) subtotalGroup.subtotalLabel = detailColumn;
        continue;
      }
      if (standard >= 0 && group && (kind === "Judul Bagian" || kind === "Deskripsi Pekerjaan")) {
        lastItem = {id: uid(), groupId: group.id, number: "", description: detailColumn, volume: "", unit: "", material: "", labor: "", details: [],
          kind: kind === "Judul Bagian" ? "heading" : "description"};
        project.items.push(lastItem);
        lastParent = undefined;
        continue;
      }
      if (standard >= 0 && kind === "Lanjutan Teks" && lastItem?.kind) {
        lastItem.description += "\n" + detailColumn;
        continue;
      }
      if (kind === "Deskripsi Kelompok" && group) {
        group.description += (hasGroupDescription ? "\n" : "") + detailColumn;
        hasGroupDescription = true;
        continue;
      }
      if (kind === "Rincian Item" && lastItem) {
        lastItem.details.push(detailColumn.replace(/^• /, ""));
        continue;
      }
      if (kind === "Lanjutan Rincian" && lastItem?.details.length) {
        lastItem.details[lastItem.details.length - 1] += "\n" + detailColumn.replace(/^    /, "");
        continue;
      }
      if (kind === "Ringkasan" || (!kind && row.some(cell => summary.test(cell)) && !volume && !unit)) {
        warnings.push(`${rowLabel} — ringkasan Excel tidak diterapkan. Total dihitung ulang.`);
        continue;
      }
      if (kind === "Catatan") {
        project.document.notes = standard >= 0 ? detailColumn : description;
        continue;
      }
      if (standard >= 0 && kind === "Lanjutan Catatan") {
        project.document.notes += "\n" + detailColumn;
        continue;
      }
      const mergedLabel = merges.find(m => m.s.r === rowIndex + range.s.r && m.e.c > m.s.c);
      const groupLabel = description || (mergedLabel ? row[mergedLabel.s.c - range.s.c] : "");
      const hasPrice = get("material") || get("labor") || get("price");
      const isItem = kind === "Item" || Boolean(volume || unit) || (standard >= 0 && ["Induk", "Sub-item"].includes(kind));
      const priceFormulaMissing = formulas.some(c => c === cols.material || c === cols.labor || c === cols.price);
      if (groupLabel && !isItem && !hasPrice && !priceFormulaMissing) {
        const nested = kind === "Subkelompok" || /^\d+(?:\.\d+)+\.?$/.test(itemNumber) || (sheet["!rows"]?.[rowIndex + range.s.r]?.level ?? 0) > 0;
        group = {id: uid(), name: groupLabel, parentId: nested ? root?.id ?? "" : "", description: "", ...(standard >= 0 ? {number: itemNumber} : {})};
        lastParent = undefined;
        hasGroupDescription = false;
        lastItem = undefined;
        project.groups.push(group);
        if (!group.parentId) root = group;
        continue;
      }
      const parentRow = standard >= 0 && kind === "Induk";
      const childRow = standard >= 0 && kind === "Sub-item";
      const decimal = parentRow ? "" : toDecimal(volume);
      if (childRow && (!lastParent || lastParent.groupId !== group?.id)) {
        warnings.push(`${rowLabel} — sub-item tanpa induk.`);
        continue;
      }
      const markedItem = kind === "Item" || parentRow || childRow;
      if ((!description && !markedItem) || decimal === undefined || (!unit && !markedItem)) {
        warnings.push(`${rowLabel} — uraian, volume, atau satuan tidak dapat dikenali.`);
        continue;
      }
      if (!group) {
        group = {id: uid(), name, parentId: "", description: ""};
        project.groups.push(group);
        root = group;
      }
      const combined = cols.material === undefined && cols.labor === undefined && Boolean(get("price"));
      const materialRaw = combined ? get("price") : get("material");
      const laborRaw = get("labor");
      const material = toDecimal(materialRaw);
      const labor = toDecimal(laborRaw);
      if (combined) warnings.push(`${rowLabel} — harga satuan gabungan dimasukkan ke material.`);
      if ((materialRaw && material === undefined) || (laborRaw && labor === undefined)) warnings.push(`${rowLabel} — harga yang tidak valid dibiarkan kosong.`);
      const item: WorkItem = {
        id: uid(), groupId: group.id, number: itemNumber, description,
        volume: decimal, unit, material: material ?? "", labor: labor ?? "", details: [],
        ...(standard >= 0 ? {manualNumber: true} : {}),
        ...(childRow && lastParent ? {parentItemId: lastParent.id} : {}),
      };
      project.items.push(item);
      lastItem = item;
      if (!childRow) lastParent = parentRow ? item : undefined;
      const ignored = row.flatMap((value, c) => value && !Object.values(cols).includes(c) && !/^(jumlah harga|total harga|total|amount)$/.test(normalize(mergedHeader[c] || "")) ? [XLSX.utils.encode_col(c + range.s.c)] : []);
      if (ignored.length) warnings.push(`${rowLabel} — kolom ${ignored.join(", ")} tidak dipetakan.`);
    }
  }
  return {project, warnings};
}
