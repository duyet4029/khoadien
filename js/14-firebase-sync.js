/* Đăng nhập Firebase, phân quyền theo loại dữ liệu và đồng bộ thời gian thực qua Firestore (mỗi lớp trong kỳ là một tài liệu) */
const KH_TYPES = { plan: 'Kế hoạch giảng dạy (phân công, ngày nghỉ, ghi chú tuần)', classes: 'Lớp', teachers: 'Giáo viên', modules: 'Môn học', curriculum: 'Chương trình đào tạo và tiến độ', exams: 'Lịch thi', settings: 'Cấu hình và danh sách kỳ' };
const KH_HEAVY = ['assignments', 'exams', 'progressByClass', 'weekMarkersByClass', 'holidays'];
const KH = { me: null, snap: null, on: false };
const FS = { db: null, auth: null, docs: {}, v: {}, base: {}, members: {}, timer: 0, flushing: false, applyTimer: 0 };
const khEsc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const khCan = t => !!KH.me && (KH.me.role === 'admin' || (KH.me.edit || []).includes(t));
const khAnyEdit = () => !!KH.me && (KH.me.role === 'admin' || (KH.me.edit || []).length > 0);
function khDownload(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
function khRandPw() { const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(14)), x => a[x % a.length]).join(''); }

/* ---------- Tách và ghép dữ liệu thành tài liệu Firestore ---------- */
const fsSafe = s => encodeURIComponent(String(s)).replace(/%/g, '~');
function fsSplit() {
  syncActiveTermBack();
  const p = buildPersistableState(state), D = {}, put = (id, type, obj) => { D[id] = { type, json: JSON.stringify(obj) }; };
  const { classes, teachers, modules, curriculums, terms, assignments, exams, progressByClass, weekMarkersByClass, holidays, activeTermId, settings, adminConfig, ...rest } = p;
  const { termName, semesterStart, weeksCount, semesterEnd, ...cfg } = settings || {}, T = terms || [];
  put('core_settings', 'settings', { settings: cfg, rest, terms: T.map(t => Object.fromEntries(Object.entries(t).filter(([k]) => !KH_HEAVY.includes(k)))) });
  put('core_classes', 'classes', { items: classes || [] }); put('core_teachers', 'teachers', { items: teachers || [] });
  put('core_modules', 'modules', { items: modules || [] }); put('core_curriculums', 'curriculum', { items: curriculums || [] });
  T.forEach(t => {
    const k = fsSafe(t.id); put('h_' + k, 'plan', { holidays: t.holidays || [] }); put('x_' + k, 'exams', { exams: t.exams || [] });
    const ids = new Set([...(classes || []).map(c => c.id), ...(t.assignments || []).map(a => a.classId), ...Object.keys(t.progressByClass || {}), ...Object.keys(t.weekMarkersByClass || {})]);
    ids.forEach(cid => {
      const as = (t.assignments || []).filter(a => a.classId === cid), wm = (t.weekMarkersByClass || {})[cid], pr = (t.progressByClass || {})[cid];
      const pid = 'p_' + k + '__' + fsSafe(cid), gid = 'g_' + k + '__' + fsSafe(cid);
      if (as.length || (wm && Object.keys(wm).length) || FS.base[pid] !== undefined) put(pid, 'plan', { cid, assignments: as, weekMarkers: wm });
      if ((pr && Object.keys(pr).length) || FS.base[gid] !== undefined) put(gid, 'curriculum', { cid, progress: pr });
    });
  });
  return D;
}
function fsJoin(docs) {
  const P = id => (docs[id] ? JSON.parse(docs[id]) : null), s = P('core_settings') || { settings: {}, rest: {}, terms: [] };
  const db = { ...s.rest, settings: s.settings, classes: (P('core_classes') || {}).items || [], teachers: (P('core_teachers') || {}).items || [], modules: (P('core_modules') || {}).items || [], curriculums: (P('core_curriculums') || {}).items || [] };
  db.terms = s.terms.map(m => {
    const k = fsSafe(m.id), t = { ...m, holidays: (P('h_' + k) || {}).holidays || [], exams: (P('x_' + k) || {}).exams || [], assignments: [], progressByClass: {}, weekMarkersByClass: {} };
    Object.keys(docs).sort().forEach(id => {
      if (id.startsWith('p_' + k + '__')) { const d = JSON.parse(docs[id]); t.assignments.push(...(d.assignments || [])); if (d.weekMarkers) t.weekMarkersByClass[d.cid] = d.weekMarkers; }
      else if (id.startsWith('g_' + k + '__')) { const d = JSON.parse(docs[id]); if (d.progress) t.progressByClass[d.cid] = d.progress; }
    }); return t;
  });
  const keep = (typeof state !== 'undefined' && state && state.activeTermId) || localStorage.getItem('khgd_active_term');
  db.activeTermId = db.terms.some(t => t.id === keep) ? keep : (db.terms[0] || {}).id;
  return db;
}
const fsBaseFrom = D => Object.fromEntries(Object.entries(D).map(([k, v]) => [k, v.json]));

