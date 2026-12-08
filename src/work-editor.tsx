import {useState} from "react";
import type {CSSProperties} from "react";
import {ArrowDown, ArrowUp, ChevronDown, Plus, Trash2} from "lucide-react";
import {Decimal, Summary} from "./editor";
import {RupiahInput} from "./rupiah-input";
import {defaultColumns, groupNumber, groupSubtotal, itemChildren, newItem, orderedGroups, rupiah, uid, unitPrice, volumeText, workRows} from "./model";
import type {Project, WorkColumn, WorkGroup, WorkItem} from "./model";

const labels: Record<WorkColumn, string> = {
  number: "No", description: "Item pekerjaan", unit: "Sat", volume: "Volume",
  material: "Material", labor: "Upah & alat", unitPrice: "Harga satuan", amount: "Jumlah harga",
};
const columnWidths: Record<WorkColumn, string> = {
  number: "minmax(29px,.5fr)", description: "minmax(120px,2.4fr)", unit: "minmax(28px,.45fr)", volume: "minmax(39px,.6fr)",
  material: "minmax(59px,1fr)", labor: "minmax(59px,1fr)", unitPrice: "minmax(59px,1fr)", amount: "minmax(68px,1.2fr)",
};
type Row = ReturnType<typeof workRows>[number];
type Add = "work" | "heading" | "description" | "group" | "subgroup" | "child";
type Change = (update: (project: Project) => Project) => void;

