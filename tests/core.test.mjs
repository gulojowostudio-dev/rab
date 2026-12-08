import test from "node:test";
import assert from "node:assert/strict";
import {newProject,newItem,rowTotal,projectTotal,numberValue,validateData} from "../src/model.ts";

test("harga material + upah dikalikan volume",()=>{
 const p=newProject("Uji");
 p.items[0].volume="28";p.items[0].material="75000";p.items[0].labor="50000";
 assert.equal(rowTotal(p.items[0]),3500000);
 assert.equal(projectTotal(p),3500000);
});
test("item tambahan dihitung dan harga kosong menjadi nol",()=>{
 const p=newProject("Uji");
 const item=newItem(p.groups[0].id);
 item.volume="2";item.material="12000";
 p.items.push(item);
 assert.equal(projectTotal(p),24000);
});
test("input negatif, NaN, dan Infinity tidak menghasilkan angka negatif",()=>{
 assert.equal(numberValue("-5"),0);
 assert.equal(numberValue("abc"),0);
 assert.equal(numberValue("Infinity"),0);
});
test("penyimpanan dengan struktur valid dapat dibaca",()=>{
 const p=newProject("Uji");
 assert.deepEqual(validateData({version:1,projects:[p]}).projects[0],p);
 assert.throws(()=>validateData({projects:[]}));
});

test("desimal Indonesia, pajak, biaya, dan pembulatan memakai total yang sama", async () => {
 const {totals} = await import("../src/model.ts");
 const p = newProject("RAB");
 Object.assign(p.items[0], {volume: "2,5", material: "3.125", labor: "1,375"});
 p.costs = {extra: "1,25", tax: "11", rounding: "rupiah"};
 assert.deepEqual(totals(p), {subtotal: 11.25, service: 0, afterService: 11.25, extra: 1.25, tax: 1.38, rounding: 0.12, total: 14});
});

test("file RABGo mempertahankan pengaturan dan urutan serta menolak perubahan skema", async () => {
 const {serializeProject, parseProject} = await import("../src/model.ts");
 const p = newProject("Pengecatan", "Breeze");
 p.groups.push({id: "anak", name: "Dinding", parentId: p.groups[0].id, description: "- Deskripsi kelompok\n- Baris kedua"});
 p.items.push({...newItem("anak"), number: "A.7", volume: "1,25", description: "Cat", material: "1250.5", details: ["Cat dasar", "Finishing\nLapis kedua"]});
 p.items.reverse();
 p.document.notes = "Periksa lokasi.";
 p.document.orientation = "portrait";
 p.costs = {extra: "4000", tax: "11", rounding: "thousand"};
 p.clientDetails = "Jl. Merdeka";
 p.workDetails = "Pengecatan dinding";
 const exported = serializeProject(p);
 assert.deepEqual(parseProject(exported), p);
 assert.throws(() => parseProject("{"), /JSON/);
 assert.throws(() => parseProject(exported.replace('"schemaVersion": 3', '"schemaVersion": 99')), /Versi/);
 assert.throws(() => parseProject(exported.replace('"volume": "1,25"', '"volume": true')), /volume/);
 assert.throws(() => parseProject(exported.replace('"groupId": "anak"', '"groupId": "salah"')), /kelompok/);
});

test("draft lama bermigrasi ke model baru tanpa kehilangan isi", () => {
 const p = newProject("Lama");
 delete p.groups[0].parentId;
 delete p.items[0].number;
 delete p.items[0].details;
 delete p.groups[0].description;
 delete p.document;
 delete p.costs;
 const migrated = validateData({version: 1, projects: [p]}).projects[0];
 assert.equal(migrated.name, "Lama");
 assert.equal(migrated.items[0].number, "");
 assert.equal(migrated.groups[0].parentId, "");
 assert.equal(migrated.costs.rounding, "none");
 assert.deepEqual(migrated.items[0].details, []);
 assert.equal(migrated.groups[0].description, "");
});