/* ---------- Đồng bộ: nhận thay đổi từ máy khác ---------- */
function fsOnData(snap) {
  let dirty = false;
  snap.docChanges().forEach(ch => {
    if (ch.type === 'removed') { delete FS.docs[ch.doc.id]; delete FS.v[ch.doc.id]; return; }
    const d = ch.doc.data(), cur = FS.docs[ch.doc.id];
    if (cur && cur.json === d.json && FS.v[ch.doc.id] === (d.v || 0)) return; // bản ghi do chính máy này vừa lưu
    FS.docs[ch.doc.id] = { json: d.json, type: d.type, by: d.byName }; FS.v[ch.doc.id] = d.v || 0; dirty = true;
  });
  if (dirty) { clearTimeout(FS.applyTimer); FS.applyTimer = setTimeout(fsApply, 200); }
}
function fsApply() {
  const ids = Object.keys(FS.docs);
  if (!FS.docs.core_settings) { if (!FS.noticed) { FS.noticed = 1; showToast(KH.me.role === 'admin' ? 'Firebase đang trống. Mở file .json cũ rồi bấm "Đẩy toàn bộ lên Firebase".' : 'Firebase chưa có dữ liệu. Hãy báo Admin.', 'info'); } KH.snap = JSON.stringify(buildPersistableState(state)); KH.on = true; return; }
  const before = FS.base, changed = ids.filter(id => before[id] !== undefined && before[id] !== FS.docs[id].json && FS.docs[id].by !== undefined).map(id => FS.docs[id].by).filter((x, i, a) => x && a.indexOf(x) === i);
  state = normalizeDatabase(fsJoin(Object.fromEntries(ids.map(id => [id, FS.docs[id].json]))));
  const at = state.terms.find(t => t.id === state.activeTermId); // giá trị theo kỳ đang mở, không lưu chung giữa các máy
  if (at) state.settings.semesterEnd = at.semesterEnd || computeSemesterEndISO(at.semesterStart, at.weeksCount || 20);
  khOrigSave(true); resetUndoBaseline(); renderAll();
  FS.base = fsBaseFrom(fsSplit()); KH.snap = JSON.stringify(buildPersistableState(state)); KH.on = true;
  if (changed.length && FS.ready) showToast('Dữ liệu vừa được cập nhật bởi ' + changed.join(', ') + '.', 'info');
  FS.ready = true;
}

