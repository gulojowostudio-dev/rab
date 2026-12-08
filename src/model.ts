export type WorkItem = { id:string; description:string; volume:string; unit:string; material:string; labor:string; groupId:string };
export type WorkGroup = { id:string; name:string };
export type Project = { id:string; name:string; client:string; createdAt:string; updatedAt:string; groups:WorkGroup[]; items:WorkItem[] };
export type StoredData={version:1;projects:Project[]};
export const uid=()=>crypto.randomUUID();
export const numberValue=(s:string)=>{const n=Number(s);return Number.isFinite(n)?Math.max(0,n):0};
export const rowTotal=(x:WorkItem)=>numberValue(x.volume)*(numberValue(x.material)+numberValue(x.labor));
export const projectTotal=(p:Project)=>p.items.reduce((t,x)=>t+rowTotal(x),0);
export const rupiah=(n:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n);
export function newItem(groupId:string):WorkItem{return {id:uid(),description:"",volume:"1",unit:"ls",material:"",labor:"",groupId};}
export function newProject(name:string,client=""):Project{const group=uid(),now=new Date().toISOString();return {id:uid(),name:name.trim()||"RAB Tanpa Judul",client,createdAt:now,updatedAt:now,groups:[{id:group,name:"Pekerjaan Utama"}],items:[newItem(group)]};}
export function validateData(input:unknown):StoredData{
  if(!input||typeof input!=="object"||!("version" in input)||input.version!==1||!("projects" in input)||!Array.isArray(input.projects))throw Error("Format data tidak sesuai.");
  const projects=(input.projects as unknown[]).filter((p):p is Project=>!!p&&typeof p==="object"&&"id" in p&&typeof p.id==="string"&&"items" in p&&Array.isArray(p.items)&&"groups" in p&&Array.isArray(p.groups)&&"name" in p&&typeof p.name==="string");
  return {version:1,projects};
}