export function Editor({project, change, settings}: {project: Project; change: Change; settings: () => void}) {
  const [editing, setEditing] = useState(() => {
    const [first] = project.items;
    return project.items.length === 1 && first && !first.description && !first.material && !first.labor && !first.kind && !first.parentItemId ? first.id : "";
  });
  const [target, setTarget] = useState(project.groups[0]?.id ?? "");
  const [expanded, setExpanded] = useState<string[]>([]);
  const [menu, setMenu] = useState(false);
  const groups = orderedGroups(project);
  const columns = project.columnOrder ?? defaultColumns;
  const standardColumns = columns.every((column, index) => column === defaultColumns[index]);
  const currentGroup = groups.find(group => group.id === target) ?? groups[0];
  const activeItem = project.items.find(item => item.id === editing);
  const simpleGroup = groups.length === 1 && !groups[0].autoNumber && !groups[0].number && groups[0].name === "Pekerjaan Utama" && !groups[0].description;

  function edit(id: string, groupId: string) {
    setTarget(groupId);
    setEditing(id);
  }
  function patch(item: WorkItem, values: Partial<WorkItem>) {
    change(p => ({...p, items: p.items.map(row => row.id === item.id ? {...row, ...values} : row)}));
  }
  function patchGroup(group: WorkGroup, values: Partial<WorkGroup>) {
    change(p => ({...p, groups: p.groups.map(row => row.id === group.id ? {...row, ...values} : row)}));
  }
  function addItem(groupId: string, kind?: WorkItem["kind"], parentItemId?: string, afterId?: string) {
    const item = {...newItem(groupId, parentItemId), ...(kind ? {kind} : {})};
    change(p => {
      const index = afterId ? p.items.findIndex(row => row.id === afterId) : -1;
      if (index < 0) return {...p, items: [...p.items, item]};
      return {...p, items: [...p.items.slice(0, index + 1), item, ...p.items.slice(index + 1)]};
    });
    edit(item.id, groupId);
  }
  function addChild(parent: WorkItem) {
    const hasChildren = itemChildren(project, parent.id).length > 0;
    const transfer = !hasChildren && Boolean(parent.material || parent.labor);
    if (transfer && !confirm("Pindahkan volume, satuan, dan harga langsung ke sub-item pertama?")) return;
    const child = newItem(parent.groupId, parent.id);
    if (transfer) Object.assign(child, {volume: parent.volume, unit: parent.unit, material: parent.material, labor: parent.labor});
    change(p => ({
      ...p, items: [...(transfer ? p.items.map(row => row.id === parent.id ? {...row, material: "", labor: ""} : row) : p.items), child],
    }));
    setExpanded(ids => ids.includes(parent.id) ? ids : [...ids, parent.id]);
    edit(child.id, child.groupId);
  }
  function add(type: Add) {
    setMenu(false);
    if (type === "child") {
      if (activeItem && !activeItem.parentItemId && !activeItem.kind) addChild(activeItem);
      return;
    }
    if (type === "group" || type === "subgroup" || !currentGroup) {
      const parentId = type === "subgroup" ? currentGroup?.parentId || currentGroup?.id || "" : "";
      const group: WorkGroup = {id: uid(), name: "", description: "", parentId, autoNumber: true};
      if (type === "group" || type === "subgroup") {
        change(p => ({...p, groups: [...p.groups, group]}));
        edit(group.id, group.id);
      } else {
        const item = {...newItem(group.id), ...(type === "work" ? {} : {kind: type})};
        change(p => ({...p, groups: [...p.groups, {...group, name: "Pekerjaan Utama", autoNumber: false}], items: [...p.items, item]}));
        edit(item.id, group.id);
      }
      return;
    }
    const afterId = activeItem?.groupId === currentGroup.id ? activeItem.parentItemId || activeItem.id : undefined;
    addItem(currentGroup.id, type === "work" ? undefined : type, undefined, afterId);
  }
  function remove(item: WorkItem) {
    const children = itemChildren(project, item.id);
    if (!confirm(children.length ? "Hapus pekerjaan ini beserta seluruh sub-itemnya?" : "Hapus baris ini?")) return;
    change(p => ({...p, items: p.items.filter(row => row.id !== item.id && row.parentItemId !== item.id)}));
    setEditing("");
  }
  function useDirectPrice(child: WorkItem) {
    const parent = project.items.find(row => row.id === child.parentItemId);
    if (!parent || itemChildren(project, parent.id).length !== 1) return;
    if (!confirm("Pindahkan harga sub-item ini ke induk dan simpan uraiannya sebagai rincian?")) return;
    const details = [...parent.details, ...(child.description && child.description !== parent.description ? [child.description] : []), ...child.details];
    change(p => ({
      ...p, items: p.items.filter(row => row.id !== child.id).map(row => row.id === parent.id
        ? {...row, volume: child.volume, unit: child.unit, material: child.material, labor: child.labor, details} : row),
    }));
    edit(parent.id, parent.groupId);
  }
  function move(item: WorkItem, offset: number) {
    const siblings = project.items.filter(row => row.groupId === item.groupId && row.parentItemId === item.parentItemId);
    const index = siblings.findIndex(row => row.id === item.id);
    const other = siblings[index + offset];
    if (!other) return;
    change(p => {
      const items = [...p.items];
      const first = items.findIndex(row => row.id === item.id);
      const second = items.findIndex(row => row.id === other.id);
      [items[first], items[second]] = [items[second], items[first]];
      return {...p, items};
    });
  }

  return <section className="work-editor" aria-label="Daftar pekerjaan">
    <div className="work-toolbar">
      <h2>Daftar pekerjaan</h2>
      <details className="column-settings">
        <summary>Urutan kolom</summary>
        <ol>{columns.map((column, index) => <li key={column}>{labels[column]}
          <button type="button" aria-label={`Naikkan kolom ${labels[column]}`} disabled={index === 0} onClick={() => {
            const order = [...columns];
            [order[index - 1], order[index]] = [order[index], order[index - 1]];
            change(p => ({...p, columnOrder: order}));
          }}><ArrowUp size={15}/></button></li>)}</ol>
        <button type="button" className="text-action" onClick={() => change(p => ({...p, columnOrder: undefined}))}>Gunakan urutan standar</button>
      </details>
    </div>
    <div className="add-row-area">
      <button type="button" className="secondary" aria-expanded={menu} onClick={() => setMenu(open => !open)}><Plus size={18}/> Tambah Baris <ChevronDown size={16}/></button>
      {menu && <div className="add-row-menu">
        {groups.length > 1 && <label>Tambahkan ke<select value={currentGroup?.id ?? ""} onChange={event => setTarget(event.currentTarget.value)}>
          {groups.map(group => <option key={group.id} value={group.id}>{group.name || "Kelompok baru"}</option>)}
        </select></label>}
        <div>
          <button type="button" onClick={() => add("work")}>Item pekerjaan</button>
          <button type="button" disabled={!activeItem || Boolean(activeItem.kind || activeItem.parentItemId)} onClick={() => add("child")}>Sub-item pekerjaan</button>
          <button type="button" onClick={() => add("heading")}>Judul bagian</button>
          <button type="button" onClick={() => add("description")}>Deskripsi pekerjaan</button>
          <button type="button" onClick={() => add("group")}>Kelompok utama</button>
          <button type="button" disabled={!currentGroup} onClick={() => add("subgroup")}>Subkelompok</button>
        </div>
      </div>}
    </div>
    {groups.map(group => {
      const rows = workRows(project, group.id);
      const number = groupNumber(project, group);
      const showHeading = !simpleGroup || editing === group.id;
      return <section className={`work-group${group.parentId ? " work-subgroup" : ""}`} key={group.id}>
        {showHeading && <button type="button" className="compact-group" onClick={() => edit(editing === group.id ? "" : group.id, group.id)}>
          <span>{number && `${number}. `}{group.name || (group.parentId ? "Subkelompok baru" : "Kelompok baru")}</span><small>{rupiah(groupSubtotal(project, group))}</small>
        </button>}
        {editing === group.id && <form className="active-work" aria-label="Edit kelompok" onSubmit={event => {event.preventDefault(); addItem(group.id)}}>
          <div className="field-grid">
            <label>No<input value={number} onChange={event => patchGroup(group, {number: event.currentTarget.value})}/></label>
            <label>Judul kelompok<input autoFocus required value={group.name} onChange={event => patchGroup(group, {name: event.currentTarget.value})}/></label>
          </div>
          {group.number !== undefined && <button type="button" className="text-action" onClick={() => patchGroup(group, {number: undefined, autoNumber: true})}>Gunakan nomor otomatis</button>}
          <label>Deskripsi kelompok<textarea value={group.description} onChange={event => patchGroup(group, {description: event.currentTarget.value})}/></label>
          <div className="work-form-actions">
            <button className="primary" type="submit">Selesai &amp; tambah pekerjaan</button>
            <button className="secondary" type="button" onClick={() => setEditing("")}>Selesai</button>
            <button type="button" className="icon-btn danger" aria-label="Hapus kelompok" onClick={() => {
              if (!confirm("Hapus kelompok ini beserta subkelompok dan seluruh barisnya?")) return;
              const ids = new Set([group.id, ...groups.filter(child => child.parentId === group.id).map(child => child.id)]);
              change(p => ({...p, groups: p.groups.filter(row => !ids.has(row.id)), items: p.items.filter(row => !ids.has(row.groupId))}));
              setEditing("");
            }}><Trash2 size={18}/></button>
          </div>
        </form>}
        {rows.length > 0 && <div className="work-table" style={{"--work-columns": columns.map(column => columnWidths[column]).join(" ")} as CSSProperties}>
          <div className="work-column-head" aria-hidden="true">
            {standardColumns && <span className="work-price-head">Harga Satuan</span>}
            {columns.map(column => <span key={column}>{standardColumns && column === "unitPrice" ? "Jumlah" : labels[column]}</span>)}
          </div>
          {rows.map(row => {
            const {item} = row;
            const parentOpen = expanded.includes(item.parentItemId ?? "") || editing === item.parentItemId || activeItem?.parentItemId === item.parentItemId && Boolean(item.parentItemId);
            if (item.parentItemId && !parentOpen) return null;
            const siblings = project.items.filter(entry => entry.groupId === item.groupId && entry.parentItemId === item.parentItemId);
            const index = siblings.findIndex(entry => entry.id === item.id);
            return <div key={item.id} className={`work-entry${item.parentItemId ? " work-child" : ""}`}>
              <div className="work-row-line">
                <button type="button" className={`compact-work${item.kind ? " work-" + item.kind : ""}`} aria-expanded={editing === item.id}
                  aria-label={`Edit ${item.description || (item.kind ? labels.description : "pekerjaan baru")}`}
                  onClick={() => edit(editing === item.id ? "" : item.id, item.groupId)}>
                  {item.kind ? <span>{item.description || (item.kind === "heading" ? "Judul bagian baru" : "Deskripsi baru")}</span> :
                    columns.map(column => <span key={column} className={`work-cell work-cell-${column}`}>{compactValue(row, column)}</span>)}
                </button>
                {row.childCount > 0 && <button type="button" className="icon-btn" aria-label={`Sub-item ${item.description}`} aria-expanded={expanded.includes(item.id) || editing === item.id || activeItem?.parentItemId === item.id} onClick={() => {
                  if (editing === item.id || activeItem?.parentItemId === item.id) setEditing("");
                  const open = expanded.includes(item.id) || editing === item.id || activeItem?.parentItemId === item.id;
                  setExpanded(ids => open ? ids.filter(id => id !== item.id) : [...ids, item.id]);
                }}><ChevronDown size={18}/></button>}
              </div>
              {editing === item.id && <ItemForm key={item.id} row={row} columns={columns} groups={groups} change={values => patch(item, values)}
                done={() => setEditing("")} next={() => addItem(item.groupId, undefined, item.parentItemId, item.id)}
                addChild={() => addChild(item)} remove={() => remove(item)}
                moveUp={index > 0 ? () => move(item, -1) : undefined}
                moveDown={index + 1 < siblings.length ? () => move(item, 1) : undefined}
                direct={item.parentItemId && itemChildren(project, item.parentItemId).length === 1 ? () => useDirectPrice(item) : undefined}
                moveGroup={id => {
                  change(p => ({...p, items: p.items.map(entry => entry.id === item.id || entry.parentItemId === item.id ? {...entry, groupId: id} : entry)}));
                  setTarget(id);
                }}/>}
            </div>;
          })}
        </div>}
      </section>;
    })}
    <div className="work-summary"><h3>Ringkasan RAB</h3><Summary project={project}/>
      <button type="button" className="text-action" onClick={settings}>Pengaturan jasa, pajak, dan catatan</button>
      {project.document.notes && <p className="document-text"><strong>Catatan</strong><br/>{project.document.notes}</p>}
    </div>
  </section>;
}

