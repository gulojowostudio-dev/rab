import * as XLSX from "xlsx";
import type {Project} from "./model";
import {numberValue,projectTotal,rowTotal,uid} from "./model";

/** V1 exports a new, standardized spreadsheet. It does not preserve source formatting. */
export function exportExcel(project:Project){
  const rows:(string|number)[][]=[
    ["RINCIAN ANGGARAN BIAYA"],["Proyek",project.name],["Client",project.client],[],
    ["No","Uraian Pekerjaan","Volume","Satuan","Material / Satuan","Upah & Alat / Satuan","Harga Satuan","Total Harga"]
  ];
  let index=0;
  for(const group of project.groups){
    rows.push(["",group.name]);
    for(const x of project.items.filter(x=>x.groupId===group.id)){
      rows.push([++index,x.description||"(Belum diisi)",numberValue(x.volume),x.unit,numberValue(x.material),numberValue(x.labor),numberValue(x.material)+numberValue(x.labor),rowTotal(x)]);
    }
  }
  rows.push([],["","","","","","","TOTAL",projectTotal(project)]);
  const ws=XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"]=[{wch:5},{wch:42},{wch:12},{wch:10},{wch:20},{wch:20},{wch:20},{wch:22}];
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,"RAB");
  XLSX.writeFile(wb,`RAB-${project.name.replace(/[^a-z0-9 -]/gi,"").trim().slice(0,40)||"Proyek"}.xlsx`);
}
/** Conservative import: recognizes rows with description, numeric volume, and a known unit. */
export function readSimpleExcel(buffer:ArrayBuffer){
  const wb=XLSX.read(buffer,{type:"array",cellFormula:true});
  const groups:{name:string;items:{description:string;volume:string;unit:string;material:string;labor:string}[]}[]=[];
  const knownUnits=/^(m2|m²|m3|m³|m|ls|lot|unit|set|kg|hari|titik|buah|pcs|btg|ltr|liter)$/i;
  for(const name of wb.SheetNames){
    const sheet=wb.Sheets[name];
    const matrix=XLSX.utils.sheet_to_json<(string|number)[]>(sheet,{header:1,defval:""});
    const items:{description:string;volume:string;unit:string;material:string;labor:string}[]=[];
    for(const raw of matrix){
      const cells=raw.map(c=>String(c??"").trim());
      const unitIndex=cells.findIndex(c=>knownUnits.test(c));
      if(unitIndex<2)continue;
      // Most client BQ sheets put unit BEFORE volume (e.g. SAT, VOLUME).
      // Also support simpler templates where volume precedes unit.
      const after=Number(cells[unitIndex+1]?.replace(",","."));
      const before=Number(cells[unitIndex-1]?.replace(",","."));
      const vol=Number.isFinite(after)&&cells[unitIndex+1]!==""?after:before;
      if(!Number.isFinite(vol)||vol<0)continue;
      const description=cells.slice(0,unitIndex).reverse().find(c=>c.length>2&&!/^\d+$/.test(c))||"";
      if(!description||/^(total|subtotal|jumlah|ppn|jasa)$/i.test(description))continue;
      items.push({description,volume:String(vol),unit:cells[unitIndex],material:"",labor:""});
    }
    if(items.length)groups.push({name,items});
  }
  return groups;
}
export function makeImportedProject(name:string,groups:ReturnType<typeof readSimpleExcel>):Project{
  const now=new Date().toISOString();
  const project:Project={id:uid(),name,client:"",createdAt:now,updatedAt:now,groups:[],items:[]};
  for(const group of groups){
    const id=uid();
    project.groups.push({id,name:group.name});
    project.items.push(...group.items.map(item=>({...item,id:uid(),groupId:id})));
  }
  return project;
}
