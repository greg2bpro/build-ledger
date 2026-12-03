import './style.css';
import { registerSW } from 'virtual:pwa-register';
import * as db from './store.js';
import * as sync from './sync.js';
import * as drive from './drive.js';

registerSW({ immediate: true });

const app = document.getElementById('app');
const PREFS_KEY = 'build-ledger-prefs-v1';
const ACC = { green: ['#2f6f5e', '#5cb89f', 'Green'], blue: ['#2f5fb0', '#7f9fe0', 'Blue'], violet: ['#6a4bb0', '#a791e0', 'Violet'], amber: ['#a8651b', '#e0a15a', 'Amber'], rose: ['#b0405a', '#e08aa0', 'Rose'] };
const NEWCOL = ['#7a5fb0', '#b0405a', '#2a8a9a', '#8a7a2a', '#5a7a2a', '#a04a8a'];
const WH = ['Local only', 'Local + cloud', 'Cloud only', 'Not created yet'];

const prefs = (() => { try { return JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch { return {}; } })();
const S = {
  tab: prefs.tab || 'apps', view: prefs.view || 'desktop', group: prefs.group || 'status',
  mode: prefs.mode || 'system', accent: prefs.accent || 'green',
  sel: null, q: '', fk: '', fm: '', fw: '', fs: '', sk: 'name', sd: 1, flat: false,
  look: false, edf: false, focus: null, editing: null, adding: null, formRows: 1, collapsed: {},
};
function savePrefs() {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify({ tab: S.tab, view: S.view, group: S.group, mode: S.mode, accent: S.accent })); } catch { /* ignore */ }
}

// ---------- helpers ----------
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const all = () => db.entries();
const byId = (id) => db.entry(id);
const kids = (id) => all().filter((x) => x.parent === id);
const tops = () => all().filter((x) => !x.parent || !byId(x.parent));
const isLocal = (l) => l.type === 'Local folder';
const isUrl = (s) => /^https?:\/\//i.test(s || '');
const locs = (p) => p.locs || [];
const tools = (p) => p.tools || [];
function whereOf(p) {
  const a = locs(p).some(isLocal), b = locs(p).some((l) => !isLocal(l));
  return a && b ? 'Local + cloud' : a ? 'Local only' : b ? 'Cloud only' : 'Not created yet';
}
const hasCloud = (p) => locs(p).some((l) => !isLocal(l));
const statuses = () => db.opt('statuses');
const ORDER = () => statuses().map((s) => s.k);
const LBL = (k) => { const s = statuses().find((x) => x.k === k); return s ? s.l : k || 'No status'; };
// App kinds, in the same order as the Kinds list.
const appKinds = () => { const a = db.opt('appKinds'), k = db.opt('kinds'); return [...k.filter((x) => a.includes(x)), ...a.filter((x) => !k.includes(x))]; };
// Archived: the entry itself, or its parent, is archived.
const archivedDeep = (p) => !!(p.archived || (p.parent && byId(p.parent) && byId(p.parent).archived));
const liveKids = (id) => kids(id).filter((k) => !k.archived);
const inApps = (p) => appKinds().includes(p.kind);
function textMatch(p) {
  const q = S.q.toLowerCase().trim();
  if (!q) return true;
  return [p.name, p.desc, p.kind, p.mw, p.launch, ...tools(p).map((t) => t[0]), ...locs(p).map((l) => `${l.label} ${l.where}`)].join(' ').toLowerCase().includes(q);
}
const scope = (p) => !archivedDeep(p) && (S.tab === 'all' || inApps(p));
function pass(p) {
  const wide = S.tab !== 'apps';
  return textMatch(p) && (!S.fs || p.st === S.fs) && (!S.fk || p.kind === S.fk) &&
    (!wide || ((!S.fm || p.mw === S.fm) && (!S.fw || whereOf(p) === S.fw)));
}
// Add-ons to show under an entry: on the Archive tab all of them, elsewhere only those not archived.
const kidsFor = (p) => (S.tab === 'archive' ? kids(p.id) : liveKids(p.id));
const shown = (p) => pass(p) || kidsFor(p).some(pass);
const kidsShown = (p) => (pass(p) ? kidsFor(p) : kidsFor(p).filter(pass));
// Archive tab: archived entries, with add-ons nested under an archived parent.
const archiveTops = () => all().filter((p) => p.archived && !(p.parent && byId(p.parent) && byId(p.parent).archived));
const listTops = () => (S.tab === 'archive' ? archiveTops() : tops().filter(scope)).filter(shown);
const dark = () => S.mode === 'dark' || (S.mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
function stCol(k) {
  const s = statuses().find((x) => x.k === k);
  const hex = (s && s.c) || '#888888';
  return dark() ? `color-mix(in srgb, ${hex} 62%, white)` : hex;
}
const tasksOf = (p) => db.tasksOf(p.id);
const tdone = (p) => tasksOf(p).filter((t) => t.done).length;
const pill = (s) => `<span class="pill" style="color:${stCol(s)}">${esc(LBL(s))}</span>`;
function hue(n) { let h = 0; for (let i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) % 360; return h; }
function initials(n) { const w = (n || '?').replace(/ add-on$/i, '').trim().split(/\s+/); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase(); }
const toolTip = (p) => tools(p).map((t) => esc(t[0]) + (t[1] ? ' — ' + esc(t[1]) : '')).join('<br>');
const opt = (v, l, cur) => `<option value="${esc(v)}"${cur == v ? ' selected' : ''}>${esc(l)}</option>`;
const sel = (id, list, cur, allLabel) => `<select id="${id}" data-f="${id}" aria-label="${allLabel}"><option value="">${allLabel}</option>${list.map((x) => opt(x, x, cur)).join('')}</select>`;
const withCur = (list, cur) => (cur && !list.includes(cur) ? [...list, cur] : list);

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), 2200);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch { /* ignore */ }
    ta.remove();
  }
  toast('Copied');
}

// ---------- launching (only when running from the local server on this PC) ----------
let canLaunch = false;
fetch('./api/ping', { cache: 'no-store' })
  .then((r) => (r.ok ? r.json() : null))
  .then((j) => { if (j && j.launcher) { canLaunch = true; render(true); } })
  .catch(() => {});
