/* Kế hoạch coi thi, chấm thi */
    /* =========================================================================
       TAB: KẾ HOẠCH COI, CHẤM THI (EXAM SCHEDULING + CROSS-CHECK + EXCEL)
       ========================================================================= */
    const EXAM_TYPES = {
      tich_hop: { label: 'Tích hợp', hours: 4, slots: ['7h00 - 11h00', '13h00 - 17h00'] },
      ly_thuyet: { label: 'LT', fullLabel: 'Lý thuyết', hours: 2, slots: ['7h00 - 9h00', '9h00 - 11h00', '13h00 - 15h00', '15h00 - 17h00'] },
      thuc_hanh: { label: 'TH', fullLabel: 'Thực hành', hours: 4, slots: ['7h00 - 11h00', '13h00 - 17h00'] }
    };

    function getExamTypeInfo(type) {
      return EXAM_TYPES[type] || EXAM_TYPES.tich_hop;
    }

    let activeExamMonth = '';

    function getExamMonthKey(ex) {
      if (ex?.examMonth) return String(ex.examMonth).slice(0, 7);
      if (ex?.date && String(ex.date).length >= 7) return String(ex.date).slice(0, 7);
      return '';
    }

    function formatExamMonthLabel(ym) {
      if (!ym || !ym.includes('-')) return 'Chưa rõ tháng';
      const [y, m] = ym.split('-');
      return `Tháng ${m}/${y}`;
    }

    function getExamCategoryBadge(cat) {
      const map = {
        thi_lai: '<span class="ml-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">Thi lại</span>',
        tn_lt: '<span class="ml-1 px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold">TN LT</span>',
        tn_th: '<span class="ml-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">TN TH</span>'
      };
      return map[cat] || '';
    }

    function selectExamMonth(ym) {
      activeExamMonth = ym || '';
      renderExamsTab();
      if (window.lucide) lucide.createIcons();
    }

    function getExamProctorHours(ex) {
      if (ex && ex.proctorHours !== undefined && ex.proctorHours !== null && ex.proctorHours !== '') {
        return Number(ex.proctorHours) || 0;
      }
      return getExamTypeInfo(ex?.examType).hours;
    }

    function getExamStudentCount(ex) {
      if (ex && Number(ex.studentCount) > 0) return Number(ex.studentCount);
      const cls = (state.classes || []).find(c => c.id === ex?.classId);
      return cls ? (Number(cls.studentCount) || 0) : 0;
    }

    function parseExamTimeSlot(slot) {
      const s = String(slot || '').trim();
      const m = s.match(/(\d{1,2})h(\d{2})?\s*-\s*(\d{1,2})h(\d{2})?/i);
      if (!m) return { startMin: 420, endMin: 660, shift: 'S' };
      const sh = parseInt(m[1], 10), sm = parseInt(m[2] || '0', 10);
      const eh = parseInt(m[3], 10), em = parseInt(m[4] || '0', 10);
      const startMin = sh * 60 + sm;
      const endMin = eh * 60 + em;
      const shift = startMin < 12 * 60 ? 'S' : 'C';
      return { startMin, endMin, shift };
    }

    function examIntervalsOverlap(slotA, slotB) {
      const a = parseExamTimeSlot(slotA);
      const b = parseExamTimeSlot(slotB);
      return a.startMin < b.endMin && b.startMin < a.endMin;
    }

    function normalizeRoomKey(room) {
      return String(room || '').trim().toUpperCase().replace(/\s+/g, '');
    }

    function computeExamConflicts(examsList = state.exams || []) {
      const expandedList = (computedCache && computedCache.expandedList) ? computedCache.expandedList : [];
      const conflicts = [];
      const byExamId = {};
      const addConf = (examId, type, severity, message, extra = {}) => {
        const item = { examId, type, severity, message, ...extra };
        conflicts.push(item);
        if (!byExamId[examId]) byExamId[examId] = [];
        byExamId[examId].push(item);
      };

      // Build teaching day lookup: date -> array of teaching sessions
      const teachByDate = {};
      expandedList.forEach(exp => {
        (exp.sessions || []).forEach(d => {
          if (!teachByDate[d.date]) teachByDate[d.date] = [];
          teachByDate[d.date].push({ exp, day: d });
        });
      });

      examsList.forEach(ex => {
        if (!ex.date) return;
        const cls = state.classes.find(c => c.id === ex.classId);
        const clsCode = cls ? cls.code : ex.classId;
        const modTitle = `${ex.moduleCode ? ex.moduleCode + '. ' : ''}${ex.moduleName || ''}`.trim();
        const slotInfo = parseExamTimeSlot(ex.timeSlot);
        const shiftLabel = slotInfo.shift === 'S' ? 'Sáng' : 'Chiều';
        const teachDayList = teachByDate[ex.date] || [];

        // 1. Check proctor1 & proctor2 against teaching schedule
        const proctors = [ex.proctor1Id, ex.proctor2Id].filter((v, i, a) => v && a.indexOf(v) === i);
        proctors.forEach(pid => {
          const tObj = state.teachers.find(t => t.id === pid);
          const tName = tObj ? tObj.name : pid;
          teachDayList.forEach(({ exp, day }) => {
            if (isCdInternshipManagement(exp.asg, exp.cls, exp.mod)) return;
            const shiftsMatch = day.shift === slotInfo.shift || String(day.shift || '').includes(slotInfo.shift) || day.shift === 'S+C';
            if (!shiftsMatch) return;
            if (exp.asg.teacher1Id === pid || exp.asg.teacher2Id === pid) {
              const tCls = exp.cls ? exp.cls.code : '';
              const tMod = exp.mod ? exp.mod.name : (exp.asg.moduleNameOverride || '');
              addConf(ex.id, 'teacher_teaching', 'error',
                `GV ${tName} trùng lịch giảng dạy: vừa coi thi ${clsCode} (${modTitle}, ${ex.timeSlot}) vừa dạy lớp ${tCls} (${tMod}) buổi ${shiftLabel} ngày ${formatVN(ex.date)}.`);
            }
          });
        });

        // 2. Check class against teaching schedule
        const sibs = getShiftSiblingClasses(ex.classId);
        const relatedClassIds = new Set([ex.classId, sibs.base?.id, sibs.ca1?.id, sibs.ca2?.id].filter(Boolean));
        teachDayList.forEach(({ exp, day }) => {
          const shiftsMatch = day.shift === slotInfo.shift || String(day.shift || '').includes(slotInfo.shift) || day.shift === 'S+C';
          if (!shiftsMatch) return;
          if (relatedClassIds.has(exp.asg.classId)) {
            const tMod = exp.mod ? exp.mod.name : (exp.asg.moduleNameOverride || '');
            addConf(ex.id, 'class_teaching', 'error',
              `Lớp ${clsCode} trùng lịch học: đang có tiết học môn "${tMod}" buổi ${shiftLabel} ngày ${formatVN(ex.date)} trùng giờ thi ${ex.timeSlot}.`);
          }
        });

        // 3. Check exam date vs subject endDate in teaching plan
        const normModName = canonicalModuleName(ex.moduleName || '').toLowerCase();
        const matchedExp = expandedList.find(e => {
          if (e.asg.classId !== ex.classId) return false;
          const eName = canonicalModuleName(e.asg.moduleNameOverride || (e.mod ? e.mod.name : '')).toLowerCase();
          return (ex.moduleId && e.asg.moduleId === ex.moduleId) || (normModName && eName === normModName);
        });
        if (matchedExp && matchedExp.endDate && ex.date < matchedExp.endDate) {
          addConf(ex.id, 'early_exam', 'warn',
            `Lớp ${clsCode} (${modTitle}): Ngày thi ${formatVN(ex.date)} sớm hơn ngày kết thúc học phần (${formatVN(matchedExp.endDate)}).`);
        }
      });

      // 4. Pairwise exam checks: proctor overlap & same room/time combined exam
      for (let i = 0; i < examsList.length; i++) {
        for (let j = i + 1; j < examsList.length; j++) {
          const a = examsList[i], b = examsList[j];
          if (!a.date || !b.date || a.date !== b.date) continue;
          if (!examIntervalsOverlap(a.timeSlot, b.timeSlot)) continue;

          const clsA = state.classes.find(c => c.id === a.classId)?.code || a.classId;
          const clsB = state.classes.find(c => c.id === b.classId)?.code || b.classId;
          const roomA = normalizeRoomKey(a.room);
          const roomB = normalizeRoomKey(b.room);
          const sameRoom = Boolean(roomA && roomB && roomA === roomB);
          const sameSlot = String(a.timeSlot || '').trim() === String(b.timeSlot || '').trim();
          const isExplicitCombined = Boolean(
            a.isCombined || b.isCombined ||
            a.combinedWithExamId === b.id || b.combinedWithExamId === a.id ||
            /thi\s*gh[eé]p/i.test(a.note || '') || /thi\s*gh[eé]p/i.test(b.note || '')
          );

          if (sameRoom && sameSlot && !isExplicitCombined) {
            addConf(a.id, 'room_combine_suggest', 'warn',
              `Cùng phòng ${a.room} & cùng giờ ${a.timeSlot} (${formatVN(a.date)}) giữa ${clsA} (${a.moduleName}) và ${clsB} (${b.moduleName}) — Chưa ghi chú thi ghép.`,
              { pairId: b.id });
            addConf(b.id, 'room_combine_suggest', 'warn',
              `Cùng phòng ${b.room} & cùng giờ ${b.timeSlot} (${formatVN(b.date)}) giữa ${clsB} (${b.moduleName}) và ${clsA} (${a.moduleName}) — Chưa ghi chú thi ghép.`,
              { pairId: a.id });
          } else if (sameRoom && !sameSlot) {
            addConf(a.id, 'room_overlap', 'error',
              `Trùng phòng thi ${a.room} ngày ${formatVN(a.date)}: ${clsA} (${a.timeSlot}) chồng giờ với ${clsB} (${b.timeSlot}).`);
            addConf(b.id, 'room_overlap', 'error',
              `Trùng phòng thi ${b.room} ngày ${formatVN(b.date)}: ${clsB} (${b.timeSlot}) chồng giờ với ${clsA} (${a.timeSlot}).`);
          }

          // Proctor conflict across two exams (allowed if combined in same room & same slot)
          const pA = [a.proctor1Id, a.proctor2Id].filter(Boolean);
          const pB = [b.proctor1Id, b.proctor2Id].filter(Boolean);
          const sharedProctors = pA.filter(id => pB.includes(id));
          if (sharedProctors.length && !(sameRoom && sameSlot && isExplicitCombined)) {
            sharedProctors.forEach(pid => {
              const tName = state.teachers.find(t => t.id === pid)?.name || pid;
              const msg = `GV ${tName} bị xếp coi thi trùng giờ ngày ${formatVN(a.date)}: ${clsA} (${a.timeSlot}, phòng ${a.room || '?'}) và ${clsB} (${b.timeSlot}, phòng ${b.room || '?'}).`;
              addConf(a.id, 'proctor_overlap', 'error', msg);
              addConf(b.id, 'proctor_overlap', 'error', msg);
            });
          }
        }
      }

      return { conflicts, byExamId };
    }

    function markExamsCombined(idA, idB) {
      const a = (state.exams || []).find(x => x.id === idA);
      const b = (state.exams || []).find(x => x.id === idB);
      if (!a || !b) return;
      const clsA = state.classes.find(c => c.id === a.classId)?.code || '';
      const clsB = state.classes.find(c => c.id === b.classId)?.code || '';
      a.isCombined = true;
      a.combinedWithExamId = b.id;
      b.isCombined = true;
      b.combinedWithExamId = a.id;
      const noteA = `Thi ghép với ${clsB}${b.moduleName ? ' (' + b.moduleName + ')' : ''}`;
      const noteB = `Thi ghép với ${clsA}${a.moduleName ? ' (' + a.moduleName + ')' : ''}`;
      if (!a.note || !/thi\s*gh[eé]p/i.test(a.note)) a.note = a.note ? `${a.note}; ${noteA}` : noteA;
      if (!b.note || !/thi\s*gh[eé]p/i.test(b.note)) b.note = b.note ? `${b.note}; ${noteB}` : noteB;
      saveState();
      renderExamsTab();
      if (window.lucide) lucide.createIcons();
      showToast(`Đã ghi chú thi ghép cho ${clsA} và ${clsB}!`, 'success');
    }

    function getNextWorkdayISO(iso) {
      if (!iso) return '';
      const baseYr = parseISO(iso).getFullYear();
      const holidaySet = new Set(getHolidayMap([baseYr - 1, baseYr, baseYr + 1]).keys());
      let d = parseISO(iso);
      for (let i = 0; i < 30; i++) {
        d.setDate(d.getDate() + 1);
        const dow = d.getDay();
        const curIso = formatISO(d);
        if (dow !== 0 && dow !== 6 && !holidaySet.has(curIso)) return curIso;
      }
      return formatISO(d);
    }

    function syncExamsFromPlan() {
      if (!Array.isArray(state.exams)) state.exams = [];
      const expandedList = (computedCache && computedCache.expandedList) ? computedCache.expandedList : [];
      const activeIds = new Set(getActiveClasses().map(c => c.id));
      let added = 0;
      expandedList.forEach(exp => {
        const asg = exp.asg;
        if (!activeIds.has(asg.classId)) return;
        const modCode = asg.moduleCodeOverride || (exp.mod ? exp.mod.code : '');
        const modName = asg.moduleNameOverride || (exp.mod ? exp.mod.name : '');
        const normName = canonicalModuleName(modName).toLowerCase();
        const exists = state.exams.some(ex =>
          ex.classId === asg.classId &&
          (canonicalModuleName(ex.moduleName).toLowerCase() === normName || (modCode && ex.moduleCode && ex.moduleCode.replace(/\s+/g, '').toLowerCase() === modCode.replace(/\s+/g, '').toLowerCase()))
        );
        if (exists) return;
        const isMH = /^MH/i.test(modCode.trim());
        const examType = isMH ? 'ly_thuyet' : 'tich_hop';
        const defaultSlot = examType === 'ly_thuyet' ? '7h00 - 9h00' : '7h00 - 11h00';
        const teachRoom = asg.room1 || getTeacherDefaultRoom(asg.teacher1Id) || '';
        const defaultExamRoom = examType === 'ly_thuyet'
          ? (THEORY_ROOMS.includes(teachRoom) ? teachRoom : '406-T3')
          : teachRoom;
        state.exams.push({
          id: 'ex_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
          classId: asg.classId,
          moduleId: asg.moduleId || '',
          moduleCode: modCode,
          moduleName: modName,
          examType,
          date: exp.endDate ? getNextWorkdayISO(exp.endDate) : '',
          timeSlot: defaultSlot,
          room: defaultExamRoom,
          numPapers: 4,
          questionTeacherId: asg.teacher1Id || '',
          questionNote: '',
          proctor1Id: asg.teacher1Id || '',
          proctor2Id: asg.teacher2Id || '',
          grader1Id: asg.teacher1Id || '',
          grader2Id: asg.teacher2Id || '',
          combinedWithExamId: '',
          isCombined: false,
          note: ''
        });
        added++;
      });
      if (added > 0) {
        saveState();
        renderExamsTab();
        if (window.lucide) lucide.createIcons();
        showToast(`Đã lấy ${added} môn thi từ Kế hoạch giảng dạy! Hãy kiểm tra ngày thi, phòng thi và GV coi thi.`, 'success');
      } else {
        showToast('Tất cả các môn trong Kế hoạch giảng dạy đã có ở Kế hoạch coi, chấm thi.', 'info');
      }
    }

    function getGroupedExams(filteredExams) {
      const classOrder = new Map();
      (state.classes || []).forEach((c, idx) => classOrder.set(c.id, idx));
      const groupsMap = new Map();
      filteredExams.forEach(ex => {
        if (!groupsMap.has(ex.classId)) groupsMap.set(ex.classId, []);
        groupsMap.get(ex.classId).push(ex);
      });
      return [...groupsMap.entries()]
        .sort((a, b) => (classOrder.get(a[0]) ?? 9999) - (classOrder.get(b[0]) ?? 9999))
        .map(([classId, list]) => {
          const foundCls = state.classes.find(c => c.id === classId);
          const fallbackCode = list[0]?.classCodeOverride || classId;
          const fallbackStu = list[0]?.studentCount || 0;
          return {
            cls: foundCls || { id: classId, code: fallbackCode, name: fallbackCode, studentCount: fallbackStu },
            exams: list.sort((x, y) => (x.date || '9999').localeCompare(y.date || '9999') || String(x.moduleCode || '').localeCompare(String(y.moduleCode || '')))
          };
        });
    }

    function updateExamPrintMeta() {
      const tEl = document.getElementById('examPlanTitleInput');
      const rEl = document.getElementById('examPlanRefInput');
      if (tEl) state.settings.examPlanTitle = tEl.value.trim();
      if (rEl) state.settings.examPlanRef = rEl.value.trim();
      saveState();
    }

    function getExamPrintTitle() {
      return state.settings.examPlanTitle || 'KẾ HOẠCH TỔ CHỨC THI KẾT THÚC MÔN HỌC/MÔ-ĐUN';
    }

    function getExamPrintRef() {
      return state.settings.examPlanRef || '(Kèm theo Kế hoạch số ....../KH-VHQN ngày ... tháng ... năm ... của Trường Cao đẳng Việt - Hàn Quảng Ninh)';
    }

    function formatQuestionAuthorHtml(ex, getTName) {
      const tName = getTName(ex.questionTeacherId);
      const qNote = String(ex.questionNote || '').trim();
      if (tName && qNote) return `<div>${tName}</div><div style="font-size:11px; font-style:italic; color:#475569;">(${qNote})</div>`;
      if (qNote) return `<div style="font-style:italic;">${qNote}</div>`;
      return tName;
    }

    function formatQuestionAuthorText(ex, getTName) {
      const tName = getTName(ex.questionTeacherId);
      const qNote = String(ex.questionNote || '').trim();
      if (tName && qNote) return `${tName}\n(${qNote})`;
      if (qNote) return qNote;
      return tName;
    }

    function renderExamsTab() {
      if (!Array.isArray(state.exams)) state.exams = [];
      const tInput = document.getElementById('examPlanTitleInput');
      const rInput = document.getElementById('examPlanRefInput');
      if (tInput && document.activeElement !== tInput) tInput.value = getExamPrintTitle();
      if (rInput && document.activeElement !== rInput) rInput.value = getExamPrintRef();
      const fClassEl = document.getElementById('examFilterClass');
      const fTeacherEl = document.getElementById('examFilterTeacher');
      const fTypeEl = document.getElementById('examFilterType');
      const searchEl = document.getElementById('examSearchInput');
      if (!fClassEl) return;

      const prevClass = fClassEl.value;
      const prevTeacher = fTeacherEl.value;
      const activeCls = getActiveClasses();
      fClassEl.innerHTML = `<option value="">Tất cả các lớp (${activeCls.length})</option>` +
        activeCls.map(c => `<option value="${c.id}" ${prevClass === c.id ? 'selected' : ''}>${c.code}</option>`).join('');
      fTeacherEl.innerHTML = `<option value="">Tất cả giáo viên</option>` +
        (state.teachers || []).map(t => `<option value="${t.id}" ${prevTeacher === t.id ? 'selected' : ''}>${t.name}</option>`).join('');

      // Render Month Pill Tabs dynamically from state.exams
      const monthCounts = {};
      (state.exams || []).forEach(ex => {
        const mk = getExamMonthKey(ex);
        if (mk) monthCounts[mk] = (monthCounts[mk] || 0) + 1;
      });
      const sortedMonths = Object.keys(monthCounts).sort();
      if (activeExamMonth && !monthCounts[activeExamMonth]) activeExamMonth = '';
      const monthTabsEl = document.getElementById('examMonthTabs');
      if (monthTabsEl) {
        const pillCls = (act) => act
          ? 'px-2.5 py-1 rounded-full text-xs font-bold bg-blue-600 text-white shadow-sm transition'
          : 'px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition';
        monthTabsEl.innerHTML = `<span class="text-[11px] font-semibold text-slate-500 mr-1">Tháng thi:</span>` +
          `<button type="button" onclick="selectExamMonth('')" class="${pillCls(!activeExamMonth)}">Tất cả (${state.exams.length})</button>` +
          sortedMonths.map(ym => `<button type="button" onclick="selectExamMonth('${ym}')" class="${pillCls(activeExamMonth === ym)}">${formatExamMonthLabel(ym)} (${monthCounts[ym]})</button>`).join('');
      }

      const fCatEl = document.getElementById('examFilterCategory');
      const fCat = fCatEl ? fCatEl.value : '';
      const fClass = fClassEl.value;
      const fTeacher = fTeacherEl.value;
      const fType = fTypeEl.value;
      const q = (searchEl.value || '').trim().toLowerCase();

      const filtered = state.exams.filter(ex => {
        if (activeExamMonth && getExamMonthKey(ex) !== activeExamMonth) return false;
        if (fCat && (ex.examCategory || 'ket_thuc') !== fCat) return false;
        if (fClass && ex.classId !== fClass) return false;
        if (fTeacher && ![ex.questionTeacherId, ex.proctor1Id, ex.proctor2Id, ex.grader1Id, ex.grader2Id].includes(fTeacher)) return false;
        if (fType && ex.examType !== fType) return false;
        if (q) {
          const cls = state.classes.find(c => c.id === ex.classId);
          const hay = `${cls ? cls.code : (ex.classCodeOverride || '')} ${ex.moduleCode || ''} ${ex.moduleName || ''} ${ex.room || ''} ${ex.note || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      window.__lastFilteredExams = filtered;

      const { conflicts, byExamId } = computeExamConflicts(filtered);
      const errCount = conflicts.filter(c => c.severity === 'error').length;
      const warnCount = conflicts.filter(c => c.severity === 'warn').length;
      const totalExamHours = filtered.reduce((s, ex) => s + getExamProctorHours(ex), 0);

      // Render cross-check box
      const uniqueConfMsgs = [];
      const seenMsg = new Set();
      conflicts.forEach(c => {
        const key = c.type === 'room_combine_suggest'
          ? [c.examId, c.pairId].sort().join('|')
          : `${c.type}|${c.message}`;
        if (!seenMsg.has(key)) {
          seenMsg.add(key);
          uniqueConfMsgs.push(c);
        }
      });

      const crossBox = document.getElementById('examCrossCheckBox');
      if (uniqueConfMsgs.length === 0) {
        crossBox.innerHTML = `
          <div class="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div class="flex items-center gap-2 text-emerald-900 font-semibold">
              <i data-lucide="shield-check" class="w-4 h-4 text-emerald-600"></i>
              Kiểm tra chéo Kế hoạch giảng dạy ↔ Kế hoạch coi thi: Không phát hiện xung đột!
            </div>
            <div class="text-emerald-800 font-medium">Hiển thị: <strong>${filtered.length}</strong> lịch thi • <strong>${totalExamHours}</strong> giờ coi thi${activeExamMonth ? ` (${formatExamMonthLabel(activeExamMonth)})` : ''}</div>
          </div>`;
      } else {
        crossBox.innerHTML = `
          <div class="bg-white border ${errCount > 0 ? 'border-red-300' : 'border-amber-300'} rounded-xl p-3 space-y-2 shadow-sm">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div class="font-bold ${errCount > 0 ? 'text-red-800' : 'text-amber-800'} flex items-center gap-1.5">
                <i data-lucide="alert-triangle" class="w-4 h-4"></i>
                Kiểm tra chéo phát hiện: ${errCount} xung đột trùng lịch • ${warnCount} lưu ý / gợi ý thi ghép
              </div>
              <div class="text-slate-600 font-medium">Hiển thị: <strong>${filtered.length}</strong> lịch thi • <strong>${totalExamHours}</strong> giờ coi thi${activeExamMonth ? ` (${formatExamMonthLabel(activeExamMonth)})` : ''}</div>
            </div>
            <div class="max-h-44 overflow-y-auto custom-scroll space-y-1.5">
              ${uniqueConfMsgs.map(c => `
                <div class="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs ${c.severity === 'error' ? 'bg-red-50 text-red-900 border border-red-200' : 'bg-amber-50 text-amber-900 border border-amber-200'}">
                  <span>${c.severity === 'error' ? '⛔' : '⚠️'} ${c.message}</span>
                  <div class="flex items-center gap-1.5 shrink-0">
                    ${c.type === 'room_combine_suggest' && c.pairId ? `<button onclick="markExamsCombined('${c.examId}', '${c.pairId}')" class="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold">Ghi chú thi ghép</button>` : ''}
                    <button onclick="openExamModal('${c.examId}')" class="px-2 py-0.5 rounded bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-[11px] font-semibold">Sửa lịch</button>
                  </div>
                </div>`).join('')}
            </div>
          </div>`;
      }

      // Render main exam table matching official form
      const grouped = getGroupedExams(filtered);
      const tbody = document.getElementById('examsTableTbody');
      const getTName = (tid) => (state.teachers || []).find(t => t.id === tid)?.name || '';

      if (!grouped.length) {
        tbody.innerHTML = `<tr><td colspan="13" class="px-4 py-8 text-center text-slate-400 italic">Chưa có lịch coi, chấm thi nào. Nhấn <strong>"Lấy từ KH giảng dạy"</strong> hoặc <strong>"Thêm lịch thi"</strong> để bắt đầu.</td></tr>`;
      } else {
        let html = `
          <tr class="bg-blue-50/80 font-bold text-slate-900">
            <td class="px-2 py-2 text-center border border-slate-300">I</td>
            <td colspan="12" class="px-3 py-2 border border-slate-300 uppercase">${state.settings.deptName || 'KHOA ĐIỆN - ĐIỆN TỬ'}</td>
          </tr>`;
        grouped.forEach((grp, gIdx) => {
          const clsNum = gIdx + 1;
          html += `
            <tr class="bg-slate-100/90 font-bold text-slate-900">
              <td class="px-2 py-2 text-center border border-slate-300">${clsNum}</td>
              <td colspan="12" class="px-3 py-2 border border-slate-300">${grp.cls.code} <span class="font-normal text-slate-500 text-[11px] ml-2">(Sĩ số: ${Number(grp.cls.studentCount) || 0} HS/SV)</span></td>
            </tr>`;
          grp.exams.forEach((ex, eIdx) => {
            const subNum = `${clsNum}.${eIdx + 1}`;
            const stu = getExamStudentCount(ex);
            const tInfo = getExamTypeInfo(ex.examType);
            const pHours = getExamProctorHours(ex);
            const confs = byExamId[ex.id] || [];
            const hasErr = confs.some(c => c.severity === 'error');
            const hasWarn = confs.some(c => c.severity === 'warn');
            const rowBg = hasErr ? 'bg-red-50/50' : hasWarn ? 'bg-amber-50/40' : 'bg-white';
            const modLabel = `${ex.moduleCode ? ex.moduleCode + '. ' : ''}${ex.moduleName || ''}`;
            const confBadge = hasErr
              ? `<div class="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-100 text-red-800 text-[10px] font-bold" title="${confs.map(x => x.message).join('\n')}">⛔ Trùng lịch (${confs.filter(x => x.severity === 'error').length})</div>`
              : hasWarn
                ? `<div class="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold" title="${confs.map(x => x.message).join('\n')}">⚠️ Lưu ý</div>`
                : '';

            html += `
              <tr class="${rowBg} hover:bg-slate-50/80">
                <td rowspan="2" class="px-2 py-1.5 text-center border border-slate-300 align-middle">${subNum}</td>
                <td rowspan="2" class="px-3 py-1.5 border border-slate-300 align-middle">
                  <div class="font-medium text-slate-900">${modLabel}${getExamCategoryBadge(ex.examCategory)}</div>
                  ${confBadge}
                </td>
                <td rowspan="2" class="px-2 py-1.5 text-center border border-slate-300 align-middle font-semibold">${stu || '—'}</td>
                <td rowspan="2" class="px-2 py-1.5 text-center border border-slate-300 align-middle whitespace-nowrap">
                  <div class="font-semibold text-slate-800">${ex.timeSlot || ''}</div>
                  <div class="text-slate-600">${ex.date ? formatVN(ex.date) : '<span class="text-slate-400 italic">Chưa chọn ngày</span>'}</div>
                </td>
                <td rowspan="2" class="px-2 py-1.5 text-center border border-slate-300 align-middle font-semibold">${ex.room || ''}</td>
                <td rowspan="2" class="px-2 py-1.5 text-center border border-slate-300 align-middle">
                  <span class="px-1.5 py-0.5 rounded text-[11px] font-semibold ${ex.examType === 'ly_thuyet' ? 'bg-blue-100 text-blue-800' : ex.examType === 'thuc_hanh' ? 'bg-teal-100 text-teal-800' : 'bg-indigo-100 text-indigo-800'}">${tInfo.label}</span>
                </td>
                <td rowspan="2" class="px-2 py-1.5 text-center border border-slate-300 align-middle">${ex.numPapers ?? 4}</td>
                <td rowspan="2" class="px-2 py-1.5 text-center border border-slate-300 align-middle">${formatQuestionAuthorHtml(ex, getTName)}</td>
                <td rowspan="2" class="px-2 py-1.5 text-center border border-slate-300 align-middle font-bold text-slate-900">${pHours}</td>
                <td class="px-2 py-1 text-center border border-slate-300">${getTName(ex.proctor1Id) || '<span class="text-slate-300">—</span>'}</td>
                <td class="px-2 py-1 text-center border border-slate-300">${getTName(ex.grader1Id) || '<span class="text-slate-300">—</span>'}</td>
                <td rowspan="2" class="px-2 py-1.5 text-left border border-slate-300 align-middle text-[11px] text-slate-700">${ex.note || ''}</td>
                <td rowspan="2" class="px-2 py-1.5 text-center border border-slate-300 align-middle whitespace-nowrap">
                  <button onclick="openExamModal('${ex.id}')" class="p-1 rounded hover:bg-blue-50 text-blue-600" title="Sửa lịch thi"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
                  <button onclick="deleteExam('${ex.id}')" class="p-1 rounded hover:bg-red-50 text-red-600" title="Xóa lịch thi"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                </td>
              </tr>
              <tr class="${rowBg} hover:bg-slate-50/80">
                <td class="px-2 py-1 text-center border border-slate-300">${getTName(ex.proctor2Id) || '<span class="text-slate-300">—</span>'}</td>
                <td class="px-2 py-1 text-center border border-slate-300">${getTName(ex.grader2Id) || '<span class="text-slate-300">—</span>'}</td>
              </tr>`;
          });
        });
        tbody.innerHTML = html;
      }

      // Render teacher proctoring summary (deduplicate combined exams on same date+slot+room for proctor hours)
      const tStats = {};
      (state.teachers || []).forEach(t => {
        tStats[t.id] = { name: t.name, proctorCount: 0, proctorHours: 0, questionCount: 0, graderCount: 0, seenProctorSlot: new Set() };
      });
      filtered.forEach(ex => {
        const hrs = getExamProctorHours(ex);
        if (ex.questionTeacherId && tStats[ex.questionTeacherId]) tStats[ex.questionTeacherId].questionCount++;
        const pIds = [ex.proctor1Id, ex.proctor2Id].filter((v, i, a) => v && a.indexOf(v) === i);
        pIds.forEach(pid => {
          if (!tStats[pid]) return;
          const slotKey = (ex.isCombined && ex.date && ex.room)
            ? `${ex.date}|${ex.timeSlot}|${normalizeRoomKey(ex.room)}`
            : ex.id;
          if (!tStats[pid].seenProctorSlot.has(slotKey)) {
            tStats[pid].seenProctorSlot.add(slotKey);
            tStats[pid].proctorCount++;
            tStats[pid].proctorHours += hrs;
          }
        });
        const gIds = [ex.grader1Id, ex.grader2Id].filter((v, i, a) => v && a.indexOf(v) === i);
        gIds.forEach(gid => { if (tStats[gid]) tStats[gid].graderCount++; });
      });
      const activeStats = Object.values(tStats).filter(x => x.proctorCount > 0 || x.questionCount > 0 || x.graderCount > 0)
        .sort((a, b) => b.proctorHours - a.proctorHours);
      const sumTbody = document.getElementById('examTeacherSummaryTbody');
      sumTbody.innerHTML = activeStats.length
        ? activeStats.map(r => `
            <tr class="hover:bg-slate-50">
              <td class="px-3 py-2 font-semibold text-slate-900">${r.name}</td>
              <td class="px-3 py-2 text-center">${r.proctorCount}</td>
              <td class="px-3 py-2 text-center font-bold text-blue-700">${r.proctorHours}h</td>
              <td class="px-3 py-2 text-center">${r.questionCount}</td>
              <td class="px-3 py-2 text-center">${r.graderCount}</td>
            </tr>`).join('')
        : '<tr><td colspan="5" class="px-3 py-4 text-center text-slate-400 italic">Chưa có dữ liệu phân công coi, chấm thi.</td></tr>';
    }

    function openExamModal(id = null) {
      if (!Array.isArray(state.exams)) state.exams = [];
      const ex = id ? state.exams.find(x => x.id === id) : null;
      const activeCls = getActiveClasses();
      const selClassId = ex ? ex.classId : (activeCls[0]?.id || '');
      const selType = ex ? (ex.examType || 'tich_hop') : 'tich_hop';
      const teacherOpts = (selectedId) => `<option value="">-- Chọn GV --</option>` +
        (state.teachers || []).map(t => `<option value="${t.id}" ${selectedId === t.id ? 'selected' : ''}>${t.name}</option>`).join('');

      openModal(ex ? 'Chỉnh sửa Lịch coi, chấm thi' : 'Thêm Lịch coi, chấm thi mới', `
        <form id="formExam" class="space-y-3 text-xs sm:text-sm">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Lớp học</label>
              <select id="exClassId" onchange="onExamModalClassChange()" required class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white">
                ${activeCls.map(c => `<option value="${c.id}" ${selClassId === c.id ? 'selected' : ''}>${c.code} (${Number(c.studentCount) || 0} HS/SV)</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Chọn nhanh môn từ KH lớp</label>
              <select id="exModulePick" onchange="onExamModalModulePick()" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"></select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Sĩ số (đồng bộ từ lớp)</label>
              <input type="text" id="exStudentCountView" readonly class="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-100 text-slate-700 font-bold" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Mã MH/MĐ</label>
              <input type="text" id="exModuleCode" value="${ex ? (ex.moduleCode || '') : ''}" placeholder="VD: MĐ15" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-xs font-semibold text-slate-700 mb-1">Tên môn học / mô đun</label>
              <input type="text" id="exModuleName" required value="${ex ? (ex.moduleName || '') : ''}" placeholder="VD: PLC cơ bản" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-4 gap-3 p-3 rounded-xl bg-blue-50/60 border border-blue-200">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Hình thức thi</label>
              <select id="exType" onchange="onExamModalTypeChange()" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold">
                <option value="tich_hop" ${selType === 'tich_hop' ? 'selected' : ''}>Tích hợp (4 giờ)</option>
                <option value="ly_thuyet" ${selType === 'ly_thuyet' ? 'selected' : ''}>Lý thuyết (2 giờ)</option>
                <option value="thuc_hanh" ${selType === 'thuc_hanh' ? 'selected' : ''}>Thực hành (4 giờ)</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Khung giờ thi</label>
              <select id="exTimeSlot" onchange="refreshExamModalSameRoomHint()" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"></select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Ngày thi</label>
              <input type="date" id="exDate" onchange="refreshExamModalSameRoomHint()" value="${ex ? (ex.date || '') : ''}" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white" />
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Địa điểm thi</label>
                <input type="text" id="exRoom" list="standardRoomsDatalist" oninput="refreshExamModalSameRoomHint()" value="${ex ? (ex.room || '') : ''}" placeholder="401-T3..509-T3" class="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Số lượng đề</label>
                <input type="number" id="exNumPapers" min="0" value="${ex ? (ex.numPapers ?? 4) : 4}" class="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white" />
              </div>
            </div>
          </div>

          <!-- Combined exam / same room option -->
          <div class="p-3 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <label class="inline-flex items-center gap-2 cursor-pointer font-semibold text-amber-950 text-xs">
                <input type="checkbox" id="exIsCombined" onchange="onExamModalCombineChange()" ${ex && ex.isCombined ? 'checked' : ''} class="w-4 h-4 accent-amber-600" />
                Thi ghép cùng phòng &amp; giờ thi (tự động điền ghi chú thi ghép)
              </label>
              <span id="exHoursBadge" class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[11px] font-bold">Số giờ coi thi: ${getExamTypeInfo(selType).hours} giờ</span>
            </div>
            <div id="exSameRoomHint" class="text-[11px] text-amber-900"></div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-[11px] font-semibold text-slate-700 mb-1">Ghép với lớp / môn thi (nếu có)</label>
                <select id="exCombinedWith" onchange="onExamModalCombineChange()" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"></select>
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-slate-700 mb-1">Ghi chú (in cột Ghi chú)</label>
                <input type="text" id="exNote" value="${ex ? (ex.note || '') : ''}" placeholder="VD: Thi ghép với lớp..." class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs" />
              </div>
            </div>
          </div>

          <!-- Biên soạn đề thi (GV soạn đề + Ghi chú cùng đề với lớp) -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Giáo viên soạn đề (mặc định GV dạy)</label>
              <select id="exQuestionTeacher" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white">${teacherOpts(ex ? ex.questionTeacherId : '')}</select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Cùng đề với lớp (chọn nhanh)</label>
              <select id="exSamePaperClass" onchange="if(this.value){ document.getElementById('exQuestionNote').value = 'Cùng đề với lớp ' + this.value; }" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white">
                <option value="">-- Soạn đề riêng --</option>
                ${activeCls.map(c => `<option value="${c.code}">${c.code}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Ghi chú dòng ra đề</label>
              <input type="text" id="exQuestionNote" value="${ex ? (ex.questionNote || '') : ''}" placeholder="VD: Cùng đề với lớp TC ĐTCN K10-5" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white" />
            </div>
          </div>

          <!-- Teachers assignment -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">GV coi thi 1 (mặc định GV giảng dạy)</label>
              <select id="exProctor1" onchange="refreshExamModalSameRoomHint()" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white">${teacherOpts(ex ? ex.proctor1Id : '')}</select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">GV coi thi 2 (CBCT 2)</label>
              <select id="exProctor2" onchange="refreshExamModalSameRoomHint()" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white">${teacherOpts(ex ? ex.proctor2Id : '')}</select>
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">GV chấm thi 1</label>
              <select id="exGrader1" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white">${teacherOpts(ex ? ex.grader1Id : '')}</select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">GV chấm thi 2</label>
              <select id="exGrader2" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white">${teacherOpts(ex ? ex.grader2Id : '')}</select>
            </div>
            <div>
              <button type="button" onclick="document.getElementById('exGrader1').value=document.getElementById('exProctor1').value; document.getElementById('exGrader2').value=document.getElementById('exProctor2').value;" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700">↳ Lấy GV coi làm GV chấm</button>
            </div>
          </div>

          <div id="exLiveConflictPreview"></div>

          <div class="pt-3 border-t flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-1.5 rounded-lg border border-slate-300">Hủy</button>
            <button type="submit" class="px-5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold">Lưu lịch thi</button>
          </div>
        </form>`);

      window.__editingExamId = ex ? ex.id : null;
      onExamModalTypeChange(ex ? ex.timeSlot : '');
      onExamModalClassChange(ex ? ex.moduleId : '');
      populateExamCombineSelect(ex ? ex.id : null, ex ? ex.combinedWithExamId : '');
      refreshExamModalSameRoomHint();

      document.getElementById('formExam').addEventListener('submit', e => {
        e.preventDefault();
        const cid = document.getElementById('exClassId').value;
        const pickVal = document.getElementById('exModulePick').value;
        const exDateVal = document.getElementById('exDate').value;
        const obj = {
          id: ex ? ex.id : 'ex_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
          classId: cid,
          classCodeOverride: ex ? (ex.classCodeOverride || '') : '',
          moduleId: pickVal || (ex ? ex.moduleId : ''),
          moduleCode: document.getElementById('exModuleCode').value.trim(),
          moduleName: document.getElementById('exModuleName').value.trim(),
          examMonth: exDateVal ? exDateVal.slice(0, 7) : (ex ? (ex.examMonth || '') : (activeExamMonth || '')),
          examCategory: ex ? (ex.examCategory || 'ket_thuc') : 'ket_thuc',
          examType: document.getElementById('exType').value,
          date: exDateVal,
          timeSlot: document.getElementById('exTimeSlot').value,
          room: document.getElementById('exRoom').value.trim(),
          numPapers: Math.max(0, Number(document.getElementById('exNumPapers').value ?? 4)),
          questionTeacherId: document.getElementById('exQuestionTeacher').value,
          questionNote: document.getElementById('exQuestionNote').value.trim(),
          proctor1Id: document.getElementById('exProctor1').value,
          proctor2Id: document.getElementById('exProctor2').value,
          grader1Id: document.getElementById('exGrader1').value,
          grader2Id: document.getElementById('exGrader2').value,
          isCombined: document.getElementById('exIsCombined').checked,
          combinedWithExamId: document.getElementById('exCombinedWith').value,
          note: document.getElementById('exNote').value.trim()
        };
        if (ex) Object.assign(ex, obj);
        else state.exams.push(obj);

        // If paired with another exam, mirror isCombined flag on the partner
        if (obj.isCombined && obj.combinedWithExamId) {
          const partner = state.exams.find(x => x.id === obj.combinedWithExamId);
          if (partner) {
            partner.isCombined = true;
            if (!partner.combinedWithExamId) partner.combinedWithExamId = obj.id;
            const myCls = state.classes.find(c => c.id === obj.classId)?.code || '';
            if (!partner.note || !/thi\s*gh[eé]p/i.test(partner.note)) {
              const txt = `Thi ghép với ${myCls}${obj.moduleName ? ' (' + obj.moduleName + ')' : ''}`;
              partner.note = partner.note ? `${partner.note}; ${txt}` : txt;
            }
          }
        }
        saveState();
        closeModal();
        renderExamsTab();
        if (window.lucide) lucide.createIcons();
        showToast('Đã lưu lịch coi, chấm thi!', 'success');
      });
    }

    function onExamModalTypeChange(preferredSlot = '') {
      const type = document.getElementById('exType')?.value || 'tich_hop';
      const info = getExamTypeInfo(type);
      const slotEl = document.getElementById('exTimeSlot');
      const curVal = preferredSlot || slotEl?.value || '';
      if (slotEl) {
        slotEl.innerHTML = info.slots.map(sl => {
          const lbl = type === 'ly_thuyet' ? sl : `${sl.startsWith('7') ? 'Sáng' : 'Chiều'} (${sl})`;
          return `<option value="${sl}" ${curVal === sl ? 'selected' : ''}>${lbl}</option>`;
        }).join('');
        if (!info.slots.includes(curVal)) slotEl.value = info.slots[0];
      }
      const badge = document.getElementById('exHoursBadge');
      if (badge) badge.textContent = `Số giờ coi thi: ${info.hours} giờ`;
      refreshExamModalSameRoomHint();
    }

    function onExamModalClassChange(preferredModId = '') {
      const cid = document.getElementById('exClassId')?.value;
      const cls = state.classes.find(c => c.id === cid);
      const stuEl = document.getElementById('exStudentCountView');
      if (stuEl) stuEl.value = `${cls ? (Number(cls.studentCount) || 0) : 0} HS/SV`;
      const pickEl = document.getElementById('exModulePick');
      if (!pickEl) return;
      const asgs = (state.assignments || []).filter(a => a.classId === cid);
      pickEl.innerHTML = `<option value="">-- Nhập thủ công / chọn môn lớp học kỳ này --</option>` +
        asgs.map(a => {
          const m = state.modules.find(x => x.id === a.moduleId);
          const code = a.moduleCodeOverride || (m ? m.code : '');
          const name = a.moduleNameOverride || (m ? m.name : '');
          return `<option value="${a.moduleId || ''}" data-asg="${a.id}" ${(preferredModId && a.moduleId === preferredModId) ? 'selected' : ''}>${code ? code + ' - ' : ''}${name}</option>`;
        }).join('');
      refreshExamModalSameRoomHint();
    }

    function onExamModalModulePick() {
      const pickEl = document.getElementById('exModulePick');
      const opt = pickEl?.selectedOptions?.[0];
      const asgId = opt?.dataset?.asg;
      if (!asgId) return;
      const asg = (state.assignments || []).find(a => a.id === asgId);
      if (!asg) return;
      const m = state.modules.find(x => x.id === asg.moduleId);
      const code = asg.moduleCodeOverride || (m ? m.code : '');
      const name = asg.moduleNameOverride || (m ? m.name : '');
      document.getElementById('exModuleCode').value = code;
      document.getElementById('exModuleName').value = name;
      const isMH = /^MH/i.test(code);
      if (isMH) {
        document.getElementById('exType').value = 'ly_thuyet';
        onExamModalTypeChange();
      }
      const teachRoom = asg.room1 || getTeacherDefaultRoom(asg.teacher1Id) || '';
      const defRoom = isMH ? (THEORY_ROOMS.includes(teachRoom) ? teachRoom : '406-T3') : teachRoom;
      if (defRoom) document.getElementById('exRoom').value = defRoom;
      if (asg.teacher1Id) {
        document.getElementById('exQuestionTeacher').value = asg.teacher1Id;
        document.getElementById('exProctor1').value = asg.teacher1Id;
        document.getElementById('exGrader1').value = asg.teacher1Id;
      }
      if (asg.teacher2Id) {
        document.getElementById('exProctor2').value = asg.teacher2Id;
        document.getElementById('exGrader2').value = asg.teacher2Id;
      }
      refreshExamModalSameRoomHint();
    }

    function populateExamCombineSelect(selfId, selectedPartnerId = '') {
      const sel = document.getElementById('exCombinedWith');
      if (!sel) return;
      const others = (state.exams || []).filter(x => x.id !== selfId);
      sel.innerHTML = `<option value="">-- Không chọn (nhập ghi chú tự do) --</option>` +
        others.map(x => {
          const cls = state.classes.find(c => c.id === x.classId)?.code || '';
          return `<option value="${x.id}" ${selectedPartnerId === x.id ? 'selected' : ''}>${cls} - ${x.moduleName} (${x.date ? formatVN(x.date) : '?'} • ${x.timeSlot} • P.${x.room || '?'})</option>`;
        }).join('');
    }

    function onExamModalCombineChange() {
      const checked = document.getElementById('exIsCombined')?.checked;
      const partnerId = document.getElementById('exCombinedWith')?.value;
      const noteEl = document.getElementById('exNote');
      if (partnerId) {
        const cb = document.getElementById('exIsCombined');
        if (cb && !cb.checked) cb.checked = true;
        const p = (state.exams || []).find(x => x.id === partnerId);
        if (p) {
          const pCls = state.classes.find(c => c.id === p.classId)?.code || '';
          if (noteEl) noteEl.value = `Thi ghép với ${pCls}${p.moduleName ? ' (' + p.moduleName + ')' : ''}`;
          if (!document.getElementById('exDate').value && p.date) document.getElementById('exDate').value = p.date;
          if (!document.getElementById('exRoom').value && p.room) document.getElementById('exRoom').value = p.room;
        }
      } else if (checked && noteEl && !noteEl.value.trim()) {
        noteEl.value = 'Thi ghép';
      }
      refreshExamModalSameRoomHint();
    }

    function refreshExamModalSameRoomHint() {
      const hintEl = document.getElementById('exSameRoomHint');
      const confEl = document.getElementById('exLiveConflictPreview');
      if (!hintEl || !confEl) return;
      const selfId = window.__editingExamId || '__draft__';
      const draft = {
        id: selfId,
        classId: document.getElementById('exClassId')?.value || '',
        moduleCode: document.getElementById('exModuleCode')?.value || '',
        moduleName: document.getElementById('exModuleName')?.value || '',
        examType: document.getElementById('exType')?.value || 'tich_hop',
        date: document.getElementById('exDate')?.value || '',
        timeSlot: document.getElementById('exTimeSlot')?.value || '',
        room: document.getElementById('exRoom')?.value || '',
        proctor1Id: document.getElementById('exProctor1')?.value || '',
        proctor2Id: document.getElementById('exProctor2')?.value || '',
        isCombined: document.getElementById('exIsCombined')?.checked || false,
        combinedWithExamId: document.getElementById('exCombinedWith')?.value || '',
        note: document.getElementById('exNote')?.value || ''
      };

      // Same room & same timeSlot detection
      const rKey = normalizeRoomKey(draft.room);
      const sameRoomMatches = (state.exams || []).filter(x =>
        x.id !== selfId && draft.date && x.date === draft.date && rKey && normalizeRoomKey(x.room) === rKey && x.timeSlot === draft.timeSlot
      );
      if (sameRoomMatches.length) {
        const m = sameRoomMatches[0];
        const mCls = state.classes.find(c => c.id === m.classId)?.code || '';
        hintEl.innerHTML = `<span class="font-semibold text-amber-800">💡 Phát hiện cùng phòng ${draft.room} &amp; cùng giờ ${draft.timeSlot} với <strong>${mCls} - ${m.moduleName}</strong>.</span> <button type="button" onclick="document.getElementById('exCombinedWith').value='${m.id}'; document.getElementById('exIsCombined').checked=true; onExamModalCombineChange();" class="ml-1 px-2 py-0.5 rounded bg-amber-600 text-white text-[10px] font-bold">Chọn thi ghép ngay</button>`;
      } else {
        hintEl.innerHTML = '';
      }

      // Live conflict check against teaching plan & other exams
      if (!draft.date) { confEl.innerHTML = ''; return; }
      const tempList = (state.exams || []).filter(x => x.id !== selfId).concat([draft]);
      const { byExamId } = computeExamConflicts(tempList);
      const myConfs = byExamId[selfId] || [];
      if (!myConfs.length) {
        confEl.innerHTML = `<div class="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">✅ Không trùng lịch giảng dạy hoặc trùng ca coi thi.</div>`;
      } else {
        confEl.innerHTML = myConfs.map(c => `<div class="px-3 py-1.5 rounded-lg text-xs mb-1 ${c.severity === 'error' ? 'bg-red-50 border border-red-200 text-red-800' : 'bg-amber-50 border border-amber-200 text-amber-800'}">${c.severity === 'error' ? '⛔' : '⚠️'} ${c.message}</div>`).join('');
      }
    }

    function deleteExam(id) {
      state.exams = (state.exams || []).filter(x => x.id !== id);
      saveState();
      renderExamsTab();
      if (window.lucide) lucide.createIcons();
      showToast('Đã xóa lịch thi.', 'info');
    }

    function printExamsPlan() {
      const listToPrint = (Array.isArray(window.__lastFilteredExams) && (activeExamMonth || document.getElementById('examFilterCategory')?.value || document.getElementById('examFilterClass')?.value)) ? window.__lastFilteredExams : (state.exams || []);
      const grouped = getGroupedExams(listToPrint);
      const s = state.settings;
      const getTName = (tid) => (state.teachers || []).find(t => t.id === tid)?.name || '';
      let tbody = `
        <tr class="exam-cls-row" style="font-weight:700;">
          <td style="text-align:center;">I</td>
          <td colspan="11" style="text-align:left; text-transform:uppercase;">${s.deptName || 'KHOA ĐIỆN - ĐIỆN TỬ'}</td>
        </tr>`;
      grouped.forEach((grp, gIdx) => {
        const clsNum = gIdx + 1;
        tbody += `<tr class="exam-cls-row" style="font-weight:700;"><td style="text-align:center;">${clsNum}</td><td colspan="11" style="text-align:left;">${grp.cls.code}</td></tr>`;
        grp.exams.forEach((ex, eIdx) => {
          const subNum = `${clsNum}.${eIdx + 1}`;
          const tInfo = getExamTypeInfo(ex.examType);
          const modLabel = `${ex.moduleCode ? ex.moduleCode + '. ' : ''}${ex.moduleName || ''}`;
          tbody += `
            <tr>
              <td rowspan="2" style="text-align:center;">${subNum}</td>
              <td rowspan="2" style="text-align:left;">${modLabel}</td>
              <td rowspan="2" style="text-align:center;">${getExamStudentCount(ex) || ''}</td>
              <td rowspan="2" style="text-align:center;">${ex.timeSlot || ''}<br/>${ex.date ? formatVN(ex.date) : ''}</td>
              <td rowspan="2" style="text-align:center;">${ex.room || ''}</td>
              <td rowspan="2" style="text-align:center;">${tInfo.label}</td>
              <td rowspan="2" style="text-align:center;">${ex.numPapers ?? 4}</td>
              <td rowspan="2" style="text-align:center;">${formatQuestionAuthorHtml(ex, getTName)}</td>
              <td rowspan="2" style="text-align:center;">${getExamProctorHours(ex)}</td>
              <td style="text-align:center;">${getTName(ex.proctor1Id)}</td>
              <td style="text-align:center;">${getTName(ex.grader1Id)}</td>
              <td rowspan="2" style="text-align:left;">${ex.note || ''}</td>
            </tr>
            <tr>
              <td style="text-align:center;">${getTName(ex.proctor2Id)}</td>
              <td style="text-align:center;">${getTName(ex.grader2Id)}</td>
            </tr>`;
        });
      });

      const container = document.getElementById('examsPrintContainer');
      container.innerHTML = `
        <div class="tkb-paper" style="font-family:'Times New Roman',serif;">
          <div style="text-align:center; margin-bottom:12px; line-height:1.45;">
            <div style="font-size:15px; font-weight:700; text-transform:uppercase;">${getExamPrintTitle()}</div>
            <div style="font-size:13.5px; font-weight:700; text-transform:uppercase; margin-top:2px;">${s.termName}</div>
            <div style="font-size:12px; font-style:italic; margin-top:2px;">${getExamPrintRef()}</div>
          </div>
          <table>
            <thead>
              <tr>
                <th rowspan="2" style="width:32px;">TT</th>
                <th rowspan="2" style="width:18%;">MH/MĐ</th>
                <th rowspan="2" style="width:40px;">Số<br/>HSSV</th>
                <th rowspan="2" style="width:86px;">Thời gian</th>
                <th rowspan="2" style="width:56px;">Địa điểm<br/>thi</th>
                <th rowspan="2" style="width:54px;">Hình<br/>thức thi</th>
                <th colspan="2">Biên soạn đề thi</th>
                <th rowspan="2" style="width:42px;">Số giờ<br/>coi thi</th>
                <th rowspan="2" style="width:13%;">GV coi thi</th>
                <th rowspan="2" style="width:13%;">GV chấm thi</th>
                <th rowspan="2" style="width:8%;">Ghi<br/>chú</th>
              </tr>
              <tr>
                <th style="width:38px;">Số<br/>lượng</th>
                <th style="width:13%;">Giáo viên soạn đề</th>
              </tr>
            </thead>
            <tbody>${grouped.length ? tbody : '<tr><td colspan="12" style="text-align:center; padding:14px;">Chưa có lịch thi</td></tr>'}</tbody>
          </table>
          ${renderPrintSignatureBlock(s, 13, 52, 20)}
        </div>`;

      document.body.classList.add('printing-exams');
      const cleanup = () => {
        document.body.classList.remove('printing-exams');
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      window.print();
    }

    function exportExamsExcel() {
      if (typeof XLSX === 'undefined') {
        showToast('Thư viện SheetJS chưa tải xong, vui lòng kiểm tra kết nối mạng!', 'error');
        return;
      }
      const listToExport = (Array.isArray(window.__lastFilteredExams) && (activeExamMonth || document.getElementById('examFilterCategory')?.value || document.getElementById('examFilterClass')?.value)) ? window.__lastFilteredExams : (state.exams || []);
      const grouped = getGroupedExams(listToExport);
      if (!grouped.length) {
        showToast('Chưa có lịch coi, chấm thi để xuất Excel.', 'error');
        return;
      }
      const s = state.settings;
      const getTName = (tid) => (state.teachers || []).find(t => t.id === tid)?.name || '';
      const totalCols = 12;
      const rows = [];
      const merges = [];

      const r0 = new Array(totalCols).fill(''); r0[0] = getExamPrintTitle().toUpperCase(); rows.push(r0);
      merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 11 } });
      const r1 = new Array(totalCols).fill(''); r1[0] = (s.termName || '').toUpperCase(); rows.push(r1);
      merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 11 } });
      const r2 = new Array(totalCols).fill(''); r2[0] = getExamPrintRef(); rows.push(r2);
      merges.push({ s: { r: 2, c: 0 }, e: { r: 2, c: 11 } });
      rows.push(new Array(totalCols).fill(''));

      const h1 = rows.length;
      const h2 = h1 + 1;
      rows.push([
        'TT', 'MH/MĐ', 'Số HSSV', 'Thời gian', 'Địa điểm thi', 'Hình thức thi',
        'Biên soạn đề thi', '', 'Số giờ coi thi', 'GV coi thi', 'GV chấm thi', 'Ghi chú'
      ]);
      rows.push([
        '', '', '', '', '', '',
        'Số lượng', 'Giáo viên soạn đề', '', '', '', ''
      ]);
      [0, 1, 2, 3, 4, 5, 8, 9, 10, 11].forEach(c => merges.push({ s: { r: h1, c }, e: { r: h2, c } }));
      merges.push({ s: { r: h1, c: 6 }, e: { r: h1, c: 7 } });

      const classRowSet = new Set();
      const dataStart = rows.length;

      // Department header row: I | KHOA ĐIỆN - ĐIỆN TỬ
      const deptRowIdx = rows.length;
      classRowSet.add(deptRowIdx);
      const deptR = new Array(totalCols).fill('');
      deptR[0] = 'I'; deptR[1] = (s.deptName || 'KHOA ĐIỆN - ĐIỆN TỬ').toUpperCase();
      rows.push(deptR);
      merges.push({ s: { r: deptRowIdx, c: 1 }, e: { r: deptRowIdx, c: 11 } });

      grouped.forEach((grp, gIdx) => {
        const clsNum = gIdx + 1;
        const clsRowIdx = rows.length;
        classRowSet.add(clsRowIdx);
        const cr = new Array(totalCols).fill('');
        cr[0] = clsNum;
        cr[1] = grp.cls.code;
        rows.push(cr);
        merges.push({ s: { r: clsRowIdx, c: 1 }, e: { r: clsRowIdx, c: 11 } });

        grp.exams.forEach((ex, eIdx) => {
          const subNum = `${clsNum}.${eIdx + 1}`;
          const tInfo = getExamTypeInfo(ex.examType);
          const modLabel = `${ex.moduleCode ? ex.moduleCode + '. ' : ''}${ex.moduleName || ''}`;
          const timeText = `${ex.timeSlot || ''}${ex.date ? '\n' + formatVN(ex.date) : ''}`;
          const rTop = rows.length;
          rows.push([
            subNum, modLabel, getExamStudentCount(ex) || '', timeText, ex.room || '',
            tInfo.label, ex.numPapers ?? 4, formatQuestionAuthorText(ex, getTName), getExamProctorHours(ex),
            getTName(ex.proctor1Id), getTName(ex.grader1Id), ex.note || ''
          ]);
          rows.push([
            '', '', '', '', '', '', '', '', '',
            getTName(ex.proctor2Id), getTName(ex.grader2Id), ''
          ]);
          [0, 1, 2, 3, 4, 5, 6, 7, 8, 11].forEach(c => {
            merges.push({ s: { r: rTop, c }, e: { r: rTop + 1, c } });
          });
        });
      });
      const dataEnd = rows.length - 1;

      rows.push(new Array(totalCols).fill(''));
      const sigEx = getSignatureColumns(s);
      const sigDateIdx = rows.length;
      const sigDateR = new Array(totalCols).fill('');
      sigDateR[8] = sigEx.signDate;
      rows.push(sigDateR);
      const sigTop = rows.length;
      const sigR1 = new Array(totalCols).fill('');
      sigR1[0] = sigEx.col1Title; sigR1[4] = sigEx.col2Title; sigR1[8] = sigEx.col3Title;
      rows.push(sigR1, new Array(totalCols).fill(''), new Array(totalCols).fill(''));
      const sigR2 = new Array(totalCols).fill('');
      sigR2[0] = sigEx.col1Name; sigR2[4] = sigEx.col2Name; sigR2[8] = sigEx.col3Name;
      rows.push(sigR2);
      merges.push(
        { s: { r: sigDateIdx, c: 8 }, e: { r: sigDateIdx, c: 11 } },
        { s: { r: sigTop, c: 0 }, e: { r: sigTop, c: 3 } },
        { s: { r: sigTop, c: 4 }, e: { r: sigTop, c: 7 } },
        { s: { r: sigTop, c: 8 }, e: { r: sigTop, c: 11 } },
        { s: { r: sigTop + 3, c: 0 }, e: { r: sigTop + 3, c: 3 } },
        { s: { r: sigTop + 3, c: 4 }, e: { r: sigTop + 3, c: 7 } },
        { s: { r: sigTop + 3, c: 8 }, e: { r: sigTop + 3, c: 11 } }
      );

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws['!merges'] = merges;

      applyXlRangeStyle(ws, 0, 0, 0, 11, () => makeXlStyle({ bold: true, sz: 13, h: 'center', border: null }));
      applyXlRangeStyle(ws, 1, 0, 1, 11, () => makeXlStyle({ bold: true, sz: 12, h: 'center', border: null }));
      applyXlRangeStyle(ws, 2, 0, 2, 11, () => makeXlStyle({ italic: true, sz: 11, h: 'center', border: null }));
      applyXlRangeStyle(ws, h1, 0, h2, 11, () => makeXlStyle({
        bold: true, sz: 10, fill: 'FFFFFF', h: 'center', v: 'center', wrap: true, border: XL_THIN_BORDER
      }));
      applyXlRangeStyle(ws, dataStart, 0, dataEnd, 11, (r, c) => {
        if (classRowSet.has(r)) {
          return makeXlStyle({ bold: true, sz: 11, h: c === 0 ? 'center' : 'left', v: 'center', border: XL_THIN_BORDER });
        }
        return makeXlStyle({
          sz: 10,
          h: (c === 1 || c === 11) ? 'left' : 'center',
          v: 'center',
          wrap: true,
          border: XL_THIN_BORDER
        });
      });
      applyXlRangeStyle(ws, sigTop, 0, sigTop + 3, 11, () => makeXlStyle({ bold: true, sz: 10, h: 'center', v: 'center', wrap: true, border: null }));

      ws['!rows'] = [
        { hpt: 22 }, { hpt: 20 }, { hpt: 18 }, { hpt: 8 },
        { hpt: 22 }, { hpt: 24 }
      ];
      ws['!cols'] = [
        { wch: 6 }, { wch: 30 }, { wch: 8 }, { wch: 15 }, { wch: 10 },
        { wch: 10 }, { wch: 7 }, { wch: 20 }, { wch: 8 }, { wch: 20 }, { wch: 20 }, { wch: 18 }
      ];

      XLSX.utils.book_append_sheet(wb, ws, 'KeHoachCoiChamThi');
      const safeTerm = (s.termName || 'KeHoachThi').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 30);
      XLSX.writeFile(wb, `Ke_Hoach_Coi_Cham_Thi_${safeTerm}.xlsx`);
      showToast('Đã xuất Excel Kế hoạch coi, chấm thi theo mẫu!', 'success');
    }

    function switchTab(tab) {
      activeTab = tab;
      document.querySelectorAll('.nav-tab').forEach(btn => {
        const isAct = btn.dataset.tab === tab;
        btn.className = `nav-tab px-4 py-2.5 text-xs sm:text-sm font-medium border-b-2 whitespace-nowrap flex items-center gap-1.5 transition ${isAct ? 'border-blue-400 text-white bg-slate-700/50' : 'border-transparent text-slate-300 hover:text-white hover:bg-slate-700/30'}`;
      });
      document.querySelectorAll('.tab-panel').forEach(p => {
        p.classList.toggle('hidden', p.id !== `tab-${tab}`);
      });
      renderAll();
    }