function compactValue({item, number, childCount, amount}: Row, column: WorkColumn) {
  if (column === "number") return number;
  if (column === "description") return <>{item.description || "Pekerjaan baru"}{childCount > 0 && <small>{childCount} sub-item</small>}{item.details.some(detail => detail.trim()) && <small>Rincian</small>}</>;
  if (column === "amount") return rupiah(amount);
  if (childCount) return "";
  if (column === "unit") return item.unit;
  if (column === "volume") return volumeText(item.volume);
  if (column === "unitPrice") return rupiah(unitPrice(item));
  return item[column] ? rupiah(Number(item[column].replace(",", "."))) : "";
}

function ItemForm({row, columns, groups, change, done, next, addChild, direct, remove, moveUp, moveDown, moveGroup}: {
  row: Row; columns: readonly WorkColumn[]; groups: WorkGroup[]; change: (value: Partial<WorkItem>) => void;
  done: () => void; next: () => void; addChild: () => void; direct?: () => void; remove: () => void;
  moveUp?: () => void; moveDown?: () => void; moveGroup: (id: string) => void;
}) {
  const {item, number, childCount, amount} = row;
  const [detailsOpen, setDetailsOpen] = useState(false);
  function field(column: WorkColumn) {
    switch (column) {
      case "number": return <label>No<input value={number} onChange={event => change({number: event.currentTarget.value, manualNumber: true})}/></label>;
      case "description": return <label>{item.kind === "heading" ? "Judul bagian" : item.kind === "description" ? "Deskripsi pekerjaan" : "Item pekerjaan"}<textarea autoFocus required rows={2} value={item.description} onChange={event => change({description: event.currentTarget.value})}/></label>;
      case "unit": return <label>Sat<input value={item.unit} onChange={event => change({unit: event.currentTarget.value})}/></label>;
      case "volume": return <Decimal label="Volume" value={item.volume} onChange={volume => change({volume})}/>;
      case "material": return <RupiahInput label="Harga material (Rp)" value={item.material} onChange={material => change({material})}/>;
      case "labor": return <RupiahInput label="Upah & alat (Rp)" value={item.labor} onChange={labor => change({labor})}/>;
      case "unitPrice": return <div className="work-result"><span>Harga satuan</span><output>{rupiah(unitPrice(item))}</output></div>;
      case "amount": return <div className="work-result"><span>{childCount ? "Subtotal sub-item" : "Jumlah harga"}</span><output>{rupiah(amount)}</output></div>;
    }
  }
  const shownColumns = item.kind ? ["description"] as const : childCount ? columns.filter(column => ["number", "description", "amount"].includes(column)) : columns;
  return <form className="active-work" aria-label="Edit baris pekerjaan" onSubmit={event => {event.preventDefault(); next()}}>
    <div className="work-fields">{shownColumns.map(column => <div className={`work-field-${column}`} key={column}>{field(column)}</div>)}</div>
    <div className="work-options">
      {!item.kind && (item.manualNumber || item.number) && <button type="button" className="text-action" onClick={() => change({number: "", manualNumber: undefined})}>Gunakan nomor otomatis</button>}
      {!item.kind && !item.parentItemId && <button type="button" className="text-action" onClick={addChild}><Plus size={15}/> Tambah sub-item</button>}
      {!item.kind && <button type="button" className="text-action" aria-expanded={detailsOpen} onClick={() => {
        setDetailsOpen(open => !open);
        if (!detailsOpen && item.details.length === 0) change({details: [""]});
      }}>{item.details.length ? `Rincian (${item.details.length})` : "Tambah rincian"}</button>}
      {direct && <button className="text-action" type="button" onClick={direct}>Jadikan harga langsung</button>}
    </div>
    {detailsOpen && <div className="work-details">
      {item.details.map((detail, index) => <div key={index} className="work-detail">
        <textarea aria-label={`Rincian pekerjaan ${index + 1}`} rows={2} value={detail} onChange={event => change({details: item.details.map((value, i) => i === index ? event.currentTarget.value : value)})}/>
        <button type="button" className="icon-btn" aria-label={`Naikkan rincian ${index + 1}`} disabled={index === 0} onClick={() => {
          const details = [...item.details]; [details[index - 1], details[index]] = [details[index], details[index - 1]]; change({details});
        }}><ArrowUp size={15}/></button>
        <button type="button" className="icon-btn danger" aria-label={`Hapus rincian ${index + 1}`} onClick={() => change({details: item.details.filter((_, i) => i !== index)})}><Trash2 size={15}/></button>
      </div>)}
      <button type="button" className="text-action" onClick={() => change({details: [...item.details, ""]})}><Plus size={15}/> Tambah rincian pekerjaan</button>
    </div>}
    {!item.parentItemId && groups.length > 1 && <details className="move-work"><summary>Pindahkan ke kelompok lain</summary>
      <label>Kelompok<select value={item.groupId} onChange={event => moveGroup(event.currentTarget.value)}>{groups.map(group => <option key={group.id} value={group.id}>{group.name || "Kelompok baru"}</option>)}</select></label>
    </details>}
    <div className="work-form-actions">
      <button type="submit" className="primary">Selesai &amp; tambah berikutnya</button>
      <button type="button" className="secondary" onClick={done}>Selesai</button>
      <button type="button" className="icon-btn" disabled={!moveUp} aria-label="Naikkan baris" onClick={moveUp}><ArrowUp size={18}/></button>
      <button type="button" className="icon-btn" disabled={!moveDown} aria-label="Turunkan baris" onClick={moveDown}><ArrowDown size={18}/></button>
      <button type="button" className="icon-btn danger" aria-label="Hapus baris" onClick={remove}><Trash2 size={18}/></button>
    </div>
  </form>;
}
