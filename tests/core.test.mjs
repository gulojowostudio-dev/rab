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
