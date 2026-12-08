import {useEffect, useRef, useState} from "react";
import {createRoot} from "react-dom/client";
import {ArrowLeft, ArrowRight, Check, ChevronRight, Download, FilePlus2, FileSpreadsheet, FolderOpen, Save, Share2, Trash2, Upload, X} from "lucide-react";
import type {Project} from "./model";
import {newProject, parseProject, projectTotal, rupiah, serializeProject} from "./model";
import {useDrafts} from "./drafts";
import {download, filename, pdfBlob} from "./document";
import {DocumentPreview, Editor, ExcelReview} from "./editor";
import "./style.css";

type ImportReview = {project: Project; warnings: string[]};
function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Terjadi kesalahan saat memproses file.";
}

function App() {
  const {data, update, status, error} = useDrafts();
  const [projectId, setProjectId] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [client, setClient] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<ImportReview | null>(null);
  const excelInput = useRef<HTMLInputElement>(null);
  const rabgoInput = useRef<HTMLInputElement>(null);
  const project = data.projects.find(p => p.id === projectId);

  function open(p: Project) {
    setProjectId(p.id);
    setPreview(false);
    window.scrollTo(0, 0);
  }
  function add(p: Project) {
    update(current => ({...current, projects: [p, ...current.projects]}));
    open(p);
  }
  function changeProject(change: (p: Project) => Project) {
    update(current => ({...current, projects: current.projects.map(p => p.id === projectId
      ? {...change(p), updatedAt: new Date().toISOString()} : p)}));
  }
  async function importFile(input: HTMLInputElement, format: "excel" | "rabgo") {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setNotice("");
    if (file.size > 10 * 1024 * 1024) {
      setNotice("File terlalu besar. Ukuran file maksimum untuk impor adalah 10 MB.");
      return;
    }
    setBusy(true);
    try {
      if (format === "excel") {
        try {
          const {readExcel} = await import("./export");
          setReview(readExcel(await file.arrayBuffer(), file.name));
        } catch {
          throw Error("File Excel tidak dapat dibaca. Pilih workbook .xlsx atau .xls yang valid.");
        }
        return;
      }
      const imported = parseProject(await file.text());
      const existing = data.projects.find(p => p.id === imported.id);
      if (!existing) {
        add(imported);
        return;
      }
      if (!confirm(`Ganti draft “${existing.name}” di perangkat ini dengan isi file RABGo?`)) return;
      update(current => ({...current, projects: current.projects.map(p => p.id === imported.id ? imported : p)}));
      open(imported);
    } catch (failure) {
      setNotice(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return <main className="app">
    <header className="header"><div className="header-brand"><span className="logo">R</span><div><strong>RABGo</strong><small>RAB praktis, di mana saja</small></div></div><span className="pill">Gratis · Tanpa Login</span></header>
    {review ? <section className="content">
      <button className="back" onClick={() => setReview(null)}><ArrowLeft size={18}/> Kembali ke beranda</button>
      <div className="project-header"><h1>Preview Import Excel</h1></div>
      <p>{review.project.name} · {review.project.items.length} item terbaca</p>
      <div className="paper"><ExcelReview project={review.project}/></div>
      {review.warnings.length > 0 && <details open className="warning"><summary>{review.warnings.length} peringatan impor</summary><ul className="import-warnings">{review.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></details>}
      {review.project.items.length === 0 && <p className="warning">Tidak ada item yang dapat diterapkan. Periksa header uraian, volume, dan satuan.</p>}
      <button className="primary bottom" disabled={!review.project.items.length} onClick={() => {add(review.project); setReview(null)}}><Check size={18}/> Terapkan ke editor</button>
    </section> : !project ? <section className="content">
      <div className="hero"><p>Halo, selamat bekerja 👋</p><h1>Hitung RAB jadi lebih mudah.</h1><span>Isi dari HP, preview, lalu download.</span></div>
      <div className="actions">
        <button className="action-new" disabled={busy} onClick={() => setCreateOpen(true)}><FilePlus2/><span><strong>Buat RAB Baru</strong><small>Mulai dari dokumen kosong</small></span><ArrowRight size={19}/></button>
        <button className="action-import" disabled={busy} onClick={() => excelInput.current?.click()}><Upload/><span><strong>Import Excel</strong><small>Periksa hasil sebelum masuk editor</small></span><ArrowRight size={19}/></button>
        <button className="action-import" disabled={busy} onClick={() => rabgoInput.current?.click()}><FolderOpen/><span><strong>Buka File RABGo</strong><small>Lanjutkan pekerjaan dari file .rabgo</small></span><ArrowRight size={19}/></button>
        <input ref={excelInput} aria-label="Pilih file Excel" type="file" accept=".xlsx,.xls" hidden onChange={e => void importFile(e.currentTarget, "excel")}/>
        <input ref={rabgoInput} aria-label="Pilih file RABGo" type="file" accept=".rabgo" hidden onChange={e => void importFile(e.currentTarget, "rabgo")}/>
      </div>
      {busy && <p role="status">Membaca file…</p>}
      <div className="section-heading"><h2>Pekerjaan Tersimpan</h2><small>{data.projects.length} proyek</small></div>
      {(error || status.startsWith("Gagal")) && <p className="warning" role="status">{status}</p>}
      {data.projects.length === 0 ? <div className="empty"><FolderOpen size={36}/><strong>Belum ada pekerjaan</strong><p>Tekan Buat RAB Baru untuk memulai.</p></div> :
        <div className="saved-list">{data.projects.map(p => <button key={p.id} className="saved-row" disabled={busy} onClick={() => open(p)}>
          <span className="saved-icon"><FileSpreadsheet size={21}/></span><span className="saved-name"><strong>{p.name || "RAB Tanpa Judul"}</strong><small>{p.items.length} item · {rupiah(projectTotal(p))}</small></span><ChevronRight size={18}/>
        </button>)}</div>}
      <p className="footnote">Draft disimpan di browser perangkat ini. Unduh file RABGo secara berkala untuk cadangan atau pindah perangkat.</p>
    </section> : <section className="content">
      <button className="back" onClick={() => {if (preview) setPreview(false); else setProjectId(null); window.scrollTo(0, 0)}}><ArrowLeft size={18}/>{preview ? "Kembali edit" : "Semua proyek"}</button>
      <div className="project-header"><div><small>{preview ? "PREVIEW DOKUMEN" : "EDIT RAB"}</small><h1>{project.name || "RAB Tanpa Judul"}</h1>{project.client && <p>{project.client}</p>}</div>
        {!preview && <button aria-label="Hapus proyek" className="icon-btn danger" onClick={() => {
          if (!confirm("Hapus proyek ini dari perangkat? Tindakan ini tidak bisa dibatalkan.")) return;
          update(current => ({...current, projects: current.projects.filter(p => p.id !== project.id)}));
          setProjectId(null);
        }}><Trash2 size={18}/></button>}</div>
      <div className="total-card"><span>Grand total</span><strong>{rupiah(projectTotal(project))}</strong><small>{project.items.length} item · {project.groups.length} kelompok pekerjaan</small></div>
      <div className="save-note" role="status"><Save size={15}/><span>{status}{status === "Tersimpan di perangkat" && <> · Diubah <time dateTime={project.updatedAt}>{new Date(project.updatedAt).toLocaleString("id-ID")}</time></>}</span></div>
      {preview ? <Preview project={project} report={setNotice}/> :
        <Editor project={project} change={changeProject} preview={() => {setPreview(true); window.scrollTo(0, 0)}}/>}
    </section>}
    {createOpen && <div className="modal-shade" onClick={() => setCreateOpen(false)}>
      <form className="modal" role="dialog" aria-modal="true" aria-labelledby="create-title" onClick={e => e.stopPropagation()} onSubmit={e => {
        e.preventDefault();
        add(newProject(title, client));
        setTitle(""); setClient(""); setCreateOpen(false);
      }}>
        <div className="modal-head"><h2 id="create-title">Buat RAB Baru</h2><button type="button" aria-label="Tutup formulir" className="icon-btn" onClick={() => setCreateOpen(false)}><X size={20}/></button></div>
        <label>Nama proyek<input autoFocus required placeholder="Contoh: Pengecatan Breeze" value={title} onChange={e => setTitle(e.target.value)}/></label>
        <label>Nama client (opsional)<input placeholder="Nama client / perusahaan" value={client} onChange={e => setClient(e.target.value)}/></label>
        <button className="primary" type="submit"><Check size={18}/> Mulai Isi RAB</button>
      </form>
    </div>}
    {notice && <div className="toast" role="status"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Tutup"><X size={18}/></button></div>}
  </main>;
}

function Preview({project, report}: {project: Project; report: (notice: string) => void}) {
  const [pdf, setPdf] = useState<File>();
  const [pdfError, setPdfError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void pdfBlob(project).then(blob => {
      if (active) setPdf(new File([blob], filename(project, "pdf"), {type: "application/pdf"}));
    }).catch(error => {if (active) setPdfError(errorText(error))});
    return () => {active = false};
  }, [project, attempt]);

  async function share() {
    if (!pdf) return;
    const payload = {files: [pdf], title: project.name};
    if (navigator.share && navigator.canShare?.(payload)) {
      try {
        await navigator.share(payload);
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    download(pdf, pdf.name);
    report("PDF diunduh. Buka WhatsApp, pilih percakapan, lalu lampirkan PDF dari folder Unduhan.");
  }
  async function exportExcel() {
    try {
      const {excelBytes} = await import("./export");
      download(new Blob([excelBytes(project)], {type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}), filename(project, "xlsx"));
    } catch (error) {
      report(`Gagal membuat Excel. ${errorText(error)}`);
    }
  }
  const blank = project.items.filter(item => !item.description.trim()).length;
  return <>
    <DocumentPreview project={project}/>
    {blank > 0 && <p className="warning">Ada {blank} item tanpa nama. Periksa sebelum download.</p>}
    {pdfError ? <><p className="warning" role="status">Gagal membuat PDF. {pdfError}</p>
      <button className="primary bottom" onClick={() => {setPdfError(""); setAttempt(value => value + 1)}}>Coba buat PDF lagi</button></>
      : <button className="primary bottom" disabled={!pdf} onClick={() => {if (pdf) download(pdf, pdf.name)}}><Download size={18}/> {pdf ? "Download PDF" : "Menyiapkan PDF…"}</button>}
    <button className="secondary bottom" onClick={() => void exportExcel()}><Download size={18}/> Download Excel</button>
    <button className="secondary bottom" onClick={() => download(new Blob([serializeProject(project)], {type: "application/json"}), filename(project, "rabgo"))}><Download size={18}/> Download File RABGo</button>
    <button className="secondary bottom" disabled={!pdf} onClick={() => void share()}><Share2 size={18}/> Bagikan PDF</button>
    <p className="footnote">Excel diunduh dalam format standar RABGo.</p>
  </>;
}

createRoot(document.getElementById("root")!).render(<App/>);
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(error => console.warn("Cache offline RABGo gagal disiapkan.", error));
  });
}
