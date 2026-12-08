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
 assert.deepEqual(totals(p), {subtotal: 11.25, extra: 1.25, tax: 1.38, rounding: 0.12, total: 14});
});

test("file RABGo mempertahankan pengaturan dan urutan serta menolak perubahan skema", async () => {
 const {serializeProject, parseProject} = await import("../src/model.ts");
 const p = newProject("Pengecatan", "Breeze");
 p.groups.push({id: "anak", name: "Dinding", parentId: p.groups[0].id});
 p.items.push({...newItem("anak"), number: "A.7", volume: "1,25", description: "Cat", material: "1250.5"});
 p.items.reverse();
 p.document.notes = "Periksa lokasi.";
 p.document.orientation = "portrait";
 p.costs = {extra: "4000", tax: "11", rounding: "thousand"};
 p.clientDetails = "Jl. Merdeka";
 p.workDetails = "Pengecatan dinding";
 const exported = serializeProject(p);
 assert.deepEqual(parseProject(exported), p);
 assert.throws(() => parseProject("{"), /JSON/);
 assert.throws(() => parseProject(exported.replace('"schemaVersion": 1', '"schemaVersion": 2')), /Versi/);
 assert.throws(() => parseProject(exported.replace('"volume": "1,25"', '"volume": true')), /volume/);
 assert.throws(() => parseProject(exported.replace('"groupId": "anak"', '"groupId": "salah"')), /kelompok/);
});

test("draft lama bermigrasi ke model baru tanpa kehilangan isi", () => {
 const p = newProject("Lama");
 delete p.groups[0].parentId;
 delete p.items[0].number;
 delete p.document;
 delete p.costs;
 const migrated = validateData({version: 1, projects: [p]}).projects[0];
 assert.equal(migrated.name, "Lama");
 assert.equal(migrated.items[0].number, "");
 assert.equal(migrated.groups[0].parentId, "");
 assert.equal(migrated.costs.rounding, "none");
});
