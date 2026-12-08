import * as XLSX from "xlsx";
import type {Project, WorkGroup, WorkItem} from "./model.ts";
import {newProject, numberValue, numericInput, orderedGroups, rowTotal, summaryRows, uid, unitPrice, workDetails} from "./model.ts";

export function excelWorkbook(project: Project) {
  const rows: (string | number)[][] = [
    ["RENCANA ANGGARAN BIAYA"], ["Proyek", project.name], ["Client", project.client],
    ["Informasi client", project.clientDetails], ["Pekerjaan", project.workDetails],
    ["Tanggal", project.document.date], [],
    ["No", "Uraian Pekerjaan", "Volume", "Satuan", "Material / Satuan", "Upah & Alat / Satuan", "Harga Satuan", "Jumlah Harga", "Jenis Baris"],
  ];
  for (const group of orderedGroups(project)) {
    rows.push(["", group.name, "", "", "", "", "", "", group.parentId ? "Subkelompok" : "Kelompok"]);
    if (group.description.trim()) {
      group.description.split(/\r?\n/).forEach(line => rows.push(["", line, "", "", "", "", "", "", "Deskripsi Kelompok"]));
    }
    project.items.filter(x => x.groupId === group.id).forEach((item, index) => {
      rows.push([item.number || String(index + 1), item.description, numberValue(item.volume),
        item.unit, numberValue(item.material), numberValue(item.labor), unitPrice(item), rowTotal(item), "Item"]);
      for (const detail of workDetails(item)) {
        detail.split(/\r?\n/).forEach((line, part) => rows.push(["", part ? `    ${line}` : `• ${line}`, "", "", "", "", "", "", part ? "Lanjutan Rincian" : "Rincian Item"]));
      }
    });
  }
  for (const [label, amount] of summaryRows(project)) rows.push(["", "", "", "", "", "", label, amount, "Ringkasan"]);
  if (project.document.notes) rows.push(["", project.document.notes, "", "", "", "", "", "", "Catatan"]);
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet["!merges"] = rows.flatMap((row, index) =>
    ["Deskripsi Kelompok", "Rincian Item", "Lanjutan Rincian"].includes(String(row[8]))
      ? [{s: {r: index, c: 1}, e: {r: index, c: 7}}] : [],
  );
  sheet["!cols"] = [8, 48, 12, 12, 20, 20, 20, 20, 16].map(wch => ({wch}));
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
    const index = matrix.findIndex((row, i) => {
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
    let cols = readColumns(mergedHeader);
    const next = readColumns(matrix[index + 1] || []);
    const secondPriceHeader = next.description === undefined && (next.material !== undefined || next.labor !== undefined)
      && cols.material === undefined && cols.labor === undefined;
    if (secondPriceHeader) cols = {...cols, ...next};
    if (cols.material === undefined) warnings.push(`${name} — kolom harga material tidak dikenali.`);
    if (cols.labor === undefined) warnings.push(`${name} — kolom upah dan alat tidak dikenali.`);
    let root: WorkGroup | undefined;
    let group: WorkGroup | undefined;
    let lastItem: WorkItem | undefined;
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
        project.document.notes = description;
        continue;
      }
      const mergedLabel = merges.find(m => m.s.r === rowIndex + range.s.r && m.e.c > m.s.c);
      const groupLabel = description || (mergedLabel ? row[mergedLabel.s.c - range.s.c] : "");
      const hasPrice = get("material") || get("labor") || get("price");
      const isItem = kind === "Item" || Boolean(volume || unit);
      const priceFormulaMissing = formulas.some(c => c === cols.material || c === cols.labor || c === cols.price);
      if (groupLabel && !isItem && !hasPrice && !priceFormulaMissing) {
        const nested = kind === "Subkelompok" || /^\d+(?:\.\d+)+\.?$/.test(itemNumber) || (sheet["!rows"]?.[rowIndex + range.s.r]?.level ?? 0) > 0;
        group = {id: uid(), name: groupLabel, parentId: nested ? root?.id ?? "" : "", description: ""};
        hasGroupDescription = false;
        lastItem = undefined;
        project.groups.push(group);
        if (!group.parentId) root = group;
        continue;
      }
      const decimal = toDecimal(volume);
      if ((!description && kind !== "Item") || decimal === undefined || (!unit && kind !== "Item")) {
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
      };
      project.items.push(item);
      lastItem = item;
      const ignored = row.flatMap((value, c) => value && !Object.values(cols).includes(c) && !/^(jumlah harga|total harga|total|amount)$/.test(normalize(mergedHeader[c] || "")) ? [XLSX.utils.encode_col(c + range.s.c)] : []);
      if (ignored.length) warnings.push(`${rowLabel} — kolom ${ignored.join(", ")} tidak dipetakan.`);
    }
  }
  return {project, warnings};
}