/* ---------- Đồng bộ: gửi thay đổi của mình ---------- */
function fsQueue() { try { localStorage.setItem('khgd_active_term', state.activeTermId); } catch (e) { } if (!FS.db) return; clearTimeout(FS.timer); FS.timer = setTimeout(fsFlush, 500); }
async function fsWrite(id, d, force) {
  const ref = FS.db.collection('data').doc(id);
  return FS.db.runTransaction(async tx => {
    const s = await tx.get(ref), rv = s.exists ? (s.data().v || 0) : 0;
    if (!force && rv !== (FS.v[id] || 0)) throw { conflict: true, remote: s.data(), rv };
    tx.set(ref, { type: d.type, json: d.json, v: rv + 1, by: KH.me.uid, byName: KH.me.name, at: firebase.firestore.FieldValue.serverTimestamp() });
    return rv + 1;
  });
}
async function fsFlush() {
  if (FS.flushing) { FS.timer = setTimeout(fsFlush, 500); return; }
  FS.flushing = true;
  try {
    const D = fsSplit(), ids = Object.keys(D).filter(id => D[id].json !== FS.base[id] && khCan(D[id].type));
    for (const id of ids) {
      try { FS.v[id] = await fsWrite(id, D[id]); FS.base[id] = D[id].json; FS.docs[id] = { json: D[id].json, type: D[id].type, by: KH.me.name }; }
      catch (e) {
        if (!e.conflict) { showToast('Không lưu được lên Firebase: ' + (e.message || e), 'error'); continue; }
        const who = (e.remote && e.remote.byName) || 'Người khác';
        if (confirm(`${who} vừa sửa phần dữ liệu này.\nOK = giữ bản của bạn (ghi đè bản của ${who}).\nHủy = lấy bản mới của ${who} và bỏ thay đổi của bạn.`)) { FS.v[id] = e.rv; FS.v[id] = await fsWrite(id, D[id], true); FS.base[id] = D[id].json; FS.docs[id] = { json: D[id].json, type: D[id].type, by: KH.me.name }; }
        else { FS.docs[id] = { json: e.remote.json, type: e.remote.type, by: e.remote.byName }; FS.v[id] = e.rv; fsApply(); }
      }
    }
  } finally { FS.flushing = false; }
}
async function fsPushAll() {
  if (KH.me.role !== 'admin' || !confirm('Đẩy toàn bộ dữ liệu đang mở lên Firebase (ghi đè dữ liệu trên Firebase)?')) return;
  const D = fsSplit(), ids = Object.keys(D);
  for (let i = 0; i < ids.length; i += 400) {
    const b = FS.db.batch();
    ids.slice(i, i + 400).forEach(id => { FS.v[id] = (FS.v[id] || 0) + 1; b.set(FS.db.collection('data').doc(id), { type: D[id].type, json: D[id].json, v: FS.v[id], by: KH.me.uid, byName: KH.me.name, at: firebase.firestore.FieldValue.serverTimestamp() }); });
    await b.commit();
  }
  ids.forEach(id => { FS.docs[id] = { json: D[id].json, type: D[id].type, by: KH.me.name }; }); FS.base = fsBaseFrom(D); KH.snap = JSON.stringify(buildPersistableState(state)); KH.on = true;
  showToast(`Đã đẩy ${ids.length} tài liệu lên Firebase.`, 'success');
}

/* ---------- Chặn lưu khi không có quyền ---------- */
function khSlices(p) {
  const T = p.terms || [], { termName, semesterStart, weeksCount, semesterEnd, ...cfg } = p.settings || {};
  return {
    plan: JSON.stringify(T.map(t => [t.id, t.assignments, t.weekMarkersByClass, t.holidays])), classes: JSON.stringify(p.classes), teachers: JSON.stringify(p.teachers),
    modules: JSON.stringify(p.modules), curriculum: JSON.stringify([p.curriculums, T.map(t => t.progressByClass)]), exams: JSON.stringify(T.map(t => t.exams)),
    settings: JSON.stringify([cfg, T.map(t => [t.id, t.termName, t.semesterStart, t.weeksCount])])
  };
}
const khOrigSave = saveState;
saveState = function () {
  khOrigSave.apply(this, arguments);
  if (!KH.on || !KH.snap) return;
  const cur = buildPersistableState(state), a = khSlices(JSON.parse(KH.snap)), b = khSlices(cur);
  const denied = Object.keys(a).filter(k => a[k] !== b[k] && !khCan(k));
  if (!denied.length) { KH.snap = JSON.stringify(cur); fsQueue(); return; }
  state = normalizeDatabase(JSON.parse(KH.snap)); khOrigSave(true); resetUndoBaseline(); renderAll();
  showToast('Bạn không có quyền sửa: ' + denied.map(k => KH_TYPES[k]).join('; ') + '. Thay đổi đã được hoàn lại.', 'error');
};

