export type WorkItem = {
  id: string; number: string; description: string; volume: string;
  unit: string; material: string; labor: string; groupId: string; details: string[]; parentItemId?: string; manualNumber?: boolean; kind?: "heading" | "description";
};
export type WorkGroup = { id: string; name: string; parentId: string; description: string; number?: string; autoNumber?: boolean; subtotalLabel?: string };
export const defaultColumns = ["number", "description", "unit", "volume", "material", "labor", "unitPrice", "amount"] as const;
export type WorkColumn = typeof defaultColumns[number];
export type Project = {
  columnOrder?: WorkColumn[];
  id: string; name: string; client: string; clientDetails: string; workDetails: string;
  createdAt: string; updatedAt: string; groups: WorkGroup[]; items: WorkItem[];
  document: { date: string; notes: string; orientation: "portrait" | "landscape" };
  costs: { extra: string; service?: string; tax: string; rounding: "none" | "rupiah" | "thousand" };
};
export type StoredData = {version: 1; projects: Project[]};
export const uid = () => crypto.randomUUID();
export const numericInput = /^(?:\d+(?:[.,]\d*)?|[.,]\d+)?$/;
export const numberValue = (value: string) => {
  if (!numericInput.test(value)) return 0;
  const number = Number(value.replace(",", "."));
  return Number.isFinite(number) ? number : 0;
};
const money = (value: number) => {
  if (!Number.isFinite(value)) return 0;
  if (Math.abs(value) >= Number.MAX_SAFE_INTEGER / 100) return value;
  return Math.round((value + Number.EPSILON * Math.abs(value)) * 100) / 100;
};
export const unitPrice = (item: WorkItem) => numberValue(item.material) + numberValue(item.labor);
export const rowTotal = (item: WorkItem) => item.kind ? 0 : money(numberValue(item.volume) * unitPrice(item));
const currency = new Intl.NumberFormat("id-ID", {style: "currency", currency: "IDR", minimumFractionDigits: 0, maximumFractionDigits: 2});
const quantity = new Intl.NumberFormat("id-ID", {maximumFractionDigits: 20});
export const rupiah = (number: number) => currency.format(number);
export const volumeText = (value: string) => quantity.format(numberValue(value));
export function totals(project: Project) {
  const parents = new Set(project.items.map(item => item.parentItemId).filter(Boolean));
  const subtotal = money(project.items.reduce((sum, item) => sum + (parents.has(item.id) ? 0 : rowTotal(item)), 0));
  const extra = money(numberValue(project.costs.extra));
  const service = money(subtotal * (numberValue(project.costs.service ?? "") / 100));
  const afterService = money(subtotal + service);
  const tax = money((afterService + extra) * (numberValue(project.costs.tax) / 100));
  const beforeRounding = money(afterService + extra + tax);
  const step = {none: 0, rupiah: 1, thousand: 1000}[project.costs.rounding];
  const total = step ? Math.round(beforeRounding / step) * step : beforeRounding;
  return {subtotal, service, afterService, extra, tax, rounding: money(total - beforeRounding), total};
}
export const projectTotal = (project: Project) => totals(project).total;
export function summaryRows(project: Project): [string, number][] {
  const {subtotal, service, afterService, extra, tax, total} = totals(project);
  return [
    ["Jumlah pekerjaan", subtotal],
    ...(numberValue(project.costs.service ?? "") ? [
      [`Jasa (${volumeText(project.costs.service ?? "")}%)`, service] as [string, number],
      ["Total setelah jasa", afterService] as [string, number],
    ] : []),
    ...(extra ? [["Biaya tambahan", extra] as [string, number]] : []),
    ...(numberValue(project.costs.tax) ? [[`Pajak (${volumeText(project.costs.tax)}%)`, tax] as [string, number]] : []),
    ...(project.costs.rounding !== "none" ? [["Dibulatkan", total] as [string, number]] : []),
    ["Grand total", total],
  ];
}
export function orderedGroups(project: Project) {
  return project.groups.filter(group => !group.parentId).flatMap(group => [
    group, ...project.groups.filter(child => child.parentId === group.id),
  ]);
}
export function itemChildren(project: Project, id: string) {
  return project.items.filter(item => item.parentItemId === id);
}

function letterSuffix(index: number): string {
  const letter = String.fromCharCode(97 + index % 26);
  return index < 26 ? letter : letterSuffix(Math.floor(index / 26) - 1) + letter;
}

export function workRows(project: Project, groupId: string) {
  const items = project.items.filter(item => item.groupId === groupId);
  let nextNumber = 0;
  return items.filter(item => !item.parentItemId).flatMap(item => {
    if (!item.kind) nextNumber++;
    const number = item.kind ? "" : item.manualNumber || item.number ? item.number : String(nextNumber);
    const children = items.filter(child => child.parentItemId === item.id);
    return [
      {item, number, childCount: children.length, amount: children.length ? money(children.reduce((sum, child) => sum + rowTotal(child), 0)) : rowTotal(item)},
      ...children.map((child, childIndex) => ({
        item: child, number: child.manualNumber || child.number ? child.number : number ? number + letterSuffix(childIndex) : "", childCount: 0, amount: rowTotal(child),
      })),
    ];
  });
}