const localFolder = (p) => { const l = locs(p).find(isLocal); return l ? l.where : ''; };
const LAUNCHABLE = /\.(vbs|bat|cmd|exe|lnk)$/i;
const launchable = (p) => canLaunch && !!localFolder(p) && LAUNCHABLE.test((p.launch || '').trim().replace(/^"|"$/g, ''));
async function localAction(kind, body) {
  try {
    const r = await fetch(`./api/${kind}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Build-Ledger': '1' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    toast(r.ok ? (kind === 'launch' ? `Launching ${body.name}…` : 'Opening folder…') : (j.error || 'That did not work.'));
  } catch { toast('The local Build Ledger is not running.'); }
}
const launchEntry = (p) => localAction('launch', { folder: localFolder(p), launch: p.launch.trim(), name: p.name });

function applyLook() {
  const d = dark();
  app.classList.toggle('dark', d);
  app.style.setProperty('--accent', ACC[S.accent][d ? 1 : 0]);
  app.style.setProperty('--accent-fg', d ? '#0d1311' : '#ffffff');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = d ? '#1b211e' : ACC[S.accent][0];
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => render(true));

// ---------- sync status chip ----------
function syncChip() {
  const st = sync.getState();
  const m = db.getMeta();
  const t = m.lastSync ? new Date(m.lastSync).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  const map = {
    off: ['warn', 'Connect Google Drive', 'Your entries are only saved in this browser. Click to save them to Google Drive.'],
    signin: ['warn', 'Sign in to sync', 'Click to sign in to Google so changes are saved to Drive.'],
    syncing: ['syncing', 'Syncing…', 'Saving to Google Drive'],
    ok: [m.dirty ? 'syncing' : 'ok', m.dirty ? 'Saving soon…' : `Synced ${t}`, 'Saved to Google Drive. Click to sync again now.'],
    offline: ['warn', 'Offline', 'No internet. Changes are kept on this device and sync when you are back online.'],
    error: ['err', 'Sync problem', st.msg || 'Something went wrong. Click to try again.'],
  };
  const [cls, label, title] = map[st.phase] || map.off;
  return `<button class="sync ${cls}" id="syncchip" data-act="syncchip" title="${esc(st.msg && st.phase !== 'error' ? st.msg : title)}">${esc(label)}</button>`;
}
function refreshSyncUi() {
  const chip = document.getElementById('syncchip');
  if (chip) chip.outerHTML = syncChip();
  const box = document.getElementById('drivebox');
  if (box) box.innerHTML = driveBox();
}

// ---------- top bar, filters, settings ----------
function topbar() {
  const apps = S.tab === 'apps';
  const live = tops().filter((p) => !archivedDeep(p));
  const nApps = live.filter(inApps).length, nAll = live.length, nArch = all().filter((p) => p.archived).length;
  const tab = (v, label, n) => `<button role="tab" data-act="tab" data-v="${v}" aria-selected="${S.tab === v}">${label}<span class="cnt">${n}</span></button>`;
  let h = `<div class="top"><span class="brand"><img src="./icons/icon-192.png" alt="">Build Ledger</span>` +
    (apps ? `<div class="seg" role="group" aria-label="View"><button data-act="view" data-v="desktop" aria-pressed="${S.view === 'desktop'}">Desktop</button><button data-act="view" data-v="ledger" aria-pressed="${S.view === 'ledger'}">Ledger</button></div>` : '') +
    `<span class="sp"></span>${syncChip()}<input class="search" id="q" type="search" placeholder="Search name, tools, host" aria-label="Search" value="${esc(S.q)}">` +
    `<button class="btn" data-act="look" aria-expanded="${S.look}">Settings</button><button class="btn pri" data-act="new">+ Add</button></div>` +
    `<div class="tabs" role="tablist">${tab('apps', 'Applications', nApps)}${tab('all', 'All projects', nAll)}${tab('archive', 'Archive', nArch)}</div>` +
    (S.look ? settingsPanel() : '');
  const stSel = `<select id="fs" data-f="fs" aria-label="Status"><option value="">Any status</option>${ORDER().map((k) => opt(k, LBL(k), S.fs)).join('')}</select>`;
  if (apps) {
    h += `<div class="sub"><span class="lab">Filter</span>${sel('fk', appKinds(), S.fk, 'All app kinds')}${stSel}` +
      (S.view === 'desktop' ? `<span class="sp"></span><label><span class="lab">Group by</span><select id="grp" data-f="group" aria-label="Group by">${[['status', 'Status'], ['where', 'Location']].map((o) => opt(o[0], o[1], S.group)).join('')}</select></label>` : '<span class="sp"></span>') +
      edfBtn() + '</div>';
  } else {
    h += `<div class="sub"><span class="lab">Filter</span>${sel('fk', db.opt('kinds'), S.fk, 'All kinds')}${sel('fm', db.opt('madeWith'), S.fm, 'Any made with')}${stSel}${sel('fw', WH, S.fw, 'Any location')}<span class="sp"></span>${S.tab === 'all' ? `<label class="chk"><input type="checkbox" id="nest" data-f="flat" ${S.flat ? '' : 'checked'}> Nest add-ons</label>` : ''}${edfBtn()}</div>`;
  }
  if (S.edf) h += edfPanel();
  return h;
}
function driveBox() {
  const st = sync.getState().phase;
  const m = db.getMeta();
  const connected = st !== 'off';
  let h = `<span class="lab">Google Drive</span>`;
  if (!connected) {
    h += `<button class="btn pri" data-act="connect">Connect Google Drive</button><span class="hint">Saves your list to a "Build Ledger" folder in your Drive so your phone and PC share it. The app can only see files it made itself.</span>`;
  } else {
    h += (st === 'signin' ? `<button class="btn pri" data-act="connect">Sign in to sync</button>` : `<button class="btn" data-act="syncnow">Sync now</button>`) +
      `<button class="btn" data-act="disconnect">Disconnect</button><span class="hint">${m.lastSync ? 'Last synced ' + esc(new Date(m.lastSync).toLocaleString()) + '. ' : ''}Data file: My Drive › Build Ledger › build-ledger-data.json</span>`;
  }
  return h;
}
function settingsPanel() {
  const sw = Object.keys(ACC).map((k) => `<button class="dotc" data-act="accent" data-v="${k}" aria-pressed="${S.accent === k}" aria-label="${ACC[k][2]}" title="${ACC[k][2]}" style="background:${ACC[k][dark() ? 1 : 0]}"></button>`).join('');
  const md = ['light', 'dark', 'system'].map((m) => `<button data-act="mode" data-v="${m}" aria-pressed="${S.mode === m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('');
  return `<div class="look">
    <div class="row" id="drivebox">${driveBox()}</div>
    <div class="row"><span class="sw"><span class="lab">Mode</span><span class="seg">${md}</span></span><span class="sw"><span class="lab">Colour</span>${sw}</span></div>
    <div class="row"><span class="lab">Backup</span><button class="btn" data-act="export">Download a backup</button><label class="btn">Import or restore<input type="file" id="importfile" accept=".json,application/json" multiple hidden></label>${all().length ? '' : '<button class="btn" data-act="examples">Add example entries</button>'}${installBtn()}</div>
    <div class="row"><span class="hint">Pick a backup or one or more project update files (you can select several). They are merged into your list and never delete anything.</span></div>
  </div>`;
}
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (S.look) render(true); });
const installBtn = () => (installEvt ? '<button class="btn" data-act="install">Install as an app</button>' : '');