/* ---------- Đăng nhập, thanh tài khoản ---------- */
function khOverlay(html) {
  let o = document.getElementById('khLogin');
  if (!o) { o = document.createElement('div'); o.id = 'khLogin'; o.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#0f172a;display:flex;align-items:center;justify-content:center;padding:16px'; document.body.appendChild(o); }
  o.innerHTML = '<div style="background:#fff;border-radius:12px;padding:24px;width:100%;max-width:380px;font-size:14px">' + html + '</div>';
}
const khIn = (id, ph, type) => `<input id="${id}" type="${type || 'text'}" placeholder="${ph}" autocomplete="${type === 'password' ? 'current-password' : 'email'}" style="width:100%;border:1px solid #cbd5e1;border-radius:8px;padding:8px;margin-bottom:8px">`;
const khBtn = 'width:100%;background:#0e7490;color:#fff;border:0;border-radius:8px;padding:9px;font-weight:700;cursor:pointer';
const khErr = e => ({ 'auth/invalid-credential': 'Sai email hoặc mật khẩu.', 'auth/wrong-password': 'Sai email hoặc mật khẩu.', 'auth/user-not-found': 'Sai email hoặc mật khẩu.', 'auth/too-many-requests': 'Thử quá nhiều lần, hãy đợi rồi thử lại.', 'auth/network-request-failed': 'Không có kết nối mạng.' }[e && e.code] || (e && e.message) || 'Có lỗi xảy ra.');
function khShowLogin(msg) {
  khOverlay(`<h2 style="font-weight:700;font-size:16px;margin-bottom:4px">Đăng nhập</h2><p id="khM" style="color:#b91c1c;min-height:18px;font-size:12px">${khEsc(msg || '')}</p>${khIn('khE', 'Email')}${khIn('khP', 'Mật khẩu', 'password')}
    <label style="display:block;margin-bottom:8px;font-size:12px"><input id="khR" type="checkbox" checked> Tự đăng nhập lần sau</label><button id="khGo" style="${khBtn}">Đăng nhập</button>
    <button id="khFg" style="margin-top:8px;background:none;border:0;color:#0e7490;cursor:pointer;font-size:12px">Quên mật khẩu (gửi email đặt lại)</button>`);
  const say = t => { document.getElementById('khM').textContent = t; };
  const go = async () => { try { await FS.auth.setPersistence(document.getElementById('khR').checked ? firebase.auth.Auth.Persistence.LOCAL : firebase.auth.Auth.Persistence.SESSION); await FS.auth.signInWithEmailAndPassword(document.getElementById('khE').value.trim(), document.getElementById('khP').value); } catch (e) { say(khErr(e)); } };
  document.getElementById('khGo').onclick = go; document.getElementById('khP').onkeydown = e => { if (e.key === 'Enter') go(); };
  document.getElementById('khFg').onclick = async () => { try { await FS.auth.sendPasswordResetEmail(document.getElementById('khE').value.trim()); say('Đã gửi email đặt lại mật khẩu (nếu địa chỉ đúng).'); } catch (e) { say(khErr(e)); } };
}
function khShowSetup() {
  khOverlay(`<h2 style="font-weight:700;font-size:16px;margin-bottom:8px">Chưa cấu hình Firebase</h2><p style="font-size:12px;margin-bottom:10px">Điền cấu hình vào <b>firebase-config.js</b> theo hướng dẫn trong <b>SETUP-FIREBASE.md</b>.</p><button id="khLocal" style="${khBtn}">Dùng tạm trên máy này (không đồng bộ)</button>`);
  document.getElementById('khLocal').onclick = () => { KH.me = { uid: 'local', name: 'Máy này', role: 'admin', edit: [] }; document.getElementById('khLogin').remove(); };
}
function khBar() {
  let b = document.getElementById('khBar'); if (!b) { b = document.createElement('div'); b.id = 'khBar'; document.body.appendChild(b); }
  b.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:60;background:#0f172ae6;color:#fff;border-radius:10px;padding:6px 10px;font-size:11px;display:flex;gap:8px;align-items:center;flex-wrap:wrap';
  const bt = (f, t) => `<button onclick="${f}" style="background:#ffffff26;border:0;color:#fff;border-radius:6px;padding:3px 7px;cursor:pointer">${t}</button>`, adm = KH.me.role === 'admin';
  b.innerHTML = `<span>${khEsc(KH.me.name)} (${adm ? 'Admin' : khAnyEdit() ? 'Được sửa' : 'Chỉ xem'})</span>` + bt('khPwModal()', 'Đổi mật khẩu') + bt("khDownload('sao-luu-khgd.json',JSON.stringify(buildPersistableState(state)))", 'Sao lưu JSON') + (adm ? bt('fsPushAll()', 'Đẩy toàn bộ lên Firebase') + bt('khMemModal()', 'Thành viên') : '') + bt('khLogout()', 'Thoát');
  if (!document.getElementById('khPrint')) { const s = document.createElement('style'); s.id = 'khPrint'; s.textContent = '@media print{#khBar{display:none!important}}'; document.head.appendChild(s); }
}
function khLogout() { FS.auth.signOut().then(() => location.reload()); }
function khPwModal() {
  openModal('Đổi mật khẩu', `<div style="font-size:13px">${khIn('khO', 'Mật khẩu hiện tại', 'password')}${khIn('khNw', 'Mật khẩu mới (từ 12 ký tự)', 'password')}<p id="khPm" style="color:#b91c1c;font-size:12px;min-height:16px"></p><button onclick="khPwDo()" style="${khBtn}">Đổi mật khẩu</button></div>`);
}
async function khPwDo() {
  const say = t => { document.getElementById('khPm').textContent = t; }, nw = document.getElementById('khNw').value, u = FS.auth.currentUser;
  if (nw.length < 12) return say('Mật khẩu mới cần từ 12 ký tự.');
  try { await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, document.getElementById('khO').value)); await u.updatePassword(nw); closeModal(); showToast('Đã đổi mật khẩu.', 'success'); } catch (e) { say(khErr(e)); }
}

