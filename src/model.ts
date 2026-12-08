export type WorkItem = {
  id: string; number: string; description: string; volume: string;
  unit: string; material: string; labor: string; groupId: string; details: string[];
};
export type WorkGroup = { id: string; name: string; parentId: string; description: string };
export type Project = {
  id: string; name: string; client: string; clientDetails: string; workDetails: string;
  createdAt: string; updatedAt: string; groups: WorkGroup[]; items: WorkItem[];
  document: { date: string; notes: string; orientation: "portrait" | "landscape" };
  costs: { extra: string; tax: string; rounding: "none" | "rupiah" | "thousand" };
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
export const rowTotal = (item: WorkItem) => money(numberValue(item.volume) * unitPrice(item));
const currency = new Intl.NumberFormat("id-ID", {style: "currency", currency: "IDR", minimumFractionDigits: 0, maximumFractionDigits: 2});
const quantity = new Intl.NumberFormat("id-ID", {maximumFractionDigits: 20});
export const rupiah = (number: number) => currency.format(number);
export const volumeText = (value: string) => quantity.format(numberValue(value));
export function totals(project: Project) {
  const subtotal = money(project.items.reduce((sum, item) => sum + rowTotal(item), 0));
  const extra = money(numberValue(project.costs.extra));
  const tax = money((subtotal + extra) * (numberValue(project.costs.tax) / 100));
  const beforeRounding = money(subtotal + extra + tax);
  const step = {none: 0, rupiah: 1, thousand: 1000}[project.costs.rounding];
  const total = step ? Math.round(beforeRounding / step) * step : beforeRounding;
  return {subtotal, extra, tax, rounding: money(total - beforeRounding), total};
}
export const projectTotal = (project: Project) => totals(project).total;
export function summaryRows(project: Project): [string, number][] {
  const {subtotal, extra, tax, rounding, total} = totals(project);
  return [
    ["Subtotal", subtotal],
    ...(extra ? [["Biaya tambahan", extra] as [string, number]] : []),
    ...(numberValue(project.costs.tax) ? [[`Pajak (${volumeText(project.costs.tax)}%)`, tax] as [string, number]] : []),
    ...(rounding ? [["Pembulatan", rounding] as [string, number]] : []),
    ["Grand total", total],
  ];
}
export function orderedGroups(project: Project) {
  return project.groups.filter(group => !group.parentId).flatMap(group => [
    group, ...project.groups.filter(child => child.parentId === group.id),
  ]);
}
export function newItem(groupId: string): WorkItem {
  return {id: uid(), number: "", description: "", volume: "1", unit: "ls", material: "", labor: "", groupId, details: []};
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
function validateProject(input: unknown, legacy = false, legacyDetails = legacy): Project {
  const p = object(input);
  const fallback = defaults(typeof p.createdAt === "string" ? p.createdAt.slice(0, 10) : "");
  const document = object(legacy ? p.document ?? fallback.document : p.document);
  const costs = object(legacy ? p.costs ?? fallback.costs : p.costs);
  if (!Array.isArray(p.groups) || !Array.isArray(p.items)) throw Error("Daftar kelompok atau item RABGo tidak valid.");
  const groups: WorkGroup[] = p.groups.map(raw => {
    const g = object(raw);
    return {id: field(g.id, "ID kelompok", id), name: field(g.name, "nama kelompok"), parentId: field(legacy ? g.parentId ?? "" : g.parentId, "induk kelompok"), description: field(legacyDetails && g.description === undefined ? "" : g.description, "deskripsi kelompok")};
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
      number: field(legacy ? x.number ?? "" : x.number, "nomor item"), description: field(x.description, "uraian"),
      unit: field(x.unit, "satuan"), volume: field(x.volume, "volume", number),
      material: field(x.material, "material", number).replace(",", "."), labor: field(x.labor, "upah dan alat", number).replace(",", "."),
    };
  });
  if (new Set(items.map(x => x.id)).size !== items.length) throw Error("ID item RABGo duplikat.");
  return {
    id: field(p.id, "ID proyek", id), name: field(p.name, "nama proyek"), client: field(p.client, "client"),
    clientDetails: field(legacy ? p.clientDetails ?? "" : p.clientDetails, "informasi client"),
    workDetails: field(legacy ? p.workDetails ?? "" : p.workDetails, "informasi pekerjaan"),
    createdAt: field(p.createdAt, "tanggal dibuat", timestamp), updatedAt: field(p.updatedAt, "tanggal diubah", timestamp),
    groups, items,
    document: {
      date: field(document.date, "tanggal dokumen", s => s === "" || (/^\d{4}-\d{2}-\d{2}$/.test(s) && timestamp(s) && new Date(s).toISOString().slice(0, 10) === s)),
      notes: field(document.notes, "catatan"),
      orientation: field(document.orientation, "orientasi", s => s === "landscape" || s === "portrait"),
    },
    costs: {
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
  return JSON.stringify({format: "rabgo", schemaVersion: 2, project}, null, 2);
}
export function parseProject(text: string) {
  let parsed: unknown;
  try { parsed = JSON.parse(text.replace(/^\uFEFF/, "")); }
  catch { throw Error("File RABGo rusak atau bukan JSON yang valid."); }
  const file = object(parsed);
  if (file.format !== "rabgo") throw Error("File ini bukan proyek RABGo.");
  if (file.schemaVersion !== 1 && file.schemaVersion !== 2) throw Error("Versi file RABGo ini belum didukung.");
  return validateProject(file.project, false, file.schemaVersion === 1);
}

export const workDetails = (item: WorkItem) => item.details.filter(detail => detail.trim());