const edfBtn = () => `<button class="btn sm" data-act="edf" aria-expanded="${S.edf}">${S.edf ? 'Done editing' : 'Edit filters'}</button>`;
const cnt = (field, v) => all().filter((p) => p[field] === v).length;
const rmBtn = (act, i, n) => (n
  ? `<button class="ib" disabled title="In use by ${n} entr${n > 1 ? 'ies' : 'y'}. Change those first.">×</button>`
  : `<button class="ib" data-act="${act}" data-i="${i}" aria-label="Remove" title="Remove">×</button>`);
const addRow = (k, ph) => `<div class="addrow"><input id="add-${k}" data-go="go-${k}" placeholder="${ph}"><button class="btn sm" id="go-${k}" data-act="addopt" data-v="${k}">Add</button></div>`;
const mvBtns = (v, i, n) => `<button class="ib" data-act="optmv" data-v="${v}" data-i="${i}" data-d="-1" aria-label="Move up" title="Move up"${i ? '' : ' disabled'}>↑</button><button class="ib" data-act="optmv" data-v="${v}" data-i="${i}" data-d="1" aria-label="Move down" title="Move down"${i < n - 1 ? '' : ' disabled'}>↓</button>`;
function edfPanel() {
  const st = statuses().map((s, i) => { const n = cnt('st', s.k); return `<div class="opt"><input type="color" data-f2="stc" data-i="${i}" value="${esc(s.c || '#888888')}" aria-label="Colour for ${esc(s.l)}" title="Change colour"><button class="nm rn" data-act="optrn" data-v="st" data-i="${i}" title="Click to rename">${esc(s.l)}</button><span class="hint">${n}</span>${mvBtns('st', i, statuses().length)}${rmBtn('strm', i, n)}</div>`; }).join('');
  const kd = db.opt('kinds').map((k, i) => { const n = cnt('kind', k); return `<div class="opt"><button class="nm rn" data-act="optrn" data-v="kind" data-i="${i}" title="Click to rename">${esc(k)}</button><label class="hint" title="Show this kind on the Applications tab"><input type="checkbox" data-act="kapp" data-i="${i}"${appKinds().includes(k) ? ' checked' : ''}>App</label><span class="hint">${n}</span>${mvBtns('kind', i, db.opt('kinds').length)}${rmBtn('krm', i, n)}</div>`; }).join('');
  const mw = db.opt('madeWith').map((m, i) => { const n = cnt('mw', m); return `<div class="opt"><button class="nm rn" data-act="optrn" data-v="mw" data-i="${i}" title="Click to rename">${esc(m)}</button><span class="hint">${n}</span>${mvBtns('mw', i, db.opt('madeWith').length)}${rmBtn('mwrm', i, n)}</div>`; }).join('');
  return `<div class="edf"><div class="col"><span class="lab">Statuses · click a dot to recolour, a name to rename</span>${st}${addRow('st', 'New status, e.g. Needs updates')}</div><div class="col"><span class="lab">Kinds · tick App for Applications, click a name to rename</span>${kd}${addRow('kind', 'New kind, e.g. Video')}</div><div class="col"><span class="lab">Made with · click a name to rename</span>${mw}${addRow('mw', 'New option, e.g. Premiere Pro')}</div></div>`;
}

// ---------- Desktop view ----------
function groupsFor() {
  const list = listTops();
  if (S.group === 'where') return WH.map((k) => [k, list.filter((p) => whereOf(p) === k)]);
  const known = ORDER();
  const out = known.map((k) => [LBL(k), list.filter((p) => p.st === k)]);
  const other = list.filter((p) => !known.includes(p.st));
  if (other.length) out.push(['No status', other]);
  return out;
}
function emptyMsg() {
  if (!all().length) {
    return `<div class="empty"><p>No projects yet.</p><p>Click <b>+ Add</b> to make your first entry${sync.getState().phase === 'off' ? ', or connect Google Drive in <b>Settings</b> to bring in the list from your other devices' : ''}.</p></div>`;
  }
  if (S.tab === 'archive' && !all().some((p) => p.archived)) return '<div class="empty"><p>Nothing archived yet.</p><p>Open an entry and click <b>Archive</b> to hide it from the other tabs. It will wait here, and <b>Unarchive</b> brings it back.</p></div>';
  return '<div class="empty">Nothing matches the current search and filters.</div>';
}
function desktopMain() {
  let h = '<div class="groups">', any = false;
  for (const [label, list] of groupsFor()) {
    if (!list.length) continue;
    any = true;
    h += `<div class="grp"><h3>${esc(label)} <span class="n">${list.length}</span></h3><div class="icons">` + list.map((p) => {
      const k = liveKids(p.id).length, tl = tasksOf(p);
      return `<div class="hov"><button class="ico" data-act="sel" data-id="${p.id}" aria-pressed="${S.sel === p.id}"><span class="tile${p.st === 'idea' ? ' dashed' : ''}" style="background:hsl(${hue(p.name)} 38% 40%);--tc:${stCol(p.st)}">${esc(initials(p.name))}<span class="dot" style="color:${stCol(p.st)}"></span>${k ? `<span class="add" title="${k} add-on${k > 1 ? 's' : ''}">${k}</span>` : ''}${hasCloud(p) ? '<span class="cl" title="Has a cloud location">C</span>' : ''}</span><span class="t">${esc(p.name)}</span></button>` +
        `<span class="pop"><b>${esc(p.name)}</b><br>${esc(p.kind)} · ${esc(p.mw)}<br>${esc(p.desc)}${launchable(p) ? '<br><br>Double-click to launch' : ''}<br><br>Updated ${esc(p.up)}${tl.length ? ` · Tasks ${tdone(p)}/${tl.length}` : ''}<br>${toolTip(p)}</span></div>`;
    }).join('') + '</div></div>';
  }
  if (!any) h += emptyMsg();
  return h + '</div>';
}