/* ---------- Quản lý thành viên (Admin) ---------- */
function khMemModal(note) {
  const rows = Object.entries(FS.members).map(([uid, u]) => `<tr style="border-bottom:1px solid #e2e8f0;vertical-align:top"><td style="padding:6px 4px"><b>${khEsc(u.name)}</b><br>${khEsc(u.email)}${u.disabled ? '<br><i style="color:#b91c1c">đã khóa</i>' : ''}</td>
    <td><select onchange="khMemSet('${uid}',{role:this.value})"><option value="member" ${u.role !== 'admin' ? 'selected' : ''}>Thành viên</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option></select></td>
    <td style="font-size:11px">${u.role === 'admin' ? 'Toàn quyền' : Object.keys(KH_TYPES).map(k => `<label style="display:block"><input type="checkbox" ${(u.edit || []).includes(k) ? 'checked' : ''} onchange="khMemEdit('${uid}','${k}',this.checked)"> ${khEsc(KH_TYPES[k].split(' (')[0])}</label>`).join('')}</td>
    <td><button onclick="khMemReset('${uid}')">Gửi email đặt lại MK</button><br><button onclick="khMemSet('${uid}',{disabled:${!u.disabled}})">${u.disabled ? 'Mở khóa' : 'Khóa'}</button></td></tr>`).join('');
  openModal('Quản lý thành viên', `<div style="font-size:12px">${note ? `<p style="background:#fef3c7;padding:8px;border-radius:8px;margin-bottom:8px">${note}</p>` : ''}<div style="overflow:auto;max-height:50vh"><table style="width:100%;text-align:left"><tr><th>Thành viên</th><th>Vai trò</th><th>Được sửa</th><th></th></tr>${rows}</table></div>
    <div style="display:flex;gap:6px;margin-top:10px">${khIn('khNe', 'Email thành viên mới')}${khIn('khNn', 'Họ tên', 'text')}<button onclick="khMemAdd()" style="padding:0 10px">Thêm</button></div></div>`);
}
const khMemRefresh = () => { if (document.getElementById('khNe')) khMemModal(); };
async function khMemSet(uid, patch) {
  const admins = Object.entries(FS.members).filter(([k, u]) => u.role === 'admin' && !u.disabled).length, u = FS.members[uid];
  if (u.role === 'admin' && !u.disabled && admins < 2 && (patch.role === 'member' || patch.disabled)) { showToast('Phải còn ít nhất một Admin.', 'error'); return khMemModal(); }
  if (uid === KH.me.uid && patch.disabled) return showToast('Không thể tự khóa chính mình.', 'error');
  await FS.db.doc('members/' + uid).set(patch, { merge: true });
}
const khMemEdit = (uid, k, on) => khMemSet(uid, { edit: (FS.members[uid].edit || []).filter(e => e !== k).concat(on ? [k] : []) });
async function khMemReset(uid) { try { await FS.auth.sendPasswordResetEmail(FS.members[uid].email); khMemModal('Đã gửi email đặt lại mật khẩu tới ' + khEsc(FS.members[uid].email) + '.'); } catch (e) { showToast(khErr(e), 'error'); } }
async function khMemAdd() {
  const email = document.getElementById('khNe').value.trim().toLowerCase(), name = document.getElementById('khNn').value.trim(), pw = khRandPw();
  if (!/^\S+@\S+\.\S+$/.test(email)) return showToast('Email không hợp lệ.', 'error');
  try {
    const sec = firebase.apps.find(a => a.name === 'sec') || firebase.initializeApp(window.KHGD_FIREBASE, 'sec');
    const cred = await sec.auth().createUserWithEmailAndPassword(email, pw); await sec.auth().signOut();
    await FS.db.doc('members/' + cred.user.uid).set({ name: name || email, email, role: 'member', edit: [], disabled: false });
    await FS.auth.sendPasswordResetEmail(email);
    khMemModal(`Đã tạo <b>${khEsc(email)}</b> và gửi email để họ tự đặt mật khẩu. Mật khẩu tạm (chỉ hiện một lần): <b>${pw}</b>`);
  } catch (e) { showToast(khErr(e), 'error'); }
}

