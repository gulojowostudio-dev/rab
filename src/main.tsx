import React,{useEffect,useRef,useState} from "react";
import{createRoot}from"react-dom/client";
import{ArrowLeft,ArrowRight,Check,ChevronRight,Download,Eye,FilePlus2,FileSpreadsheet,FolderOpen,Plus,Save,Trash2,Upload,X}from"lucide-react";
import type{Project,StoredData,WorkItem}from"./model";
import{newItem,newProject,projectTotal,rowTotal,rupiah,uid,validateData}from"./model";
import{exportExcel,readSimpleExcel,makeImportedProject}from"./export";
import"./style.css";
const KEY="rabgo-projects-v1";
function load():StoredData{try{return validateData(JSON.parse(localStorage.getItem(KEY)||'{"version":1,"projects":[]}'));}catch{return{version:1,projects:[]}}}
function App(){
 const[data,setData]=useState<StoredData>(load);
 const[projectId,setProjectId]=useState<string|null>(null);
 const[preview,setPreview]=useState(false);
 const[createOpen,setCreateOpen]=useState(false);
 const[title,setTitle]=useState("");
 const[client,setClient]=useState("");
 const[notice,setNotice]=useState("");
 const[importBusy,setImportBusy]=useState(false);
 const fileRef=useRef<HTMLInputElement>(null);
 const project=data.projects.find(p=>p.id===projectId);
 useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify(data));}catch{setNotice("Penyimpanan perangkat penuh. Segera ekspor dokumen.");}},[data]);
 function changeProject(id:string,fn:(p:Project)=>Project){
  setData(d=>({...d,projects:d.projects.map(p=>p.id===id?{...fn(p),updatedAt:new Date().toISOString()}:p)}));
 }
 function patchItem(id:string,key:keyof WorkItem,value:string){
  if(!project)return;
  changeProject(project.id,p=>({...p,items:p.items.map(x=>x.id===id?{...x,[key]:value}:x)}));
 }
 function addProject(){
  const p=newProject(title,client);
  setData(d=>({...d,projects:[p,...d.projects]}));
  setProjectId(p.id);setTitle("");setClient("");setCreateOpen(false);setPreview(false);
 }
 async function importFile(file?:File){
  if(!file)return;
  if(file.size>10*1024*1024){setNotice("File terlalu besar. Maksimal 10 MB untuk prototype.");return;}
  setImportBusy(true);
  try{
   const groups=readSimpleExcel(await file.arrayBuffer());
   if(!groups.length)throw Error("Belum menemukan item pekerjaan yang bisa dibaca.");
   const p=makeImportedProject(file.name.replace(/\.xlsx?$/i,""),groups);
   setData(d=>({...d,projects:[p,...d.projects]}));
   setProjectId(p.id);setPreview(false);
   setNotice(`Berhasil membaca ${p.items.length} item. Harap periksa ulang hasil import.`);
  }catch(e){setNotice(e instanceof Error?e.message:"Gagal membaca Excel.");}
  finally{setImportBusy(false);if(fileRef.current)fileRef.current.value="";}
 }
 function removeProject(id:string){
  if(!confirm("Hapus proyek ini dari perangkat? Tindakan ini tidak bisa dibatalkan."))return;
  setData(d=>({...d,projects:d.projects.filter(p=>p.id!==id)}));setProjectId(null);setPreview(false);
 }
 const blankCount=project?.items.filter(x=>!x.description.trim()).length||0;
 return <main className="app">
  <header className="header"><div className="header-brand"><span className="logo">R</span><div><strong>RABGo</strong><small>RAB praktis, di mana saja</small></div></div><span className="pill">Mobile-first</span></header>
  {!project?<section className="content">
   <div className="hero"><p>Halo, selamat bekerja 👋</p><h1>Hitung RAB jadi lebih mudah.</h1><span>Isi dari HP, preview, lalu download.</span></div>
   <div className="actions">
    <button className="action-new" onClick={()=>setCreateOpen(true)}><FilePlus2/><span><strong>Buat RAB Baru</strong><small>Mulai dari dokumen kosong</small></span><ArrowRight size={19}/></button>
    <button className="action-import" disabled={importBusy} onClick={()=>fileRef.current?.click()}><Upload/><span><strong>{importBusy?"Membaca file...":"Import Excel"}</strong><small>Import sederhana; periksa item yang terbaca</small></span><ArrowRight size={19}/></button>
    <input ref={fileRef} type="file" accept=".xlsx,.xls" hidden onChange={e=>importFile(e.target.files?.[0])}/>
   </div>
   <div className="section-heading"><h2>Pekerjaan tersimpan</h2><small>{data.projects.length} proyek</small></div>
   {data.projects.length===0?<div className="empty"><FolderOpen size={36}/><strong>Belum ada pekerjaan</strong><p>Tekan Buat RAB Baru untuk memulai.</p></div>:
    <div className="saved-list">{data.projects.map(p=><button key={p.id} className="saved-row" onClick={()=>{setProjectId(p.id);setPreview(false)}}>
     <span className="saved-icon"><FileSpreadsheet size={21}/></span><span className="saved-name"><strong>{p.name}</strong><small>{p.items.length} item · {rupiah(projectTotal(p))}</small></span><ChevronRight size={18}/></button>)}</div>}
   <p className="footnote">V1 menyimpan data hanya di browser perangkat ini. Belum sinkron antar-HP; jangan hapus data browser sebelum ekspor.</p>
  </section>:<section className="content">
   <button className="back" onClick={()=>{if(preview)setPreview(false);else setProjectId(null)}}><ArrowLeft size={18}/>{preview?"Kembali edit":"Semua proyek"}</button>
   <div className="project-header"><div><small>{preview?"PREVIEW DOKUMEN":"EDIT RAB"}</small><h1>{project.name}</h1>{project.client&&<p>{project.client}</p>}</div>
    {!preview&&<button title="Hapus proyek" className="icon-btn danger" onClick={()=>removeProject(project.id)}><Trash2 size={18}/></button>}</div>
   <div className="total-card"><span>Total pekerjaan</span><strong>{rupiah(projectTotal(project))}</strong><small>{project.items.length} item · {project.groups.length} kelompok pekerjaan</small></div>
   {!preview?<><div className="save-note"><Save size={15}/> Tersimpan otomatis di perangkat</div>
    {project.groups.map(group=><div key={group.id} className="group">
     <div className="group-title"><input aria-label="Nama kelompok pekerjaan" value={group.name} onChange={e=>changeProject(project.id,p=>({...p,groups:p.groups.map(g=>g.id===group.id?{...g,name:e.target.value}:g)}))}/><span>{project.items.filter(x=>x.groupId===group.id).length} item</span></div>
     {project.items.filter(x=>x.groupId===group.id).map((item,i)=><div className="item-card" key={item.id}>
      <div className="item-head"><strong>Item {i+1}</strong><button className="icon-btn danger" aria-label="Hapus item" onClick={()=>changeProject(project.id,p=>({...p,items:p.items.filter(x=>x.id!==item.id)}))}><Trash2 size={17}/></button></div>
      <label>Nama pekerjaan<input placeholder="Contoh: Pengecatan dinding" value={item.description} onChange={e=>patchItem(item.id,"description",e.target.value)}/></label>
      <div className="field-grid">
       <label>Volume<input type="number" min="0" step="any" inputMode="decimal" value={item.volume} onChange={e=>patchItem(item.id,"volume",e.target.value)}/></label>
       <label>Satuan<input placeholder="m² / unit / ls" value={item.unit} onChange={e=>patchItem(item.id,"unit",e.target.value)}/></label>
       <label>Harga material (Rp)<input type="number" min="0" step="any" inputMode="decimal" placeholder="0" value={item.material} onChange={e=>patchItem(item.id,"material",e.target.value)}/></label>
       <label>Upah & alat (Rp)<input type="number" min="0" step="any" inputMode="decimal" placeholder="0" value={item.labor} onChange={e=>patchItem(item.id,"labor",e.target.value)}/></label>
      </div>
      <div className="item-sum"><span>Jumlah harga</span><strong>{rupiah(rowTotal(item))}</strong></div>
     </div>)}
     <button className="add-item" onClick={()=>changeProject(project.id,p=>({...p,items:[...p.items,newItem(group.id)]}))}><Plus size={19}/> Tambah item pekerjaan</button>
    </div>)}
    <button className="add-group" onClick={()=>changeProject(project.id,p=>({...p,groups:[...p.groups,{id:uid(),name:`Kelompok ${p.groups.length+1}`}]}))}><Plus size={18}/> Tambah kelompok pekerjaan</button>
    <button className="primary bottom" onClick={()=>setPreview(true)}><Eye size={19}/> Preview RAB <ArrowRight size={18}/></button>
   </>:<>
    <div className="paper"><h2>RINCIAN ANGGARAN BIAYA</h2><p><strong>Proyek:</strong> {project.name}</p>{project.client&&<p><strong>Client:</strong> {project.client}</p>}
     <div className="table-scroll"><table><thead><tr><th>Uraian</th><th>Vol.</th><th>Sat.</th><th>Harga Satuan</th><th>Jumlah</th></tr></thead><tbody>
     {project.groups.map(g=><React.Fragment key={g.id}><tr className="group-row"><td colSpan={5}>{g.name}</td></tr>{project.items.filter(x=>x.groupId===g.id).map(x=><tr key={x.id}><td>{x.description||"—"}</td><td>{x.volume}</td><td>{x.unit}</td><td>{rupiah((Number(x.material)||0)+(Number(x.labor)||0))}</td><td>{rupiah(rowTotal(x))}</td></tr>)}</React.Fragment>)}
     <tr className="grand-total"><td colSpan={4}>TOTAL</td><td>{rupiah(projectTotal(project))}</td></tr></tbody></table></div>
    </div>
    {blankCount>0&&<div className="warning">Ada {blankCount} item tanpa nama. Periksa sebelum download.</div>}
    <button className="primary bottom" onClick={()=>exportExcel(project)}><Download size={18}/> Download Excel</button>
    <button className="secondary bottom" onClick={()=>window.print()}><Download size={18}/> Simpan PDF / Cetak</button>
    <p className="footnote">PDF melalui fitur cetak perangkat. Excel hasil import diekspor ke format standar; format asli belum dipertahankan.</p>
   </>}
  </section>}
  {createOpen&&<div className="modal-shade" onClick={()=>setCreateOpen(false)}><form className="modal" onSubmit={e=>{e.preventDefault();addProject()}} onClick={e=>e.stopPropagation()}>
   <div className="modal-head"><h2>Buat RAB Baru</h2><button type="button" className="icon-btn" onClick={()=>setCreateOpen(false)}><X size={20}/></button></div>
   <label>Nama proyek<input autoFocus required placeholder="Contoh: Pengecatan Breeze" value={title} onChange={e=>setTitle(e.target.value)}/></label>
   <label>Nama client (opsional)<input placeholder="Nama client / perusahaan" value={client} onChange={e=>setClient(e.target.value)}/></label>
   <button className="primary" type="submit"><Check size={18}/> Mulai Isi RAB</button>
  </form></div>}
  {notice&&<div className="toast" role="status"><span>{notice}</span><button onClick={()=>setNotice("")} aria-label="Tutup"><X size={18}/></button></div>}
 </main>;
}
createRoot(document.getElementById("root")!).render(<App/>);