const romanDigits = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]] as const;
export function groupNumber(project: Project, group: WorkGroup) {
  if (group.number !== undefined || !group.autoNumber) return group.number ?? "";
  const siblings = project.groups.filter(g => g.parentId === group.parentId && (g.autoNumber || g.number !== undefined || g.name !== "Pekerjaan Utama"));
  const index = siblings.findIndex(g => g.id === group.id);
  if (group.parentId) return letterSuffix(index).toUpperCase();
  let remaining = index + 1;
  return romanDigits.map(([value, label]) => {
    const count = Math.floor(remaining / value);
    remaining %= value;
    return label.repeat(count);
  }).join("");
}

export const groupSubtotalLabel = (group: WorkGroup) =>
  group.subtotalLabel || `${group.parentId ? "Subtotal" : "Total"} ${group.name}`;

export function groupSubtotal(project: Project, group: WorkGroup) {
  const groupIds = new Set([group.id, ...project.groups.filter(child => child.parentId === group.id).map(child => child.id)]);
  const parents = new Set(project.items.map(item => item.parentItemId).filter(Boolean));
  return money(project.items.reduce((sum, item) => groupIds.has(item.groupId) && !parents.has(item.id) ? sum + rowTotal(item) : sum, 0));
}

export function newItem(groupId: string, parentItemId?: string): WorkItem {
  return {id: uid(), number: "", description: "", volume: "1", unit: "ls", material: "", labor: "", groupId, details: [], ...(parentItemId ? {parentItemId} : {})};
}
const defaults = (date: string) => ({
  clientDetails: "", workDetails: "",
  document: {date, notes: "", orientation: "landscape" as const},
  costs: {extra: "", tax: "", rounding: "none" as const},
});
export function newProject(name: string, client = ""): Project {
  const group = uid();
  const now = new Date();
  const date = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return {
    ...defaults(date), id: uid(), name: name.trim() || "RAB Tanpa Judul", client,
    createdAt: now.toISOString(), updatedAt: now.toISOString(),
    groups: [{id: group, name: "Pekerjaan Utama", parentId: "", description: ""}], items: [newItem(group)],
  };
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Struktur proyek RABGo tidak valid.");
  return value as Record<string, unknown>;
}
function field<T extends string = string>(value: unknown, key: string, valid?: (s: string) => boolean): T {
  if (typeof value !== "string" || (valid && !valid(value))) throw Error(`Kolom “${key}” pada proyek RABGo tidak valid.`);
  return value as T;
}
const id = (s: string) => Boolean(s.trim());
const timestamp = (s: string) => Number.isFinite(Date.parse(s));
const number = (s: string) => numericInput.test(s) && Number.isFinite(Number(s.replace(",", ".")));
function optionalBoolean(value: unknown, label: string) {
  if (typeof value !== "boolean") throw Error(`Kolom “${label}” pada proyek RABGo tidak valid.`);
  return value;
}
function validateProject(input: unknown, legacy = false, legacyDetails = legacy): Project {
  const p = object(input);
  const fallback = defaults(typeof p.createdAt === "string" ? p.createdAt.slice(0, 10) : "");
  const document = object(legacy ? p.document ?? fallback.document : p.document);
  const costs = object(legacy ? p.costs ?? fallback.costs : p.costs);
  if (!Array.isArray(p.groups) || !Array.isArray(p.items)) throw Error("Daftar kelompok atau item RABGo tidak valid.");
  const groups: WorkGroup[] = p.groups.map(raw => {
    const g = object(raw);
    return {id: field(g.id, "ID kelompok", id), name: field(g.name, "nama kelompok"), parentId: field(legacy ? g.parentId ?? "" : g.parentId, "induk kelompok"), description: field(legacyDetails && g.description === undefined ? "" : g.description, "deskripsi kelompok"),
      ...(g.number === undefined ? {} : {number: field(g.number, "nomor kelompok")}),
      ...(g.subtotalLabel === undefined ? {} : {subtotalLabel: field(g.subtotalLabel, "label subtotal kelompok")}),
      ...(g.autoNumber === undefined ? {} : {autoNumber: optionalBoolean(g.autoNumber, "penomoran kelompok")}),
    };
  });
  const groupIds = new Set(groups.map(g => g.id));
  const roots = new Set(groups.filter(g => !g.parentId).map(g => g.id));
  if (groupIds.size !== groups.length || groups.some(g => g.parentId && !roots.has(g.parentId))) throw Error("Relasi kelompok RABGo tidak valid.");
  const items: WorkItem[] = p.items.map(raw => {
    const x = object(raw);
    const details = legacyDetails && x.details === undefined ? [] : x.details;
    if (!Array.isArray(details)) throw Error("Daftar rincian pekerjaan RABGo tidak valid.");
    return {
      id: field(x.id, "ID item", id), groupId: field(x.groupId, "kelompok item", s => groupIds.has(s)),
      details: details.map(value => field(value, "rincian pekerjaan")),
      ...(x.parentItemId === undefined ? {} : {parentItemId: field(x.parentItemId, "ID item induk", id)}),
      ...(x.manualNumber === undefined ? {} : {manualNumber: optionalBoolean(x.manualNumber, "penomoran item")}),
      ...(x.kind === undefined ? {} : {kind: field<"heading" | "description">(x.kind, "jenis baris", value => value === "heading" || value === "description")}),
      number: field(legacy ? x.number ?? "" : x.number, "nomor item"), description: field(x.description, "uraian"),
      unit: field(x.unit, "satuan"), volume: field(x.volume, "volume", number),
      material: field(x.material, "material", number).replace(",", "."), labor: field(x.labor, "upah dan alat", number).replace(",", "."),
    };
  });
  const itemsById = new Map(items.map(item => [item.id, item]));
  if (itemsById.size !== items.length) throw Error("ID item RABGo duplikat.");
  for (const item of items) {
    if (!item.parentItemId) continue;
    const parent = itemsById.get(item.parentItemId);
    if (item.kind || !parent || parent.kind || parent.parentItemId || parent.groupId !== item.groupId) throw Error("Relasi sub-item RABGo tidak valid.");
  }
  let columnOrder: WorkColumn[] | undefined;
  if (p.columnOrder !== undefined) {
    const columns = p.columnOrder;
    if (!Array.isArray(columns) || columns.length !== defaultColumns.length ||
      defaultColumns.some(column => !columns.includes(column))) throw Error("Urutan kolom RABGo tidak valid.");
    columnOrder = columns as WorkColumn[];
  }
  return {
    id: field(p.id, "ID proyek", id), name: field(p.name, "nama proyek"), client: field(p.client, "client"),
    clientDetails: field(legacy ? p.clientDetails ?? "" : p.clientDetails, "informasi client"),
    workDetails: field(legacy ? p.workDetails ?? "" : p.workDetails, "informasi pekerjaan"),
    createdAt: field(p.createdAt, "tanggal dibuat", timestamp), updatedAt: field(p.updatedAt, "tanggal diubah", timestamp),
    groups, items, ...(columnOrder ? {columnOrder} : {}),
    document: {
      date: field(document.date, "tanggal dokumen", s => s === "" || (/^\d{4}-\d{2}-\d{2}$/.test(s) && timestamp(s) && new Date(s).toISOString().slice(0, 10) === s)),
      notes: field(document.notes, "catatan"),
      orientation: field(document.orientation, "orientasi", s => s === "landscape" || s === "portrait"),
    },
    costs: {
      ...(costs.service === undefined ? {} : {service: field(costs.service, "jasa", number)}),
      extra: field(costs.extra, "biaya tambahan", number).replace(",", "."), tax: field(costs.tax, "pajak", number),
      rounding: field(costs.rounding, "pembulatan", s => ["none", "rupiah", "thousand"].includes(s)),
    },
  };
}
export function validateData(input: unknown): StoredData {
  const data = object(input);
  if (data.version !== 1 || !Array.isArray(data.projects)) throw Error("Format penyimpanan RABGo tidak sesuai.");
  const projects = data.projects.map(p => validateProject(p, true));
  if (new Set(projects.map(p => p.id)).size !== projects.length) throw Error("ID proyek tersimpan duplikat.");
  return {version: 1, projects};
}
export function serializeProject(project: Project) {
  return JSON.stringify({format: "rabgo", schemaVersion: 3, project}, null, 2);
}
export function parseProject(text: string) {
  let parsed: unknown;
  try { parsed = JSON.parse(text.replace(/^\uFEFF/, "")); }
  catch { throw Error("File RABGo rusak atau bukan JSON yang valid."); }
  const file = object(parsed);
  if (file.format !== "rabgo") throw Error("File ini bukan proyek RABGo.");
  if (file.schemaVersion !== 1 && file.schemaVersion !== 2 && file.schemaVersion !== 3) throw Error("Versi file RABGo ini belum didukung.");
  return validateProject(file.project, false, file.schemaVersion === 1);
}

export const workDetails = (item: WorkItem) => item.details.filter(detail => detail.trim());

type WorkRow = ReturnType<typeof workRows>[number];
type DocumentRow =
  | {kind: "group"; group: WorkGroup; number: string}
  | {kind: "item"; row: WorkRow}
  | {kind: "subtotal"; group: WorkGroup; amount: number};

export function documentRows(project: Project): DocumentRow[] {
  const result: DocumentRow[] = [];
  let root: WorkGroup | undefined;
  for (const group of orderedGroups(project)) {
    if (!group.parentId) {
      if (root) result.push({kind: "subtotal", group: root, amount: groupSubtotal(project, root)});
      root = group;
    }
    result.push({kind: "group", group, number: groupNumber(project, group)});
    result.push(...workRows(project, group.id).map(row => ({kind: "item" as const, row})));
    if (group.parentId) result.push({kind: "subtotal", group, amount: groupSubtotal(project, group)});
  }
  if (root) result.push({kind: "subtotal", group: root, amount: groupSubtotal(project, root)});
  return result;
}