test("file RABGo versi 1 memigrasikan field baru tanpa mengubah nilai harga", async () => {
 const {parseProject} = await import("../src/model.ts");
 const p = newProject("Batch 02");
 delete p.items[0].details;
 delete p.groups[0].description;
 p.items[0].volume = "2,5";
 p.items[0].material = "1200,50";
 p.items[0].labor = "300.25";
 p.costs.extra = "100,25";
 const expectedTotal = projectTotal(p);
 const imported = parseProject(JSON.stringify({format: "rabgo", schemaVersion: 1, project: p}));
 assert.equal(imported.items[0].material, "1200.50");
 assert.equal(imported.items[0].volume, "2,5");
 assert.equal(imported.costs.extra, "100.25");
 assert.equal(projectTotal(imported), expectedTotal);
 assert.deepEqual(imported.items[0].details, []);
 assert.equal(imported.groups[0].description, "");
 assert.throws(() => parseProject(JSON.stringify({format: "rabgo", schemaVersion: 2, project: p})), /deskripsi kelompok/);
});

test("format Rupiah mempertahankan nilai, digit desimal, dan posisi logis kursor", async () => {
 const {formatRupiah, normalizeRupiah, parseRupiahPaste, rupiahCaret, stripRupiahGrouping} = await import("../src/currency.ts");
 for (const [value, display] of [
   ["", ""], ["1000", "1.000"], ["10000", "10.000"], ["100000", "100.000"],
   ["1000000", "1.000.000"], ["10000000", "10.000.000"], ["1000000000", "1.000.000.000"],
   ["1250000.50", "1.250.000,50"], ["0.", "0,"],
 ]) {
   assert.equal(formatRupiah(value), display);
   assert.equal(stripRupiahGrouping(display), value);
   assert.equal(numberValue(stripRupiahGrouping(display)), numberValue(value));
 }
 assert.equal(parseRupiahPaste("Rp 1.250.000,50"), "1250000.50");
 assert.equal(parseRupiahPaste("1.000.000.000"), "1000000000");
 assert.equal(parseRupiahPaste("00000125.50"), "125.50");
 assert.equal(parseRupiahPaste("-150.000"), null);
 assert.equal(normalizeRupiah("000.50"), "0.50");
 assert.equal(rupiahCaret("1.250.000,50", 4), 5);
 assert.equal(rupiahCaret("1.250.000,50", 8), 10);
});

test("hierarki konstruksi memakai nomor bebas dan hanya menjumlahkan baris berharga aktif", async () => {
 const {documentRows, groupNumber, groupSubtotal, parseProject, serializeProject, totals, workRows} = await import("../src/model.ts");
 const p = newProject("Konstruksi");
 const [root] = p.groups;
 Object.assign(root,{name:"Persiapan",autoNumber:true});
 const second = {id:"root-ii",name:"Pengecatan",parentId:"",description:"",autoNumber:true};
 const north = {id:"sub-a",name:"Tampak Utara",parentId:second.id,description:"- Primer\n- Finish",autoNumber:true};
 p.groups.push(second,north);
 p.items[0].material = "25";
 const first = {...newItem(north.id),material:"9999",description:"Railing"};
 p.items.push(
   {...newItem(north.id),kind:"heading",description:"As 1-2",material:"999"},
   first,
   {...newItem(north.id,first.id),material:"50"},
   {...newItem(north.id,first.id),material:"75",number:"S-07",manualNumber:true},
   {...newItem(north.id),kind:"description",description:"Baris pertama\nBaris kedua"},
   {...newItem(north.id),number:"",manualNumber:true,description:"Tanpa nomor"},
   {...newItem(north.id),description:"Nomor otomatis selanjutnya"},
 );
 p.costs = {extra:"10",service:"11",tax:"10",rounding:"rupiah"};
 assert.deepEqual(p.groups.map(group => groupNumber(p,group)), ["I","II","A"]);
 assert.deepEqual(workRows(p,north.id).map(({number})=>number), ["","1","1a","S-07","","","3"]);
 assert.deepEqual(workRows(p,north.id).map(({amount})=>amount), [0,125,50,75,0,0,0]);
 assert.equal(groupSubtotal(p,north),125);
 assert.equal(groupSubtotal(p,second),125);
 assert.deepEqual(documentRows(p).filter(row=>row.kind==="subtotal").map(row=>row.amount), [25,125,125]);
 assert.deepEqual(totals(p), {subtotal:150,service:16.5,afterService:166.5,extra:10,tax:17.65,rounding:-0.15,total:194});
 assert.deepEqual(parseProject(serializeProject(p)),p);
 const invalid = structuredClone(p);
 invalid.items.find(item=>item.parentItemId).parentItemId = "missing";
 assert.throws(()=>parseProject(serializeProject(invalid)),/sub-item/);
});
