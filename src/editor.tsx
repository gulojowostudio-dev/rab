import type {Project, WorkGroup, WorkItem} from "./model";
import {newItem, numericInput, numberValue, orderedGroups, rowTotal, rupiah, summaryRows, uid, unitPrice, volumeText} from "./model";
import {ArrowDown, ArrowUp, Eye, Plus, Trash2} from "lucide-react";
import {Fragment, useState} from "react";
import {RupiahInput} from "./rupiah-input";
import {workDetails} from "./model";

type Change = (update: (project: Project) => Project) => void;
export function Editor({project, change, preview}: {project: Project; change: Change; preview: () => void}) {
  function updateItem(id: string, patch: Partial<WorkItem>) {
    change(p => ({...p, items: p.items.map(item => item.id === id ? {...item, ...patch} : item)}));
  }
  function moveItem(id: string, other: string) {
    change(p => {
      const items = [...p.items];
      const from = items.findIndex(item => item.id === id);
      const to = items.findIndex(item => item.id === other);
      if (from < 0 || to < 0) return p;
      [items[from], items[to]] = [items[to], items[from]];
      return {...p, items};
    });
  }
  function addGroup(parentId = "") {
    change(p => ({...p, groups: [...p.groups, {id: uid(), name: parentId ? "Subkelompok baru" : "Kelompok baru", parentId, description: ""}]}));
  }
  function removeGroup(group: WorkGroup) {
    const ids = new Set([group.id, ...project.groups.filter(g => g.parentId === group.id).map(g => g.id)]);
    const count = project.items.filter(item => ids.has(item.groupId)).length;
    if (!confirm(`Hapus kelompok “${group.name}” beserta subkelompok dan ${count} item?`)) return;
    change(p => ({...p, groups: p.groups.filter(g => !ids.has(g.id)), items: p.items.filter(item => !ids.has(item.groupId))}));
  }
  return <>
    <ProjectSettings project={project} change={change}/>
    {orderedGroups(project).map(group => {
      const items = project.items.filter(item => item.groupId === group.id);
      return <section key={group.id} className={group.parentId ? "group subgroup" : "group"}>
        <div className="group-title">
          <input aria-label={group.parentId ? "Nama subkelompok pekerjaan" : "Nama kelompok pekerjaan"} value={group.name} onChange={e => change(p => ({...p, groups: p.groups.map(g => g.id === group.id ? {...g, name: e.target.value} : g)}))}/>
          <span>{items.length} item</span>
          <button className="icon-btn danger" aria-label="Hapus kelompok" onClick={() => removeGroup(group)}><Trash2 size={17}/></button>
        </div>
        <GroupDescription group={group} change={description => change(p => ({...p, groups: p.groups.map(g => g.id === group.id ? {...g, description} : g)}))}/>
        {items.map((item, index) => <div className="item-card" key={item.id}>
          <div className="item-head"><strong>Item {index + 1}</strong><div className="row-actions">
            <button className="icon-btn" aria-label="Naikkan item" disabled={index === 0} onClick={() => moveItem(item.id, items[index - 1].id)}><ArrowUp size={17}/></button>
            <button className="icon-btn" aria-label="Turunkan item" disabled={index === items.length - 1} onClick={() => moveItem(item.id, items[index + 1].id)}><ArrowDown size={17}/></button>
            <button className="icon-btn danger" aria-label="Hapus item" onClick={() => change(p => ({...p, items: p.items.filter(x => x.id !== item.id)}))}><Trash2 size={17}/></button>
          </div></div>
          <label>Nama pekerjaan<textarea rows={2} placeholder="Contoh: Pengecatan dinding" value={item.description} onChange={e => updateItem(item.id, {description: e.target.value})}/></label>
          <ItemDetails details={item.details} change={details => updateItem(item.id, {details})}/>
          <div className="field-grid">
            <label>Nomor item<input placeholder={String(index + 1)} value={item.number} onChange={e => updateItem(item.id, {number: e.target.value})}/></label>
            <label>Kelompok item<select value={item.groupId} onChange={e => updateItem(item.id, {groupId: e.target.value})}>{orderedGroups(project).map(g => <option value={g.id} key={g.id}>{g.parentId ? "↳ " : ""}{g.name}</option>)}</select></label>
            <Decimal label="Volume" value={item.volume} onChange={volume => updateItem(item.id, {volume})}/>
            <label>Satuan<input placeholder="m² / unit / ls" value={item.unit} onChange={e => updateItem(item.id, {unit: e.target.value})}/></label>
            <RupiahInput label="Harga material (Rp)" value={item.material} onChange={material => updateItem(item.id, {material})}/>
            <RupiahInput label="Upah & alat (Rp)" value={item.labor} onChange={labor => updateItem(item.id, {labor})}/>
          </div>
          <div className="item-sum"><span>Harga satuan {rupiah(unitPrice(item))}</span><strong aria-label={`Jumlah harga ${rupiah(rowTotal(item))}`}>{rupiah(rowTotal(item))}</strong></div>
        </div>)}
        <button className="add-item" onClick={() => change(p => ({...p, items: [...p.items, newItem(group.id)]}))}><Plus size={18}/> Tambah item pekerjaan</button>
        {!group.parentId && <button className="secondary bottom" onClick={() => addGroup(group.id)}><Plus size={17}/> Tambah subkelompok</button>}
      </section>;
    })}
    <button className="add-group" onClick={() => addGroup()}><Plus size={18}/> Tambah kelompok pekerjaan</button>
    <button className="primary bottom" onClick={preview}><Eye size={19}/> Preview RAB</button>
  </>;
}
function GroupDescription({group, change}: {group: WorkGroup; change: (value: string) => void}) {
  const [expanded, setExpanded] = useState(Boolean(group.description));
  const label = group.parentId ? "Deskripsi subkelompok" : "Deskripsi kelompok";
  return expanded ? <label className="group-description">{label}
    <textarea rows={2} aria-label={label} value={group.description} onChange={event => change(event.currentTarget.value)}/>
  </label> : <button className="text-action" onClick={() => setExpanded(true)}><Plus size={15}/> {label}</button>;
}

