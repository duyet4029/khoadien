/* Vẽ giao diện: tổng kế hoạch, Gantt, kéo thả */
    /* =========================================================================
       UI RENDERING FUNCTIONS
       ========================================================================= */
    function renderAll() {
      recomputeSchedule();
      renderHeaderAndKpis();
      renderPlanFilters();
      if (activeTab === 'plan') renderMasterPlan();
      if (activeTab === 'tkb') renderTkbTab();
      if (activeTab === 'exams') renderExamsTab();
      if (activeTab === 'teachers') renderTeachersTab();
      if (activeTab === 'curriculum') renderCurriculumTab();
      if (activeTab === 'matrix') renderMatrixTab();
      if (activeTab === 'catalog') renderCatalogTab();
      if (window.lucide) lucide.createIcons();
    }

    function renderHeaderAndKpis() {
      const { expandedList, conflicts } = computedCache;
      document.getElementById('headerTitle').textContent = `Kế Hoạch Giảng Dạy & TKB • ${state.settings.termName}`;
      document.getElementById('headerSubtitle').textContent = `${state.settings.deptName} • ${state.settings.schoolName}`;

      // Show/hide empty DB banner
      const isDbEmpty = state.classes.length === 0 && state.curriculums.length === 0 && state.teachers.length === 0;
      const dbBanner = document.getElementById('dbEmptyBanner');
      if (dbBanner) dbBanner.classList.toggle('hidden', !isDbEmpty);

      // Populate Term/Year selector
      const termSel = document.getElementById('selectActiveTerm');
      if (termSel) {
        const terms = state.terms || [];
        if (terms.length) {
          termSel.innerHTML = terms.map(t => `<option value="${t.id}" ${t.id === state.activeTermId ? 'selected' : ''}>${t.semesterName} (${t.academicYear})</option>`).join('');
        } else {
          termSel.innerHTML = `<option value="">${state.settings.termName || 'Chưa có kỳ'}</option>`;
        }
      }

      let totalH = 0, cdH = 0, tcH = 0;
      expandedList.forEach(exp => {
        // Count teaching hours (if 2 shifts Ca 1 + Ca 2, teacher workload is 2x, class plan hours is 1x; show class hours & teacher hours clearly)
        const h = exp.scheduledHours;
        totalH += h;
        if (exp.cls?.level === 'TC') tcH += h;
        else cdH += h;
      });

      document.getElementById('kpiTotalHours').textContent = `${totalH.toLocaleString('vi-VN')} giờ`;
      document.getElementById('kpiHoursBreakdown').textContent = `Cao đẳng: ${cdH}h • Trung cấp: ${tcH}h`;
      document.getElementById('kpiScale').textContent = `${getActiveClasses().length} lớp • ${state.teachers.length} GV`;
      document.getElementById('kpiModulesCount').textContent = `${state.modules.length} môn/mô đun • ${state.assignments.length} phân công`;
      document.getElementById('kpiHolidayCount').textContent = `Nghỉ T7, CN & ${state.holidays.length} ngày Lễ`;

      const errCount = conflicts.filter(c => c.severity === 'error').length;
      const warnCount = conflicts.filter(c => c.severity === 'warning').length;
      const btnConf = document.getElementById('btnOpenConflicts');
      const iconWrap = document.getElementById('kpiStatusIconWrap');
      const titleEl = document.getElementById('kpiConflictTitle');
      const subEl = document.getElementById('kpiConflictSub');
      const banner = document.getElementById('errorBanner');

      if (errCount > 0) {
        btnConf.className = 'bg-red-50 rounded-xl p-3.5 border border-red-300 shadow-sm flex items-center gap-3 text-left transition hover:shadow-md';
        iconWrap.className = 'w-10 h-10 rounded-lg bg-red-100 text-red-600 flex items-center justify-center shrink-0';
        iconWrap.innerHTML = '<i data-lucide="alert-octagon" class="w-5 h-5"></i>';
        titleEl.className = 'text-lg font-bold text-red-700';
        titleEl.textContent = `${errCount} lỗi nghiêm trọng`;
        subEl.textContent = warnCount ? `Và ${warnCount} cảnh báo • Bấm để xem` : 'Quá 10h/ngày hoặc trùng ca • Bấm xem';
        banner.classList.remove('hidden');
        document.getElementById('errorBannerText').textContent = `Phát hiện ${errCount} lỗi nghiêm trọng (vượt quá ${state.settings.maxHoursPerDay} giờ/ngày hoặc trùng ca dạy) và ${warnCount} cảnh báo!`;
      } else if (warnCount > 0) {
        btnConf.className = 'bg-amber-50 rounded-xl p-3.5 border border-amber-300 shadow-sm flex items-center gap-3 text-left transition hover:shadow-md';
        iconWrap.className = 'w-10 h-10 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center shrink-0';
        iconWrap.innerHTML = '<i data-lucide="alert-triangle" class="w-5 h-5"></i>';
        titleEl.className = 'text-lg font-bold text-amber-700';
        titleEl.textContent = `0 lỗi • ${warnCount} cảnh báo`;
        subEl.textContent = 'Trùng phòng hoặc ngoài chuyên môn';
        banner.classList.add('hidden');
      } else {
        btnConf.className = 'bg-white rounded-xl p-3.5 border border-slate-200 shadow-sm flex items-center gap-3 text-left transition hover:shadow-md';
        iconWrap.className = 'w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0';
        iconWrap.innerHTML = '<i data-lucide="shield-check" class="w-5 h-5"></i>';
        titleEl.className = 'text-lg font-bold text-emerald-700';
        titleEl.textContent = 'Hợp lệ (0 lỗi)';
        subEl.textContent = 'Không quá 10h/ngày • Không trùng lịch';
        banner.classList.add('hidden');
      }
    }

    function renderPlanFilters() {
      const selC = document.getElementById('filterPlanClass');
      const selT = document.getElementById('filterPlanTeacher');
      const curC = selC.value;
      const curT = selT.value;
      selC.innerHTML = '<option value="">Tất cả các lớp</option>' + getActiveClasses().map(c => `<option value="${c.id}">${c.code} (${c.level})</option>`).join('');
      selT.innerHTML = '<option value="">Tất cả giáo viên</option>' + state.teachers.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
      selC.value = curC;
      selT.value = curT;
    }

    /* ---------- TAB 1: MASTER PLAN (GANTT BY WEEK + DRAG-TO-SLIDE + CTĐT SYNC) ---------- */
    let ganttDragState = null;

    function scrollMasterPlan(dir) {
      const el = document.getElementById('masterPlanContainer');
      if (!el) return;
      if (dir === 'start') el.scrollTo({ left: 0, behavior: 'smooth' });
      else if (dir === 'end') el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
      else el.scrollBy({ left: Number(dir) || 0, behavior: 'smooth' });
    }

    function onGanttDragStart(ev, asgId, srcWeekIdx) {
      ganttDragState = { asgId, srcWeekIdx };
      ev.dataTransfer.effectAllowed = 'move';
      ev.dataTransfer.setData('text/plain', `${asgId}|${srcWeekIdx}`);
    }

    function onGanttDragOver(ev, asgId) {
      if (!ganttDragState || ganttDragState.asgId !== asgId) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = 'move';
      ev.currentTarget.classList.add('gantt-drop-hover');
    }

    function onGanttDragLeave(ev) {
      ev.currentTarget.classList.remove('gantt-drop-hover');
    }

    function onGanttDrop(ev, asgId, targetWeekIdx) {
      ev.preventDefault();
      ev.currentTarget.classList.remove('gantt-drop-hover');
      if (!ganttDragState || ganttDragState.asgId !== asgId) return;
      const deltaWeeks = targetWeekIdx - ganttDragState.srcWeekIdx;
      ganttDragState = null;
      if (deltaWeeks === 0) return;

      const asg = state.assignments.find(a => a.id === asgId);
      if (!asg) return;

      if (asg.excelWeeklyHours && Object.keys(asg.excelWeeklyHours).length > 0) {
        const shifted = {};
        const maxWk = Number(state.settings.weeksCount) || 29;
        Object.entries(asg.excelWeeklyHours).forEach(([k, v]) => {
          const nk = Math.max(1, Math.min(maxWk, Number(k) + deltaWeeks));
          shifted[String(nk)] = (shifted[String(nk)] || 0) + Number(v);
        });
        asg.excelWeeklyHours = shifted;
      }
      if (Array.isArray(asg.segments)) {
        asg.segments.forEach(seg => {
          if (seg.startDate) seg.startDate = formatISO(addDays(parseISO(seg.startDate), deltaWeeks * 7));
          if (seg.endDate) seg.endDate = formatISO(addDays(parseISO(seg.endDate), deltaWeeks * 7));
        });
      }
      saveState();
      renderAll();
      const mod = state.modules.find(m => m.id === asg.moduleId);
      const mName = asg.moduleNameOverride || (mod ? mod.name : 'Môn học');
      showToast(`Đã trượt "${mName}" ${deltaWeeks > 0 ? '+' + deltaWeeks : deltaWeeks} tuần (sang Tuần T${targetWeekIdx})`, 'success');
    }

    function quickPlaceAssignmentAtWeek(asgId, weekIdx) {
      const asg = state.assignments.find(a => a.id === asgId);
      if (!asg) return;
      const cls = state.classes.find(c => c.id === asg.classId);
      const firstMon = parseISO(getMondayOf(state.settings.semesterStart || '2026-07-27'));
      const startIso = formatISO(addDays(firstMon, (weekIdx - 1) * 7));
      const mainSh = (cls && cls.mainShift) || 'S';
      const hrs = Number(asg.hoursInTerm) || Number(asg.totalHours) || 50;
      delete asg.excelWeeklyHours;
      const dsQuick = { 1: [mainSh], 2: [mainSh], 3: [mainSh], 4: [mainSh], 5: [mainSh], 6: [], 0: [] };
      const autoMk = computeAutoHolidayMakeups(startIso, hrs, dsQuick, getHoursPerSession(cls), mainSh, 0);
      asg.segments = [{
        startDate: startIso,
        shift: mainSh,
        shifts: [mainSh],
        days: [1, 2, 3, 4, 5],
        dayShifts: dsQuick,
        hours: hrs,
        holidayMakeups: autoMk
      }];
      saveState();
      renderAll();
      showToast(`Đã đặt lịch bắt đầu từ Tuần T${weekIdx} (${formatVN(startIso)})`, 'success');
    }

    function syncInTermCurriculumsToPlan(onlyClassId = '') {
      const targetClasses = onlyClassId
        ? state.classes.filter(c => c.id === onlyClassId)
        : state.classes.filter(c => c.curriculumId && !/\(CA\s*[12]\)/i.test(c.name || ''));
      let addedCount = 0;
      targetClasses.forEach(cls => {
        const cur = (state.curriculums || []).find(x => x.id === cls.curriculumId);
        if (!cur || !Array.isArray(cur.items)) return;
        cur.items.forEach(it => {
          const prog = getCurItemProgress(cur.id, it.id, cls.id);
          if (prog.status === 'studied' || prog.status === 'not_yet') return;
          const normName = canonicalModuleName(it.name).toLowerCase();
          const exists = state.assignments.some(a => {
            if (a.classId !== cls.id) return false;
            const m = state.modules.find(x => x.id === a.moduleId);
            const aName = canonicalModuleName(a.moduleNameOverride || (m ? m.name : '')).toLowerCase();
            return aName === normName || (a.moduleCodeOverride && it.code && a.moduleCodeOverride.replace(/\s+/g,'').toLowerCase() === it.code.replace(/\s+/g,'').toLowerCase());
          });
          if (exists) return;
          const mod = state.modules.find(m => canonicalModuleName(m.name).toLowerCase() === normName);
          const totalH = Number(it.hours) || (mod ? mod.totalHours : 50) || 50;
          state.assignments.push({
            id: 'a_ctdt_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
            classId: cls.id,
            moduleId: mod ? mod.id : '',
            moduleCodeOverride: it.code || '',
            moduleNameOverride: it.name,
            teacher1Id: '',
            teacher2Id: '',
            room1: '',
            room2: '',
            semester: `Kì ${prog.semester || 1}`,
            totalHours: totalH,
            taughtBefore: 0,
            hoursInTerm: totalH,
            note: '',
            segments: []
          });
          addedCount++;
        });
      });
      if (addedCount > 0) {
        saveState();
        renderAll();
        showToast(`Đã đồng bộ ${addedCount} môn học kỳ này từ CTĐT vào Kế hoạch Khoa! Bấm vào ô Tuần để đặt lịch hoặc kéo trượt.`, 'success');
      } else {
        showToast('Tất cả môn học kỳ này trong CTĐT đã có trên Kế hoạch Khoa.', 'info');
      }
    }

    function matchesTeacherTypeFilter(asg, fType) {
      if (!fType || fType === 'all') return true;
      const t1 = state.teachers.find(t => t.id === asg.teacher1Id);
      const t2 = state.teachers.find(t => t.id === asg.teacher2Id);
      if (fType === 'kiem_chuc') {
        return (t1 && t1.teacherType === 'kiem_chuc') || (t2 && t2.teacherType === 'kiem_chuc');
      }
      if (fType === 'co_huu') {
        return (t1 && t1.teacherType === 'co_huu') || (t2 && t2.teacherType === 'co_huu');
      }
      return true;
    }

    function autoChainTcClass(onlyClassId = '') {
      const holidayMap = getHolidayMap();
      const targetClasses = state.classes.filter(c => c.level === 'TC' && (!onlyClassId || c.id === onlyClassId));
      if (!targetClasses.length) {
        showToast('Không có lớp Trung cấp nào để gối môn.', 'info');
        return;
      }

      let chainedCount = 0;
      const details = [];

      targetClasses.forEach(cls => {
        // Lớp xếp theo giờ tuần đã được gối tự động, không được xóa dữ liệu tuần
        if (state.assignments.some(a => a.classId === cls.id && Object.keys(a.excelWeeklyHours || {}).length)) return;
        const clsAsgs = state.assignments
          .filter(a => a.classId === cls.id)
          .map(asg => expandAssignment(asg, holidayMap))
          .filter(exp => exp.sessions.length > 0)
          .sort((a, b) => {
            const cmpD = (a.startDate || '').localeCompare(b.startDate || '');
            if (cmpD !== 0) return cmpD;
            const shA = a.sessions[0]?.shift || 'S';
            const shB = b.sessions[0]?.shift || 'S';
            return shA.localeCompare(shB);
          });

        if (clsAsgs.length < 2) return;

        let prevExp = clsAsgs[0];
        for (let i = 1; i < clsAsgs.length; i++) {
          const curExp = clsAsgs[i];
          const prevLast = prevExp.sessions[prevExp.sessions.length - 1];
          const curFirst = curExp.sessions[0];
          if (!prevLast || !curFirst) {
            prevExp = curExp;
            continue;
          }

          if (prevLast.hours > 0 && prevLast.hours < 4) {
            const freeH = 4 - prevLast.hours;
            const gapDays = Math.round((parseISO(curFirst.date) - parseISO(prevLast.date)) / 86400000);
            // Gối nếu môn tiếp theo nằm sát sau môn trước (0..14 ngày)
            if (gapDays >= 0 && gapDays <= 14) {
              const asg = curExp.asg;
              const hoursInTerm = Number(asg.hoursInTerm) || curExp.scheduledHours || 0;
              const prevDow = parseISO(prevLast.date).getDay();
              const shift = prevLast.shift || 'S';

              if (!asg.segments || !asg.segments.length) {
                asg.segments = [{
                  startDate: prevLast.date,
                  endDate: '',
                  useEndDate: false,
                  hours: hoursInTerm,
                  mainShift: shift,
                  firstSessionHours: freeH,
                  dayShifts: { 1: [shift], 2: [shift], 3: [shift], 4: [shift], 5: [shift], 6: [], 0: [] }
                }];
              } else {
                const sg0 = asg.segments[0];
                const ds = getSegmentDayShifts(sg0);
                // Đồng bộ ca của ngày gối đầu
                const activeDows = [1, 2, 3, 4, 5, 6, 0].filter(d => (ds[d] || []).length > 0);
                if (!activeDows.length) {
                  [1, 2, 3, 4, 5].forEach(d => { ds[d] = [shift]; });
                } else if (!(ds[prevDow] || []).includes(shift)) {
                  ds[prevDow] = [shift];
                }
                sg0.startDate = prevLast.date;
                sg0.mainShift = shift;
                sg0.firstSessionHours = freeH;
                sg0.dayShifts = ds;
                sg0.useEndDate = false;
                const prevCalc = computeSegmentPreview(sg0.startDate, '', sg0.hours || hoursInTerm, ds, 4, 'byHours', freeH);
                sg0.endDate = prevCalc.computedEndDate;
              }
              // Xóa dữ liệu tuần cố định từ Excel để lịch bung chính xác theo từng ngày gối buổi lẻ
              delete asg.excelWeeklyHours;
              chainedCount++;
              const modCode = asg.moduleCodeOverride || curExp.mod?.code || '';
              details.push(`${cls.code}: ${modCode} gối ${freeH}h ngày ${formatVN(prevLast.date)} (${shift})`);
              // Tính lại exp của môn vừa gối để môn kế tiếp nhận đúng ngày kết thúc mới
              prevExp = expandAssignment(asg, holidayMap);
              continue;
            }
          }
          prevExp = expandAssignment(curExp.asg, holidayMap);
        }
      });

      if (chainedCount > 0) {
        saveState();
        renderAll();
        showToast(`Đã tự động gối ${chainedCount} môn Trung cấp vào các buổi lẻ (<4h)!`, 'success');
      } else {
        showToast('Không có môn nào cần gối thêm. Lớp xếp theo giờ tuần đã được gối tự động.', 'info');
      }
    }

    function openWeekMarkerModal(classId, weekIdx) {
      const cls = state.classes.find(c => c.id === classId);
      if (!cls) return;
      const curVal = getClassWeekMarkers(classId)[String(weekIdx)] || '';
      const presets = [
        { code: 'Thi', label: 'Thi' },
        { code: 'Ô', label: 'Ô (Ôn tập)' },
        { code: 'DP', label: 'DP (Dự phòng)' },
        { code: 'TN', label: 'TN (Tốt nghiệp)' },
        { code: 'TT', label: 'TT (Thực tập)' }
      ];
      openModal(`Ghi chú tuần ${weekIdx} — Lớp ${cls.code}`, `
        <div class="space-y-3 text-xs sm:text-sm">
          <p class="text-xs text-slate-500">Ghi chú chỉ lưu riêng cho <strong>${state.settings.termName}</strong> (tự động bỏ khi chuyển sang kỳ mới).</p>
          <div class="flex flex-wrap gap-2">
            ${presets.map(p => `
              <button type="button" onclick="setClassWeekMarker('${classId}', ${weekIdx}, '${p.code}')" class="px-3 py-1.5 rounded-lg border font-semibold transition ${curVal === p.code ? 'bg-amber-500 text-white border-amber-600' : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'}">
                ${p.label}
              </button>
            `).join('')}
          </div>
          <div class="flex items-center gap-2 pt-2 border-t border-slate-200">
            <input type="text" id="customWeekMarkerInput" value="${curVal}" placeholder="Hoặc nhập ký hiệu khác..." class="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs sm:text-sm" />
            <button type="button" onclick="setClassWeekMarker('${classId}', ${weekIdx}, document.getElementById('customWeekMarkerInput').value.trim())" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold">Lưu</button>
            <button type="button" onclick="setClassWeekMarker('${classId}', ${weekIdx}, '')" class="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-semibold">Xóa</button>
          </div>
        </div>`);
    }

    function setClassWeekMarker(classId, weekIdx, val) {
      if (!state.weekMarkersByClass || typeof state.weekMarkersByClass !== 'object') state.weekMarkersByClass = {};
      if (!state.weekMarkersByClass[classId]) state.weekMarkersByClass[classId] = {};
      if (val) {
        state.weekMarkersByClass[classId][String(weekIdx)] = val;
      } else {
        delete state.weekMarkersByClass[classId][String(weekIdx)];
      }
      saveState();
      closeModal();
      renderMasterPlan();
    }

    function syncPlanDateInputsUI() {
      const sStart = state.settings.semesterStart || '2026-07-27';
      const sWeeks = Number(state.settings.weeksCount) || 20;
      const sEnd = state.settings.semesterEnd || computeSemesterEndISO(sStart, sWeeks);
      const inpS = document.getElementById('planStartDate');
      const inpE = document.getElementById('planEndDate');
      const badge = document.getElementById('planTermWeeksBadge');
      if (inpS) inpS.value = formatVN(sStart);
      if (inpE) inpE.value = formatVN(sEnd);
      if (badge) badge.textContent = `${sWeeks} tuần`;
    }

    function applyPlanDateRange() {
      const inpS = document.getElementById('planStartDate');
      const inpE = document.getElementById('planEndDate');
      const startISO = parseVNToISO(inpS ? inpS.value : '');
      const endISO = parseVNToISO(inpE ? inpE.value : '');
      if (!startISO || !endISO) {
        showToast('Vui lòng nhập Ngày đầu kỳ và Ngày cuối kỳ đúng định dạng dd/mm/yyyy!', 'error');
        return;
      }
      if (endISO < startISO) {
        showToast('Ngày cuối kỳ phải lớn hơn hoặc bằng Ngày đầu kỳ!', 'error');
        return;
      }
      const wks = computeWeeksFromDateRange(startISO, endISO);
      state.settings.semesterStart = startISO;
      state.settings.semesterEnd = endISO;
      state.settings.weeksCount = wks;
      saveState();
      renderAll();
      showToast(`Đã cập nhật khung kỳ học: ${formatVN(startISO)} → ${formatVN(endISO)} (${wks} tuần)!`, 'success');
    }

    function escapeHtmlAttr(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    function showWeekNoteTooltip(ev, el) {
      const tip = document.getElementById('weekNoteTooltip');
      if (!tip || !el) return;
      const note = el.getAttribute('data-week-note') || '';
      if (!note) { tip.classList.add('hidden'); return; }
      const header = el.getAttribute('data-week-note-title') || 'Ghi chú tuần';
      tip.innerHTML = `<div class="font-bold text-violet-300 text-[11px] mb-1">${escapeHtmlAttr(header)}</div><div class="whitespace-pre-line text-slate-100">${escapeHtmlAttr(note)}</div>`;
      tip.classList.remove('hidden');
      const rect = el.getBoundingClientRect();
      const tipW = tip.offsetWidth || 240;
      const tipH = tip.offsetHeight || 60;
      let left = rect.left + (rect.width / 2) - (tipW / 2);
      left = Math.max(8, Math.min(window.innerWidth - tipW - 8, left));
      let top = rect.top - tipH - 8;
      if (top < 8) top = rect.bottom + 8;
      tip.style.left = `${left}px`;
      tip.style.top = `${top}px`;
    }

    function hideWeekNoteTooltip() {
      const tip = document.getElementById('weekNoteTooltip');
      if (tip) tip.classList.add('hidden');
    }

    function openAssignmentWeekNoteModal(ev, asgId, weekIdx) {
      if (ev) { ev.preventDefault(); ev.stopPropagation(); }
      hideWeekNoteTooltip();
      const asg = state.assignments.find(a => a.id === asgId);
      if (!asg) return;
      const mod = state.modules.find(m => m.id === asg.moduleId);
      const cls = state.classes.find(c => c.id === asg.classId);
      const wk = (computedCache && computedCache.weeks || []).find(w => w.index === weekIdx);
      const modCode = normalizeModuleCode(asg.moduleCodeOverride || (mod ? mod.code : ''));
      const modName = asg.moduleNameOverride || (mod ? mod.name : '');
      const curNote = (asg.weekNotes && asg.weekNotes[String(weekIdx)]) ? asg.weekNotes[String(weekIdx)] : '';
      openModal(`Ghi chú Tuần T${weekIdx} — ${modCode} ${modName}`, `
        <form id="formAsgWeekNote" class="space-y-3 text-xs sm:text-sm">
          <div class="p-2.5 rounded-lg bg-violet-50 border border-violet-200 text-violet-950 text-xs">
            <div><strong>Lớp:</strong> ${cls ? cls.code : ''} &nbsp;•&nbsp; <strong>Môn/MĐ:</strong> ${modCode} ${modName}</div>
            ${wk ? `<div class="mt-0.5 text-violet-800"><strong>Tuần T${weekIdx}:</strong> ${formatVN(wk.monday)} → ${formatVN(wk.friday)}</div>` : ''}
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Nội dung ghi chú cho tuần học này</label>
            <textarea id="asgWeekNoteText" rows="4" placeholder="VD: Học bù ngày 20/11 vào chiều Thứ 6, đổi xưởng thực hành 503-T3, kiểm tra kết thúc phần 1..." class="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-violet-500 outline-none">${escapeHtmlAttr(curNote)}</textarea>
          </div>
          <div class="pt-2 border-t flex items-center justify-between gap-2">
            ${curNote ? `<button type="button" onclick="deleteAssignmentWeekNote('${asg.id}', ${weekIdx})" class="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold">Xóa ghi chú</button>` : '<span></span>'}
            <div class="flex gap-2">
              <button type="button" onclick="closeModal()" class="px-4 py-1.5 rounded-lg border border-slate-300">Hủy</button>
              <button type="submit" class="px-4 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white font-semibold">Lưu ghi chú</button>
            </div>
          </div>
        </form>`);
      setTimeout(() => document.getElementById('asgWeekNoteText')?.focus(), 40);
      document.getElementById('formAsgWeekNote').addEventListener('submit', e => {
        e.preventDefault();
        const txt = (document.getElementById('asgWeekNoteText')?.value || '').trim();
        if (!asg.weekNotes || typeof asg.weekNotes !== 'object') asg.weekNotes = {};
        if (txt) {
          asg.weekNotes[String(weekIdx)] = txt;
        } else {
          delete asg.weekNotes[String(weekIdx)];
        }
        saveState();
        renderMasterPlan();
        closeModal();
        showToast(txt ? `Đã lưu ghi chú cho Tuần T${weekIdx}!` : `Đã xóa ghi chú Tuần T${weekIdx}.`, 'success');
      });
    }

    function deleteAssignmentWeekNote(asgId, weekIdx) {
      const asg = state.assignments.find(a => a.id === asgId);
      if (asg && asg.weekNotes) delete asg.weekNotes[String(weekIdx)];
      saveState();
      renderMasterPlan();
      closeModal();
      showToast(`Đã xóa ghi chú Tuần T${weekIdx}.`, 'info');
    }

    function renderMasterPlan() {
      syncPlanDateInputsUI();
      const container = document.getElementById('masterPlanContainer');
      const prevScrollLeft = container ? container.scrollLeft : 0;
      const prevScrollTop = container ? container.scrollTop : 0;

      const fClass = document.getElementById('filterPlanClass').value;
      const fTeacher = document.getElementById('filterPlanTeacher').value;
      const fLevel = document.getElementById('filterPlanLevel').value;
      const fTypeEl = document.getElementById('filterPlanTeacherType');
      const fType = fTypeEl ? fTypeEl.value : 'all';

      const { expandedList, weeks, assignmentErrors } = computedCache;

      const filteredClasses = getActiveClasses().filter(c => {
        if (fClass && c.id !== fClass) return false;
        if (fLevel && c.level !== fLevel) return false;
        if (fTeacher || (fType && fType !== 'all')) {
          return expandedList.some(e => e.asg.classId === c.id
            && (!fTeacher || e.asg.teacher1Id === fTeacher || e.asg.teacher2Id === fTeacher)
            && matchesTeacherTypeFilter(e.asg, fType));
        }
        if (/\(CA\s*[12]\)/i.test(c.name || '') && !expandedList.some(e => e.asg.classId === c.id)) return false;
        return true;
      });

      let html = `<table class="gantt-table border-collapse text-xs">
        <thead>
          <tr class="bg-slate-100 text-slate-700 border-b border-slate-300">
            <th class="sticky-col bg-slate-100 border-r border-slate-300 px-3 py-2 text-left min-w-[220px]">Lớp / Môn học - Mô đun</th>
            <th class="bg-slate-100 border-r border-slate-300 px-2.5 py-2 text-left min-w-[155px]">Giáo viên &amp; Phòng</th>
            <th class="bg-slate-100 border-r border-slate-300 px-2 py-2 text-center min-w-[78px]">Dự kiến / Tổng</th>`;

      weeks.forEach(w => {
        const isTet = w.holidays.some(h => /tết nguyên đán/i.test(h.name || ''));
        const hasRealHol = w.holidays.some(h => !h.isMakeup && !isHolidayMakeupNote(h));
        const hasMakeupOnly = !isTet && !hasRealHol && w.holidays.some(h => h.isMakeup || isHolidayMakeupNote(h));
        const thBg = isTet ? 'bg-rose-50' : hasRealHol ? 'bg-amber-50' : hasMakeupOnly ? 'bg-sky-50' : 'bg-slate-100';
        const thTitle = w.holidays.length
          ? (hasMakeupOnly ? 'Ghi chú học bù: ' : 'Có ngày lễ: ') + w.holidays.map(h => h.name).join(', ')
          : '';
        html += `<th class="border-r border-slate-200 px-1.5 py-1.5 text-center min-w-[54px] ${thBg}" title="${escapeHtmlAttr(thTitle)}">
          <div class="font-bold text-slate-800">T${w.index}</div>
          <div class="text-[10px] font-normal text-slate-500">${formatShortVN(w.monday)}</div>
          ${isTet ? '<div class="text-[9px] text-rose-700 font-bold">Tết</div>' : hasRealHol ? '<div class="text-[9px] text-amber-700 font-semibold">Lễ</div>' : hasMakeupOnly ? '<div class="text-[9px] text-sky-700 font-semibold">Học bù</div>' : ''}
        </th>`;
      });

      html += `<th class="bg-slate-100 px-2 py-2 text-center min-w-[76px]">Thao tác</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-200">`;

      let renderedRows = 0;

      filteredClasses.forEach(cls => {
        const clsAsgs = expandedList.filter(e => {
          if (e.asg.classId !== cls.id) return false;
          if (fTeacher && e.asg.teacher1Id !== fTeacher && e.asg.teacher2Id !== fTeacher) return false;
          if (!matchesTeacherTypeFilter(e.asg, fType)) return false;
          return true;
        });

        const hrsPerS = getHoursPerSession(cls);
        const clsTotal = clsAsgs.reduce((s, e) => s + e.scheduledHours, 0);
        const markers = getClassWeekMarkers(cls.id);
        html += `<tr class="bg-slate-800 text-white font-semibold">
          <td class="sticky-col bg-slate-800 border-r border-slate-700 px-3 py-2">
            <div class="inline-flex items-center gap-1.5 flex-wrap">
              <span class="px-1.5 py-0.5 rounded text-[10px] font-bold ${cls.level === 'CD' ? 'bg-blue-500' : 'bg-teal-500'}">${cls.level} • ${hrsPerS}h</span>
              <span>${cls.code}${cls.studentCount ? ' (' + cls.studentCount + ')' : ''}</span>
            </div>
          </td>
          <td class="bg-slate-800 border-r border-slate-700 px-2.5 py-2 text-[11px] text-slate-300">
            ${cls.homeroomTeacher ? 'GVCN: <strong class="text-white">' + cls.homeroomTeacher + '</strong>' : (cls.name !== cls.code ? cls.name : '')}
          </td>
          <td class="bg-slate-800 border-r border-slate-700 px-2 py-2 text-center text-amber-300">${clsTotal}h</td>`;

        weeks.forEach(w => {
          let wkSum = 0;
          clsAsgs.forEach(e => {
            e.sessions.forEach(s => { if (s.monday === w.monday) wkSum += s.hours; });
          });
          const mk = markers[String(w.index)] || '';
          html += `<td onclick="openWeekMarkerModal('${cls.id}', ${w.index})" title="Bấm để chọn ghi chú tuần ${w.index} (Thi, Ô, DP, TN... — chỉ áp dụng cho kỳ này)" class="border-r border-slate-700 px-1 py-2 text-center text-[11px] cursor-pointer hover:bg-slate-700 transition ${wkSum ? 'text-blue-200 font-bold' : mk ? 'text-amber-300 font-bold' : 'text-slate-500'}">${wkSum ? (mk ? `${wkSum}<div class="text-[9px] text-amber-300 leading-none mt-0.5">${mk}</div>` : wkSum) : (mk || '')}</td>`;
        });
        html += `<td class="px-2 py-2 text-center whitespace-nowrap">
          ${cls.level === 'TC' ? `<button onclick="autoChainTcClass('${cls.id}')" title="Tự động gối môn vào buổi lẻ (<4h) cho lớp Trung cấp này" class="px-1.5 py-0.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white text-[10px] font-medium mr-1">Gối</button>` : ''}
          <button onclick="syncInTermCurriculumsToPlan('${cls.id}')" title="Đồng bộ môn kỳ này từ CTĐT của lớp" class="px-1.5 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-medium mr-1">CTĐT</button>
          <button onclick="openAssignmentModal(null, '${cls.id}')" class="px-1.5 py-0.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-medium">+ Môn</button>
        </td></tr>`;

        if (clsAsgs.length === 0) {
          html += `<tr class="bg-white text-slate-400 italic">
            <td colspan="${weeks.length + 4}" class="px-4 py-3 text-center">Chưa có phân công môn học nào cho lớp này.</td>
          </tr>`;
        }

        clsAsgs.forEach(exp => {
          renderedRows++;
          const { asg, mod, sessions, scheduledHours } = exp;
          const t1 = state.teachers.find(t => t.id === asg.teacher1Id);
          const t2 = state.teachers.find(t => t.id === asg.teacher2Id);
          const errs = assignmentErrors.get(asg.id) || [];
          const hasErr = errs.length > 0;
          const isUnscheduled = sessions.length === 0;
          const plannedH = Number(asg.hoursInTerm) || scheduledHours || 0;
          const totalH = Number(asg.totalHours) || (mod ? mod.totalHours : plannedH) || plannedH;
          const displayModName = asg.moduleNameOverride || (mod ? mod.name : 'N/A');
          const chainedFirstH = (cls.level === 'TC' && asg.segments?.length)
            ? (Number(asg.segments[0].firstSessionHours) || 0) : 0;

          html += `<tr class="bg-white hover:bg-slate-50 transition ${hasErr ? 'bg-red-50/40' : isUnscheduled ? 'bg-indigo-50/20' : ''}">
            <td class="sticky-col ${hasErr ? 'bg-red-50' : isUnscheduled ? 'bg-indigo-50/40' : 'bg-white'} border-r border-slate-200 px-3 py-2">
              <div class="font-semibold text-slate-900 flex items-center gap-1.5">
                <span class="text-blue-700 shrink-0">${normalizeModuleCode(asg.moduleCodeOverride || (mod ? mod.code : ''))}</span>
                <span class="truncate max-w-[165px]" title="${displayModName}">${displayModName}</span>
                ${chainedFirstH > 0 && chainedFirstH < 4 ? `<span class="text-[9px] px-1 py-0.5 rounded bg-cyan-100 text-cyan-800 border border-cyan-200 font-bold shrink-0" title="Gối buổi đầu ${chainedFirstH}h vào buổi lẻ môn trước">Gối ${chainedFirstH}h</span>` : ''}
                ${hasErr ? `<span title="${errs.join('\n')}" class="text-red-600 shrink-0"><i data-lucide="alert-circle" class="w-3.5 h-3.5"></i></span>` : ''}
              </div>
              <div class="text-[11px] text-slate-500 mt-0.5">
                ${isUnscheduled
                  ? '<span class="text-indigo-600 font-medium">Chưa xếp tuần (bấm vào ô Tuần để đặt)</span>'
                  : `${formatVN(exp.startDate)} → ${formatVN(exp.endDate)}`}
              </div>
            </td>
            <td class="border-r border-slate-200 px-2.5 py-2">
              <div class="text-slate-800 font-medium truncate max-w-[165px]">
                ${t1 ? `${t1.name} ${t1.teacherType === 'kiem_chuc' ? '<span class="text-[9px] px-1 rounded bg-teal-100 text-teal-800">KC</span>' : ''}` : '<span class="text-amber-600 italic">Chưa chọn GV</span>'}
                ${asg.teacher2Id ? '<span class="text-[10px] text-slate-500">(Ca 1)</span>' : ''}
              </div>
              ${asg.room1 ? `<div class="text-[10px] text-slate-500">Phòng: ${asg.room1}</div>` : ''}
              ${t2 ? `<div class="text-slate-700 font-medium truncate max-w-[165px] mt-0.5 border-t border-slate-100 pt-0.5">${t2.name} <span class="text-[10px] text-slate-500">(Ca 2)</span> ${asg.room2 ? `• ${asg.room2}` : ''}</div>` : ''}
            </td>
            <td class="border-r border-slate-200 px-2 py-2 text-center">
              <div class="font-bold ${isUnscheduled ? 'text-indigo-700' : 'text-slate-900'}">${scheduledHours || plannedH}h</div>
              <div class="text-[10px] text-slate-400">Tổng ${totalH}h</div>
            </td>`;

          const displayModCode = normalizeModuleCode(asg.moduleCodeOverride || (mod ? mod.code : ''));
          weeks.forEach(w => {
            const wkSess = sessions.filter(s => s.monday === w.monday);
            const isTet = w.holidays.some(h => /tết nguyên đán/i.test(h.name || ''));
            const hasRealHol = w.holidays.some(h => !h.isMakeup && !isHolidayMakeupNote(h));
            const hasMakeupOnly = !isTet && !hasRealHol && w.holidays.some(h => h.isMakeup || isHolidayMakeupNote(h));
            const wkNote = (asg.weekNotes && asg.weekNotes[String(w.index)]) ? String(asg.weekNotes[String(w.index)]).trim() : '';
            const hasNote = Boolean(wkNote);
            const noteTitleAttr = escapeHtmlAttr(`Tuần T${w.index} • ${displayModCode} ${displayModName}`);
            const noteValAttr = escapeHtmlAttr(wkNote);
            const noteDotHtml = hasNote
              ? '<span class="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-violet-600 ring-1 ring-white pointer-events-none"></span>'
              : '';
            const noteEventAttrs = `data-week-note-cell="1" data-week-note="${noteValAttr}" data-week-note-title="${noteTitleAttr}" oncontextmenu="openAssignmentWeekNoteModal(event, '${asg.id}', ${w.index})" onmouseenter="showWeekNoteTooltip(event, this)" onmouseleave="hideWeekNoteTooltip()"`;

            if (!wkSess.length) {
              const emptyBg = isTet ? 'bg-rose-50/40' : hasRealHol ? 'bg-amber-50/40' : hasMakeupOnly ? 'bg-sky-50/40' : '';
              const emptyTitle = hasNote
                ? `Ghi chú tuần T${w.index}: ${wkNote} (Kích chuột phải để sửa)`
                : (isUnscheduled ? `Bấm để xếp bắt đầu từ Tuần T${w.index} • Chuột phải để ghi chú` : `Kích chuột phải để thêm ghi chú tuần T${w.index}`);
              html += `<td class="relative border-r border-slate-100 px-1 py-1 text-center ${emptyBg} ${hasNote ? 'ring-1 ring-inset ring-violet-300 bg-violet-50/30' : ''} ${isUnscheduled ? 'cursor-pointer hover:bg-indigo-100/70' : ''}"
                ${noteEventAttrs}
                ondragover="onGanttDragOver(event, '${asg.id}')"
                ondragleave="onGanttDragLeave(event)"
                ondrop="onGanttDrop(event, '${asg.id}', ${w.index})"
                ${isUnscheduled ? `onclick="quickPlaceAssignmentAtWeek('${asg.id}', ${w.index})"` : ''}
                title="${escapeHtmlAttr(emptyTitle)}">
                ${noteDotHtml}
                ${isTet ? '<span class="text-[9px] text-rose-400">Tết</span>' : (hasNote ? '<span class="text-[9px] text-violet-600 font-bold">📝</span>' : '')}
              </td>`;
            } else {
              const sumH = wkSess.reduce((acc, x) => acc + x.hours, 0);
              const shifts = [...new Set(wkSess.map(x => x.shift))].join('/');
              const isMorningOnly = shifts === 'S';
              const cellCls = hasErr
                ? 'bg-red-100 text-red-800 border-red-300'
                : isMorningOnly
                  ? 'bg-blue-100 text-blue-800 border-blue-300'
                  : 'bg-amber-100 text-amber-800 border-amber-300';
              const pillTitle = hasNote
                ? `${displayModCode} ${displayModName}: ${sumH}h (Ca ${shifts}) • Ghi chú: ${wkNote}`
                : `${displayModCode} ${displayModName}: ${sumH}h (Ca ${shifts}) — Kéo thả trượt tuần, bấm để sửa, chuột phải để ghi chú`;
              html += `<td class="relative border-r border-slate-100 p-1 text-center"
                ${noteEventAttrs}
                ondragover="onGanttDragOver(event, '${asg.id}')"
                ondragleave="onGanttDragLeave(event)"
                ondrop="onGanttDrop(event, '${asg.id}', ${w.index})">
                ${noteDotHtml}
                <button draggable="true"
                  ondragstart="onGanttDragStart(event, '${asg.id}', ${w.index})"
                  onclick="openAssignmentModal('${asg.id}')"
                  class="gantt-drag-pill w-full py-1 px-1 rounded border text-[11px] font-bold ${cellCls} ${hasNote ? 'ring-1 ring-violet-500' : ''} hover:opacity-85 transition"
                  title="${escapeHtmlAttr(pillTitle)}">
                  ${sumH}<span class="text-[9px] font-normal ml-0.5">${shifts}</span>
                </button>
              </td>`;
            }
          });

          html += `<td class="px-2 py-2 text-center whitespace-nowrap">
            <button onclick="openAssignmentModal('${asg.id}')" title="Sửa phân công" class="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 transition"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
            <button onclick="deleteAssignment('${asg.id}')" title="Xóa phân công" class="p-1.5 rounded-lg hover:bg-red-50 text-red-600 transition"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
          </td></tr>`;
        });
      });

      const matchedExpanded = expandedList.filter(e =>
        (!fClass || e.asg.classId === fClass)
        && (!fTeacher || e.asg.teacher1Id === fTeacher || e.asg.teacher2Id === fTeacher)
        && matchesTeacherTypeFilter(e.asg, fType)
      );
      const grandTotalHours = matchedExpanded.reduce((s, e) => s + e.scheduledHours, 0);
      html += `<tr class="bg-blue-950 text-white font-bold border-t-2 border-blue-400">
        <td class="sticky-col bg-blue-950 border-r border-blue-800 px-3 py-2.5">TỔNG GIỜ GIẢNG / TUẦN</td>
        <td class="bg-blue-950 border-r border-blue-800 px-2.5 py-2.5 text-[11px] text-blue-200">${fType === 'kiem_chuc' ? 'Lọc: GV Kiêm chức' : fType === 'co_huu' ? 'Lọc: GV Cơ hữu' : 'Toàn Khoa'}</td>
        <td class="border-r border-blue-800 px-2 py-2.5 text-center text-amber-300">${grandTotalHours}h</td>`;
      weeks.forEach(w => {
        let wkGrand = 0;
        matchedExpanded.forEach(e => {
          e.sessions.forEach(s => { if (s.monday === w.monday) wkGrand += s.hours; });
        });
        html += `<td class="border-r border-blue-800 px-1 py-2.5 text-center text-[11px] ${wkGrand ? 'text-amber-300 font-bold' : 'text-blue-400'}">${wkGrand || ''}</td>`;
      });
      html += `<td class="px-2 py-2.5 text-center text-[11px] text-blue-200">${renderedRows} môn</td></tr>`;

      html += `</tbody></table>`;
      container.innerHTML = html;
      container.scrollLeft = prevScrollLeft;
      container.scrollTop = prevScrollTop;
    }

    /* ---------- PRINT & EXCEL FORMS: KHGD Ki 1 26-27 (2), KHGD Kiêm chức, TH KH GV (Mẫu 02) ---------- */
    function buildFacultyPlanMatrixData(filterMode = 'all') {
      const { expandedList, weeks } = computedCache;
      const monthGroups = [];
      weeks.forEach(w => {
        const dt = parseISO(w.monday);
        const endDt = addDays(dt, 5);
        const label = `${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
        w._fromDay = dt.getDate();
        w._toDay = endDt.getDate();
        w._isTet = w.holidays.some(h => /tết nguyên đán/i.test(h.name || ''));
        if (!monthGroups.length || monthGroups[monthGroups.length - 1].label !== label) {
          monthGroups.push({ label, span: 1 });
        } else {
          monthGroups[monthGroups.length - 1].span++;
        }
      });

      const classGroups = [];
      getActiveClasses().forEach(cls => {
        const rawItems = expandedList.filter(e => e.asg.classId === cls.id);
        const rowsExpanded = [];
        rawItems.forEach(exp => {
          const { asg } = exp;
          const t1 = state.teachers.find(x => x.id === asg.teacher1Id);
          const t2 = state.teachers.find(x => x.id === asg.teacher2Id);
          const checkType = (tObj) => {
            if (filterMode === 'all') return true;
            if (!tObj) return false;
            return tObj.teacherType === filterMode;
          };
          if (t2) {
            if (checkType(t1)) rowsExpanded.push({ ...exp, _caLabel: ' (Ca1)', _teacherId: asg.teacher1Id });
            if (checkType(t2)) rowsExpanded.push({ ...exp, _caLabel: ' (Ca2)', _teacherId: asg.teacher2Id });
          } else {
            if (checkType(t1)) rowsExpanded.push({ ...exp, _caLabel: '', _teacherId: asg.teacher1Id });
          }
        });
        if (!rowsExpanded.length) return;
        classGroups.push({ cls, items: rowsExpanded });
      });
      return { weeks, monthGroups, classGroups };
    }

    function renderPlanPrintForm(filterMode = null) {
      const mode = filterMode || (document.getElementById('filterPlanTeacherType')?.value || 'all');
      const { weeks, monthGroups, classGroups } = buildFacultyPlanMatrixData(mode);
      const s = state.settings;
      const getTeacherShort = (tid) => {
        const t = state.teachers.find(x => x.id === tid);
        if (!t) return '';
        return t.shortName || t.name.split(' ').pop();
      };
      const titleSuffix = mode === 'kiem_chuc' ? ' (GIÁO VIÊN KIÊM CHỨC)' : mode === 'co_huu' ? ' (GIÁO VIÊN CƠ HỮU)' : '';

      let html = `<div class="plan-print-paper">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px;">
          <div style="text-align:center;width:32%;font-size:11px;line-height:1.3;">
            <div style="font-weight:700;text-transform:uppercase;">${s.schoolName}</div>
            <div style="font-weight:700;text-transform:uppercase;text-decoration:underline;">${s.deptName}</div>
          </div>
          <div style="text-align:center;width:44%;line-height:1.3;">
            <div style="font-size:15px;font-weight:700;text-transform:uppercase;">KẾ HOẠCH GIẢNG DẠY${titleSuffix}</div>
            <div style="font-size:12px;font-weight:700;text-transform:uppercase;">${s.termName}</div>
          </div>
          <div style="width:24%;"></div>
        </div>
        <table>
          <thead>
            <tr>
              <th rowspan="4" style="width:36px;">TT / Kì</th>
              <th rowspan="4" style="width:44px;">Mã MH/MĐ</th>
              <th rowspan="4" style="min-width:135px;">MÔN HỌC</th>
              <th rowspan="4" style="min-width:86px;">Lớp / Sĩ số</th>
              <th rowspan="4" style="width:48px;">G.Viên</th>
              <th rowspan="4" style="width:44px;">Số giờ</th>
              ${monthGroups.map(mg => `<th colspan="${mg.span}">${mg.label}</th>`).join('')}
              <th rowspan="4" style="width:38px;">Tổng cộng</th>
            </tr>
            <tr>${weeks.map(w => `<th>${w.index}</th>`).join('')}</tr>
            <tr>${weeks.map(w => `<th>${w._fromDay}</th>`).join('')}</tr>
            <tr>${weeks.map(w => `<th>${w._toDay}</th>`).join('')}</tr>
          </thead>
          <tbody>`;

      if (!classGroups.length) {
        html += `<tr><td colspan="${weeks.length + 7}" style="text-align:center;padding:14px;font-style:italic;">Không có dữ liệu phân công phù hợp bộ lọc.</td></tr>`;
      }

      classGroups.forEach((grp, gIdx) => {
        const { cls, items } = grp;
        const clsLabel = cls.studentCount ? `${cls.code} (${cls.studentCount})` : cls.code;
        const markers = getClassWeekMarkers(cls.id);
        const clsTotal = items.reduce((acc, e) => acc + e.scheduledHours, 0);
        const clsWkCells = weeks.map(w => {
          if (w._isTet) return 'Tết';
          let sum = 0;
          items.forEach(e => e.sessions.forEach(ss => { if (ss.monday === w.monday) sum += ss.hours; }));
          return sum || markers[String(w.index)] || '';
        });

        html += `<tr class="cls-sum-row">
          <td style="text-align:center;">${gIdx + 1}</td>
          <td colspan="3" style="text-align:left;padding-left:6px;">${clsLabel}</td>
          <td style="text-align:center;">${cls.homeroomTeacher || ''}</td>
          <td style="text-align:center;">${clsTotal}</td>
          ${clsWkCells.map(v => `<td style="text-align:center;">${v}</td>`).join('')}
          <td style="text-align:center;">${clsTotal}</td>
        </tr>`;

        items.forEach((exp, idx) => {
          const { asg, mod, sessions, scheduledHours, _caLabel, _teacherId } = exp;
          const shifts = [...new Set(sessions.map(x => x.shift))].join('+');
          const gvText = getTeacherShort(_teacherId);
          const hrsDisp = (asg.totalHours && scheduledHours !== asg.totalHours) ? `${scheduledHours}/${asg.totalHours}` : `${scheduledHours}`;
          const rowWk = weeks.map(w => {
            if (w._isTet) return 'Tết';
            const sum = sessions.filter(ss => ss.monday === w.monday).reduce((a, b) => a + b.hours, 0);
            return sum || '';
          });
          const kiText = asg.kiLabel || (asg.semester ? `${idx + 1} ${asg.semester}` : `${idx + 1}`);
          html += `<tr>
            <td style="text-align:center;">${kiText}</td>
            <td style="text-align:center;">${asg.moduleCodeOverride || mod?.code || ''}</td>
            <td style="text-align:left;">${asg.moduleNameOverride || mod?.name || ''}${_caLabel}</td>
            <td style="text-align:center;">${cls.code}${shifts ? ' (' + shifts + ')' : ''}</td>
            <td style="text-align:center;">${gvText}</td>
            <td style="text-align:center;">${hrsDisp}</td>
            ${rowWk.map(v => `<td style="text-align:center;">${v}</td>`).join('')}
            <td style="text-align:center;font-weight:700;">${scheduledHours}</td>
          </tr>`;
        });
      });

      const grandAll = classGroups.reduce((s, g) => s + g.items.reduce((a, e) => a + e.scheduledHours, 0), 0);
      html += `<tr class="cls-sum-row">
        <td colspan="5" style="text-align:center;">TỔNG CỘNG GIỜ GIẢNG${titleSuffix}</td>
        <td style="text-align:center;">${grandAll}</td>
        ${weeks.map(w => {
          let sum = 0;
          classGroups.forEach(g => g.items.forEach(e => e.sessions.forEach(ss => { if (ss.monday === w.monday) sum += ss.hours; })));
          return `<td style="text-align:center;">${sum || ''}</td>`;
        }).join('')}
        <td style="text-align:center;">${grandAll}</td>
      </tr></tbody></table>
        ${renderPrintSignatureBlock(s, 11, 48, 16)}
      </div>`;
      document.getElementById('planPrintContainer').innerHTML = html;
    }

    function printFacultyPlanForm(filterMode = null) {
      renderPlanPrintForm(filterMode);
      document.body.classList.add('printing-plan');
      setTimeout(() => {
        window.print();
        setTimeout(() => document.body.classList.remove('printing-plan'), 300);
      }, 100);
    }