/* ---------- Khởi động ---------- */
function khEnter(u, d) {
  KH.me = { uid: u.uid, email: u.email, name: d.name || u.email, role: d.role, edit: d.edit || [] };
  const o = document.getElementById('khLogin'); if (o) o.remove(); khBar();
  FS.unsub = [FS.db.collection('data').onSnapshot(fsOnData, e => showToast('Không đọc được dữ liệu: ' + e.message, 'error'))];
  if (d.role === 'admin') FS.unsub.push(FS.db.collection('members').onSnapshot(s => { s.docChanges().forEach(c => { if (c.type === 'removed') delete FS.members[c.doc.id]; else FS.members[c.doc.id] = c.doc.data(); }); khMemRefresh(); }));
}
(function khBoot() {
  const cfg = window.KHGD_FIREBASE || {};
  if (!cfg.apiKey || typeof firebase === 'undefined') return khShowSetup();
  firebase.initializeApp(cfg); FS.auth = firebase.auth(); FS.db = firebase.firestore();
  khOverlay('<p style="text-align:center">Đang tải...</p>');
  FS.auth.onAuthStateChanged(async u => {
    (FS.unsub || []).forEach(f => f()); FS.unsub = []; KH.on = false; KH.me = null; FS.docs = {}; FS.v = {}; FS.ready = false;
    if (!u) return khShowLogin();
    try {
      const m = await FS.db.doc('members/' + u.uid).get(), d = m.exists ? m.data() : null;
      if (!d || d.disabled) { await FS.auth.signOut(); return khShowLogin(`Tài khoản chưa được cấp quyền hoặc đã bị khóa. Email: ${u.email}. UID: ${u.uid}. Cần có tài liệu members/${u.uid} (collection tên members) với disabled=false.`); }
      khEnter(u, d);
    } catch (e) { await FS.auth.signOut(); khShowLogin('Không đọc được quyền: ' + khErr(e)); }
  });
})();
