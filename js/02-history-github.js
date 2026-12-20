/* Undo/Redo, lịch sử bản lưu offline, cấu hình và đồng bộ GitHub */
    /* =========================================================================
       UNDO / REDO (Ctrl+Z / Ctrl+Y) + OFFLINE VERSION HISTORY + GITHUB SYNC
       ========================================================================= */
    const MAX_UNDO_STEPS = 40;
    const GITHUB_CFG_KEY = 'vhqn_github_cfg_v1';
    const ADMIN_CFG_KEY = 'vhqn_admin_cfg_v1';
    const OFFLINE_VER_FALLBACK_KEY = 'vhqn_offline_versions_fallback_v1';
    const OFFLINE_VER_DB_NAME = 'vhqn_khgd_versions_v1';
    const OFFLINE_VER_STORE = 'versions';
    const MAX_AUTO_OFFLINE_VERSIONS = 30;

    let undoStack = [];
    let redoStack = [];
    let lastTrackedSnapshot = '';
    let isRestoringHistory = false;
    let sessionDirty = false;
    let activeVersionTab = 'offline';

    function resetUndoBaseline() {
      syncActiveTermBack();
      lastTrackedSnapshot = JSON.stringify(buildPersistableState(state));
      undoStack = [];
      redoStack = [];
      updateUndoRedoButtons();
    }

    function updateUndoRedoButtons() {
      const btnU = document.getElementById('btnUndo');
      const btnR = document.getElementById('btnRedo');
      if (btnU) {
        btnU.disabled = undoStack.length === 0;
        btnU.title = undoStack.length ? `Hoàn tác (Ctrl+Z) — còn ${undoStack.length} bước` : 'Hoàn tác (Ctrl+Z)';
      }
      if (btnR) {
        btnR.disabled = redoStack.length === 0;
        btnR.title = redoStack.length ? `Làm lại (Ctrl+Y) — còn ${redoStack.length} bước` : 'Làm lại (Ctrl+Y)';
      }
    }

    function saveState(skipHistory = false) {
      syncActiveTermBack();
      const serialized = JSON.stringify(buildPersistableState(state));
      try {
        localStorage.setItem(STORAGE_KEY, serialized);
      } catch (e) {
        // Ignore storage errors
      }
      if (!isRestoringHistory && !skipHistory) {
        if (lastTrackedSnapshot && serialized !== lastTrackedSnapshot) {
          undoStack.push(lastTrackedSnapshot);
          if (undoStack.length > MAX_UNDO_STEPS) undoStack.shift();
          redoStack = [];
          lastTrackedSnapshot = serialized;
          sessionDirty = true;
        } else if (!lastTrackedSnapshot) {
          lastTrackedSnapshot = serialized;
        }
        updateUndoRedoButtons();
      }
    }

    function performUndo() {
      if (!undoStack.length) {
        showToast('Không còn thao tác nào để hoàn tác.', 'info');
        return;
      }
      syncActiveTermBack();
      const currentStr = JSON.stringify(buildPersistableState(state));
      redoStack.push(currentStr);
      if (redoStack.length > MAX_UNDO_STEPS) redoStack.shift();
      const prevStr = undoStack.pop();
      isRestoringHistory = true;
      try {
        state = normalizeDatabase(JSON.parse(prevStr));
        lastTrackedSnapshot = prevStr;
        saveState(true);
        sessionDirty = true;
        renderAll();
      } finally {
        isRestoringHistory = false;
      }
      updateUndoRedoButtons();
      showToast(`Đã hoàn tác (Ctrl+Z) • Còn ${undoStack.length} bước.`, 'info');
    }

    function performRedo() {
      if (!redoStack.length) {
        showToast('Không còn thao tác nào để làm lại.', 'info');
        return;
      }
      syncActiveTermBack();
      const currentStr = JSON.stringify(buildPersistableState(state));
      undoStack.push(currentStr);
      if (undoStack.length > MAX_UNDO_STEPS) undoStack.shift();
      const nextStr = redoStack.pop();
      isRestoringHistory = true;
      try {
        state = normalizeDatabase(JSON.parse(nextStr));
        lastTrackedSnapshot = nextStr;
        saveState(true);
        sessionDirty = true;
        renderAll();
      } finally {
        isRestoringHistory = false;
      }
      updateUndoRedoButtons();
      showToast(`Đã làm lại (Ctrl+Y) • Còn ${redoStack.length} bước.`, 'info');
    }

    /* ---------- OFFLINE VERSION HISTORY (IndexedDB + localStorage fallback) ---------- */
    function openVersionDB() {
      return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') return reject(new Error('No IndexedDB'));
        const req = indexedDB.open(OFFLINE_VER_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(OFFLINE_VER_STORE)) {
            db.createObjectStore(OFFLINE_VER_STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }

    async function listOfflineVersions() {
      try {
        const db = await openVersionDB();
        return await new Promise((resolve, reject) => {
          const tx = db.transaction(OFFLINE_VER_STORE, 'readonly');
          const req = tx.objectStore(OFFLINE_VER_STORE).getAll();
          req.onsuccess = () => {
            const arr = (req.result || []).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
            resolve(arr);
          };
          req.onerror = () => reject(req.error);
        });
      } catch (e) {
        try {
          const raw = localStorage.getItem(OFFLINE_VER_FALLBACK_KEY);
          return raw ? JSON.parse(raw).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')) : [];
        } catch {
          return [];
        }
      }
    }

    async function saveOfflineVersion(source = 'session_end', label = 'Cuối phiên làm việc', note = '') {
      syncActiveTermBack();
      const payload = buildPersistableState(state);
      const dataStr = JSON.stringify(payload);
      // Không lưu bản rỗng hoàn toàn
      if (!state.classes.length && !state.teachers.length && !state.curriculums.length) return null;

      const existing = await listOfflineVersions();
      // Tránh lưu trùng lặp y hệt bản gần nhất (trừ khi lưu thủ công)
      if (source !== 'manual' && existing.length > 0 && existing[0].data === dataStr) {
        return existing[0];
      }

      const rec = {
        id: 'ver_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
        createdAt: new Date().toISOString(),
        source,
        label,
        note: String(note || '').trim(),
        termName: state.settings.termName || '',
        classCount: (state.classes || []).length,
        assignmentCount: (state.assignments || []).length,
        examCount: (state.exams || []).length,
        sizeKb: Math.max(1, Math.round(dataStr.length / 1024)),
        pinned: source === 'manual',
        data: dataStr
      };

      try {
        const db = await openVersionDB();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(OFFLINE_VER_STORE, 'readwrite');
          tx.objectStore(OFFLINE_VER_STORE).put(rec);
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error);
        });
        // Giới hạn tối đa MAX_AUTO_OFFLINE_VERSIONS bản tự động (giữ nguyên các bản thủ công pinned)
        const allAfter = await listOfflineVersions();
        const autoVers = allAfter.filter(v => !v.pinned);
        if (autoVers.length > MAX_AUTO_OFFLINE_VERSIONS) {
          const toDelete = autoVers.slice(MAX_AUTO_OFFLINE_VERSIONS);
          const txDel = db.transaction(OFFLINE_VER_STORE, 'readwrite');
          toDelete.forEach(v => txDel.objectStore(OFFLINE_VER_STORE).delete(v.id));
        }
      } catch (e) {
        try {
          const next = [rec, ...existing].slice(0, 6);
          localStorage.setItem(OFFLINE_VER_FALLBACK_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota error on fallback
        }
      }
      return rec;
    }

    async function deleteOfflineVersion(verId) {
      try {
        const db = await openVersionDB();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(OFFLINE_VER_STORE, 'readwrite');
          tx.objectStore(OFFLINE_VER_STORE).delete(verId);
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error);
        });
      } catch (e) {
        const existing = await listOfflineVersions();
        const next = existing.filter(v => v.id !== verId);
        try { localStorage.setItem(OFFLINE_VER_FALLBACK_KEY, JSON.stringify(next)); } catch {}
      }
      renderVersionHistoryBody();
      showToast('Đã xóa bản lưu offline.', 'info');
    }

    async function restoreOfflineVersion(verId) {
      const all = await listOfflineVersions();
      const target = all.find(v => v.id === verId);
      if (!target || !target.data) {
        showToast('Không tìm thấy dữ liệu phiên bản này!', 'error');
        return;
      }
      await saveOfflineVersion('before_restore', 'Sao lưu trước khi khôi phục', `Trước khi quay lại bản ${formatDateTimeVN(target.createdAt)}`);
      try {
        const parsed = JSON.parse(target.data);
        state = normalizeDatabase(parsed);
        saveState();
        renderAll();
        closeModal();
        showToast(`Đã khôi phục phiên bản offline lúc ${formatDateTimeVN(target.createdAt)}!`, 'success');
      } catch (e) {
        showToast('Lỗi đọc dữ liệu phiên bản!', 'error');
      }
    }

    async function downloadOfflineVersion(verId) {
      const all = await listOfflineVersions();
      const target = all.find(v => v.id === verId);
      if (!target || !target.data) return;
      const pretty = JSON.stringify(JSON.parse(target.data), null, 2);
      const blob = new Blob([pretty], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = (target.createdAt || '').replace(/[:T]/g, '-').slice(0, 16);
      a.href = url;
      a.download = `database_backup_${stamp}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Đã tải xuống file backup .json!', 'success');
    }

    function formatDateTimeVN(isoStr) {
      if (!isoStr) return '';
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return isoStr;
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = d.getFullYear();
      const hh = String(d.getHours()).padStart(2, '0');
      const mi = String(d.getMinutes()).padStart(2, '0');
      const ss = String(d.getSeconds()).padStart(2, '0');
      return `${dd}/${mm}/${yyyy} ${hh}:${mi}:${ss}`;
    }

    /* ---------- ADMIN PASSWORD & GITHUB ONLINE SYNC ENGINE ---------- */
    // hashAdminPassword, DEFAULT_ADMIN_PASSWORD_HASH, encodeGitHubToken, decodeGitHubToken đã được khai báo ở đầu script

    function getAdminConfig() {
      const def = {
        passwordHash: DEFAULT_ADMIN_PASSWORD_HASH,
        updatedAt: ''
      };
      try {
        const embBoot = (EMBEDDED_BOOT_CONFIG && EMBEDDED_BOOT_CONFIG.adminConfig) || {};
        const extBoot = (getExternalBootConfig() && getExternalBootConfig().adminConfig) || {};
        const fromState = (typeof state !== 'undefined' && state && state.adminConfig) ? state.adminConfig : {};
        const raw = localStorage.getItem(ADMIN_CFG_KEY);
        const fromLs = raw ? JSON.parse(raw) : {};
        const merged = Object.assign({}, def, fromState, embBoot, extBoot, fromLs);
        if (!merged.passwordHash) merged.passwordHash = DEFAULT_ADMIN_PASSWORD_HASH;
        return merged;
      } catch {
        return def;
      }
    }

    function saveAdminConfig(cfg) {
      const next = {
        passwordHash: (cfg && cfg.passwordHash) ? cfg.passwordHash : DEFAULT_ADMIN_PASSWORD_HASH,
        updatedAt: (cfg && cfg.updatedAt) ? cfg.updatedAt : new Date().toISOString()
      };
      try { localStorage.setItem(ADMIN_CFG_KEY, JSON.stringify(next)); } catch {}
      if (typeof state !== 'undefined' && state) {
        state.adminConfig = Object.assign({}, next);
        saveState(true);
      }
      return next;
    }

    function verifyAdminPassword(inputPass) {
      const cfg = getAdminConfig();
      const targetHash = cfg.passwordHash || DEFAULT_ADMIN_PASSWORD_HASH;
      return hashAdminPassword(inputPass) === targetHash;
    }

    function getGitHubConfig() {
      const def = {
        owner: 'duyet4029',
        repo: 'khgd-khoa--dien',
        branch: 'main',
        path: 'database_khoa_dien_dien_tu.json',
        token: '',
        tokenEnc: '',
        autoLoad: true,
        lastSha: '',
        lastSyncAt: ''
      };
      try {
        const embBoot = (EMBEDDED_BOOT_CONFIG && EMBEDDED_BOOT_CONFIG.githubConfig) || {};
        const extBoot = (getExternalBootConfig() && getExternalBootConfig().githubConfig) || {};
        const fromState = (typeof state !== 'undefined' && state && state.githubConfig) ? state.githubConfig : {};
        const raw = localStorage.getItem(GITHUB_CFG_KEY);
        const fromLs = raw ? JSON.parse(raw) : {};

        // Hợp nhất theo thứ tự ưu tiên: mặc định < state < nhúng trong HTML < khgd_config.js < localStorage
        const merged = Object.assign({}, def, fromState, embBoot, extBoot, fromLs);

        // Không cho phép chuỗi rỗng ghi đè các trường quan trọng đã có ở nguồn cấu hình
        ['owner', 'repo', 'branch', 'path'].forEach(k => {
          if (!String(merged[k] || '').trim()) {
            merged[k] = fromLs[k] || fromState[k] || extBoot[k] || embBoot[k] || def[k];
          }
        });

        // Giải mã Token theo chuỗi dự phòng an toàn (tránh token="" ghi đè tokenEnc hợp lệ)
        const resolvedToken = resolveTokenFromObj(fromLs)
          || resolveTokenFromObj(extBoot)
          || resolveTokenFromObj(embBoot)
          || resolveTokenFromObj(fromState);
        merged.token = resolvedToken;
        merged.tokenEnc = resolvedToken ? encodeGitHubToken(resolvedToken) : (merged.tokenEnc || '');
        return merged;
      } catch {
        const embBoot = (EMBEDDED_BOOT_CONFIG && EMBEDDED_BOOT_CONFIG.githubConfig) || {};
        const fallback = Object.assign({}, def, embBoot);
        fallback.token = resolveTokenFromObj(fallback);
        return fallback;
      }
    }

    function saveGitHubConfig(cfg) {
      const next = Object.assign({
        owner: 'duyet4029',
        repo: 'khgd-khoa--dien',
        branch: 'main',
        path: 'database_khoa_dien_dien_tu.json',
        token: '',
        tokenEnc: '',
        autoLoad: true,
        lastSha: '',
        lastSyncAt: ''
      }, cfg || {});
      const cleanToken = resolveTokenFromObj(next);
      next.token = cleanToken;
      next.tokenEnc = cleanToken ? encodeGitHubToken(cleanToken) : '';
      try { localStorage.setItem(GITHUB_CFG_KEY, JSON.stringify(next)); } catch {}
      if (typeof state !== 'undefined' && state) {
        state.githubConfig = Object.assign({}, next);
        saveState(true);
      }
      updateGitHubStatusUI();
      return next;
    }

    function buildBootConfigPayload() {
      const cfg = getGitHubConfig();
      const adm = getAdminConfig();
      return {
        githubConfig: {
          owner: cfg.owner || 'duyet4029',
          repo: cfg.repo || 'khgd-khoa--dien',
          branch: cfg.branch || 'main',
          path: cfg.path || 'database_khoa_dien_dien_tu.json',
          tokenEnc: cfg.token ? encodeGitHubToken(cfg.token) : (cfg.tokenEnc || ''),
          autoLoad: cfg.autoLoad !== false
        },
        adminConfig: {
          passwordHash: adm.passwordHash || DEFAULT_ADMIN_PASSWORD_HASH,
          updatedAt: adm.updatedAt || ''
        }
      };
    }

    function buildConfigJsContent() {
      const payload = buildBootConfigPayload();
      return (
        '// Tệp cấu hình tự động nạp cho Kế hoạch Giảng dạy & Thời khóa biểu Khoa\n' +
        '// Đặt tệp này cùng thư mục với index.html (trên GitHub Pages hoặc máy tính nội bộ).\n' +
        '// Khi mở index.html ở bất kỳ máy nào, chương trình sẽ tự đọc cấu hình này và đồng bộ dữ liệu từ GitHub.\n' +
        'window.KHGD_BOOT_CONFIG = ' + JSON.stringify(payload, null, 2) + ';\n'
      );
    }

    async function exportConfigJsFile() {
      if (document.getElementById('formGitHubCfg')) saveGitHubCfgFromForm();
      const content = buildConfigJsContent();
      if (window.showSaveFilePicker) {
        try {
          const handle = await window.showSaveFilePicker({
            suggestedName: 'khgd_config.js',
            types: [{ description: 'JavaScript Config', accept: { 'text/javascript': ['.js'] } }]
          });
          const writable = await handle.createWritable();
          await writable.write(content);
          await writable.close();
          showToast('Đã lưu file khgd_config.js thành công! Đặt cùng thư mục với index.html để tự nạp Key trên mọi máy.', 'success');
          return true;
        } catch (err) {
          if (err && err.name === 'AbortError') return false;
        }
      }
      const blob = new Blob([content], { type: 'text/javascript;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'khgd_config.js';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Đã tải xuống file khgd_config.js! Đặt cùng thư mục với index.html để tự nạp Key trên mọi máy.', 'success');
      return true;
    }

    function injectBootConfigIntoHtmlSource(rawHtml, payload) {
      const markerRe = /\/\* __KHGD_BOOT_CONFIG_START__ \*\/[\s\S]*?\/\* __KHGD_BOOT_CONFIG_END__ \*\//;
      if (!markerRe.test(rawHtml)) return '';
      const indented = JSON.stringify(payload, null, 2).split('\n').map((ln, idx) => idx === 0 ? ln : '    ' + ln).join('\n');
      const replacement = '/* __KHGD_BOOT_CONFIG_START__ */\n    var EMBEDDED_BOOT_CONFIG = ' + indented + ';\n    /* __KHGD_BOOT_CONFIG_END__ */';
      return rawHtml.replace(markerRe, () => replacement);
    }

    async function exportSelfHtmlWithConfig() {
      if (document.getElementById('formGitHubCfg')) saveGitHubCfgFromForm();
      const payload = buildBootConfigPayload();
      let baseHtml = '';

      if (typeof fetch === 'function' && typeof location !== 'undefined' && location.protocol !== 'file:') {
        try {
          const res = await fetch(location.href.split('#')[0], { cache: 'no-store' });
          if (res && res.ok) {
            const txt = await res.text();
            if (txt.includes('__KHGD_BOOT_CONFIG_START__')) baseHtml = txt;
          }
        } catch {}
      }

      if (!baseHtml && PRISTINE_HTML_SNAPSHOT && PRISTINE_HTML_SNAPSHOT.includes('__KHGD_BOOT_CONFIG_START__')) {
        baseHtml = PRISTINE_HTML_SNAPSHOT;
      }

      if (!baseHtml) {
        showToast('Không đọc được mã nguồn gốc của index.html. Hãy dùng nút "Sinh file khgd_config.js" để thay thế.', 'error');
        return false;
      }

      const updatedHtml = injectBootConfigIntoHtmlSource(baseHtml, payload);
      if (!updatedHtml) {
        showToast('Không tìm thấy vùng cấu hình nhúng trong index.html.', 'error');
        return false;
      }

      if (window.showSaveFilePicker) {
        try {
          const handle = await window.showSaveFilePicker({
            suggestedName: 'index.html',
            types: [{ description: 'HTML Application', accept: { 'text/html': ['.html'] } }]
          });
          const writable = await handle.createWritable();
          await writable.write(updatedHtml);
          await writable.close();
          showToast('Đã lưu file index.html mới có nhúng sẵn Key & mật khẩu Admin!', 'success');
          return true;
        } catch (err) {
          if (err && err.name === 'AbortError') return false;
        }
      }

      const blob = new Blob([updatedHtml], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'index.html';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Đã tải xuống file index.html mới có nhúng sẵn Key & mật khẩu Admin!', 'success');
      return true;
    }

    function isGitHubConfigured(cfg = getGitHubConfig()) {
      return Boolean(cfg.owner && cfg.repo && cfg.path && cfg.token);
    }

    function utf8ToBase64(str) {
      const bytes = new TextEncoder().encode(str);
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
      }
      return btoa(binary);
    }

    function base64ToUtf8(b64) {
      const clean = String(b64 || '').replace(/\s+/g, '');
      const binary = atob(clean);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return new TextDecoder('utf-8').decode(bytes);
    }

    function updateGitHubStatusUI(stateMode = 'idle', customText = '') {
      const dot = document.getElementById('githubStatusDot');
      const txt = document.getElementById('githubStatusText');
      if (!dot || !txt) return;
      const cfg = getGitHubConfig();
      if (stateMode === 'loading') {
        dot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0';
        txt.textContent = customText || 'Đang đồng bộ...';
        return;
      }
      if (stateMode === 'error') {
        dot.className = 'w-2 h-2 rounded-full bg-red-500 shrink-0';
        txt.textContent = customText || 'Lỗi GitHub';
        return;
      }
      if (!isGitHubConfigured(cfg)) {
        dot.className = 'w-2 h-2 rounded-full bg-slate-400 shrink-0';
        txt.textContent = 'Cài GitHub';
        return;
      }
      dot.className = 'w-2 h-2 rounded-full bg-emerald-400 shrink-0';
      const tm = cfg.lastSyncAt ? new Date(cfg.lastSyncAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
      txt.textContent = customText || (tm ? `GitHub ${tm}` : 'GitHub');
    }

    function ghApiHeaders(token) {
      return {
        'Accept': 'application/vnd.github+json',
        'Authorization': `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28'
      };
    }

    async function loadFromGitHub(interactive = true) {
      const cfg = getGitHubConfig();
      if (!isGitHubConfigured(cfg)) {
        if (interactive) openGitHubConfigModal();
        return false;
      }
      updateGitHubStatusUI('loading', 'Đang tải...');
      try {
        const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${cfg.path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(cfg.branch || 'main')}&_t=${Date.now()}`;
        const res = await fetch(url, { headers: ghApiHeaders(cfg.token) });
        if (res.status === 404) {
          updateGitHubStatusUI('idle', 'Chưa có file');
          if (interactive) showToast(`Chưa có file "${cfg.path}" trên GitHub. Bạn có thể bấm nút Lưu lên GitHub để tạo file lần đầu.`, 'info');
          return false;
        }
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.message || `HTTP ${res.status}`);
        }
        const data = await res.json();
        let textContent = '';
        if (data.content) {
          textContent = base64ToUtf8(data.content);
        } else if (data.download_url) {
          const rawRes = await fetch(data.download_url);
          textContent = await rawRes.text();
        }
        const parsed = JSON.parse(textContent);
        if (!parsed.settings || !Array.isArray(parsed.classes)) {
          throw new Error('File trên GitHub không đúng định dạng Database kế hoạch.');
        }

        // Lưu bản sao lưu offline trước khi ghi đè từ GitHub
        await saveOfflineVersion('before_github_load', 'Trước khi tải từ GitHub', `Trước khi đồng bộ từ ${cfg.owner}/${cfg.repo}`);

        state = normalizeDatabase(parsed);
        saveState();
        renderAll();

        const nextCfg = getGitHubConfig();
        nextCfg.lastSha = data.sha || '';
        nextCfg.lastSyncAt = new Date().toISOString();
        saveGitHubConfig(nextCfg);
        sessionDirty = false;
        showToast(`Đã tải dữ liệu mới nhất từ GitHub (${nextCfg.owner}/${nextCfg.repo})!`, 'success');
        return true;
      } catch (err) {
        updateGitHubStatusUI('error', 'Offline/Lỗi');
        if (interactive) {
          showToast(`Không tải được từ GitHub: ${err.message}`, 'error');
        } else {
          showToast(`Không kết nối được GitHub — đang mở bản lưu Offline trên máy.`, 'info');
        }
        return false;
      }
    }

    async function saveToGitHub(customCommitMsg = '') {
      const cfg = getGitHubConfig();
      if (!isGitHubConfigured(cfg)) {
        openGitHubConfigModal();
        showToast('Hãy nhập thông tin kho GitHub và Token trước khi lưu Online.', 'info');
        return false;
      }
      updateGitHubStatusUI('loading', 'Đang lưu...');
      try {
        syncActiveTermBack();
        const jsonStr = JSON.stringify(buildPersistableState(state), null, 2);
        const encoded = utf8ToBase64(jsonStr);
        const apiPath = cfg.path.split('/').map(encodeURIComponent).join('/');
        const baseUrl = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${apiPath}`;

        // Lấy SHA mới nhất trên GitHub để tránh xung đột 409
        let latestSha = '';
        const headRes = await fetch(`${baseUrl}?ref=${encodeURIComponent(cfg.branch || 'main')}&_t=${Date.now()}`, {
          headers: ghApiHeaders(cfg.token)
        });
        if (headRes.ok) {
          const meta = await headRes.json();
          latestSha = meta.sha || '';
        } else if (headRes.status !== 404) {
          const e = await headRes.json().catch(() => ({}));
          throw new Error(e.message || `HTTP ${headRes.status}`);
        }

        const commitMsg = customCommitMsg || `Cập nhật KHGD ${state.settings.termName || ''} (${formatDateTimeVN(new Date().toISOString())})`;
        const body = {
          message: commitMsg,
          content: encoded,
          branch: cfg.branch || 'main'
        };
        if (latestSha) body.sha = latestSha;

        const putRes = await fetch(baseUrl, {
          method: 'PUT',
          headers: Object.assign({ 'Content-Type': 'application/json' }, ghApiHeaders(cfg.token)),
          body: JSON.stringify(body)
        });
        if (!putRes.ok) {
          const e = await putRes.json().catch(() => ({}));
          throw new Error(e.message || `HTTP ${putRes.status}`);
        }
        const putData = await putRes.json();
        cfg.lastSha = putData?.content?.sha || latestSha;
        cfg.lastSyncAt = new Date().toISOString();
        saveGitHubConfig(cfg);

        // Lưu đồng thời một mốc offline để đồng bộ lịch sử
        await saveOfflineVersion('session_end', 'Đã lưu lên GitHub', commitMsg);
        sessionDirty = false;
        showToast(`Đã lưu Database lên GitHub Online (${cfg.owner}/${cfg.repo})!`, 'success');
        return true;
      } catch (err) {
        updateGitHubStatusUI('error', 'Lỗi lưu');
        showToast(`Lỗi lưu lên GitHub: ${err.message}`, 'error');
        return false;
      }
    }

    async function fetchGitHubCommits() {
      const cfg = getGitHubConfig();
      if (!isGitHubConfigured(cfg)) return [];
      const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/commits?path=${encodeURIComponent(cfg.path)}&sha=${encodeURIComponent(cfg.branch || 'main')}&per_page=20`;
      const res = await fetch(url, { headers: ghApiHeaders(cfg.token) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    }

    async function restoreGitHubCommit(commitSha, commitDateText = '') {
      const cfg = getGitHubConfig();
      if (!isGitHubConfigured(cfg)) return;
      updateGitHubStatusUI('loading', 'Khôi phục...');
      try {
        const apiPath = cfg.path.split('/').map(encodeURIComponent).join('/');
        const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${apiPath}?ref=${encodeURIComponent(commitSha)}`;
        const res = await fetch(url, { headers: ghApiHeaders(cfg.token) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const textContent = base64ToUtf8(data.content || '');
        const parsed = JSON.parse(textContent);
        if (!parsed.settings || !Array.isArray(parsed.classes)) throw new Error('Dữ liệu commit không hợp lệ.');

        await saveOfflineVersion('before_restore', 'Sao lưu trước khi khôi phục GitHub', `Trước khi quay về commit ${commitSha.slice(0, 7)}`);
        state = normalizeDatabase(parsed);
        saveState();
        renderAll();
        updateGitHubStatusUI('idle');
        closeModal();
        showToast(`Đã khôi phục phiên bản GitHub (${commitDateText || commitSha.slice(0, 7)})! Bấm "Lưu lên GitHub" nếu muốn đặt bản này làm bản mới nhất.`, 'success');
      } catch (err) {
        updateGitHubStatusUI('error');
        showToast(`Không khôi phục được commit GitHub: ${err.message}`, 'error');
      }
    }

    let activeGitHubModalTab = 'github';

    function openGitHubConfigModal(initialTab = 'github') {
      activeGitHubModalTab = initialTab || 'github';
      openModal('Xác thực Cấu hình GitHub & Admin', `
        <form id="formGitHubGate" class="space-y-4 text-xs sm:text-sm">
          <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3">
            <div class="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
              <i data-lucide="lock" class="w-4 h-4"></i>
            </div>
            <div class="space-y-1 text-slate-700">
              <div class="font-bold text-slate-900">Khu vực bảo mật cấu hình GitHub &amp; Admin</div>
              <div class="text-xs">Vui lòng nhập mật khẩu quản trị để xem/sửa Key (Token), cấu hình đồng bộ GitHub hoặc đổi mật khẩu Admin.</div>
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Mật khẩu truy cập</label>
            <div class="flex gap-2">
              <input type="password" id="ghGatePassword" required autofocus autocomplete="current-password" placeholder="Nhập mật khẩu..." class="flex-1 px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500" />
              <button type="button" onclick="const el=document.getElementById('ghGatePassword'); el.type=el.type==='password'?'text':'password';" class="px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold">Hiện/Ẩn</button>
            </div>
            <div id="ghGateError" class="hidden mt-1.5 text-xs font-semibold text-red-600">Mật khẩu không đúng. Vui lòng thử lại!</div>
          </div>

          <div class="pt-3 border-t flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-1.5 rounded-lg border border-slate-300 text-slate-700">Hủy</button>
            <button type="submit" class="px-5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold">Mở khóa</button>
          </div>
        </form>`);
      if (window.lucide) lucide.createIcons();
      setTimeout(() => document.getElementById('ghGatePassword')?.focus(), 50);

      document.getElementById('formGitHubGate').addEventListener('submit', e => {
        e.preventDefault();
        const pass = document.getElementById('ghGatePassword')?.value || '';
        if (!verifyAdminPassword(pass)) {
          const errEl = document.getElementById('ghGateError');
          if (errEl) errEl.classList.remove('hidden');
          const inp = document.getElementById('ghGatePassword');
          if (inp) { inp.focus(); inp.select(); }
          return;
        }
        renderUnlockedGitHubAndAdminModal();
      });
    }

    function switchGitHubModalTab(tab) {
      activeGitHubModalTab = tab;
      const pGh = document.getElementById('panelGhConfig');
      const pAdm = document.getElementById('panelAdminConfig');
      const tGh = document.getElementById('tabBtnGhConfig');
      const tAdm = document.getElementById('tabBtnAdminConfig');
      if (pGh) pGh.classList.toggle('hidden', tab !== 'github');
      if (pAdm) pAdm.classList.toggle('hidden', tab !== 'admin');
      if (tGh) tGh.className = `px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${tab === 'github' ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`;
      if (tAdm) tAdm.className = `px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${tab === 'admin' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`;
    }

    function renderUnlockedGitHubAndAdminModal() {
      const cfg = getGitHubConfig();
      const adm = getAdminConfig();
      const admUpdated = adm.updatedAt ? `Đổi lần cuối: ${formatDateTimeVN(adm.updatedAt)}` : 'Đang dùng mật khẩu mặc định';
      openModal('Cấu hình GitHub & Mục Admin', `
        <div class="space-y-3 text-xs sm:text-sm">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div class="flex gap-1.5">
              <button type="button" id="tabBtnGhConfig" onclick="switchGitHubModalTab('github')">Cấu hình GitHub</button>
              <button type="button" id="tabBtnAdminConfig" onclick="switchGitHubModalTab('admin')">Mục Admin (Mật khẩu)</button>
            </div>
            <span class="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">Đã mở khóa</span>
          </div>

          <div id="panelGhConfig">
            <form id="formGitHubCfg" class="space-y-3">
              <div class="p-3 rounded-xl bg-blue-50/80 border border-blue-200 text-xs text-blue-950 space-y-1">
                <div class="font-bold">Tự động nạp Key &amp; đồng bộ trên mọi máy (GitHub Pages hoặc chạy Offline):</div>
                <div>• <strong>Cách 1 (Khuyên dùng — 1 file duy nhất):</strong> Bấm <strong>Lưu vào index.html (nhúng sẵn Key)</strong> để tạo bản <code>index.html</code> mới đã nhúng sẵn Key mã hóa (<code>tokenEnc</code>) &amp; mật khẩu Admin.</div>
                <div>• <strong>Cách 2 (Tách file cấu hình cùng thư mục):</strong> Bấm <strong>Sinh file khgd_config.js</strong> rồi đặt cạnh <code>index.html</code> — chương trình tự đọc file này trên cả web (<code>https://</code>) lẫn mở trực tiếp (<code>file://</code>).</div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-slate-700 mb-1">Tài khoản GitHub (Username / Owner)</label>
                  <input type="text" id="ghOwner" required value="${cfg.owner || ''}" placeholder="VD: duyet4029" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-slate-700 mb-1">Tên kho lưu trữ (Repository — nên đặt Private)</label>
                  <input type="text" id="ghRepo" required value="${cfg.repo || ''}" placeholder="VD: khgd-khoa--dien" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-slate-700 mb-1">Nhánh (Branch)</label>
                  <input type="text" id="ghBranch" value="${cfg.branch || 'main'}" placeholder="main" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-slate-700 mb-1">Đường dẫn file Database (.json)</label>
                  <input type="text" id="ghPath" required value="${cfg.path || 'database_khoa_dien_dien_tu.json'}" placeholder="database_khoa_dien_dien_tu.json" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
                </div>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Personal Access Token (lưu trong trình duyệt &amp; file .json)</label>
                <div class="flex gap-2">
                  <input type="password" id="ghToken" required value="${cfg.token || ''}" placeholder="github_pat_... hoặc ghp_..." class="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 font-mono text-xs" />
                  <button type="button" onclick="const el=document.getElementById('ghToken'); el.type=el.type==='password'?'text':'password';" class="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold">Hiện/Ẩn</button>
                </div>
              </div>

              <label class="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-800">
                <input type="checkbox" id="ghAutoLoad" ${cfg.autoLoad !== false ? 'checked' : ''} class="w-4 h-4 accent-blue-600" />
                Mặc định tự động tải dữ liệu Online từ GitHub mỗi khi mở chương trình
              </label>

              <details class="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                <summary class="font-bold cursor-pointer text-slate-800">Hướng dẫn tạo kho &amp; Token GitHub (4 bước nhanh)</summary>
                <ol class="list-decimal pl-5 mt-2 space-y-1">
                  <li>Đăng nhập <strong>github.com</strong> → bấm <strong>New repository</strong> → đặt tên (VD: <code>khgd-khoa--dien</code>), chọn chế độ <strong>Private</strong>, tích <em>Add a README file</em> → <strong>Create repository</strong>.</li>
                  <li>Vào <strong>Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token</strong>.</li>
                  <li>Ở mục <strong>Repository access</strong> chọn <em>Only select repositories</em> → chọn kho vừa tạo; ở mục <strong>Permissions → Repository permissions → Contents</strong> chọn <strong>Read and write</strong>.</li>
                  <li>Bấm <strong>Generate token</strong>, copy mã dán vào ô Token bên trên rồi bấm <strong>Lưu cấu hình</strong>.</li>
                </ol>
              </details>

              <div class="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 space-y-2">
                <div class="text-xs font-bold text-emerald-950">Lưu Key &amp; Cấu hình để mở máy mới tự đồng bộ ngay:</div>
                <div class="flex flex-wrap gap-2">
                  <button type="button" onclick="exportSelfHtmlWithConfig()" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-sm">
                    <i data-lucide="file-code-2" class="w-3.5 h-3.5"></i> Lưu vào index.html (nhúng sẵn Key)
                  </button>
                  <button type="button" onclick="exportConfigJsFile()" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-sm">
                    <i data-lucide="file-cog" class="w-3.5 h-3.5"></i> Sinh file khgd_config.js cùng thư mục
                  </button>
                </div>
              </div>

              <div class="p-3 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2">
                <div class="text-xs font-bold text-amber-950">Sao lưu &amp; Nạp dữ liệu JSON Offline (dự phòng trên máy tính):</div>
                <div class="flex flex-wrap gap-2">
                  <button type="button" onclick="triggerOpenDatabaseFile()" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-sm">
                    <i data-lucide="folder-open" class="w-3.5 h-3.5"></i> Mở file JSON (.json)
                  </button>
                  <button type="button" onclick="triggerSaveDatabaseFile()" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm">
                    <i data-lucide="save" class="w-3.5 h-3.5"></i> Lưu file JSON (.json)
                  </button>
                </div>
              </div>

              <div class="pt-3 border-t flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap gap-1.5">
                  <button type="button" onclick="saveGitHubCfgFromForm(); loadFromGitHub(true);" class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold">Tải từ GitHub</button>
                  <button type="button" onclick="saveGitHubCfgFromForm(); saveToGitHub();" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">Đẩy dữ liệu lên GitHub</button>
                </div>
                <div class="flex gap-2">
                  <button type="button" onclick="closeModal()" class="px-4 py-1.5 rounded-lg border border-slate-300">Đóng</button>
                  <button type="submit" class="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold">Lưu cấu hình</button>
                </div>
              </div>
            </form>
          </div>

          <div id="panelAdminConfig" class="hidden">
            <form id="formAdminPass" class="space-y-3">
              <div class="p-3 rounded-xl bg-indigo-50/80 border border-indigo-200 text-xs text-indigo-950 space-y-1">
                <div class="font-bold">Quản lý mật khẩu Admin (${admUpdated})</div>
                <div>Mật khẩu mới sẽ được lưu vào trình duyệt và tự động ghi vào <code>.json</code> khi bạn bấm <strong>Lưu JSON</strong> hoặc <strong>Lưu lên GitHub</strong>.</div>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Mật khẩu hiện tại</label>
                <input type="password" id="adminOldPass" required placeholder="Nhập mật khẩu hiện tại..." class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-slate-700 mb-1">Mật khẩu mới (tối thiểu 4 ký tự)</label>
                  <input type="password" id="adminNewPass" required minlength="4" placeholder="Nhập mật khẩu mới..." class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-slate-700 mb-1">Xác nhận mật khẩu mới</label>
                  <input type="password" id="adminConfirmPass" required minlength="4" placeholder="Nhập lại mật khẩu mới..." class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
                </div>
              </div>
              <div id="adminPassMsg" class="hidden text-xs font-semibold"></div>

              <div class="pt-3 border-t flex justify-end gap-2">
                <button type="button" onclick="closeModal()" class="px-4 py-1.5 rounded-lg border border-slate-300">Đóng</button>
                <button type="submit" class="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">Lưu mật khẩu Admin</button>
              </div>
            </form>
          </div>
        </div>`);

      switchGitHubModalTab(activeGitHubModalTab);
      if (window.lucide) lucide.createIcons();

      document.getElementById('formGitHubCfg').addEventListener('submit', e => {
        e.preventDefault();
        saveGitHubCfgFromForm();
        closeModal();
        showToast('Đã lưu cấu hình GitHub (sẽ tự lưu kèm khi xuất .json / đẩy GitHub)!', 'success');
      });

      document.getElementById('formAdminPass').addEventListener('submit', e => {
        e.preventDefault();
        const oldP = document.getElementById('adminOldPass')?.value || '';
        const newP = document.getElementById('adminNewPass')?.value || '';
        const cfmP = document.getElementById('adminConfirmPass')?.value || '';
        const msgEl = document.getElementById('adminPassMsg');
        const showErr = (txt) => {
          if (msgEl) {
            msgEl.textContent = txt;
            msgEl.className = 'text-xs font-semibold text-red-600';
          }
        };
        if (!verifyAdminPassword(oldP)) {
          showErr('Mật khẩu hiện tại không đúng!');
          return;
        }
        if (newP.length < 4) {
          showErr('Mật khẩu mới phải có ít nhất 4 ký tự!');
          return;
        }
        if (newP !== cfmP) {
          showErr('Xác nhận mật khẩu mới không khớp!');
          return;
        }
        saveAdminConfig({
          passwordHash: hashAdminPassword(newP),
          updatedAt: new Date().toISOString()
        });
        if (msgEl) {
          msgEl.textContent = 'Đã đổi mật khẩu Admin thành công! Hãy bấm "Đẩy dữ liệu lên GitHub" hoặc lưu lại file index.html / khgd_config.js để áp dụng trên máy khác.';
          msgEl.className = 'text-xs font-semibold text-emerald-700';
        }
        document.getElementById('adminOldPass').value = '';
        document.getElementById('adminNewPass').value = '';
        document.getElementById('adminConfirmPass').value = '';
        showToast('Đã cập nhật mật khẩu Admin mới!', 'success');
      });
    }

    function saveGitHubCfgFromForm() {
      const old = getGitHubConfig();
      const next = {
        owner: (document.getElementById('ghOwner')?.value || '').trim(),
        repo: (document.getElementById('ghRepo')?.value || '').trim(),
        branch: (document.getElementById('ghBranch')?.value || 'main').trim() || 'main',
        path: (document.getElementById('ghPath')?.value || 'database_khoa_dien_dien_tu.json').trim() || 'database_khoa_dien_dien_tu.json',
        token: (document.getElementById('ghToken')?.value || '').trim(),
        autoLoad: document.getElementById('ghAutoLoad')?.checked !== false,
        lastSha: old.lastSha || '',
        lastSyncAt: old.lastSyncAt || ''
      };
      return saveGitHubConfig(next);
    }

    /* ---------- VERSION HISTORY MODAL (OFFLINE + GITHUB COMMITS) ---------- */
    function openVersionHistoryModal(initialTab = 'offline') {
      activeVersionTab = initialTab;
      openModal('Lịch sử phiên bản (Version History — Offline & GitHub)', `
        <div class="space-y-3 text-xs sm:text-sm">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div class="flex gap-1.5">
              <button type="button" id="vhTabOffline" onclick="activeVersionTab='offline'; renderVersionHistoryBody();" class="px-3 py-1.5 rounded-lg text-xs font-bold transition">Bản Offline (trên máy)</button>
              <button type="button" id="vhTabGithub" onclick="activeVersionTab='github'; renderVersionHistoryBody();" class="px-3 py-1.5 rounded-lg text-xs font-bold transition">Lịch sử GitHub (Online)</button>
            </div>
            <div class="flex items-center gap-1.5">
              <input type="text" id="vhManualNote" placeholder="Ghi chú mốc (VD: Chốt trước in TKB)..." class="px-2.5 py-1 rounded-lg border border-slate-300 text-xs w-48 sm:w-60" />
              <button type="button" onclick="createManualOfflineVersion()" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap">+ Lưu mốc ngay</button>
            </div>
          </div>
          <div id="vhContentBody" class="max-h-[60vh] overflow-y-auto custom-scroll space-y-2">
            <div class="p-6 text-center text-slate-400">Đang tải danh sách phiên bản...</div>
          </div>
        </div>`);
      renderVersionHistoryBody();
    }

    async function createManualOfflineVersion() {
      const noteEl = document.getElementById('vhManualNote');
      const note = noteEl ? noteEl.value.trim() : '';
      await saveOfflineVersion('manual', 'Mốc lưu thủ công', note);
      if (noteEl) noteEl.value = '';
      activeVersionTab = 'offline';
      renderVersionHistoryBody();
      showToast('Đã tạo mốc phiên bản Offline mới!', 'success');
    }

    async function renderVersionHistoryBody() {
      const body = document.getElementById('vhContentBody');
      const tabOff = document.getElementById('vhTabOffline');
      const tabGh = document.getElementById('vhTabGithub');
      if (!body) return;
      if (tabOff) tabOff.className = `px-3 py-1.5 rounded-lg text-xs font-bold transition ${activeVersionTab === 'offline' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`;
      if (tabGh) tabGh.className = `px-3 py-1.5 rounded-lg text-xs font-bold transition ${activeVersionTab === 'github' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`;

      if (activeVersionTab === 'offline') {
        const list = await listOfflineVersions();
        if (!list.length) {
          body.innerHTML = `<div class="p-6 text-center text-slate-400 italic">Chưa có phiên bản Offline nào. Hệ thống sẽ tự động lưu sau mỗi phiên làm việc, trước khi nạp file mới, hoặc khi bạn bấm <strong>"+ Lưu mốc ngay"</strong>.</div>`;
          return;
        }
        const srcBadge = (v) => {
          if (v.source === 'manual') return '<span class="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">Mốc thủ công</span>';
          if (v.source === 'session_end') return '<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">Cuối phiên</span>';
          if (v.source === 'before_restore') return '<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">Sao lưu an toàn</span>';
          return `<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">${v.label || 'Tự động'}</span>`;
        };
        body.innerHTML = list.map(v => `
          <div class="p-3 rounded-xl border border-slate-200 hover:border-blue-300 bg-white flex flex-wrap items-center justify-between gap-2">
            <div class="space-y-0.5 min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-bold text-slate-900 text-xs">${formatDateTimeVN(v.createdAt)}</span>
                ${srcBadge(v)}
                <span class="text-[11px] text-indigo-700 font-semibold">${v.termName || ''}</span>
              </div>
              <div class="text-[11px] text-slate-500">
                ${v.classCount || 0} lớp • ${v.assignmentCount || 0} phân công • ${v.examCount || 0} lịch thi • ${v.sizeKb || 0} KB
                ${v.note ? `<span class="ml-1.5 text-slate-700 italic">— ${v.note}</span>` : ''}
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" onclick="restoreOfflineVersion('${v.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">Khôi phục</button>
              <button type="button" onclick="downloadOfflineVersion('${v.id}')" class="px-2 py-1 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium">Tải .json</button>
              <button type="button" onclick="deleteOfflineVersion('${v.id}')" class="px-2 py-1 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 text-xs">Xóa</button>
            </div>
          </div>`).join('');
      } else {
        const cfg = getGitHubConfig();
        if (!isGitHubConfigured(cfg)) {
          body.innerHTML = `<div class="p-6 text-center space-y-2"><div class="text-slate-500">Chưa cấu hình kho GitHub Online.</div><button type="button" onclick="openGitHubConfigModal()" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold">Cấu hình GitHub ngay</button></div>`;
          return;
        }
        body.innerHTML = `<div class="p-6 text-center text-slate-400">Đang tải lịch sử commit từ GitHub (${cfg.owner}/${cfg.repo})...</div>`;
        try {
          const commits = await fetchGitHubCommits();
          if (!commits.length) {
            body.innerHTML = `<div class="p-6 text-center text-slate-400 italic">Chưa có commit nào cho file ${cfg.path}.</div>`;
            return;
          }
          body.innerHTML = commits.map(c => {
            const dt = formatDateTimeVN(c.commit?.author?.date || c.commit?.committer?.date || '');
            const msg = c.commit?.message || '';
            const author = c.commit?.author?.name || c.author?.login || '';
            const sha = c.sha || '';
            return `
              <div class="p-3 rounded-xl border border-slate-200 hover:border-blue-300 bg-white flex flex-wrap items-center justify-between gap-2">
                <div class="space-y-0.5 min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="font-bold text-slate-900 text-xs">${dt}</span>
                    <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px]">${sha.slice(0, 7)}</span>
                    <span class="text-[11px] text-slate-500">${author}</span>
                  </div>
                  <div class="text-xs text-slate-700 truncate">${msg}</div>
                </div>
                <button type="button" onclick="restoreGitHubCommit('${sha}', '${dt}')" class="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shrink-0">Khôi phục bản này</button>
              </div>`;
          }).join('');
        } catch (err) {
          body.innerHTML = `<div class="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">Không tải được lịch sử GitHub: ${err.message}</div>`;
        }
      }
    }

