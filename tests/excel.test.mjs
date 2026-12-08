import test from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import {readExcel, excelBytes} from "../src/export.ts";

test("preview Excel membaca dua lembar, header bertingkat, kelompok, harga, dan hasil formula", () => {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ["No", "Uraian Pekerjaan", "Satuan", "Volume", "Harga Satuan", "", "Keterangan"],
    ["", "", "", "", "Material", "Upah & Alat"],
    ["A", "GEDUNG UTAMA"],
    ["1.1", "DINDING"],
    ["1.1.3", "Pengecatan dinding pada area yang memerlukan deskripsi panjang", "m² malam", 2.5, 250.75, 100.5, "Periksa lokasi"],
    [],
    ["1.1.4", "Baris rusak", "m²", "belum diukur", 5, 10],
  ]);
  sheet["!merges"] = ["A1:A2", "B1:B2", "C1:C2", "D1:D2", "E1:F1"].map(XLSX.utils.decode_range);
  sheet.E5.f = "200+50.75";
  XLSX.utils.book_append_sheet(workbook, sheet, "Pengecatan");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ["Description", "Qty", "Unit", "Unit price"],
    ["Perancah", 1.5, "set khusus", 950],
  ]), "Pendukung");
  const {project, warnings} = readExcel(XLSX.write(workbook, {type: "array", bookType: "xlsx"}), "Uji.xlsx");
  assert.equal(project.items.length, 2);
  assert.equal(project.groups[1].parentId, project.groups[0].id);
  assert.deepEqual(
    project.items.map(({number, volume, unit, material, labor}) => [number, volume, unit, material, labor]),
    [["1.1.3", "2.5", "m² malam", "250.75", "100.5"], ["", "1.5", "set khusus", "950", ""]],
  );
  assert.ok(warnings.some(w => w.includes("kolom G")));
  assert.ok(warnings.some(w => w.includes("baris 7")));
  assert.ok(warnings.some(w => w.includes("harga satuan gabungan")));
  const bytes = excelBytes(project);
  const output = XLSX.read(bytes, {type: "array"});
  assert.ok(XLSX.utils.sheet_to_json(output.Sheets.RAB, {header: 1}).some(row => row.includes("Grand total")));
  const roundtrip = readExcel(bytes, "Uji.xlsx").project;
  assert.deepEqual(roundtrip.items.map(i => i.description), project.items.map(i => i.description));
  assert.equal(roundtrip.groups[1].parentId, roundtrip.groups[0].id);
});

test("ekspor XLSX menempatkan spesifikasi dan rincian di bawah baris terkait tanpa harga tambahan", () => {
  const input = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(input, XLSX.utils.aoa_to_sheet([
    ["No", "Uraian", "Volume", "Satuan", "Material", "Upah"],
    ["A", "Kelompok"],
    ["1", "Railing", 2, "m", 100, 50],
    ["1.1", "Subkelompok"],
    ["1.1.1", "Railing Utara", 3, "m", 80, 25],
  ]), "Pekerjaan");
  const {project} = readExcel(XLSX.write(input, {type: "array", bookType: "xlsx"}), "Railing.xlsx");
  project.groups[0].description = "- Rust remover\n\n- Cat zincromate";
  project.groups[1].description = "- Bagian utara\n- Pelindung";
  project.items[0].details = ["Cat dasar\nLapis kedua", "Tes hasil"];
  const bytes = excelBytes(project);
  const output = XLSX.read(bytes, {type: "array"});
  const rows = XLSX.utils.sheet_to_json(output.Sheets.RAB, {header: 1});
  const detail = rows.filter(row => ["Deskripsi Kelompok", "Rincian Item", "Lanjutan Rincian"].includes(row[8]));
  assert.equal(detail.length, 8);
  assert.ok(detail.every(row => row.slice(2, 8).every(cell => cell === "")));
  assert.deepEqual(detail.map(row => row[1]), [
    "- Rust remover", "", "- Cat zincromate", "• Cat dasar", "    Lapis kedua", "• Tes hasil", "- Bagian utara", "- Pelindung",
  ]);
  const restored = readExcel(bytes, "Railing.xlsx").project;
  assert.deepEqual(restored.groups.map(g => g.description), project.groups.map(g => g.description));
  assert.deepEqual(restored.items.map(i => i.details), project.items.map(i => i.details));
});

test("XLSX konstruksi memiliki header harga bertingkat dan ringkasan tanpa subtotal numerik ganda", async () => {
  const {newProject, newItem} = await import("../src/model.ts");
  const project = newProject("RAB");
  const group = project.groups[0];
  Object.assign(group,{name:"Railings",number:"II"});
  const parent = project.items[0];
  Object.assign(parent,{description:"Railing", material:"999", number:"R-001",manualNumber:true});
  project.items.push(
    {...newItem(group.id,parent.id),description:"Bagian timur",volume:"2",material:"100",labor:"50",manualNumber:true,number:"T"},
    {...newItem(group.id),kind:"heading",description:"As 1-2"},
    {...newItem(group.id),kind:"description",description:"Satu\n\nTiga"},
  );
  project.costs.service = "11";
  const output = XLSX.read(excelBytes(project), {type: "array"});
  const sheet = output.Sheets.RAB;
  const rows = XLSX.utils.sheet_to_json(sheet, {header: 1});
  assert.deepEqual(rows[7].slice(0,8), ["No","Item pekerjaan","Sat","Volume","Harga Satuan","","","Jumlah harga"]);
  assert.deepEqual(rows[8].slice(4,7), ["Material","Upah & Alat","Jumlah"]);
  assert.ok(sheet["!merges"].some(merge => XLSX.utils.encode_range(merge) === "E8:G8"));
  assert.deepEqual(rows.find(row => row[8] === "Sub-item").slice(0,8), ["T","Bagian timur","ls",2,100,50,150,300]);
  assert.equal(typeof rows.find(row => row[8] === "Induk")[7], "string");
  assert.equal(typeof rows.find(row => row[8] === "Total Kelompok")[7], "string");
  assert.equal(rows.find(row => row[6] === "Jasa (11%)")[7],33);
  assert.equal(rows.find(row => row[6] === "Grand total")[7],333);
  const result = readExcel(excelBytes(project),"roundtrip.xlsx").project;
  assert.equal(result.items[1].parentItemId,result.items[0].id);
  assert.deepEqual(result.items.slice(2).map(item=>item.description),["As 1-2","Satu\n\nTiga"]);
});