function ItemDetails({details, change}: {details: string[]; change: (value: string[]) => void}) {
  function move(index: number, direction: number) {
    const updated = [...details];
    [updated[index], updated[index + direction]] = [updated[index + direction], updated[index]];
    change(updated);
  }
  return <div className="item-details">
    {details.length > 0 && <ul aria-label="Rincian pekerjaan">{details.map((detail, index) => <li key={index}>
      <textarea rows={1} aria-label={`Rincian pekerjaan ${index + 1}`} value={detail}
        onChange={event => change(details.map((current, i) => i === index ? event.currentTarget.value : current))}/>
      <div className="row-actions">
        <button className="icon-btn" aria-label={`Naikkan rincian ${index + 1}`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={15}/></button>
        <button className="icon-btn" aria-label={`Turunkan rincian ${index + 1}`} disabled={index === details.length - 1} onClick={() => move(index, 1)}><ArrowDown size={15}/></button>
        <button className="icon-btn danger" aria-label={`Hapus rincian ${index + 1}`} onClick={() => change(details.filter((_, i) => i !== index))}><Trash2 size={15}/></button>
      </div>
    </li>)}</ul>}
    <button className="text-action" onClick={() => change([...details, ""])}><Plus size={15}/> Tambah rincian pekerjaan</button>
  </div>;
}

export function ProjectSettings({project, change, expanded = false}: {project: Project; change: Change; expanded?: boolean}) {
  return <>
    <details className="settings" open={expanded || undefined}>
      <summary>Informasi proyek dan dokumen</summary>
      <div className="field-grid">
        <label>Nama proyek<input value={project.name} onChange={e => change(p => ({...p, name: e.target.value}))}/></label>
        <label>Nama client<input value={project.client} onChange={e => change(p => ({...p, client: e.target.value}))}/></label>
        <label>Informasi client<textarea value={project.clientDetails} onChange={e => change(p => ({...p, clientDetails: e.target.value}))}/></label>
        <label>Informasi pekerjaan<textarea value={project.workDetails} onChange={e => change(p => ({...p, workDetails: e.target.value}))}/></label>
        <label>Tanggal dokumen<input type="date" value={project.document.date} onChange={e => change(p => ({...p, document: {...p.document, date: e.target.value}}))}/></label>
        <label>Orientasi PDF<select value={project.document.orientation} onChange={e => change(p => ({...p, document: {...p.document, orientation: e.target.value === "portrait" ? "portrait" : "landscape"}}))}><option value="landscape">Lanskap</option><option value="portrait">Potret</option></select></label>
      </div>
      <label>Catatan<textarea value={project.document.notes} onChange={e => change(p => ({...p, document: {...p.document, notes: e.target.value}}))}/></label>
    </details>
    <details className="settings" open={expanded || undefined}>
      <summary>Biaya tambahan, pajak, dan pembulatan</summary>
      <div className="field-grid">
        <RupiahInput label="Biaya tambahan (Rp)" value={project.costs.extra} onChange={extra => change(p => ({...p, costs: {...p.costs, extra}}))}/>
        <Decimal label="Pajak (%)" value={project.costs.tax} onChange={tax => change(p => ({...p, costs: {...p.costs, tax}}))}/>
        <label>Pembulatan grand total<select value={project.costs.rounding} onChange={e => {
          const rounding = e.target.value as Project["costs"]["rounding"];
          change(p => ({...p, costs: {...p.costs, rounding}}));
        }}><option value="none">Tanpa pembulatan</option><option value="rupiah">Rupiah terdekat</option><option value="thousand">Ribu rupiah terdekat</option></select></label>
      </div>
      <p className="footnote">Pajak dihitung dari subtotal ditambah biaya tambahan.</p>
      <Summary project={project}/>
    </details>
  </>;
}
function Decimal({label, value, onChange}: {label: string; value: string; onChange: (value: string) => void}) {
  return <label>{label}<input inputMode="decimal" placeholder="0" value={value} onChange={e => {
    const next = e.target.value;
    if (numericInput.test(next) && Number.isFinite(Number(next.replace(",", ".")))) onChange(next);
  }}/></label>;
}
function Summary({project}: {project: Project}) {
  return <dl className="cost-summary">{summaryRows(project).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{rupiah(value)}</dd></div>)}</dl>;
}
export function DocumentPreview({project}: {project: Project}) {
  return <div className="paper">
    <h2>RENCANA ANGGARAN BIAYA</h2>
    <p><strong>Proyek</strong> {project.name}</p>
    {project.client && <p><strong>Client</strong> {project.client}</p>}
    {project.clientDetails && <p className="document-text">{project.clientDetails}</p>}
    {project.workDetails && <p className="document-text"><strong>Pekerjaan</strong> {project.workDetails}</p>}
    {project.document.date && <p><strong>Tanggal dokumen</strong> {project.document.date}</p>}
    <div className="table-scroll" tabIndex={0} aria-label="Rincian pekerjaan"><table className="document-table" role="table">
      <thead><tr><th>No</th><th>Uraian</th><th>Vol.</th><th>Sat.</th><th>Harga Satuan</th><th>Jumlah</th></tr></thead>
      <tbody>{orderedGroups(project).map(group => <Fragment key={group.id}>
        <tr className="group-row"><td colSpan={6}>{group.parentId ? "↳ " : ""}{group.name}
          {group.description.trim() && <div className="document-text group-specification">{group.description}</div>}
        </td></tr>
        {project.items.filter(item => item.groupId === group.id).map((item, index) => <tr className="document-item" key={item.id}>
          <td>{item.number || index + 1}</td><td className="document-text">{item.description || "—"}
            {workDetails(item).length > 0 && <ul className="document-details">{workDetails(item).map((detail, detailIndex) => <li key={detailIndex}>{detail}</li>)}</ul>}
          </td>
          <td><span className="preview-cell-label" aria-hidden="true">Volume</span>{volumeText(item.volume)}</td>
          <td><span className="preview-cell-label" aria-hidden="true">Satuan</span>{item.unit}</td>
          <td><span className="preview-cell-label" aria-hidden="true">Harga satuan</span>{rupiah(unitPrice(item))}</td>
          <td><span className="preview-cell-label" aria-hidden="true">Jumlah</span>{rupiah(rowTotal(item))}</td>
        </tr>)}
      </Fragment>)}</tbody>
    </table></div>
    <Summary project={project}/>
    {project.document.notes && <p className="document-text"><strong>Catatan</strong><br/>{project.document.notes}</p>}
  </div>;
}
export function ExcelReview({project}: {project: Project}) {
  return <div className="table-scroll" tabIndex={0} aria-label="Pratinjau item Excel"><table>
    <thead><tr><th>Kelompok</th><th>No</th><th>Uraian</th><th>Volume</th><th>Satuan</th><th>Material</th><th>Upah & alat</th></tr></thead>
    <tbody>{orderedGroups(project).flatMap(group => project.items.filter(item => item.groupId === group.id).map(item =>
      <tr key={item.id}><td>{group.name}</td><td>{item.number}</td><td>{item.description}</td><td>{volumeText(item.volume)}</td><td>{item.unit}</td><td>{item.material ? rupiah(numberValue(item.material)) : "—"}</td><td>{item.labor ? rupiah(numberValue(item.labor)) : "—"}</td></tr>))}</tbody>
  </table></div>;
}
