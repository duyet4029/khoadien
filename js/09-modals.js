/* Các hộp thoại: phân công, lớp, giáo viên, môn */
    /* =========================================================================
       MODALS (ASSIGNMENT, CLASS, TEACHER, MODULE, CONFLICTS, AUTO-SCHEDULE)
       ========================================================================= */
    function openModal(title, bodyHtml) {
      document.getElementById('modalTitle').textContent = title;
      document.getElementById('modalBody').innerHTML = bodyHtml;
      const bd = document.getElementById('modalBackdrop');
      bd.classList.remove('hidden');
      bd.classList.add('flex');
      if (window.lucide) lucide.createIcons();
    }

    function closeModal() {
      const bd = document.getElementById('modalBackdrop');
      bd.classList.add('hidden');
      bd.classList.remove('flex');
    }

    // Assignment Modal (with multi-segment support e.g. Sáng -> Chiều transition!)
    let tempSegments = [];

    function getCurriculumOptionsForClass(classId, includeItemId = '') {
      const cls = state.classes.find(c => c.id === classId);
      const cur = cls && cls.curriculumId ? (state.curriculums || []).find(x => x.id === cls.curriculumId) : null;
      if (!cur || !cur.items || !cur.items.length) {
        return { cur: null, items: [], hiddenStudiedCount: 0, hiddenNotYetCount: 0 };
      }
      let hiddenStudiedCount = 0;
      let hiddenNotYetCount = 0;
      const items = [];
      cur.items.forEach(it => {
        const prog = getCurItemProgress(cur.id, it.id, classId);
        if (it.id !== includeItemId) {
          if (prog.status === 'studied') { hiddenStudiedCount++; return; }
          if (prog.status === 'not_yet') { hiddenNotYetCount++; return; }
        }
        items.push({ ...it, _progressSemester: prog.semester });
      });
      return { cur, items, hiddenStudiedCount, hiddenNotYetCount };
    }

    function populateAsgModulesByClass(classId, selectedCurItemId = '', selectedModId = '') {
      const sel = document.getElementById('asgModule');
      const hint = document.getElementById('asgCurSourceHint');
      if (!sel) return;
      const { cur, items, hiddenStudiedCount, hiddenNotYetCount } = getCurriculumOptionsForClass(classId, selectedCurItemId);
      const externalMods = (state.modules || []).filter(m => m.isExternal);

      if (cur && items.length > 0) {
        let optHtml = `<optgroup label="Môn học trong kỳ — ${cur.name}">`;
        optHtml += items.map(it => {
          const val = `cur::${it.id}`;
          const isSel = (selectedCurItemId && it.id === selectedCurItemId) || (!selectedCurItemId && selectedModId && normalizeCompetencyName(it.name) === normalizeCompetencyName((state.modules.find(m => m.id === selectedModId) || {}).name));
          return `<option value="${val}" data-code="${it.code}" data-name="${it.name}" data-hours="${it.hours}" data-sem="${it._progressSemester || 1}" ${isSel ? 'selected' : ''}>[Kì ${it._progressSemester || 1}] ${it.code} - ${it.name} (${it.hours}h)</option>`;
        }).join('');
        optHtml += `</optgroup>`;
        if (externalMods.length) {
          optHtml += `<optgroup label="Môn học ngoài CTĐT">` + externalMods.map(m =>
            `<option value="mod::${m.id}" data-code="${m.code || ''}" data-name="${m.name}" data-hours="${m.totalHours || 50}" data-sem="1" ${!selectedCurItemId && m.id === selectedModId ? 'selected' : ''}>${m.code ? m.code + ' - ' : ''}${m.name} (${m.totalHours || 50}h)</option>`
          ).join('') + `</optgroup>`;
        }
        sel.innerHTML = optHtml;
        if (hint) {
          const hiddenParts = [];
          if (hiddenStudiedCount) hiddenParts.push(`${hiddenStudiedCount} đã học`);
          if (hiddenNotYetCount) hiddenParts.push(`${hiddenNotYetCount} chưa học`);
          hint.innerHTML = `<span class="text-indigo-700 font-medium">Lấy từ ${cur.name} (chỉ hiện môn học trong kỳ)</span>${hiddenParts.length ? ` • <span class="text-emerald-700">Đã ẩn: ${hiddenParts.join(', ')}</span>` : ''}`;
        }
      } else {
        sel.innerHTML = (state.modules || []).map(m =>
          `<option value="mod::${m.id}" data-code="${m.code || ''}" data-name="${m.name}" data-hours="${m.totalHours || 50}" data-sem="1" ${m.id === selectedModId ? 'selected' : ''}>${m.code ? m.code + ' - ' : ''}${m.name} (${m.totalHours || 50}h)</option>`
        ).join('');
        if (hint) {
          hint.innerHTML = cur
            ? `<span class="text-amber-700">Không còn môn nào để trống (học kỳ này) trong ${cur.name} — đang hiện danh mục chung.</span>`
            : `<span class="text-slate-500">Lớp chưa gắn CTĐT — đang hiện danh mục môn học chung.</span>`;
        }
      }
    }

    function openAssignmentModal(asgId = null, presetClassId = '') {
      if (!state.classes.length) {
        showToast('Chưa có danh sách lớp! Hãy mở file Database (.json) hoặc thêm lớp mới trước.', 'error');
        return;
      }
      const existing = asgId ? state.assignments.find(a => a.id === asgId) : null;
      const activeClsList = getActiveClasses();
      const clsId = existing ? existing.classId : (presetClassId || (activeClsList[0]?.id || state.classes[0]?.id || ''));
      const cls = state.classes.find(c => c.id === clsId);
      const sessionHrs = getHoursPerSession(cls);

      tempSegments = existing && existing.segments?.length
        ? JSON.parse(JSON.stringify(existing.segments)).map(sg => ({
            startDate: sg.startDate || state.settings.semesterStart,
            endDate: sg.endDate || '',
            useEndDate: Boolean(sg.useEndDate),
            hours: Number(sg.hours) || 50,
            firstSessionHours: Number(sg.firstSessionHours) || 0,
            mainShift: sg.mainShift || (getSegmentShifts(sg)[0] || 'S'),
            dayShifts: getSegmentDayShifts(sg),
            holidayMakeups: normalizeHolidayMakeups(sg.holidayMakeups, sessionHrs)
          }))
        : [{
            startDate: state.settings.semesterStart,
            endDate: '',
            useEndDate: false,
            hours: 50,
            firstSessionHours: 0,
            mainShift: 'S',
            dayShifts: { 1: ['S'], 2: ['S'], 3: ['S'], 4: ['S'], 5: ['S'], 6: [], 0: [] }, // T7 & CN mặc định trống!
            holidayMakeups: []
          }];

      const html = `
        <form id="formAssignment" class="space-y-3 text-xs sm:text-sm">
          <input type="hidden" id="asgId" value="${existing ? existing.id : ''}" />
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Lớp học</label>
              <select id="asgClass" required onchange="onAsgClassChange()" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white">
                ${state.classes.filter(c => Boolean(c.curriculumId) || c.id === clsId).map(c => `<option value="${c.id}" ${c.id === clsId ? 'selected' : ''}>${c.code} (${c.level} - ${getHoursPerSession(c)}h/buổi)${!c.curriculumId ? ' [chưa gắn CTĐT]' : ''}</option>`).join('')}
              </select>
            </div>
            <div class="grid grid-cols-3 gap-2">
              <div class="col-span-1">
                <label class="block text-xs font-semibold text-slate-700 mb-1">Mã MH/MĐ</label>
                <input type="text" id="asgModCode" value="${existing ? (existing.moduleCodeOverride || '') : ''}" placeholder="MĐ 14" class="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
              </div>
              <div class="col-span-2">
                <label class="block text-xs font-semibold text-slate-700 mb-1">Môn học / Mô đun (từ CTĐT)</label>
                <select id="asgModule" required onchange="onAsgModuleChange()" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"></select>
              </div>
            </div>
          </div>
          <div id="asgCurSourceHint" class="text-[11px] -mt-1.5"></div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Giáo viên chính (Ca 1)</label>
              <select id="asgT1" required onchange="const rm=getTeacherDefaultRoom(this.value); if(rm) document.getElementById('asgR1').value=rm;" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"></select>
              <input type="text" id="asgR1" list="standardRoomsDatalist" value="${existing ? (existing.room1 || getTeacherDefaultRoom(existing.teacher1Id)) : ''}" placeholder="Chọn hoặc nhập phòng Ca 1 (401-T3..509-T3)" class="mt-1.5 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Giáo viên Ca 2 (nếu chia ca TH)</label>
              <select id="asgT2" onchange="const rm=getTeacherDefaultRoom(this.value); if(rm) document.getElementById('asgR2').value=rm;" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"></select>
              <input type="text" id="asgR2" list="standardRoomsDatalist" value="${existing ? (existing.room2 || getTeacherDefaultRoom(existing.teacher2Id)) : ''}" placeholder="Chọn hoặc nhập phòng Ca 2 (401-T3..509-T3)" class="mt-1.5 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs" />
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Kỳ học</label>
              <select id="asgSemester" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white">
                ${[1,2,3,4,5,6].map(k => `<option value="${k}" ${(existing?.semester || 1) === k ? 'selected' : ''}>Kì ${k}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Tổng giờ MĐ</label>
              <input type="number" id="asgTotalH" min="1" value="${existing ? existing.totalHours : 50}" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Đã dạy trước đó</label>
              <input type="number" id="asgTaughtH" min="0" value="${existing ? existing.hoursAlreadyTaught : 0}" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Ghi chú (in TKB)</label>
              <input type="text" id="asgNote" value="${existing ? (existing.note || '') : ''}" placeholder="Ghi chú..." class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300" />
            </div>
          </div>

          <div class="space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <label class="text-xs font-bold text-slate-800">Lịch trải đợt học (Tự trừ ngày Lễ • Cho phép tick Sáng/Chiều &amp; T7/CN)</label>
              <button type="button" onclick="addTempSegment()" class="text-xs text-blue-600 hover:text-blue-800 font-semibold">+ Thêm đợt chuyển ca</button>
            </div>
            <div id="segmentsEditor" class="space-y-2"></div>
          </div>

          <div class="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium">Hủy</button>
            <button type="submit" class="px-5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold">Lưu phân công</button>
          </div>
        </form>`;

      openModal(existing ? 'Chỉnh sửa Phân công Giảng dạy' : 'Thêm Phân công Giảng dạy mới', html);
      populateAsgModulesByClass(clsId, existing?.curriculumItemId || '', existing?.moduleId || '');
      if (!existing) {
        onAsgModuleChange();
        if (tempSegments[0] && tempSegments[0].startDate) {
          const ds0 = getSegmentDayShifts(tempSegments[0]);
          tempSegments[0].holidayMakeups = computeAutoHolidayMakeups(tempSegments[0].startDate, tempSegments[0].hours, ds0, sessionHrs, tempSegments[0].mainShift || 'S', 0);
        }
      } else {
        const compModId = resolveCompetencyModuleId(existing.moduleNameOverride || existing.moduleId);
        populateAsgTeacherSelects(compModId, existing.teacher1Id || '', existing.teacher2Id || '');
      }
      renderTempSegments();

      document.getElementById('formAssignment').addEventListener('submit', e => {
        e.preventDefault();
        syncTempSegmentsFromDOM();
        const id = document.getElementById('asgId').value;
        const selectedOpt = document.getElementById('asgModule').selectedOptions[0];
        const rawVal = document.getElementById('asgModule').value || '';
        const isCur = rawVal.startsWith('cur::');
        const curItemId = isCur ? rawVal.slice(5) : '';
        const modName = selectedOpt ? (selectedOpt.dataset.name || selectedOpt.textContent) : '';
        const compModId = isCur ? resolveCompetencyModuleId(modName) : rawVal.slice(5);

        const sumSegHours = tempSegments.reduce((s, x) => s + (Number(x.hours) || 0), 0);
        const totalHours = Number(document.getElementById('asgTotalH').value) || sumSegHours;
        const picked = state.classes.find(c => c.id === document.getElementById('asgClass').value);
        const notice = picked?.level === 'TC' && tempSegments[0] ? tcChainNotice(tempSegments[0]) : null;
        if (notice?.over && !confirm(notice.text + '\n\nVẫn lưu?')) return;
        const already = Number(document.getElementById('asgTaughtH').value) || 0;
        const obj = {
          id: id || 'a' + Date.now(),
          classId: document.getElementById('asgClass').value,
          moduleId: compModId || rawVal,
          curriculumItemId: curItemId,
          moduleCodeOverride: document.getElementById('asgModCode').value.trim(),
          moduleNameOverride: modName,
          semester: Number(document.getElementById('asgSemester').value) || 1,
          teacher1Id: document.getElementById('asgT1').value,
          room1: document.getElementById('asgR1').value.trim(),
          teacher2Id: document.getElementById('asgT2').value,
          room2: document.getElementById('asgR2').value.trim(),
          totalHours,
          hoursAlreadyTaught: already,
          hoursInTerm: sumSegHours,
          hoursNextTerm: Math.max(0, totalHours - already - sumSegHours),
          segments: tempSegments.map(sg => {
            const ds = getSegmentDayShifts(sg);
            const activeDays = [1, 2, 3, 4, 5, 6, 0].filter(d => (ds[d] || []).length > 0);
            const allSh = [...new Set(activeDays.flatMap(d => ds[d]))];
            return {
              ...sg,
              dayShifts: ds,
              daysOfWeek: activeDays.length ? activeDays : [1, 2, 3, 4, 5],
              shifts: allSh.length ? allSh : [sg.mainShift || 'S'],
              shift: sg.mainShift || (allSh[0] || 'S')
            };
          }),
          note: document.getElementById('asgNote').value.trim()
        };

        if (id) {
          const idx = state.assignments.findIndex(x => x.id === id);
          if (idx >= 0) {
            const old = state.assignments[idx];
            const same = (old.segments || []).reduce((s, x) => s + (Number(x.hours) || 0), 0) === obj.hoursInTerm
              && old.segments?.[0]?.startDate === obj.segments[0]?.startDate
              && JSON.stringify(old.segments?.map(x => x.holidayMakeups || []) || []) === JSON.stringify(obj.segments?.map(x => x.holidayMakeups || []) || []);
            const merged = { ...old, ...obj };
            if (!same) delete merged.excelWeeklyHours; // chỉ xếp lại khi đổi số giờ hoặc ngày bắt đầu
            state.assignments[idx] = merged;
          }
        } else {
          state.assignments.push(obj);
        }
        saveState();
        closeModal();
        renderAll();
        showToast('Đã lưu phân công và cập nhật tổng giờ tuần lên bảng!', 'success');
      });
    }

    function onAsgClassChange() {
      const clsId = document.getElementById('asgClass').value;
      populateAsgModulesByClass(clsId, '', '');
      onAsgModuleChange();
      renderTempSegments();
    }

    function populateAsgTeacherSelects(modId, curT1, curT2) {
      const resolvedId = resolveCompetencyModuleId(modId);
      const buildOpts = (selectedId, allowEmpty) => {
        const qualified = resolvedId ? state.teachers.filter(t => (t.qualifiedModules || []).includes(resolvedId)) : [];
        const others = resolvedId ? state.teachers.filter(t => !(t.qualifiedModules || []).includes(resolvedId)) : state.teachers;
        let h = allowEmpty ? '<option value="">-- Không chia Ca 2 --</option>' : '';
        if (qualified.length) {
          h += '<optgroup label="★ Đúng chuyên môn">';
          qualified.forEach(t => { h += `<option value="${t.id}" ${t.id === selectedId ? 'selected' : ''}>${t.name}</option>`; });
          h += '</optgroup>';
        }
        if (others.length) {
          h += `<optgroup label="${qualified.length ? 'Giáo viên khác (ngoài chuyên môn)' : 'Danh sách Giáo viên'}">`;
          others.forEach(t => { h += `<option value="${t.id}" ${t.id === selectedId ? 'selected' : ''}>${t.name}</option>`; });
          h += '</optgroup>';
        }
        return h;
      };
      document.getElementById('asgT1').innerHTML = buildOpts(curT1, false);
      document.getElementById('asgT2').innerHTML = buildOpts(curT2, true);
    }

    function onAsgModuleChange() {
      const sel = document.getElementById('asgModule');
      const opt = sel && sel.selectedOptions ? sel.selectedOptions[0] : null;
      if (!opt) return;
      const code = opt.dataset.code || '';
      const name = opt.dataset.name || '';
      const hrs = Number(opt.dataset.hours) || 50;
      const sem = Number(opt.dataset.sem) || 1;
      if (document.getElementById('asgModCode')) document.getElementById('asgModCode').value = code;
      if (document.getElementById('asgTotalH')) document.getElementById('asgTotalH').value = hrs;
      if (document.getElementById('asgSemester')) document.getElementById('asgSemester').value = sem;
      if (tempSegments.length === 1) {
        tempSegments[0].hours = hrs;
        renderTempSegments();
      }
      const compId = resolveCompetencyModuleId(name);
      populateAsgTeacherSelects(compId, document.getElementById('asgT1')?.value || '', document.getElementById('asgT2')?.value || '');
    }

    function syncTempSegmentsFromDOM() {
      document.querySelectorAll('.seg-row').forEach((row, idx) => {
        if (!tempSegments[idx]) return;
        const startISO = parseVNToISO(row.querySelector('.seg-date').value);
        const endISO = parseVNToISO(row.querySelector('.seg-enddate').value);
        if (startISO) tempSegments[idx].startDate = startISO;
        if (endISO) tempSegments[idx].endDate = endISO;
        tempSegments[idx].hours = Number(row.querySelector('.seg-hours').value) || 0;
        const firstHrsEl = row.querySelector('.seg-first-hrs');
        tempSegments[idx].firstSessionHours = firstHrsEl ? (Number(firstHrsEl.value) || 0) : 0;
        const mainRadio = row.querySelector('.seg-main-shift:checked');
        if (mainRadio) tempSegments[idx].mainShift = mainRadio.value;
        const ds = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
        row.querySelectorAll('.seg-ds-cb:checked').forEach(cb => {
          const d = Number(cb.dataset.dow);
          const sh = cb.dataset.shift;
          if (!ds[d].includes(sh)) ds[d].push(sh);
        });
        tempSegments[idx].dayShifts = ds;
        const makeups = [];
        row.querySelectorAll('.seg-makeup-row').forEach(mrow => {
          const hDate = (mrow.querySelector('.seg-mk-holiday')?.value || '').trim();
          const mDate = parseVNToISO(mrow.querySelector('.seg-mk-date')?.value || '');
          const mShift = mrow.querySelector('.seg-mk-shift')?.value === 'S' ? 'S' : 'C';
          const mHrs = Math.max(1, Number(mrow.querySelector('.seg-mk-hours')?.value) || 5);
          if (mDate) makeups.push({ holidayDate: hDate, date: mDate, shift: mShift, hours: mHrs });
        });
        tempSegments[idx].holidayMakeups = makeups;
      });
    }

    function applyMainShiftPreset(idx, mainShift) {
      syncTempSegmentsFromDOM();
      const seg = tempSegments[idx];
      if (!seg) return;
      seg.mainShift = mainShift;
      // Gán nhanh ca chính cho T2..T6 (giữ T7, CN trống)
      seg.dayShifts = {
        1: [mainShift], 2: [mainShift], 3: [mainShift], 4: [mainShift], 5: [mainShift], 6: [], 0: []
      };
      onSegmentFieldChange(idx, 'shift', true);
    }

    function openSegmentDatePicker(idx, field) {
      syncTempSegmentsFromDOM();
      const seg = tempSegments[idx];
      if (!seg) return;
      const clsId = document.getElementById('asgClass')?.value;
      const cls = state.classes.find(c => c.id === clsId);
      const sessionHrs = getHoursPerSession(cls);
      const preview = computeSegmentPreview(seg.startDate, seg.endDate, seg.hours, getSegmentDayShifts(seg), sessionHrs, 'byHours', Number(seg.firstSessionHours) || 0, seg.holidayMakeups || []);
      const row = document.querySelectorAll('.seg-row')[idx];
      const inputEl = row ? row.querySelector(field === 'start' ? '.seg-date' : '.seg-enddate') : null;
      openVnDatePicker(inputEl, {
        studyMap: preview.studyMap,
        onSelect: (iso) => {
          if (field === 'start') {
            seg.startDate = iso;
            onSegmentFieldChange(idx, 'startDate', true);
          } else {
            seg.endDate = iso;
            onSegmentFieldChange(idx, 'endDate', true);
          }
        }
      });
    }

    function autoResetHolidayMakeups(idx) {
      syncTempSegmentsFromDOM();
      const seg = tempSegments[idx];
      if (!seg) return;
      const clsId = document.getElementById('asgClass')?.value;
      const cls = state.classes.find(c => c.id === clsId);
      const sessionHrs = getHoursPerSession(cls);
      const ds = getSegmentDayShifts(seg);
      const firstH = (cls && cls.level === 'TC') ? (Number(seg.firstSessionHours) || 0) : 0;
      seg.manualMakeups = false;
      seg.holidayMakeups = computeAutoHolidayMakeups(seg.startDate, seg.hours, ds, sessionHrs, seg.mainShift || 'S', firstH);
      onSegmentFieldChange(idx, 'makeup', true);
    }

    function onSegmentFieldChange(idx, source, skipSync = false) {
      if (!skipSync) syncTempSegmentsFromDOM();
      const seg = tempSegments[idx];
      if (!seg) return;
      const clsId = document.getElementById('asgClass')?.value;
      const cls = state.classes.find(c => c.id === clsId);
      const sessionHrs = getHoursPerSession(cls);
      const ds = getSegmentDayShifts(seg);

      const firstH = (cls && cls.level === 'TC') ? (Number(seg.firstSessionHours) || 0) : 0;
      if (source === 'makeup') {
        seg.manualMakeups = true;
      } else if (!seg.manualMakeups && source !== 'endDate') {
        seg.holidayMakeups = computeAutoHolidayMakeups(seg.startDate, seg.hours, ds, sessionHrs, seg.mainShift || 'S', firstH);
      }
      const makeups = seg.holidayMakeups || [];
      if (source === 'endDate' && seg.endDate && seg.startDate && seg.endDate >= seg.startDate) {
        const res = computeSegmentPreview(seg.startDate, seg.endDate, seg.hours, ds, sessionHrs, 'byEndDate', firstH, makeups);
        seg.hours = res.computedHours;
        seg.useEndDate = false;
      } else {
        const res = computeSegmentPreview(seg.startDate, seg.endDate, seg.hours, ds, sessionHrs, 'byHours', firstH, makeups);
        seg.endDate = res.computedEndDate;
        seg.useEndDate = false;
      }
      renderTempSegments();
    }

    function addHolidayMakeup(idx) {
      syncTempSegmentsFromDOM();
      const seg = tempSegments[idx];
      if (!seg) return;
      const clsId = document.getElementById('asgClass')?.value;
      const cls = state.classes.find(c => c.id === clsId);
      const sessionHrs = getHoursPerSession(cls);
      const oppShift = (seg.mainShift || 'S') === 'S' ? 'C' : 'S';
      const preview = computeSegmentPreview(seg.startDate, seg.endDate, seg.hours, getSegmentDayShifts(seg), sessionHrs, 'byHours', Number(seg.firstSessionHours) || 0, seg.holidayMakeups || []);
      const defaultDate = seg.endDate || preview.computedEndDate || seg.startDate || state.settings.semesterStart;
      if (!Array.isArray(seg.holidayMakeups)) seg.holidayMakeups = [];
      const usedHol = new Set(seg.holidayMakeups.map(m => m.holidayDate).filter(Boolean));
      const autoHol = (preview.hitHolidays || []).find(h => !usedHol.has(h.date));
      seg.manualMakeups = true;
      seg.holidayMakeups.push({
        holidayDate: autoHol ? autoHol.date : '',
        date: defaultDate,
        shift: oppShift,
        hours: sessionHrs
      });

      // Nếu tổng giờ các đợt đang thiếu so với Tổng giờ MĐ - Đã dạy (vd 95/100 do dính lễ), tự cộng thêm giờ bù
      const totalModH = Number(document.getElementById('asgTotalH')?.value) || 0;
      const taughtH = Number(document.getElementById('asgTaughtH')?.value) || 0;
      const curSum = tempSegments.reduce((s, x) => s + (Number(x.hours) || 0), 0);
      const deficit = Math.max(0, (totalModH - taughtH) - curSum);
      if (deficit > 0) {
        seg.hours = (Number(seg.hours) || 0) + Math.min(sessionHrs, deficit);
      }
      onSegmentFieldChange(idx, 'makeup', true);
    }

    function removeHolidayMakeup(idx, mIdx) {
      syncTempSegmentsFromDOM();
      const seg = tempSegments[idx];
      if (!seg || !Array.isArray(seg.holidayMakeups)) return;
      seg.holidayMakeups.splice(mIdx, 1);
      onSegmentFieldChange(idx, 'makeup', true);
    }

    function openMakeupDatePicker(idx, mIdx) {
      syncTempSegmentsFromDOM();
      const seg = tempSegments[idx];
      if (!seg || !seg.holidayMakeups || !seg.holidayMakeups[mIdx]) return;
      const clsId = document.getElementById('asgClass')?.value;
      const cls = state.classes.find(c => c.id === clsId);
      const sessionHrs = getHoursPerSession(cls);
      const preview = computeSegmentPreview(seg.startDate, seg.endDate, seg.hours, getSegmentDayShifts(seg), sessionHrs, 'byHours', Number(seg.firstSessionHours) || 0, seg.holidayMakeups || []);
      const segRow = document.querySelectorAll('.seg-row')[idx];
      const mkRows = segRow ? segRow.querySelectorAll('.seg-makeup-row') : [];
      const inputEl = mkRows[mIdx] ? mkRows[mIdx].querySelector('.seg-mk-date') : null;
      openVnDatePicker(inputEl, {
        studyMap: preview.studyMap,
        onSelect: (iso) => {
          seg.holidayMakeups[mIdx].date = iso;
          onSegmentFieldChange(idx, 'makeup', true);
        }
      });
    }

    function applyTcChainPreset(dateIso, shift, freeHours) {
      syncTempSegmentsFromDOM();
      if (!tempSegments.length) return;
      const seg = tempSegments[0];
      seg.startDate = dateIso;
      seg.mainShift = shift;
      seg.firstSessionHours = Number(freeHours) || 0;
      const ds = { 1: [shift], 2: [shift], 3: [shift], 4: [shift], 5: [shift], 6: [], 0: [] };
      const dow = parseISO(dateIso).getDay();
      if (!ds[dow].includes(shift)) ds[dow].push(shift);
      seg.dayShifts = ds;
      onSegmentFieldChange(0, 'firstSessionHours', true);
    }

    function renderTempSegments() {
      const el = document.getElementById('segmentsEditor');
      if (!el) return;
      const clsId = document.getElementById('asgClass')?.value;
      const cls = state.classes.find(c => c.id === clsId);
      const sessionHrs = getHoursPerSession(cls);
      const isTc = cls && cls.level === 'TC';
      const currentAsgId = document.getElementById('asgId')?.value || '';

      let tcHintHtml = '';
      if (isTc && computedCache?.expandedList) {
        const partialEnds = computedCache.expandedList
          .filter(e => e.asg.classId === clsId && e.asg.id !== currentAsgId && e.sessions.length > 0)
          .map(e => {
            const last = e.sessions[e.sessions.length - 1];
            return { exp: e, last };
          })
          .filter(x => x.last.hours > 0 && x.last.hours < 4)
          .sort((a, b) => a.last.date.localeCompare(b.last.date));

        if (partialEnds.length) {
          tcHintHtml = `<div id="tcChainHintBox" class="p-2.5 rounded-xl bg-cyan-50 border border-cyan-200 text-[11px] text-cyan-900 space-y-1.5">
            <div class="font-bold flex items-center gap-1.5 text-cyan-800">
              <i data-lucide="link-2" class="w-3.5 h-3.5"></i> Gợi ý gối môn Trung cấp (4h/buổi) vào các buổi lẻ:
            </div>
            <div class="flex flex-wrap gap-1.5">
              ${partialEnds.map(({ exp, last }) => {
                const freeH = 4 - last.hours;
                const mCode = exp.asg.moduleCodeOverride || exp.mod?.code || 'Môn';
                return `<button type="button" onclick="applyTcChainPreset('${last.date}', '${last.shift}', ${freeH})" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-cyan-100 border border-cyan-300 text-cyan-900 font-medium transition shadow-2xs">
                  <span><strong>${mCode}</strong> kết thúc ${formatVN(last.date)} (Ca ${last.shift}: lẻ ${last.hours}h)</span>
                  <span class="px-1.5 py-0.5 rounded bg-cyan-600 text-white font-bold text-[10px]">Gối ${freeH}h</span>
                </button>`;
              }).join('')}
            </div>
          </div>`;
        }
      }

      const dayCols = [
        { val: 1, label: 'T2' },
        { val: 2, label: 'T3' },
        { val: 3, label: 'T4' },
        { val: 4, label: 'T5' },
        { val: 5, label: 'T6' },
        { val: 6, label: 'T7', wknd: true },
        { val: 0, label: 'CN', wknd: true }
      ];

      el.innerHTML = tcHintHtml + tempSegments.map((seg, idx) => {
        const ds = getSegmentDayShifts(seg);
        const mainShift = seg.mainShift || 'S';
        const firstH = isTc ? (Number(seg.firstSessionHours) || 0) : 0;
        const makeups = normalizeHolidayMakeups(seg.holidayMakeups, sessionHrs);
        const preview = computeSegmentPreview(seg.startDate, seg.endDate, seg.hours, ds, sessionHrs, 'byHours', firstH, makeups);
        const dispEnd = seg.endDate || preview.computedEndDate;
        const sampleCombo = `S${sessionHrs}+C${sessionHrs}`;
        return `
        <div class="seg-row p-3 rounded-xl border border-slate-200 bg-white space-y-2.5 shadow-xs">
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
            <div>
              <label class="block text-[11px] font-medium text-slate-600">Từ ngày (dd/mm/yyyy)</label>
              <div class="relative flex items-center">
                <input type="text" value="${formatVN(seg.startDate)}" placeholder="dd/mm/yyyy" onchange="onSegmentFieldChange(${idx}, 'startDate')" onclick="openSegmentDatePicker(${idx}, 'start')" class="seg-date w-full px-2 py-1 pr-7 rounded border border-slate-300 text-xs font-medium cursor-pointer" required />
                <button type="button" onclick="openSegmentDatePicker(${idx}, 'start')" class="absolute right-1.5 text-slate-400 hover:text-blue-600" title="Mở lịch Thứ 2 → CN (đánh dấu ngày học)"><i data-lucide="calendar" class="w-3.5 h-3.5"></i></button>
              </div>
            </div>
            <div>
              <label class="block text-[11px] font-medium text-blue-700">Trải đến ngày (dd/mm/yyyy)</label>
              <div class="relative flex items-center">
                <input type="text" value="${formatVN(dispEnd)}" placeholder="dd/mm/yyyy" onchange="onSegmentFieldChange(${idx}, 'endDate')" onclick="openSegmentDatePicker(${idx}, 'end')" class="seg-enddate w-full px-2 py-1 pr-7 rounded border border-blue-300 bg-blue-50/40 text-xs font-semibold text-blue-900 cursor-pointer" />
                <button type="button" onclick="openSegmentDatePicker(${idx}, 'end')" class="absolute right-1.5 text-blue-500 hover:text-blue-700" title="Mở lịch Thứ 2 → CN (đánh dấu ngày học)"><i data-lucide="calendar" class="w-3.5 h-3.5"></i></button>
              </div>
            </div>
            <div>
              <label class="block text-[11px] font-medium text-slate-600">Số giờ đợt này</label>
              <input type="number" min="1" value="${seg.hours}" onchange="onSegmentFieldChange(${idx}, 'hours')" class="seg-hours w-full px-2 py-1 rounded border border-slate-300 text-xs font-bold" required />
            </div>
            <div class="flex items-center justify-between gap-1">
              <div class="text-[11px] text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 rounded px-2 py-1" title="${preview.sessionCount} buổi học trong đợt">
                ${preview.weeklyHours}h/tuần
              </div>
              ${tempSegments.length > 1 ? `<button type="button" onclick="removeTempSegment(${idx})" class="px-2 py-1 rounded bg-red-50 text-red-600 hover:bg-red-100 text-xs">Xóa</button>` : ''}
            </div>
          </div>

          <!-- Đánh dấu Ca học chính của lớp (Sáng hoặc Chiều) -->
          <div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-xs">
            <div class="flex items-center gap-2">
              <span class="font-semibold text-slate-600">Ca chính của lớp:</span>
              <label class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border cursor-pointer ${mainShift === 'S' ? 'bg-blue-600 text-white border-blue-600 font-semibold' : 'bg-white text-slate-700 border-slate-300'}">
                <input type="radio" name="mainShift_${idx}" value="S" ${mainShift === 'S' ? 'checked' : ''} onchange="applyMainShiftPreset(${idx}, 'S')" class="seg-main-shift hidden" />
                <span>Sáng (S)</span>
              </label>
              <label class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border cursor-pointer ${mainShift === 'C' ? 'bg-amber-500 text-white border-amber-500 font-semibold' : 'bg-white text-slate-700 border-slate-300'}">
                <input type="radio" name="mainShift_${idx}" value="C" ${mainShift === 'C' ? 'checked' : ''} onchange="applyMainShiftPreset(${idx}, 'C')" class="seg-main-shift hidden" />
                <span>Chiều (C)</span>
              </label>
            </div>
            ${isTc ? `
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-semibold text-cyan-800">Gối buổi đầu (TC):</span>
              <select onchange="onSegmentFieldChange(${idx}, 'firstSessionHours')" class="seg-first-hrs px-2 py-0.5 rounded border border-cyan-300 bg-cyan-50 text-cyan-900 text-xs font-semibold">
                <option value="0" ${firstH === 0 ? 'selected' : ''}>Đủ buổi (4h)</option>
                <option value="1" ${firstH === 1 ? 'selected' : ''}>Gối 1h (sau buổi lẻ 3h)</option>
                <option value="2" ${firstH === 2 ? 'selected' : ''}>Gối 2h (sau buổi lẻ 2h)</option>
                <option value="3" ${firstH === 3 ? 'selected' : ''}>Gối 3h (sau buổi lẻ 1h)</option>
              </select>
              ${(n => n.text ? `<span class="basis-full text-[11px] ${n.over ? 'text-red-700 font-semibold' : 'text-amber-700'}">${n.text}</span>` : '')(tcChainNotice(seg))}
            </div>` : '<span class="text-[10px] text-slate-500">Tick thêm Sáng/Chiều bên dưới từng thứ nếu học bù để không trải sang tuần</span>'}
          </div>

          <!-- Bảng tick Sáng / Chiều dưới từng thứ từ T2 đến CN -->
          <div class="overflow-x-auto">
            <table class="w-full text-center border-collapse text-[11px] rounded-lg overflow-hidden border border-slate-200">
              <thead>
                <tr class="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <th class="px-2 py-1 text-left font-semibold w-16">Buổi</th>
                  ${dayCols.map(d => `<th class="px-1.5 py-1 font-bold ${d.wknd ? 'text-rose-600 bg-rose-50/60' : ''}">${d.label}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                <tr class="border-b border-slate-100 bg-blue-50/20">
                  <td class="px-2 py-1 text-left font-semibold text-blue-800">Sáng (S)</td>
                  ${dayCols.map(d => {
                    const chk = (ds[d.val] || []).includes('S');
                    return `<td class="px-1 py-1 ${d.wknd ? 'bg-rose-50/30' : ''}">
                      <input type="checkbox" data-dow="${d.val}" data-shift="S" ${chk ? 'checked' : ''} onchange="onSegmentFieldChange(${idx}, 'dow')" class="seg-ds-cb w-3.5 h-3.5 accent-blue-600 cursor-pointer" />
                    </td>`;
                  }).join('')}
                </tr>
                <tr class="bg-amber-50/20">
                  <td class="px-2 py-1 text-left font-semibold text-amber-800">Chiều (C)</td>
                  ${dayCols.map(d => {
                    const chk = (ds[d.val] || []).includes('C');
                    return `<td class="px-1 py-1 ${d.wknd ? 'bg-rose-50/30' : ''}">
                      <input type="checkbox" data-dow="${d.val}" data-shift="C" ${chk ? 'checked' : ''} onchange="onSegmentFieldChange(${idx}, 'dow')" class="seg-ds-cb w-3.5 h-3.5 accent-amber-600 cursor-pointer" />
                    </td>`;
                  }).join('')}
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Dòng Bù lễ: chọn ngày bù cụ thể -> xuất TKB S5+C5 / S4+C4 -->
          <div class="pt-2 border-t border-slate-100 space-y-1.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span class="font-bold text-amber-800 inline-flex items-center gap-1">
                  <i data-lucide="calendar-plus" class="w-3.5 h-3.5"></i> Bù lễ (xuất TKB dạng ${sampleCombo})
                </span>
                ${preview.hitHolidays.length ? `<span class="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 font-medium">Trùng ${preview.hitHolidays.length} ngày lễ: ${preview.hitHolidays.map(h => formatShortVN(h.date)).join(', ')}</span>` : ''}
              </div>
              <div class="inline-flex items-center gap-1.5">
                <button type="button" onclick="autoResetHolidayMakeups(${idx})" title="Tự xếp bù trước 2 hôm (hoặc sau 1 hôm nếu trước chưa học), tránh chiều T6 / sáng T2" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-[11px] font-semibold transition">
                  Tự bù lễ
                </button>
                <button type="button" onclick="addHolidayMakeup(${idx})" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-semibold transition">
                  + Thêm buổi bù lễ
                </button>
              </div>
            </div>
            ${makeups.length ? `
              <div class="space-y-1.5">
                ${makeups.map((m, mIdx) => {
                  const hitSet = new Set((preview.hitHolidays || []).map(h => h.date));
                  const allHols = resolveHolidaysForYears(getActiveTermYears(), state.holidays).filter(h => !h.isMakeup).sort((a, b) => (hitSet.has(b.date) ? 1 : 0) - (hitSet.has(a.date) ? 1 : 0) || a.date.localeCompare(b.date));
                  const notePrev = m.holidayDate
                    ? `Ngày lễ ${formatVN(m.holidayDate)} chuyển thành học bù ngày ${formatVN(m.date)}`
                    : `Học bù lễ ngày ${formatVN(m.date)}`;
                  return `
                  <div class="seg-makeup-row p-2 rounded-lg bg-amber-50/70 border border-amber-200 text-xs space-y-1.5">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <select onchange="onSegmentFieldChange(${idx}, 'makeup')" class="seg-mk-holiday px-2 py-1 rounded border border-amber-300 bg-white text-[11px] font-medium text-slate-800 max-w-[190px]" title="Chọn ngày lễ được chuyển bù">
                        <option value="">-- Ngày lễ (tùy chọn) --</option>
                        ${allHols.map(h => `<option value="${h.date}" ${m.holidayDate === h.date ? 'selected' : ''}>${hitSet.has(h.date) ? '★ ' : ''}${formatVN(h.date)} (${h.name})</option>`).join('')}
                      </select>
                      <span class="text-[11px] font-semibold text-amber-900">→ Bù ngày:</span>
                      <div class="relative flex items-center">
                        <input type="text" value="${formatVN(m.date)}" placeholder="dd/mm/yyyy" onchange="onSegmentFieldChange(${idx}, 'makeup')" onclick="openMakeupDatePicker(${idx}, ${mIdx})" class="seg-mk-date w-28 px-2 py-1 pr-6 rounded border border-amber-300 bg-white text-xs font-semibold text-slate-800 cursor-pointer" />
                        <button type="button" onclick="openMakeupDatePicker(${idx}, ${mIdx})" class="absolute right-1.5 text-amber-600 hover:text-amber-800" title="Chọn ngày bù lễ"><i data-lucide="calendar" class="w-3 h-3"></i></button>
                      </div>
                      <select onchange="onSegmentFieldChange(${idx}, 'makeup')" class="seg-mk-shift px-2 py-1 rounded border border-amber-300 bg-white text-xs font-semibold text-slate-800">
                        <option value="C" ${m.shift === 'C' ? 'selected' : ''}>Chiều (C)</option>
                        <option value="S" ${m.shift === 'S' ? 'selected' : ''}>Sáng (S)</option>
                      </select>
                      <div class="inline-flex items-center gap-1">
                        <input type="number" min="1" max="10" value="${m.hours}" onchange="onSegmentFieldChange(${idx}, 'makeup')" class="seg-mk-hours w-14 px-2 py-1 rounded border border-amber-300 bg-white text-xs font-bold text-center" />
                        <span class="text-[11px] text-slate-600">giờ</span>
                      </div>
                      <button type="button" onclick="removeHolidayMakeup(${idx}, ${mIdx})" class="ml-auto px-2 py-0.5 rounded bg-white hover:bg-rose-50 border border-rose-200 text-rose-600 text-[11px] font-medium">Xóa</button>
                    </div>
                    <div class="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                      <span class="text-amber-800 italic">Ghi chú TKB: <strong>${notePrev}</strong></span>
                      ${isForbiddenMakeupSlot(m.date, m.shift, mainShift) ? `<span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold">⚠️ ${mainShift === 'S' ? 'Tránh bù chiều T6 khi học sáng' : 'Tránh bù sáng T2 khi học chiều'}</span>` : ''}
                    </div>
                  </div>`;
                }).join('')}
              </div>
            ` : `<div class="text-[10px] text-slate-400">Chưa có buổi bù lễ. Nhấn "+ Thêm buổi bù lễ" để chọn ngày học bù (Sáng+Chiều cùng ngày sẽ xuất TKB là ${sampleCombo}).</div>`}
          </div>
        </div>`;
      }).join('');
      if (window.lucide) lucide.createIcons();
    }

    function addTempSegment() {
      syncTempSegmentsFromDOM();
      const last = tempSegments[tempSegments.length - 1];
      const nextMain = last?.mainShift === 'S' ? 'C' : 'S';
      tempSegments.push({
        startDate: last ? (last.endDate || last.startDate) : state.settings.semesterStart,
        endDate: '',
        useEndDate: false,
        hours: 10,
        mainShift: nextMain,
        dayShifts: { 1: [nextMain], 2: [nextMain], 3: [nextMain], 4: [nextMain], 5: [nextMain], 6: [], 0: [] },
        holidayMakeups: []
      });
      renderTempSegments();
    }

    function removeTempSegment(idx) {
      syncTempSegmentsFromDOM();
      tempSegments.splice(idx, 1);
      renderTempSegments();
    }

    function deleteAssignment(id) {
      state.assignments = state.assignments.filter(a => a.id !== id);
      saveState();
      renderAll();
      showToast('Đã xóa phân công giảng dạy.', 'info');
    }

    // Class CRUD Modal
    function openClassModal(id = null) {
      const c = id ? state.classes.find(x => x.id === id) : null;
      openModal(c ? 'Sửa thông tin Lớp học' : 'Thêm Lớp học mới', `
        <form id="formClass" class="space-y-3 text-xs sm:text-sm">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Mã lớp (ngắn gọn)</label>
              <input type="text" id="clsCode" required value="${c ? c.code : ''}" placeholder="VD: CĐ ĐCN K10-02" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Hệ đào tạo</label>
              <select id="clsLevel" onchange="refreshClassModalCurriculums()" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white">
                <option value="CD" ${!c || c.level === 'CD' ? 'selected' : ''}>Cao đẳng (5 giờ/buổi)</option>
                <option value="TC" ${c && c.level === 'TC' ? 'selected' : ''}>Trung cấp (4 giờ/buổi)</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Tên đầy đủ (hiển thị trên tiêu đề TKB)</label>
            <input type="text" id="clsName" required value="${c ? c.name : ''}" placeholder="VD: LỚP CAO ĐẲNG ĐIỆN CÔNG NGHIỆP K10-02" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Nghề đào tạo</label>
              <select id="clsMajor" onchange="refreshClassModalCurriculums()" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white">
                ${(state.majors || []).map(mj => `<option value="${mj.id}" ${(c ? (c.majorId || detectMajorFromCode(c.code)) : 'DCN') === mj.id ? 'selected' : ''}>${mj.name} (${mj.code})</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Sĩ số (HS/SV)</label>
              <input type="number" id="clsStudentCount" min="0" value="${c ? (Number(c.studentCount) || 0) : 0}" placeholder="VD: 35" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Cơ sở / Trụ sở</label>
              <input type="text" id="clsCampus" value="${c ? c.campus : 'Trụ sở chính'}" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Giáo viên chủ nhiệm</label>
              <select id="clsHomeroomTeacher" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white">
                <option value="">-- Chưa phân công GVCN --</option>
                ${(() => {
                  const curHtId = c ? (resolveHomeroomTeacher(c)?.id || '') : '';
                  return (state.teachers || []).map(t => `<option value="${t.id}" ${curHtId === t.id ? 'selected' : ''}>${t.name}${t.shortName ? ' (' + t.shortName + ')' : ''}</option>`).join('');
                })()}
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Chương trình đào tạo áp dụng (1 CTĐT/lớp)</label>
              <select id="clsCurriculum" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"></select>
            </div>
          </div>
          <div class="pt-3 border-t flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-1.5 rounded-lg border border-slate-300">Hủy</button>
            <button type="submit" class="px-5 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Lưu lớp</button>
          </div>
        </form>`);

      refreshClassModalCurriculums(c ? c.curriculumId : '');
      document.getElementById('formClass').addEventListener('submit', e => {
        e.preventDefault();
        const htId = document.getElementById('clsHomeroomTeacher').value;
        const htObj = (state.teachers || []).find(t => t.id === htId);
        const obj = {
          id: c ? c.id : 'c' + Date.now(),
          code: document.getElementById('clsCode').value.trim(),
          name: document.getElementById('clsName').value.trim(),
          level: document.getElementById('clsLevel').value,
          majorId: document.getElementById('clsMajor').value,
          curriculumId: document.getElementById('clsCurriculum').value,
          homeroomTeacherId: htId,
          homeroomTeacher: htObj ? (htObj.shortName || htObj.name) : '',
          studentCount: Math.max(0, Number(document.getElementById('clsStudentCount').value) || 0),
          campus: document.getElementById('clsCampus').value.trim() || 'Trụ sở chính'
        };
        if (c) {
          Object.assign(c, obj);
          if (!isShiftSubClass(c)) {
            const sibs = getShiftSiblingClasses(c.id);
            [sibs.ca1, sibs.ca2].forEach(sc => {
              if (sc) {
                sc.homeroomTeacherId = obj.homeroomTeacherId;
                sc.homeroomTeacher = obj.homeroomTeacher;
              }
            });
          }
        } else {
          state.classes.push(obj);
        }
        saveState();
        closeModal();
        renderAll();
        showToast('Đã lưu thông tin lớp học!', 'success');
      });
    }

    function splitClassIntoShifts(classId) {
      const base = (state.classes || []).find(c => c.id === classId);
      if (!base) return;
      if (isShiftSubClass(base)) {
        showToast('Lớp này đã là lớp Ca 1 / Ca 2.', 'info');
        return;
      }
      const sib = getShiftSiblingClasses(classId);
      const totalStu = Math.max(0, Number(base.studentCount) || 0);
      const ca1Stu = totalStu > 0 ? Math.ceil(totalStu / 2) : 0;
      const ca2Stu = totalStu > 0 ? Math.floor(totalStu / 2) : 0;
      const baseIdx = state.classes.findIndex(c => c.id === classId);
      const created = [];
      let insertPos = baseIdx >= 0 ? baseIdx + 1 : state.classes.length;
      if (!sib.ca1) {
        const c1 = {
          id: 'c' + Date.now() + '_ca1',
          code: `${base.code.trim()} Ca1`,
          name: `${base.name.trim()} (CA 1)`,
          level: base.level,
          campus: base.campus || 'Trụ sở chính',
          majorId: base.majorId || detectMajorFromCode(base.code),
          curriculumId: base.curriculumId || '',
          homeroomTeacherId: base.homeroomTeacherId || '',
          homeroomTeacher: base.homeroomTeacher || '',
          studentCount: ca1Stu,
          mainShift: base.mainShift || 'S'
        };
        state.classes.splice(insertPos++, 0, c1);
        created.push(c1.code);
      }
      if (!sib.ca2) {
        const c2 = {
          id: 'c' + (Date.now() + 1) + '_ca2',
          code: `${base.code.trim()} Ca2`,
          name: `${base.name.trim()} (CA 2)`,
          level: base.level,
          campus: base.campus || 'Trụ sở chính',
          majorId: base.majorId || detectMajorFromCode(base.code),
          curriculumId: base.curriculumId || '',
          homeroomTeacherId: base.homeroomTeacherId || '',
          homeroomTeacher: base.homeroomTeacher || '',
          studentCount: ca2Stu,
          mainShift: base.mainShift || 'S'
        };
        state.classes.splice(insertPos++, 0, c2);
        created.push(c2.code);
      }
      if (!created.length) {
        showToast(`Lớp ${base.code} đã có đủ Ca 1 và Ca 2.`, 'info');
        return;
      }
      saveState();
      renderAll();
      showToast(`Đã chia ca cho lớp ${base.code}: tạo ${created.join(' & ')}.`, 'success');
    }

    function deleteClass(id) {
      state.classes = state.classes.filter(c => c.id !== id);
      state.assignments = state.assignments.filter(a => a.classId !== id);
      saveState();
      renderAll();
      showToast('Đã xóa lớp học và các phân công liên quan.', 'info');
    }

    function toggleTeacherType(tid) {
      const t = state.teachers.find(x => x.id === tid);
      if (!t) return;
      t.teacherType = t.teacherType === 'kiem_chuc' ? 'co_huu' : 'kiem_chuc';
      saveState();
      renderAll();
      showToast(`Đã chuyển "${t.name}" sang nhóm ${t.teacherType === 'co_huu' ? 'Giáo viên Cơ hữu' : 'Giáo viên Kiêm chức'}`, 'success');
    }

    // Teacher CRUD Modal
    function openTeacherModal(id = null) {
      const t = id ? state.teachers.find(x => x.id === id) : null;
      const qSet = new Set(t ? (t.qualifiedModules || []) : []);
      const curType = t ? (t.teacherType || 'co_huu') : 'co_huu';
      openModal(t ? 'Sửa thông tin Giáo viên' : 'Thêm Giáo viên mới', `
        <form id="formTeacher" class="space-y-3 text-xs sm:text-sm">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Họ và tên</label>
              <input type="text" id="tName" required value="${t ? t.name : ''}" placeholder="Nguyễn Văn A" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Phân loại giáo viên</label>
              <select id="tType" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold">
                <option value="co_huu" ${curType === 'co_huu' ? 'selected' : ''}>Giáo viên cơ hữu (Khoa Điện - Điện tử)</option>
                <option value="kiem_chuc" ${curType === 'kiem_chuc' ? 'selected' : ''}>Giáo viên kiêm chức</option>
              </select>
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Tên viết tắt (in KHGD)</label>
              <input type="text" id="tShortName" value="${t ? (t.shortName || '') : ''}" placeholder="VD: Duyệt" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Phòng mặc định</label>
              <input type="text" id="tDefaultRoom" list="standardRoomsDatalist" value="${t ? getTeacherDefaultRoom(t) : ''}" placeholder="VD: 503-T3" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Chức vụ</label>
              <input type="text" id="tTitle" value="${t ? (t.title || 'Giảng viên') : 'Giảng viên'}" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Định mức giờ/kỳ</label>
              <input type="number" id="tQuota" min="0" value="${t ? (t.quota || 280) : 280}" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1.5">Các môn học / mô đun dạy được:</label>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto p-2.5 rounded-lg border border-slate-200 bg-slate-50">
              ${state.modules.map(m => `
                <label class="inline-flex items-center gap-2 text-xs cursor-pointer hover:bg-white p-1 rounded">
                  <input type="checkbox" value="${m.id}" class="t-mod-cb accent-blue-600" ${qSet.has(m.id) ? 'checked' : ''} />
                  <span><strong>${m.code}</strong> - ${m.name}</span>
                </label>`).join('')}
            </div>
          </div>
          <div class="pt-3 border-t flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-1.5 rounded-lg border border-slate-300">Hủy</button>
            <button type="submit" class="px-5 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Lưu giáo viên</button>
          </div>
        </form>`);

      document.getElementById('formTeacher').addEventListener('submit', e => {
        e.preventDefault();
        const qualifiedModules = [];
        document.querySelectorAll('.t-mod-cb:checked').forEach(cb => qualifiedModules.push(cb.value));
        const fullName = document.getElementById('tName').value.trim();
        const shortVal = document.getElementById('tShortName').value.trim() || (fullName.split(/\s+/).pop() || fullName);
        const obj = {
          id: t ? t.id : 't' + Date.now(),
          name: fullName,
          shortName: shortVal,
          teacherType: document.getElementById('tType').value || 'co_huu',
          defaultRoom: document.getElementById('tDefaultRoom').value.trim(),
          title: document.getElementById('tTitle').value.trim() || 'Giảng viên',
          quota: Number(document.getElementById('tQuota').value) || 280,
          qualifiedModules
        };
        if (t) Object.assign(t, obj);
        else state.teachers.push(obj);
        saveState();
        closeModal();
        renderAll();
        showToast('Đã lưu thông tin giáo viên!', 'success');
      });
    }

    function openBulkTeacherModal() {
      openModal('Nhập nhanh danh sách Giáo viên', `
        <form id="formBulkTeachers" class="space-y-3 text-xs sm:text-sm">
          <p class="text-xs text-slate-600">Dán danh sách họ tên giáo viên của Khoa (mỗi dòng 1 người). Hệ thống sẽ tự động thêm vào danh mục mà không trùng lặp.</p>
          <textarea id="bulkTeacherNames" rows="8" required placeholder="Nguyễn Văn A&#10;Trần Thị B&#10;Lê Văn C" class="w-full px-3 py-2 rounded-lg border border-slate-300 font-sans"></textarea>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Chức vụ mặc định</label>
              <input type="text" id="bulkTeacherTitle" value="Giảng viên" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Định mức giờ/kỳ</label>
              <input type="number" id="bulkTeacherQuota" value="280" min="0" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
          </div>
          <div class="pt-3 border-t flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-1.5 rounded-lg border border-slate-300">Hủy</button>
            <button type="submit" class="px-5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">Thêm danh sách</button>
          </div>
        </form>`);
      document.getElementById('formBulkTeachers').addEventListener('submit', e => {
        e.preventDefault();
        const lines = document.getElementById('bulkTeacherNames').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        const title = document.getElementById('bulkTeacherTitle').value.trim() || 'Giảng viên';
        const quota = Number(document.getElementById('bulkTeacherQuota').value) || 280;
        let added = 0;
        lines.forEach((name, idx) => {
          if (!state.teachers.some(t => t.name.toLowerCase() === name.toLowerCase())) {
            state.teachers.push({ id: 't' + Date.now() + '_' + idx, name, title, quota, qualifiedModules: [] });
            added++;
          }
        });
        saveState();
        closeModal();
        renderAll();
        showToast(`Đã thêm ${added} giáo viên mới vào danh mục!`, 'success');
      });
    }

    function deleteTeacher(id) {
      state.teachers = state.teachers.filter(t => t.id !== id);
      state.assignments.forEach(a => {
        if (a.teacher1Id === id) a.teacher1Id = '';
        if (a.teacher2Id === id) a.teacher2Id = '';
      });
      saveState();
      renderAll();
      showToast('Đã xóa giáo viên.', 'info');
    }

    // Module CRUD Modal
    function openModuleModal(id = null) {
      const m = id ? state.modules.find(x => x.id === id) : null;
      const isExt = m ? Boolean(m.isExternal) : true;
      const qualTeacherIds = m ? state.teachers.filter(t => (t.qualifiedModules || []).includes(m.id)).map(t => t.id) : [];

      openModal(m ? `Cập nhật Môn học / Mô đun: ${m.name}` : 'Thêm Môn học / Mô đun ngoài Chương trình đào tạo', `
        <form id="formModule" class="space-y-3 text-xs sm:text-sm">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Mã MĐ / MH</label>
              <input type="text" id="mCode" list="moduleCodesList" value="${m ? (m.code || '') : ''}" placeholder="VD: MĐ31 hoặc để trống" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
              <datalist id="moduleCodesList">${(state.moduleCodes || []).map(cd => `<option value="${cd}"></option>`).join('')}</datalist>
            </div>
            <div class="sm:col-span-2">
              <label class="block text-xs font-semibold text-slate-700 mb-1">Tên môn học / mô đun</label>
              <input type="text" id="mName" required value="${m ? m.name : ''}" placeholder="VD: Hệ thống SCADA / Ôn thi tốt nghiệp" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">${isExt ? 'Tổng số giờ (ngoài CTĐT)' : 'Giờ hiển thị (từ CTĐT)'}</label>
              <input type="number" id="mHours" min="1" required value="${m ? (m.totalHours || 60) : 60}" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Phòng mặc định (Ca 1)</label>
              <input type="text" id="mR1" value="${m ? (m.defaultRoom1 || '') : ''}" placeholder="VD: 406-T3" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Phòng mặc định (Ca 2)</label>
              <input type="text" id="mR2" value="${m ? (m.defaultRoom2 || '') : ''}" placeholder="VD: 409-T3" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
          </div>

          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div class="text-xs font-bold text-slate-800">Giáo viên có thể giảng dạy môn này (Đồng bộ tab Giáo viên &amp; Ma trận):</div>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto custom-scroll">
              ${state.teachers.length ? state.teachers.map(t => `
                <label class="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-slate-200 bg-white hover:bg-blue-50 cursor-pointer text-xs">
                  <input type="checkbox" value="${t.id}" class="m-qual-teacher accent-blue-600" ${qualTeacherIds.includes(t.id) ? 'checked' : ''} />
                  <span class="truncate">${t.name}</span>
                </label>`).join('') : '<div class="col-span-3 text-xs text-slate-400 italic">Chưa có danh sách giáo viên.</div>'}
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-4 pt-1">
            <label class="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" id="mSplit" class="accent-blue-600" ${m && m.splitShifts ? 'checked' : ''} />
              <span class="text-xs font-medium text-slate-700">Chia 2 giáo viên (Ca 1 &amp; Ca 2)</span>
            </label>
            <label class="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" id="mExternal" class="accent-amber-600" ${isExt ? 'checked' : ''} />
              <span class="text-xs font-medium text-amber-800">Môn nằm ngoài Chương trình đào tạo</span>
            </label>
          </div>

          <div class="pt-3 border-t flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-1.5 rounded-lg border border-slate-300">Hủy</button>
            <button type="submit" class="px-5 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Lưu môn học</button>
          </div>
        </form>`);

      document.getElementById('formModule').addEventListener('submit', e => {
        e.preventDefault();
        const modId = m ? m.id : 'm' + Date.now();
        const obj = {
          id: modId,
          code: document.getElementById('mCode').value.trim(),
          name: canonicalModuleName(document.getElementById('mName').value.trim()),
          totalHours: Number(document.getElementById('mHours').value) || 60,
          defaultRoom1: document.getElementById('mR1').value.trim(),
          defaultRoom2: document.getElementById('mR2').value.trim(),
          splitShifts: document.getElementById('mSplit').checked,
          isExternal: document.getElementById('mExternal').checked
        };
        if (m) Object.assign(m, obj);
        else state.modules.push(obj);

        // Đồng bộ danh sách giáo viên có thể dạy môn này
        const selectedTids = new Set(Array.from(document.querySelectorAll('.m-qual-teacher:checked')).map(cb => cb.value));
        state.teachers.forEach(t => {
          if (!Array.isArray(t.qualifiedModules)) t.qualifiedModules = [];
          const has = t.qualifiedModules.includes(modId);
          if (selectedTids.has(t.id) && !has) t.qualifiedModules.push(modId);
          if (!selectedTids.has(t.id) && has) t.qualifiedModules = t.qualifiedModules.filter(x => x !== modId);
        });

        saveState();
        closeModal();
        renderAll();
        showToast('Đã lưu môn học và đồng bộ danh sách giáo viên!', 'success');
      });
    }

    function deleteModule(id) {
      state.modules = state.modules.filter(m => m.id !== id);
      state.assignments = state.assignments.filter(a => a.moduleId !== id);
      state.teachers.forEach(t => {
        t.qualifiedModules = (t.qualifiedModules || []).filter(mid => mid !== id);
      });
      saveState();
      renderAll();
      showToast('Đã xóa môn học / mô đun.', 'info');
    }

    function deleteHoliday(ruleKeyOrDate) {
      state.holidays = (state.holidays || []).filter(h => getHolidayRuleKey(h) !== ruleKeyOrDate && h.date !== ruleKeyOrDate);
      saveState();
      renderAll();
      showToast('Đã xóa ngày khỏi danh mục Ngày lễ chung và cập nhật lại lịch!', 'info');
    }

    // Conflicts Inspector Modal
    function openConflictsModal() {
      const { conflicts } = computedCache;
      if (!conflicts.length) {
        openModal('Kiểm tra Lỗi & Ràng buộc (≤ 10 giờ/ngày)', `
          <div class="text-center py-8 space-y-2">
            <div class="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <i data-lucide="check-circle-2" class="w-8 h-8"></i>
            </div>
            <div class="text-base font-bold text-emerald-800">Toàn bộ kế hoạch hoàn toàn hợp lệ!</div>
            <p class="text-xs text-slate-600 max-w-md mx-auto">Không có giáo viên nào dạy vượt quá ${state.settings.maxHoursPerDay} giờ/ngày, không trùng ca giảng dạy, không trùng lớp, không trùng phòng và tất cả đều đúng chuyên môn.</p>
          </div>`);
        return;
      }

      const listHtml = conflicts.map(c => `
        <div class="p-3 rounded-xl border ${c.severity === 'error' ? 'bg-red-50 border-red-200 text-red-900' : 'bg-amber-50 border-amber-200 text-amber-900'} flex items-start gap-2.5 text-xs">
          <i data-lucide="${c.severity === 'error' ? 'alert-octagon' : 'alert-triangle'}" class="w-4 h-4 shrink-0 mt-0.5 ${c.severity === 'error' ? 'text-red-600' : 'text-amber-600'}"></i>
          <div class="flex-1">${c.message}</div>
        </div>`).join('');

      openModal(`Trung tâm Cảnh báo & Lỗi (${conflicts.length})`, `
        <div class="space-y-2 max-h-[55vh] overflow-y-auto custom-scroll">${listHtml}</div>
        <div class="pt-3 border-t flex items-center justify-between">
          <span class="text-xs text-slate-500">Bạn có thể dùng Xếp lịch thông minh để tự động gỡ xung đột.</span>
          <button onclick="closeModal(); openAutoScheduleModal();" class="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">Mở Xếp lịch thông minh</button>
        </div>`);
    }

    // Auto-Scheduler Modal
    function openAutoScheduleModal() {
      openModal('Thuật toán Xếp lịch Giảng dạy Thông minh', `
        <div class="space-y-3 text-xs sm:text-sm text-slate-700">
          <p>Thuật toán sẽ tự động sắp xếp lại ngày bắt đầu và ca học (Sáng/Chiều) cho toàn bộ các môn học theo nguyên tắc khoa học của hệ Giáo dục nghề nghiệp:</p>
          <ul class="list-disc pl-5 space-y-1 text-xs text-slate-600">
            <li><strong>Học cuốn chiếu theo lớp:</strong> Hoàn thành từng mô đun liên tục trước khi chuyển mô đun tiếp theo.</li>
            <li><strong>Tự động trừ Thứ 7, Chủ nhật &amp; ${state.holidays.length} ngày Lễ</strong> đã cấu hình.</li>
            <li><strong>Kiểm soát chặt ≤ ${state.settings.maxHoursPerDay} giờ/ngày</strong> cho mọi giáo viên (không trùng ca, không quá giờ).</li>
            <li><strong>Cân bằng tải giảng viên:</strong> Tự động ưu tiên giáo viên đúng chuyên môn đang có số giờ thấp nhất.</li>
          </ul>
          <label class="flex items-center gap-2 p-3 rounded-xl bg-indigo-50 border border-indigo-200 cursor-pointer">
            <input type="checkbox" id="optReassignTeachers" class="accent-indigo-600 w-4 h-4" />
            <span class="text-xs font-medium text-indigo-900">Tự động phân công lại Giáo viên theo Ma trận Chuyên môn để cân bằng giờ giảng (bỏ chọn để giữ nguyên GV đã gán)</span>
          </label>
          <div class="pt-3 border-t flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-1.5 rounded-lg border border-slate-300">Đóng</button>
            <button type="button" id="btnRunAutoNow" class="px-5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">Chạy xếp lịch ngay</button>
          </div>
        </div>`);

      document.getElementById('btnRunAutoNow').addEventListener('click', () => {
        const reassignTeachers = document.getElementById('optReassignTeachers').checked;
        closeModal();
        runSmartAutoSchedule({ reassignTeachers });
      });
    }

