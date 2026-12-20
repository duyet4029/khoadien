/* Khởi động và gắn sự kiện (luôn nạp cuối cùng) */
    /* =========================================================================
       EVENT LISTENERS INITIALIZATION
       ========================================================================= */
    document.addEventListener('DOMContentLoaded', () => {
      // Chụp bản HTML sạch trước khi render bảng/icon để hỗ trợ nút "Lưu vào index.html" khi chạy offline file://
      try {
        if (!PRISTINE_HTML_SNAPSHOT && document && document.documentElement) {
          PRISTINE_HTML_SNAPSHOT = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
        }
      } catch {}
      // Tab navigation
      document.querySelectorAll('.nav-tab').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
      });
      document.querySelectorAll('.sub-tab').forEach(btn => {
        btn.addEventListener('click', () => {
          activeSubTab = btn.dataset.subtab;
          renderCatalogTab();
          if (window.lucide) lucide.createIcons();
        });
      });

      // Header buttons
      document.getElementById('btnOpenAutoSchedule').addEventListener('click', openAutoScheduleModal);
      document.getElementById('btnExportExcel').addEventListener('click', exportToExcel);
      document.getElementById('btnQuickPrint').addEventListener('click', () => {
        document.body.classList.remove('printing-plan');
        switchTab('tkb');
        setTimeout(() => window.print(), 150);
      });
      document.getElementById('btnExportTkbExcel').addEventListener('click', exportTkbExcel);
      document.getElementById('btnPrintTkbNow').addEventListener('click', () => {
        document.body.classList.remove('printing-plan');
        window.print();
      });

      // Database File Loader / Saver (Hỗ trợ File System Access API + Input File)
      async function triggerOpenDatabaseFile() {
        if (window.showOpenFilePicker) {
          try {
            const [handle] = await window.showOpenFilePicker({
              types: [{ description: 'JSON Database', accept: { 'application/json': ['.json'] } }],
              multiple: false
            });
            const file = await handle.getFile();
            const text = await file.text();
            const parsed = JSON.parse(text);
            if (!parsed.settings || !Array.isArray(parsed.classes)) throw new Error('Invalid');
            await saveOfflineVersion('before_import', 'Trước khi mở JSON ngoài', `Trước khi nạp ${file.name}`);
            if (!parsed.singleTerm) dbFileHandle = handle;
            state = normalizeDatabase(withSingleTerm(parsed));
            saveState();
            renderAll();
            showToast(`Đã nạp Database "${file.name}" (${state.curriculums.length} CTĐT, ${state.classes.length} lớp, ${state.teachers.length} GV)!${isGitHubConfigured() ? ' Bấm nút Lưu lên GitHub nếu muốn đồng bộ Online.' : ''}`, 'success');
            return;
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }
        document.getElementById('inputImportJson').click();
      }

      async function triggerSaveDatabaseFile() {
        syncActiveTermBack();
        const jsonStr = JSON.stringify(buildPersistableState(state), null, 2);
        await saveOfflineVersion('session_end', 'Xuất file JSON offline', state.settings.termName || '');
        sessionDirty = false;
        if (dbFileHandle && dbFileHandle.createWritable) {
          try {
            const writable = await dbFileHandle.createWritable();
            await writable.write(jsonStr);
            await writable.close();
            showToast('Đã lưu đè trực tiếp vào file Database (.json)!', 'success');
            return;
          } catch (err) {
            // Fallback to download
          }
        }
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'database_khoa_dien_dien_tu.json';
        a.click();
        URL.revokeObjectURL(url);
        showToast('Đã tải xuống file database_khoa_dien_dien_tu.json!', 'success');
      }

      window.triggerOpenDatabaseFile = triggerOpenDatabaseFile;
      window.triggerSaveDatabaseFile = triggerSaveDatabaseFile;
      const btnBannerLoadDb = document.getElementById('btnBannerLoadDb');
      if (btnBannerLoadDb) btnBannerLoadDb.addEventListener('click', () => openGitHubConfigModal('github'));

      document.getElementById('selectActiveTerm').addEventListener('change', e => {
        if (e.target.value) switchActiveTerm(e.target.value);
      });
      document.getElementById('btnAddTerm').addEventListener('click', openAddTermModal);

      document.getElementById('btnExportPlanExcel').addEventListener('click', () => exportPlanFormExcel());
      document.getElementById('btnExportPlanKiemChucExcel').addEventListener('click', () => exportPlanFormExcel('kiem_chuc'));
      document.getElementById('btnPrintPlanForm').addEventListener('click', () => printFacultyPlanForm());
      document.getElementById('btnSyncCtdtToPlan').addEventListener('click', () => syncInTermCurriculumsToPlan(''));
      document.getElementById('btnAutoChainTc').addEventListener('click', () => autoChainTcClass(''));
      document.getElementById('filterPlanTeacherType').addEventListener('change', renderMasterPlan);
      document.getElementById('filterTeacherTabType').addEventListener('change', renderTeachersTab);
      document.getElementById('btnExportThKhGvExcel').addEventListener('click', exportThKhGvExcel);
      document.getElementById('btnPrintThKhGvForm').addEventListener('click', printThKhGvForm);

      document.getElementById('inputImportJson').addEventListener('change', e => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = ev => {
          try {
            const parsed = JSON.parse(ev.target.result);
            if (!parsed.settings || !Array.isArray(parsed.classes)) throw new Error('Invalid');
            saveOfflineVersion('before_import', 'Trước khi mở JSON ngoài', `Trước khi nạp ${file.name}`);
            state = normalizeDatabase(withSingleTerm(parsed));
            saveState();
            renderAll();
            showToast(`Đã nạp Database "${file.name}" (${state.curriculums.length} CTĐT, ${state.classes.length} lớp, ${state.teachers.length} GV)!${isGitHubConfigured() ? ' Bấm nút Lưu lên GitHub nếu muốn đồng bộ Online.' : ''}`, 'success');
          } catch (err) {
            showToast('File JSON không đúng định dạng Database kế hoạch!', 'error');
          }
        };
        reader.readAsText(file);
        e.target.value = '';
      });

      // Conflicts & Modal close
      document.getElementById('btnOpenConflicts').addEventListener('click', openConflictsModal);
      document.getElementById('btnBannerInspect').addEventListener('click', openConflictsModal);
      document.getElementById('btnCloseModal').addEventListener('click', closeModal);
      document.getElementById('modalBackdrop').addEventListener('click', e => {
        if (e.target.id === 'modalBackdrop') closeModal();
      });

      // Plan tab filters & add
      document.getElementById('filterPlanClass').addEventListener('change', renderMasterPlan);
      document.getElementById('filterPlanTeacher').addEventListener('change', renderMasterPlan);
      document.getElementById('filterPlanLevel').addEventListener('change', renderMasterPlan);
      document.getElementById('btnAddAssignment').addEventListener('click', () => openAssignmentModal());

      // TKB tab mode & selector
      document.getElementById('tkbModeClass').addEventListener('click', () => { tkbMode = 'class'; renderTkbTab(); });
      document.getElementById('tkbModeTeacher').addEventListener('click', () => { tkbMode = 'teacher'; renderTkbTab(); });
      document.getElementById('tkbSelectEntity').addEventListener('change', renderTkbSheets);

      // Teachers tab daily select
      document.getElementById('selectTeacherDaily').addEventListener('change', e => {
        selectedTeacherDailyId = e.target.value;
        renderTeachersTab();
      });

      // Curriculum tab controls
      document.getElementById('filterCurMajor').addEventListener('change', () => { renderCurriculumTab(); if (window.lucide) lucide.createIcons(); });
      document.getElementById('filterCurLevel').addEventListener('change', () => { renderCurriculumTab(); if (window.lucide) lucide.createIcons(); });
      document.getElementById('btnAddCurriculum').addEventListener('click', () => openCurriculumModal());

      // Matrix search
      document.getElementById('searchMatrix').addEventListener('input', renderMatrixTab);

      // Catalog CRUD buttons
      document.getElementById('btnAddClass').addEventListener('click', () => openClassModal());
      document.getElementById('btnAddTeacher').addEventListener('click', () => openTeacherModal());
      document.getElementById('btnBulkAddTeacher').addEventListener('click', openBulkTeacherModal);
      document.getElementById('btnAddModule').addEventListener('click', () => openModuleModal());

      // Đóng popup lịch khi click ra ngoài
      document.addEventListener('mousedown', e => {
        const pop = document.getElementById('vnDatePickerPopover');
        if (!pop || pop.classList.contains('hidden')) return;
        if (!pop.contains(e.target) && !e.target.closest('.seg-date, .seg-enddate, #holDateVN, #setStartDate, #setEndDate, #planStartDate, #planEndDate, button[onclick*="openVnDatePicker"], button[onclick*="openSegmentDatePicker"]')) {
          closeVnDatePicker();
        }
      });

      // Chuyển đổi nhập ngày lễ Dương lịch / Âm lịch (đều theo Ngày/Tháng, bỏ qua năm)
      const holCalTypeEl = document.getElementById('holCalType');
      if (holCalTypeEl) {
        holCalTypeEl.addEventListener('change', e => {
          const isLunar = e.target.value === 'lunar';
          const badge = document.getElementById('holCalBadge');
          if (badge) {
            badge.textContent = isLunar ? 'ÂL' : 'DL';
            badge.className = isLunar ? 'font-bold text-amber-700 text-[11px]' : 'font-bold text-blue-700 text-[11px]';
          }
        });
      }

      const btnAutoHol = document.getElementById('btnAutoLunarHolidays');
      if (btnAutoHol) {
        btnAutoHol.addEventListener('click', () => {
          generateLunarAndSolarHolidaysForTerm();
        });
      }

      // Thêm ngày lễ chung xuyên suốt các năm (theo Ngày/Tháng DL hoặc ÂL)
      const formAddHol = document.getElementById('formAddHoliday');
      if (formAddHol) {
        formAddHol.addEventListener('submit', e => {
          e.preventDefault();
          const calType = document.getElementById('holCalType').value === 'lunar' ? 'lunar' : 'solar';
          const noteType = document.getElementById('holNoteType')?.value || 'holiday';
          const name = document.getElementById('holName').value.trim();
          const dVal = Number(document.getElementById('holDay').value);
          const mVal = Number(document.getElementById('holMonth').value);
          if (!name || !dVal || !mVal || dVal < 1 || dVal > 31 || mVal < 1 || mVal > 12) {
            showToast('Vui lòng nhập Ngày (1–31), Tháng (1–12) và Tên ngày hợp lệ!', 'error');
            return;
          }
          if (calType === 'lunar' && dVal > 30) {
            showToast('Ngày Âm lịch chỉ từ 1 đến 30!', 'error');
            return;
          }

          let lunarLabel = '';
          if (calType === 'lunar') {
            if (mVal === 12 && dVal >= 28) lunarLabel = `${String(dVal).padStart(2, '0')}AL`;
            else if (mVal === 1 && dVal <= 9) lunarLabel = `${String(dVal).padStart(2, '0')}AL`;
            else lunarLabel = `${String(dVal).padStart(2, '0')}/${String(mVal).padStart(2, '0')}AL`;
          }
          const newRule = { calType, day: dVal, month: mVal, name, lunarLabel, noteType };
          const rKey = getHolidayRuleKey(newRule);
          const existIdx = (state.holidays || []).findIndex(h => getHolidayRuleKey(h) === rKey);
          if (existIdx >= 0) {
            state.holidays[existIdx] = newRule;
          } else {
            state.holidays.push(newRule);
          }
          state.holidays.sort((a, b) => getHolidayRuleSortKey(a) - getHolidayRuleSortKey(b));
          state.holidaysGlobalMigrated = true;
          document.getElementById('holName').value = '';
          saveState();
          renderAll();
          showToast(existIdx >= 0 ? 'Đã cập nhật ngày lễ chung cho tất cả các năm!' : `Đã thêm ${formatHolidayRuleCode(newRule)} (${noteType === 'makeup' ? 'Học bù' : 'Ngày Lễ'}) áp dụng mọi năm!`, 'success');
        });
      }

      // Cho phép nhấn Enter ở ô Ngày đầu kỳ / Ngày cuối kỳ trong tab Kế hoạch Khoa
      ['planStartDate', 'planEndDate'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('keydown', e => {
          if (e.key === 'Enter') { e.preventDefault(); applyPlanDateRange(); }
        });
      });

      // Settings save (đồng bộ cả ngày đầu kỳ, ngày cuối kỳ và số tuần)
      document.getElementById('formSettings').addEventListener('submit', e => {
        e.preventDefault();
        const startISO = parseVNToISO(document.getElementById('setStartDate').value);
        if (!startISO) {
          showToast('Ngày bắt đầu học kỳ phải đúng định dạng dd/mm/yyyy!', 'error');
          return;
        }
        const endInputVal = document.getElementById('setEndDate')?.value || '';
        const endISO = endInputVal ? parseVNToISO(endInputVal) : '';
        if (endInputVal && (!endISO || endISO < startISO)) {
          showToast('Ngày cuối kỳ không hợp lệ (phải là dd/mm/yyyy và >= ngày đầu kỳ)!', 'error');
          return;
        }
        const newName = document.getElementById('setTerm').value.trim();
        if (newName !== state.settings.termName && !confirm('Đổi tên ở đây sẽ đổi tên kỳ đang mở, không tạo kỳ mới. Để tạo kỳ mới, bấm Hủy rồi dùng nút thêm học kỳ. Vẫn đổi tên?')) return;
        state.settings.schoolName = document.getElementById('setSchool').value.trim();
        state.settings.deptName = document.getElementById('setDept').value.trim();
        state.settings.termName = document.getElementById('setTerm').value.trim();
        state.settings.semesterStart = startISO;
        if (endISO) {
          state.settings.semesterEnd = endISO;
          state.settings.weeksCount = computeWeeksFromDateRange(startISO, endISO);
        } else {
          state.settings.weeksCount = Number(document.getElementById('setWeeks').value) || 16;
          state.settings.semesterEnd = computeSemesterEndISO(startISO, state.settings.weeksCount);
        }
        state.settings.signDateText = document.getElementById('setSignDate').value.trim();
        const col1Val = document.getElementById('setSignCol1Title')?.value.trim();
        const col2Val = document.getElementById('setSignCol2Title')?.value.trim();
        const col3Val = document.getElementById('setSignCol3Title')?.value.trim();
        state.settings.signCol1Title = col1Val || 'KT. HIỆU TRƯỞNG\nPHÓ HIỆU TRƯỞNG';
        state.settings.signCol2Title = col2Val || 'PHÒNG CT - HSSV';
        state.settings.signCol3Title = col3Val || state.settings.deptName || 'KHOA ĐIỆN - ĐIỆN TỬ';
        state.settings.vicePrincipal = document.getElementById('setVicePrincipal').value.trim();
        state.settings.trainingDept = document.getElementById('setTrainingDept').value.trim();
        state.settings.deanName = document.getElementById('setDean').value.trim();
        state.settings.conflictVisibility = {
          overload: document.getElementById('setShowErrOverload')?.checked !== false,
          teacher_clash: document.getElementById('setShowErrTeacherClash')?.checked !== false,
          class_clash: document.getElementById('setShowErrClassClash')?.checked !== false,
          room_clash: document.getElementById('setShowErrRoomClash')?.checked !== false,
          competency: document.getElementById('setShowErrCompetency')?.checked !== false
        };
        saveState();
        renderAll();
        showToast('Đã lưu cấu hình trường, chữ ký và tùy chọn hiển thị lỗi!', 'success');
      });

      document.getElementById('btnResetDemo').addEventListener('click', () => {
        state = getDefaultState();
        saveState();
        renderAll();
        showToast('Đã đặt lại về khung dữ liệu rỗng (Schema). Hãy nạp file Database (.json)!', 'info');
      });

      // Phím tắt toàn cục Ctrl+Z (Hoàn tác) & Ctrl+Y / Ctrl+Shift+Z (Làm lại)
      document.addEventListener('keydown', e => {
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;
        if ((e.ctrlKey || e.metaKey) && !e.altKey) {
          const k = e.key.toLowerCase();
          if (k === 'z' && !e.shiftKey) {
            e.preventDefault();
            performUndo();
          } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
            e.preventDefault();
            performRedo();
          }
        }
      });

      // Tự động lưu một bản Version History offline sau mỗi phiên làm việc (khi ẩn tab / đóng trang)
      const saveSessionVersionIfDirty = () => {
        if (sessionDirty) {
          sessionDirty = false;
          saveOfflineVersion('session_end', 'Cuối phiên làm việc', state.settings.termName || '');
        }
      };
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') saveSessionVersionIfDirty();
      });
      window.addEventListener('pagehide', saveSessionVersionIfDirty);
      window.addEventListener('beforeunload', saveSessionVersionIfDirty);

      // Khởi tạo baseline Undo/Redo & trạng thái GitHub
      resetUndoBaseline();
      updateGitHubStatusUI();

      // Initial render
      switchTab('plan');

      // Khởi động đồng bộ tự động:
      // 1) Ưu tiên lấy Key từ localStorage / khgd_config.js / nhúng trong index.html -> tự đồng bộ GitHub ngay (chạy tốt cả https:// lẫn file://)
      // 2) Dự phòng nạp ./database_khoa_dien_dien_tu.json cùng thư mục khi chạy trên web mà chưa có dữ liệu hoặc chưa đồng bộ được GitHub
      (async () => {
        let loadedFromGithub = false;
        const ghCfg = getGitHubConfig();
        if (isGitHubConfigured(ghCfg) && ghCfg.autoLoad !== false && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
          loadedFromGithub = await loadFromGitHub(false);
        }
        const stillNeedsLocalBoot = (!loadedFromGithub && (!state.classes || state.classes.length === 0)) || !isGitHubConfigured(getGitHubConfig());
        if (stillNeedsLocalBoot && typeof fetch === 'function' && typeof location !== 'undefined' && location.protocol !== 'file:') {
          try {
            const localRes = await fetch('./database_khoa_dien_dien_tu.json?_t=' + Date.now());
            if (localRes && localRes.ok) {
              const localDb = await localRes.json();
              if (localDb && localDb.settings && Array.isArray(localDb.classes)) {
                state = normalizeDatabase(localDb);
                saveState(true);
                resetUndoBaseline();
                updateGitHubStatusUI();
                renderAll();
                showToast('Đã tự động nạp dữ liệu từ database_khoa_dien_dien_tu.json!', 'success');
                const refreshedCfg = getGitHubConfig();
                if (!loadedFromGithub && isGitHubConfigured(refreshedCfg) && refreshedCfg.autoLoad !== false && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
                  await loadFromGitHub(false);
                }
              }
            }
          } catch (e) {
            // Bỏ qua nếu không có file .json cục bộ hoặc chạy offline
          }
        }
      })();
    });

    /* ---------- BẢO VỆ MÃ NGUỒN & CHẶN MỞ DEVTOOLS (GIỮ NGUYÊN CHUỘT PHẢI GHI CHÚ TUẦN) ---------- */
    (function initClientProtection() {
      if (typeof document === 'undefined' || typeof window === 'undefined') return;
      document.addEventListener('keydown', function(e) {
        const k = (e.key || '').toUpperCase();
        const ctrlOrMeta = e.ctrlKey || e.metaKey;
        if (
          k === 'F12' ||
          (ctrlOrMeta && e.shiftKey && (k === 'I' || k === 'J' || k === 'C' || k === 'K')) ||
          (ctrlOrMeta && !e.shiftKey && (k === 'U' || k === 'S'))
        ) {
          e.preventDefault();
          e.stopPropagation();
          return false;
        }
      }, true);
      document.addEventListener('contextmenu', function(e) {
        const t = e.target;
        if (t && t.closest) {
          // Giữ nguyên menu chuột phải cho ô Ghi chú tuần và ô nhập liệu văn bản
          if (t.closest('[data-week-note-cell="1"]')) return;
          if (t.closest('input, textarea, [contenteditable="true"]')) return;
        }
        e.preventDefault();
        return false;
      }, false);
    })();
  