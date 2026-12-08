import type {Project} from "./model";
import {documentRows, groupSubtotalLabel, numericInput, numberValue, orderedGroups, rupiah, summaryRows, unitPrice, volumeText, workDetails} from "./model";


import {RupiahInput} from "./rupiah-input";


type Change = (update: (project: Project) => Project) => void;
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
      <summary>Jasa, biaya tambahan, pajak, dan pembulatan</summary>
      <div className="field-grid">
        <RupiahInput label="Biaya tambahan (Rp)" value={project.costs.extra} onChange={extra => change(p => ({...p, costs: {...p.costs, extra}}))}/>
        <Decimal label="Jasa (%)" value={project.costs.service ?? ""} onChange={service => change(p => ({...p, costs: {...p.costs, service}}))}/>
        <Decimal label="Pajak (%)" value={project.costs.tax} onChange={tax => change(p => ({...p, costs: {...p.costs, tax}}))}/>
        <label>Pembulatan grand total<select value={project.costs.rounding} onChange={e => {
          const rounding = e.target.value as Project["costs"]["rounding"];
          change(p => ({...p, costs: {...p.costs, rounding}}));
        }}><option value="none">Tanpa pembulatan</option><option value="rupiah">Rupiah terdekat</option><option value="thousand">Ribu rupiah terdekat</option></select></label>
      </div>
      <p className="footnote">Jasa dihitung dari jumlah pekerjaan. Pajak dihitung dari total setelah jasa ditambah biaya tambahan.</p>
      <Summary project={project}/>
    </details>
  </>;
}
export function Decimal({label, value, onChange}: {label: string; value: string; onChange: (value: string) => void}) {
  return <label>{label}<input inputMode="decimal" placeholder="0" value={value} onChange={e => {
    const next = e.target.value;
    if (numericInput.test(next) && Number.isFinite(Number(next.replace(",", ".")))) onChange(next);
  }}/></label>;
}
export function Summary({project}: {project: Project}) {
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
      <thead><tr><th rowSpan={2}>No</th><th rowSpan={2}>Item pekerjaan</th><th rowSpan={2}>Sat</th><th rowSpan={2}>Volume</th><th colSpan={3}>Harga Satuan</th><th rowSpan={2}>Jumlah harga</th></tr><tr><th>Material</th><th>Upah &amp; Alat</th><th>Jumlah</th></tr></thead>
      <tbody>{documentRows(project).map(entry => {
        if (entry.kind === "group") {
          const {group, number} = entry;
          return <tr className="group-row" key={group.id}><td colSpan={8}>{group.parentId ? "↳ " : ""}{number && `${number}. `}{group.name}
            {group.description.trim() && <div className="document-text group-specification">{group.description}</div>}
          </td></tr>;
        }
        if (entry.kind === "subtotal") return <tr className="document-subtotal" key={`subtotal-${entry.group.id}`}><td colSpan={7}>{groupSubtotalLabel(entry.group)}</td><td>{rupiah(entry.amount)}</td></tr>;
        const {item, number, childCount, amount} = entry.row;
        if (item.kind) return <tr className={`document-note ${item.kind}`} key={item.id}><td colSpan={8} className="document-text">{item.description}</td></tr>;
        const details = workDetails(item);
        const label = <>{item.description || "—"}{details.length > 0 && <ul className="document-details">{details.map((detail, index) => <li key={index}>{detail}</li>)}</ul>}</>;
        if (childCount) return <tr className="document-parent" key={item.id}><td>{number}</td><td colSpan={6} className="document-text">{label}</td><td>{rupiah(amount)}</td></tr>;
        return <tr className={`document-item${item.parentItemId ? " document-child" : ""}`} key={item.id}>
          <td>{number}</td><td className="document-text">{label}</td>
          <td><span className="preview-cell-label" aria-hidden="true">Sat</span>{item.unit}</td>
          <td><span className="preview-cell-label" aria-hidden="true">Volume</span>{volumeText(item.volume)}</td>
          <td><span className="preview-cell-label" aria-hidden="true">Material</span>{rupiah(numberValue(item.material))}</td>
          <td><span className="preview-cell-label" aria-hidden="true">Upah &amp; Alat</span>{rupiah(numberValue(item.labor))}</td>
          <td><span className="preview-cell-label" aria-hidden="true">Harga satuan</span>{rupiah(unitPrice(item))}</td>
          <td><span className="preview-cell-label" aria-hidden="true">Jumlah</span>{rupiah(amount)}</td>
        </tr>;
      })}</tbody>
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