// ---------- Ledger view ----------
const SORTV = { name: (p) => p.name.toLowerCase(), kind: (p) => p.kind || '', st: (p) => ORDER().indexOf(p.st), mw: (p) => p.mw || '', where: (p) => WH.indexOf(whereOf(p)), up: (p) => p.up || '' };
const sorted = (l) => { const f = SORTV[S.sk]; return l.slice().sort((a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * S.sd; }); };
const th = (label, key) => `<th class="sortable" data-act="sort" data-v="${key}" aria-sort="${S.sk === key ? (S.sd > 0 ? 'ascending' : 'descending') : 'none'}">${label}${S.sk === key ? (S.sd > 0 ? ' ▲' : ' ▼') : ''}</th>`;
const SORT_LABELS = { name: 'Name', kind: 'Kind', st: 'Status', mw: 'Made with', where: 'Where', up: 'Last updated' };
// Compact sort control for narrow screens (hidden by CSS on wider ones). Shares S.sk / S.sd with the column headers.
function sortBar(allTab) {
  const keys = allTab ? ['name', 'kind', 'st', 'mw', 'where', 'up'] : ['name', 'st', 'where', 'up'];
  const asc = S.sd > 0;
  return `<div class="sortbar"><label>Sort<select id="sortsel" aria-label="Sort by">${keys.map((k) => `<option value="${k}"${S.sk === k ? ' selected' : ''}>${SORT_LABELS[k]}</option>`).join('')}</select></label>` +
    `<button class="btn sm" data-act="sortdir" aria-label="${asc ? 'Ascending' : 'Descending'}, tap to reverse" title="${asc ? 'Ascending' : 'Descending'}">${asc ? '↑ Asc' : '↓ Desc'}</button></div>`;
}
function ledgerMain() {
  let rows = '';
  const allTab = S.tab !== 'apps';
  if (S.tab === 'all' && S.flat) sorted(all().filter((p) => !archivedDeep(p)).filter(pass)).forEach((p) => { rows += row(p, false, 0, false, true); });
  else sorted(listTops()).forEach((p) => {
    const k = kidsShown(p), col = S.collapsed[p.id];
    rows += row(p, false, k.length, col);
    if (!col) sorted(k).forEach((c) => { rows += row(c, true); });
  });
  if (!rows) return emptyMsg();
  const head = allTab
    ? th('Project', 'name') + th('Kind', 'kind') + th('Status', 'st') + th('Made with', 'mw') + th('Where', 'where') + th('Updated', 'up')
    : th('Project', 'name') + th('Status', 'st') + '<th>Built with</th>' + th('Where', 'where') + th('Updated', 'up');
  return `${sortBar(allTab)}<table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}
function whereCell(p) {
  const l = locs(p).some(isLocal), c = hasCloud(p);
  const hosts = locs(p).filter((x) => !isLocal(x) && x.label).map((x) => x.label);
  if (!l && !c) return '<span class="mono">none yet</span>';
  return `<div class="where">${l ? '<span class="loc local">Local</span>' : ''}${c ? '<span class="loc cloud">Cloud</span>' : ''}</div>${hosts.length ? `<div class="host">${esc(hosts.slice(0, 2).join(', '))}</div>` : ''}`;
}
function row(p, child, n, col, flat) {
  const allTab = S.tab !== 'apps';
  const tl = tasksOf(p);
  const par = flat && p.parent ? byId(p.parent) : null;
  const nm = `<td${S.tab === 'all' ? ' class="nmcell"' : ''}><div class="name">${!child && n ? `<button class="car" data-act="fold" data-id="${p.id}" aria-label="Fold add-ons">${col ? '▸' : '▾'}</button>` : (!child && !flat ? '<span style="width:18px"></span>' : '')}${esc(p.name)}${!child && n ? ` <span class="cnt">${n} add-on${n > 1 ? 's' : ''}</span>` : ''}${tl.length ? ` <span class="cnt">${tdone(p)}/${tl.length} tasks</span>` : ''}${par ? ` <span class="cnt">add-on of ${esc(par.name)}</span>` : ''}</div>${S.tab === 'all' ? `<button class="ib rowdup" data-act="dup" data-id="${p.id}" aria-label="Duplicate ${esc(p.name)}" title="Duplicate">⧉ Duplicate</button>` : ''}<div class="desc" style="padding-left:${child || flat ? 0 : 24}px">${esc(p.desc)}</div></td>`;
  const t = tools(p);
  const tlCell = `<td><div class="tools">${t.slice(0, 2).map((x) => `<span class="tool">${esc(x[0])}</span>`).join('')}${t.length > 2 ? `<span class="tool">+${t.length - 2}</span>` : ''}</div></td>`;
  const cells = allTab
    ? `${nm}<td><span class="kind">${esc(p.kind)}</span></td><td>${pill(p.st)}</td><td>${esc(p.mw)}</td><td>${whereCell(p)}</td><td class="date">${esc(p.up)}</td>`
    : `${nm}<td>${pill(p.st)}</td>${tlCell}<td>${whereCell(p)}</td><td class="date">${esc(p.up)}</td>`;
  return `<tr class="row ${child ? 'child ' : ''}${S.sel === p.id ? 'sel' : ''}" data-act="sel" data-id="${p.id}">${cells}</tr>`;
}

// ---------- detail panel ----------
function locRow(i, l) {
  l = l || { type: 'Local folder', label: '', where: '' };
  return `<div class="locf"><select id="f-lt${i}" aria-label="Location type">${withCur(db.opt('locTypes'), l.type).map((t) => opt(t, t, l.type)).join('')}</select><input id="f-ll${i}" value="${esc(l.label)}" placeholder="Label, e.g. SiteGround" aria-label="Label"><input class="full" id="f-lw${i}" value="${esc(l.where)}" placeholder="Folder path or web address" aria-label="Path or address"></div>`;
}
function form(p, parentId) {
  const e = !!p;
  p = p || { name: '', kind: S.tab === 'apps' ? (appKinds()[0] || 'App') : 'Website', mw: db.opt('madeWith')[0] || '', st: ORDER().includes('idea') ? 'idea' : ORDER()[0], desc: '', locs: [], launch: '', up: db.today(), tools: [], parent: parentId || '' };
  const par = opt('', 'None (full entry)', p.parent || '') + tops().filter((x) => x.id !== p.id).sort((a, b) => a.name.localeCompare(b.name)).map((x) => opt(x.id, x.name, p.parent)).join('');
  const n = Math.max(S.formRows, locs(p).length + (locs(p).length ? 0 : 1));
  let lr = '';
  for (let i = 0; i < n; i++) lr += locRow(i, locs(p)[i]);
  return `<div class="form" data-n="${n}">` +
    `<label>Name<input id="f-name" value="${esc(p.name)}" autocomplete="off"></label>` +
    `<div class="two"><label>Kind<select id="f-kind">${withCur(db.opt('kinds'), p.kind).map((k) => opt(k, k, p.kind)).join('')}</select></label>` +
    `<label>Made with<select id="f-mw">${withCur(db.opt('madeWith'), p.mw).map((k) => opt(k, k, p.mw)).join('')}</select></label></div>` +
    `<div class="two"><label>Status<select id="f-st">${ORDER().map((s) => opt(s, LBL(s), p.st)).join('')}</select></label>` +
    `<label>Add-on of<select id="f-parent">${par}</select></label></div>` +
    `<div class="lab">Where it lives (blank rows are ignored)</div><div id="locrows" style="display:flex;flex-direction:column;gap:6px">${lr}</div>` +
    `<div><button class="btn sm" data-act="addloc">+ Another location</button></div>` +
    `<label>Launch command or how to start it<input id="f-launch" value="${esc(p.launch)}" placeholder="e.g. Start PostKeeper (tray).vbs"></label><span class="hint" style="font-size:12px;color:var(--muted)">A .vbs, .bat, .cmd, .exe or .lnk file in the first local folder gets a Launch button on this PC.</span>` +
    `<label>Last updated<input id="f-up" type="date" value="${esc(p.up)}"></label>` +
    `<label>Built with (comma separated)<input id="f-tools" value="${esc(tools(p).map((t) => t[0]).join(', '))}"></label>` +
    `<label>Description<textarea id="f-desc" rows="3">${esc(p.desc)}</textarea></label>` +
    `<div class="acts"><button class="btn pri" data-act="save">Save</button><button class="btn" data-act="cancel">Cancel</button>${e ? '<button class="btn danger" data-act="remove" style="margin-left:auto">Remove</button>' : ''}</div></div>`;
}
function tasksBlock(p) {
  const tl = tasksOf(p), n = tl.length;
  return `<div><div class="eyebrow" style="margin-bottom:7px">Tasks${n ? ` (${tdone(p)} of ${n} done)` : ''}</div>` +
    (n ? `<ol class="tasks">${tl.map((t, i) => `<li class="${t.done ? 'done' : ''}"><div class="tr"><input type="checkbox" data-act="tk" data-tid="${t.id}"${t.done ? ' checked' : ''} aria-label="Done"><span>${esc(t.t)}</span><button class="ib" data-act="tkup" data-i="${i}" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button class="ib" data-act="tkdn" data-i="${i}" aria-label="Move down"${i < n - 1 ? '' : ' disabled'}>↓</button><button class="ib" data-act="tkdel" data-tid="${t.id}" aria-label="Delete task">×</button></div></li>`).join('')}</ol>` : '') +
    `<div class="addrow"><input id="tk-new" data-go="go-tk" placeholder="Add a task, press Enter"><button class="btn sm" id="go-tk" data-act="tkadd">Add</button></div></div>`;
}
function logBlock(p) {
  const lg = db.notesOf(p.id);
  return `<div><div class="eyebrow" style="margin-bottom:7px">Notes and updates</div><div class="addrow"><textarea id="lg-new" rows="2" placeholder="What changed, what to fix next"></textarea></div><div class="acts" style="margin-top:6px"><button class="btn sm" data-act="lgadd">Add note</button></div>` +
    (lg.length ? `<div class="log">${lg.map((l) => `<div class="e"><div class="h"><span class="date">${esc(l.d)}</span><button class="ib" data-act="lgdel" data-nid="${l.id}" aria-label="Delete note">×</button></div><div style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(l.t)}</div></div>`).join('')}</div>` : '') + '</div>';
}
const closeBtn = '<button class="close" data-act="close" aria-label="Close" title="Close">×</button>';
function detail() {
  if (S.adding !== null) return `<aside class="detail"><div class="dh"><div class="eyebrow">New entry</div>${closeBtn.replace('data-act="close"', 'data-act="cancel"')}</div>${form(null, S.adding)}</aside>`;
  const p = byId(S.sel);
  if (!p) return '<aside class="detail"><div class="empty">Select an item to see its details.</div></aside>';
  if (S.editing === p.id) return `<aside class="detail"><div class="dh"><div class="eyebrow">Editing</div>${closeBtn.replace('data-act="close"', 'data-act="cancel"')}</div>${form(p)}</aside>`;
  const par = p.parent ? byId(p.parent) : null, k = kids(p.id);
  const tl = tools(p).map((t) => `<div class="trow"><span class="tool">${esc(t[0])}</span><span class="n">${esc(t[1])}</span></div>`).join('');
  const lc = locs(p).length ? locs(p).map((l, i) => {
    const loc = isLocal(l), url = isUrl(l.where);
    const action = url ? `<a class="btn sm" href="${esc(l.where)}" target="_blank" rel="noopener">Open</a>`
      : `${canLaunch && loc ? `<button class="btn sm" data-act="openloc" data-i="${i}">Open folder</button>` : ''}<button class="btn sm" data-act="copyloc" data-i="${i}">Copy ${loc ? 'path' : ''}</button>`;
    return `<div class="lrow"><div class="h"><span><span class="loc ${loc ? 'local' : 'cloud'}">${loc ? 'Local' : 'Cloud'}</span> <span style="font-size:13px;font-weight:500">${esc(l.type)}${l.label ? ' · ' + esc(l.label) : ''}</span></span>${action}</div><div class="path">${url ? `<a href="${esc(l.where)}" target="_blank" rel="noopener">${esc(l.where)}</a>` : esc(l.where)}</div></div>`;
  }).join('') : '<div class="mono">Not created yet. Add a location when it exists.</div>';
  let h = `<aside class="detail"><div class="dh"><div><div class="eyebrow">${par ? `Add-on of <button class="link" data-act="sel" data-id="${par.id}">${esc(par.name)}</button>` : 'Entry'}</div><h3>${esc(p.name)}</h3></div><div class="right">${pill(p.st)}${closeBtn}</div></div>` +
    `<div class="chips">${archivedDeep(p) ? `<span class="kind arch">${p.archived ? 'Archived' : 'Archived with ' + esc(par ? par.name : 'its parent')}</span>` : ''}<span class="kind">${esc(p.kind)}</span><span class="kind">Made with: ${esc(p.mw)}</span></div>` +
    `<div class="acts">${launchable(p) ? '<button class="btn pri" data-act="launch">▶ Launch</button><button class="btn" data-act="edit">Edit</button>' : '<button class="btn pri" data-act="edit">Edit</button>'}<button class="btn" data-act="bump" title="Set the updated date to today">Mark updated today</button><button class="btn" data-act="dup" title="Make a copy of this entry (add-ons, notes and tasks are not copied)">Duplicate</button><button class="btn" data-act="archive" title="${p.archived ? 'Show it in Applications and All projects again' : 'Hide it from Applications and All projects; it stays in the Archive tab'}">${p.archived ? 'Unarchive' : 'Archive'}</button></div>` +
    (p.desc ? `<p style="font-size:14px;white-space:pre-wrap">${esc(p.desc)}</p>` : '') +
    `<div><div class="eyebrow" style="margin-bottom:7px">Where it lives</div><div class="addons">${lc}</div></div>` +
    `<dl class="kv">${p.launch ? `<dt>Launch</dt><dd><div class="pathrow"><div class="path">${esc(p.launch)}</div><button class="btn sm" data-act="copylaunch">Copy</button></div></dd>` : ''}` +
    `<dt>Updated</dt><dd class="date">${esc(p.up)}</dd>${tl ? `<dt>Built with</dt><dd style="display:flex;flex-direction:column;gap:7px">${tl}</dd>` : ''}</dl>` +
    tasksBlock(p) + logBlock(p);
  if (!par) h += `<div><div class="eyebrow" style="margin-bottom:7px">Add-ons and parts (${k.length})</div><div class="addons">${k.map((c) => `<button class="ao" data-act="sel" data-id="${c.id}"><span>${esc(c.name)} <span class="kind">${esc(c.kind)}</span>${c.archived ? ' <span class="kind arch">Archived</span>' : ''}</span>${pill(c.st)}</button>`).join('')}<button class="btn sm" data-act="newaddon" data-id="${p.id}" style="align-self:flex-start">+ Add add-on</button></div></div>`;
  return h + '</aside>';
}

// ---------- render ----------
// `keep` is used for background refreshes (e.g. a sync brought in changes):
// anything you are typing, and where your cursor is, is kept.
function lockScreen() {
  const st = sync.getState();
  const busy = st.phase === 'syncing';
  return `<div class="lock" id="lock"><img src="./icons/icon-192.png" alt="" width="64" height="64"><h1>Build Ledger</h1>
    <p>This is a private app. Sign in with the owner's Google account to continue.</p>
    <button class="btn pri" data-act="unlock"${busy ? ' disabled' : ''}>${busy ? 'Signing in…' : 'Sign in with Google'}</button>
    ${st.msg ? `<p class="lockmsg">${esc(st.msg)}</p>` : ''}</div>`;
}

function render(keep) {
  if (!drive.isOwnerDevice()) { applyLook(); app.innerHTML = lockScreen(); return; }
  if (S.sel && !byId(S.sel) && S.adding === null) { S.sel = null; S.editing = null; }
  const ctx = `${S.sel}|${S.editing}|${S.adding}`;
  let snap = null;
  if (keep) {
    snap = { ctx, vals: {}, active: document.activeElement && document.activeElement.id, scroll: [...app.querySelectorAll('.main,.detail')].map((e) => e.scrollTop) };
    app.querySelectorAll('input[id],textarea[id],select[id]').forEach((el) => { if (el.type !== 'file' && el.type !== 'checkbox') snap.vals[el.id] = el.value; });
    const a = document.activeElement;
    if (a && 'selectionStart' in a) { try { snap.selStart = a.selectionStart; snap.selEnd = a.selectionEnd; } catch { /* ignore */ } }
  }
  const qFocused = document.activeElement && document.activeElement.id === 'q';
  applyLook();
  const split = S.sel != null || S.adding !== null;
  app.innerHTML = topbar() + `<div class="body${split ? ' split' : ''}"><div class="main">${S.tab === 'apps' && S.view === 'desktop' ? desktopMain() : ledgerMain()}</div>${split ? detail() : ''}</div>`;
  if (snap) {
    for (const [id, v] of Object.entries(snap.vals)) {
      const el = document.getElementById(id);
      if (!el) continue;
      // Form fields belong to one entry; only restore them if the same entry is still open.
      if (!id.startsWith('f-') && !id.startsWith('tk-') && !id.startsWith('lg-') || snap.ctx === ctx) el.value = v;
    }
    app.querySelectorAll('.main,.detail').forEach((e, i) => { if (snap.scroll[i] != null) e.scrollTop = snap.scroll[i]; });
    const a = snap.active && document.getElementById(snap.active);
    if (a) { a.focus({ preventScroll: true }); try { if (snap.selStart != null) a.setSelectionRange(snap.selStart, snap.selEnd); } catch { /* ignore */ } }
  } else if (qFocused) {
    const q = document.getElementById('q');
    q.focus();
    q.setSelectionRange(q.value.length, q.value.length);
  }
  if (S.focus) { const fe = document.getElementById(S.focus); if (fe) fe.focus(); S.focus = null; }
  const imp = document.getElementById('importfile');
  if (imp) imp.addEventListener('change', onImport);
}

async function onImport(e) {
  const files = [...(e.target.files || [])];
  if (!files.length) return;
  const lines = [];
  for (const f of files) {
    try { lines.push(`${f.name}: ${db.importJson(await f.text())}`); }
    catch (err) { lines.push(`${f.name}: ${err.message || 'could not be read.'}`); }
  }
  render();
  alert(lines.join('\n'));
}

// ---------- events ----------
app.addEventListener('input', (e) => { if (e.target.id === 'q') { S.q = e.target.value; render(); } });
app.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.f2 === 'stc') {
    const list = statuses().map((s) => ({ ...s }));
    list[+t.dataset.i].c = t.value;
    db.setOpt('statuses', list);
    render();
    return;
  }
  const f = t.dataset.f;
  if (!f) return;
  S[f] = f === 'flat' ? !t.checked : t.value;
  if (f === 'group') savePrefs();
  render();
});
// Any click that is not on an entry (icon or row), the side panel itself, or a control closes the side panel.
// The panel stays open while you are editing or adding, so nothing you typed is lost.
document.addEventListener('click', (e) => {
  if (S.sel == null || S.editing != null || S.adding !== null) return;
  if (e.target.closest('.detail,tr.row,.ico,button,input,select,textarea,label,a,th.sortable,.look,.edf')) return;
  S.sel = null;
  render();
});
// Desktop view: double-click an icon to launch it (when it has a launcher and this is the local version).
app.addEventListener('dblclick', (e) => {
  const ico = e.target.closest('.ico');
  const p = ico && byId(ico.dataset.id);
  if (p && launchable(p)) launchEntry(p);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.dataset && e.target.dataset.go) { e.preventDefault(); document.getElementById(e.target.dataset.go).click(); }
  if (e.key === 'Escape') {
    if (S.editing != null || S.adding !== null) return;
    if (S.sel != null) { S.sel = null; render(); }
  }
});

function readForm() {
  const g = (i) => { const el = document.getElementById('f-' + i); return el ? el.value.trim() : ''; };
  const n = document.querySelectorAll('#locrows .locf').length;
  const ls = [];
  for (let i = 0; i < n; i++) if (g('lw' + i)) ls.push({ type: g('lt' + i), label: g('ll' + i), where: g('lw' + i) });
  return { g, ls };
}

app.addEventListener('change', (e) => {
  if (e.target.id === 'sortsel') { S.sk = e.target.value; S.sd = 1; render(); }
});

app.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-act]');
  if (!t) return;
  const a = t.dataset.act, v = t.dataset.v, id = t.dataset.id, i = +t.dataset.i;
  const cur = byId(S.sel);
  switch (a) {
    case 'fold': e.stopPropagation(); S.collapsed[id] = !S.collapsed[id]; break;
    case 'view': S.view = v; savePrefs(); break;
    case 'tab': S.tab = v; S.sk = 'name'; S.sd = 1; S.fk = ''; savePrefs(); break;
    case 'sortdir': S.sd = -S.sd; break;
    case 'sort': if (S.sk === v) S.sd = -S.sd; else { S.sk = v; S.sd = 1; } break;
    case 'mode': S.mode = v; savePrefs(); break;
    case 'accent': S.accent = v; savePrefs(); break;
    case 'look': S.look = !S.look; break;
    case 'edf': S.edf = !S.edf; break;
    case 'syncchip': {
      const ph = sync.getState().phase;
      if (ph === 'off') { S.look = true; break; }
      if (ph === 'signin') { sync.connect(); return; }
      sync.syncNow(); return;
    }
    case 'connect': sync.connect(); return;
    case 'unlock': sync.connect(); return;
    case 'syncnow': sync.syncNow(); return;
    case 'disconnect':
      if (!confirm('Stop syncing this device with Google Drive? Your list stays on this device and in Drive.')) return;
      await sync.disconnect(); break;
    case 'export': {
      const blob = new Blob([db.exportJson()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = `build-ledger-backup-${db.today()}.json`;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    case 'examples': db.loadExamples(); toast('Example entries added'); break;
    case 'install': if (installEvt) { installEvt.prompt(); installEvt = null; } break;
    case 'addopt': {
      const inp = document.getElementById('add-' + v), val = inp.value.trim();
      S.focus = 'add-' + v;
      if (!val) break;
      if (v === 'st') {
        const list = statuses();
        if (!list.some((s) => s.l.toLowerCase() === val.toLowerCase())) db.setOpt('statuses', [...list, { k: 's-' + db.uid().slice(0, 8), l: val, c: NEWCOL[list.length % NEWCOL.length] }]);
      } else {
        const key = v === 'kind' ? 'kinds' : 'madeWith', list = db.opt(key);
        if (!list.some((x) => x.toLowerCase() === val.toLowerCase())) db.setOpt(key, [...list, val]);
      }
      break;
    }
    case 'optrn': {
      const key = { st: 'statuses', kind: 'kinds', mw: 'madeWith' }[v];
      const list = db.opt(key), oldName = v === 'st' ? list[i].l : list[i];
      const raw = prompt(`Rename "${oldName}" to:`, oldName);
      const nn = raw == null ? '' : raw.trim();
      if (!nn || nn === oldName) return;
      const names = list.map((x) => (v === 'st' ? x.l : x));
      if (names.some((x, j) => j !== i && x.toLowerCase() === nn.toLowerCase())) { alert(`There is already an option called "${nn}".`); return; }
      if (v === 'st') {
        // Entries point at the status by an internal key, so only the label changes.
        db.setOpt('statuses', list.map((s, j) => (j === i ? { ...s, l: nn } : s)));
        toast(`Renamed to "${nn}"`);
      } else {
        const n = db.renameOption(key, v === 'kind' ? 'kind' : 'mw', oldName, nn);
        if (v === 'kind' && S.fk === oldName) S.fk = nn;
        if (v === 'mw' && S.fm === oldName) S.fm = nn;
        toast(`Renamed to "${nn}"${n ? ` on ${n} entr${n > 1 ? 'ies' : 'y'}` : ''}`);
      }
      S.focus = null;
      break;
    }
    case 'optmv': {
      const key = { st: 'statuses', kind: 'kinds', mw: 'madeWith' }[v], list = db.opt(key).slice(), j = i + Number(t.dataset.d);
      if (j < 0 || j >= list.length) break;
      [list[i], list[j]] = [list[j], list[i]];
      db.setOpt(key, list);
      break;
    }
    case 'archive': {
      const nowArchived = !cur.archived;
      db.touchEntry(cur.id, { archived: nowArchived });
      toast(nowArchived ? `${cur.name} moved to the Archive tab` : `${cur.name} is back in your lists`);
      if (S.tab !== 'archive' && nowArchived) S.sel = null;
      if (S.tab === 'archive' && !nowArchived) S.sel = null;
      break;
    }
    case 'strm': { const list = statuses(), sk = list[i].k; db.setOpt('statuses', list.filter((_, j) => j !== i)); if (S.fs === sk) S.fs = ''; break; }
    case 'krm': { const kk = db.opt('kinds')[i]; db.setOpt('kinds', db.opt('kinds').filter((_, j) => j !== i)); if (appKinds().includes(kk)) db.setOpt('appKinds', appKinds().filter((x) => x !== kk)); if (S.fk === kk) S.fk = ''; break; }
    case 'mwrm': { const mm = db.opt('madeWith')[i]; db.setOpt('madeWith', db.opt('madeWith').filter((_, j) => j !== i)); if (S.fm === mm) S.fm = ''; break; }
    case 'kapp': { const ka = db.opt('kinds')[i]; db.setOpt('appKinds', appKinds().includes(ka) ? appKinds().filter((x) => x !== ka) : [...appKinds(), ka]); if (S.tab === 'apps') S.fk = ''; break; }
    case 'tk': db.updateTask(t.dataset.tid, { done: t.checked }); break;
    case 'tkup': db.moveTask(cur.id, i, -1); break;
    case 'tkdn': db.moveTask(cur.id, i, 1); break;
    case 'tkdel': db.deleteTask(t.dataset.tid); break;
    case 'tkadd': { const tv = document.getElementById('tk-new').value.trim(); S.focus = 'tk-new'; if (tv) db.addTask(cur.id, tv); break; }
    case 'lgadd': {
      const lv = document.getElementById('lg-new').value.trim();
      if (!lv) { document.getElementById('lg-new').focus(); return; }
      db.addNote(cur.id, lv);
      if (cur.up !== db.today()) db.touchEntry(cur.id, { up: db.today() });
      break;
    }
    case 'lgdel': if (!confirm('Delete this note?')) return; db.deleteNote(t.dataset.nid); break;
    case 'dup': {
      const src = byId(id || S.sel);
      const copyRec = src && db.duplicateEntry(src.id);
      if (!copyRec) return;
      S.sel = copyRec.id; S.editing = copyRec.id; S.adding = null; S.formRows = 1; S.focus = 'f-name';
      toast(`Duplicated ${src.name}`);
      break;
    }
    case 'bump': db.touchEntry(cur.id, { up: db.today() }); toast('Marked updated today'); break;
    case 'copyloc': copy(locs(cur)[i].where); return;
    case 'openloc': localAction('open', { folder: locs(cur)[i].where }); return;
    case 'launch': launchEntry(cur); return;
    case 'copylaunch': copy(cur.launch); return;
    case 'sel': S.sel = id; S.editing = null; S.adding = null; break;
    case 'close': S.sel = null; break;
    case 'edit': S.editing = S.sel; S.formRows = 1; break;
    case 'new': S.adding = ''; S.editing = null; S.formRows = 1; break;
    case 'newaddon': S.adding = id; S.editing = null; S.formRows = 1; break;
    case 'cancel': S.editing = null; S.adding = null; break;
    case 'addloc': {
      const box = document.getElementById('locrows');
      const n = box.querySelectorAll('.locf').length;
      box.insertAdjacentHTML('beforeend', locRow(n));
      S.formRows = n + 1;
      document.getElementById('f-lw' + n).focus();
      return;
    }
    case 'remove': {
      const k = kids(S.sel).length;
      if (!confirm(`Remove "${cur.name}"${k ? ` and its ${k} add-on${k > 1 ? 's' : ''}` : ''}? Its notes and tasks are removed too. This cannot be undone.`)) return;
      db.deleteEntry(S.sel); S.sel = null; S.editing = null;
      break;
    }
    case 'save': {
      const { g, ls } = readForm();
      if (!g('name')) { document.getElementById('f-name').focus(); return; }
      const old = S.editing ? byId(S.editing) : null;
      const tl = g('tools').split(',').map((s) => s.trim()).filter(Boolean).map((nm) => { const m = old && tools(old).find((x) => x[0] === nm); return [nm, m ? m[1] : '']; });
      let parent = g('parent');
      if (old && parent === old.id) parent = '';
      const o = { name: g('name'), kind: g('kind'), mw: g('mw'), st: g('st'), locs: ls, launch: g('launch'), up: g('up') || db.today(), tools: tl, desc: g('desc'), parent };
      if (old) {
        // An entry that has add-ons can't itself become an add-on (keeps nesting one level deep).
        if (parent && kids(old.id).length) { alert('This entry has its own add-ons, so it cannot become an add-on. Move its add-ons first.'); return; }
        db.putEntry({ ...old, ...o });
        S.editing = null;
      } else {
        const rec = db.putEntry(o);
        S.sel = rec.id; S.adding = null;
      }
      break;
    }
    default: return;
  }
  render();
});

// A sync that brought in changes from another device redraws the screen, keeping what you are typing.
db.onChange((local) => { if (!local) render(true); else refreshSyncUi(); });
sync.onStatus(() => { if (document.getElementById('lock') || !drive.isOwnerDevice()) render(); else refreshSyncUi(); });
sync.start();
render();
