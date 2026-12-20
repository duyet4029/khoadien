/* Ngày nghỉ, gối giờ, bung phân công thành buổi dạy (expandAssignment) */
    function getMondayOf(iso) {
      const dt = parseISO(iso);
      const day = dt.getDay(); // 0=Sun, 1=Mon...6=Sat
      const diff = day === 0 ? -6 : 1 - day;
      return formatISO(addDays(dt, diff));
    }

    function getHoursPerSession(cls) {
      return cls && cls.level === 'TC' ? 4 : 5;
    }

    function getExpandedHolidayYears() {
      const yrs = getActiveTermYears();
      const minY = Math.min(...yrs);
      const maxY = Math.max(...yrs);
      const out = new Set();
      for (let y = minY - 1; y <= maxY + 1; y++) out.add(y);
      return Array.from(out);
    }

    function getHolidayMap(yearsOverride = null) {
      const map = new Map();
      const yrs = Array.isArray(yearsOverride) && yearsOverride.length ? yearsOverride : getExpandedHolidayYears();
      resolveHolidaysForYears(yrs, state.holidays).forEach(h => {
        if (!h.isMakeup) map.set(h.date, h.name);
      });
      return map;
    }

    function getHolidayInfoMap(yearsOverride = null) {
      const map = new Map();
      const yrs = Array.isArray(yearsOverride) && yearsOverride.length ? yearsOverride : getExpandedHolidayYears();
      resolveHolidaysForYears(yrs, state.holidays).forEach(h => {
        map.set(h.date, {
          date: h.date,
          name: h.name || '',
          lunarLabel: h.lunarLabel || '',
          noteType: h.isMakeup ? 'makeup' : 'holiday',
          isMakeup: h.isMakeup,
          ruleKey: h.ruleKey || ''
        });
      });
      return map;
    }

    function isWorkingDay(dt, holidayMap, allowedDays = [1, 2, 3, 4, 5]) {
      const dow = dt.getDay(); // 1..5 = Mon..Fri, 6 = Sat (T7), 0 = Sun (CN)
      if (!allowedDays.includes(dow)) return false;
      if (holidayMap.has(formatISO(dt))) return false;
      return true;
    }

    function getSegmentShifts(seg) {
      if (Array.isArray(seg.shifts) && seg.shifts.length > 0) return seg.shifts;
      if (seg.shift === 'SC') return ['S', 'C'];
      return [seg.shift || 'S'];
    }

    // Chuẩn hóa ma trận ca học theo từng thứ trong tuần (T2=1..T6=5, T7=6, CN=0)
    function getSegmentDayShifts(seg) {
      const ds = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
      if (seg && seg.dayShifts && typeof seg.dayShifts === 'object') {
        [1, 2, 3, 4, 5, 6, 0].forEach(d => {
          const arr = seg.dayShifts[d] || seg.dayShifts[String(d)] || [];
          ds[d] = Array.isArray(arr) ? arr.filter(x => x === 'S' || x === 'C') : [];
        });
        return ds;
      }
      const dows = (seg && seg.daysOfWeek && seg.daysOfWeek.length) ? seg.daysOfWeek : [1, 2, 3, 4, 5];
      const shs = getSegmentShifts(seg || {});
      dows.forEach(d => { ds[d] = [...shs]; });
      return ds;
    }

    function normalizeHolidayMakeups(list, fallbackHrs = 5) {
      if (!Array.isArray(list)) return [];
      return list
        .filter(m => m && m.date)
        .map(m => ({
          holidayDate: m.holidayDate ? String(m.holidayDate).trim() : '',
          date: String(m.date).trim(),
          shift: m.shift === 'S' ? 'S' : 'C',
          hours: Math.max(1, Number(m.hours) || fallbackHrs)
        }));
    }

    function buildAssignmentTkbNote(asg, tkbRows = []) {
      const parts = [];
      if (asg && asg.note) {
        const cleaned = String(asg.note).trim();
        if (cleaned && cleaned.toLowerCase() !== 'đồng bộ từ ctđt') parts.push(cleaned);
      }
      (tkbRows || []).forEach(rr => {
        if (rr.days && rr.days[6]) {
          const t = `Bù T7: ${rr.days[6]}`;
          if (!parts.includes(t)) parts.push(t);
        }
        if (rr.days && rr.days[0]) {
          const t = `Bù CN: ${rr.days[0]}`;
          if (!parts.includes(t)) parts.push(t);
        }
      });
      return parts.filter(Boolean).join('; ');
    }

    function collectClassHolidayMakeupNotes(items = []) {
      const map = new Map();
      (items || []).forEach(exp => {
        const asg = exp && exp.asg ? exp.asg : exp;
        (asg?.segments || []).forEach(sg => {
          normalizeHolidayMakeups(sg.holidayMakeups).forEach(m => {
            const sortKey = m.holidayDate || m.date || '';
            const txt = m.holidayDate
              ? `Ngày lễ ${formatVN(m.holidayDate)} chuyển thành học bù ngày ${formatVN(m.date)}`
              : `Học bù lễ ngày ${formatVN(m.date)}`;
            if (!map.has(txt)) map.set(txt, sortKey);
          });
        });
      });
      return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([txt]) => txt);
    }

    function isForbiddenMakeupSlot(iso, makeupShift, mainShift) {
      if (!iso) return false;
      const dow = parseISO(iso).getDay();
      if (mainShift === 'S' && dow === 5 && makeupShift === 'C') return true; // Không bù chiều T6 nếu học sáng
      if (mainShift === 'C' && dow === 1 && makeupShift === 'S') return true; // Không bù sáng T2 nếu học chiều
      return false;
    }

    function computeAutoHolidayMakeups(startDate, hours, dayShiftsObj, sessionHrs, mainShift, firstSessionHours = 0) {
      if (!startDate || !(Number(hours) > 0)) return [];
      const holidayMap = getHolidayMap();
      const basePreview = computeSegmentPreview(startDate, '', hours, dayShiftsObj, sessionHrs, 'byHours', firstSessionHours, []);
      if (!basePreview.hitHolidays || !basePreview.hitHolidays.length) return [];

      const makeupShift = mainShift === 'C' ? 'S' : 'C';
      const usedDates = new Set();
      const result = [];
      const offsets = [-2, 1, -1, 2, -3, 3, -4, 4, -5, 5];

      for (const hol of basePreview.hitHolidays) {
        const holDt = parseISO(hol.date);
        let pickedIso = '';
        for (const off of offsets) {
          const candDt = addDays(holDt, off);
          const candIso = formatISO(candDt);
          if (holidayMap.has(candIso)) continue;
          if (!basePreview.studyMap.has(candIso)) continue;
          if (isForbiddenMakeupSlot(candIso, makeupShift, mainShift)) continue;
          const existingShifts = basePreview.studyMap.get(candIso) || [];
          if (existingShifts.includes(makeupShift)) continue;
          if (usedDates.has(candIso)) continue;
          pickedIso = candIso;
          break;
        }
        if (pickedIso) {
          usedDates.add(pickedIso);
          result.push({
            holidayDate: hol.date,
            date: pickedIso,
            shift: makeupShift,
            hours: sessionHrs
          });
        }
      }
      return result;
    }

    // Tính toán trải lịch & tập ngày học (để đánh dấu trên lịch chọn ngày + tính bù lễ!)
    function computeSegmentPreview(startDate, endDate, hours, dayShiftsObj, sessionHrs, mode = 'byHours', firstSessionHours = 0, holidayMakeups = []) {
      const studyMap = new Map();
      const hitHolidays = [];
      if (!startDate) return { computedEndDate: '', computedHours: 0, sessionCount: 0, weeklyHours: 0, studyMap, hitHolidays };
      const holidayMap = getHolidayMap();
      const ds = dayShiftsObj || { 1: ['S'], 2: ['S'], 3: ['S'], 4: ['S'], 5: ['S'], 6: [], 0: [] };
      const firstH = (Number(firstSessionHours) > 0 && Number(firstSessionHours) < sessionHrs) ? Number(firstSessionHours) : 0;
      const makeups = normalizeHolidayMakeups(holidayMakeups, sessionHrs);
      const makeupsByDate = new Map();
      makeups.forEach((m, mi) => {
        if (!makeupsByDate.has(m.date)) makeupsByDate.set(m.date, []);
        makeupsByDate.get(m.date).push({ ...m, _idx: mi });
      });
      const addStudyShift = (iso, sh) => {
        const arr = studyMap.get(iso) || [];
        if (!arr.includes(sh)) arr.push(sh);
        arr.sort((a, b) => (a === 'S' ? 0 : 1) - (b === 'S' ? 0 : 1));
        studyMap.set(iso, arr);
      };

      let weeklySessions = 0;
      [1, 2, 3, 4, 5, 6, 0].forEach(d => { weeklySessions += (ds[d] || []).length; });
      const weeklyHours = weeklySessions * sessionHrs;
      if (weeklySessions === 0 && !makeups.length) {
        return { computedEndDate: startDate, computedHours: 0, sessionCount: 0, weeklyHours: 0, studyMap, hitHolidays };
      }

      const usedMakeups = new Set();

      if (mode === 'byEndDate' && endDate && endDate >= startDate) {
        let cur = parseISO(startDate);
        const endDt = parseISO(endDate);
        let totalH = 0, cnt = 0, guard = 0;
        let lastDate = startDate;
        while (cur <= endDt && guard < 1000) {
          guard++;
          const iso = formatISO(cur);
          const daySh = ds[cur.getDay()] || [];
          if (holidayMap.has(iso)) {
            if (daySh.length) hitHolidays.push({ date: iso, name: holidayMap.get(iso) });
          } else if (daySh.length) {
            daySh.forEach(sh => {
              addStudyShift(iso, sh);
              totalH += (cnt === 0 && firstH > 0) ? firstH : sessionHrs;
              cnt++;
            });
            lastDate = iso;
          }
          const mkList = makeupsByDate.get(iso) || [];
          mkList.forEach(m => {
            usedMakeups.add(m._idx);
            addStudyShift(iso, m.shift);
            totalH += m.hours;
            cnt++;
            if (iso > lastDate) lastDate = iso;
          });
          cur = addDays(cur, 1);
        }
        makeups.forEach((m, mi) => {
          if (usedMakeups.has(mi)) return;
          addStudyShift(m.date, m.shift);
          totalH += m.hours;
          cnt++;
          if (m.date > lastDate) lastDate = m.date;
        });
        return { computedEndDate: lastDate, computedHours: totalH, sessionCount: cnt, weeklyHours, studyMap, hitHolidays };
      } else {
        let remaining = Number(hours) || 0;
        let cur = parseISO(startDate);
        let cnt = 0, guard = 0;
        let lastDate = startDate;
        makeups.forEach((m, mi) => {
          if (m.date < startDate && remaining > 0) {
            usedMakeups.add(mi);
            const h = Math.min(m.hours, remaining);
            remaining -= h;
            cnt++;
            addStudyShift(m.date, m.shift);
          }
        });
        while (remaining > 0 && guard < 1000) {
          guard++;
          const iso = formatISO(cur);
          const daySh = ds[cur.getDay()] || [];
          if (holidayMap.has(iso)) {
            if (daySh.length) hitHolidays.push({ date: iso, name: holidayMap.get(iso) });
          } else if (daySh.length) {
            for (const sh of daySh) {
              if (remaining <= 0) break;
              const cap = (cnt === 0 && firstH > 0) ? firstH : sessionHrs;
              const h = Math.min(cap, remaining);
              remaining -= h;
              cnt++;
              addStudyShift(iso, sh);
              lastDate = iso;
            }
          }
          const mkList = makeupsByDate.get(iso) || [];
          for (const m of mkList) {
            if (remaining <= 0) break;
            usedMakeups.add(m._idx);
            const h = Math.min(m.hours, remaining);
            remaining -= h;
            cnt++;
            addStudyShift(iso, m.shift);
            if (iso > lastDate) lastDate = iso;
          }
          cur = addDays(cur, 1);
        }
        return { computedEndDate: lastDate, computedHours: Number(hours) || 0, sessionCount: cnt, weeklyHours, studyMap, hitHolidays };
      }
    }

    // Expand an assignment into concrete daily session entries
    // Gối giờ Trung cấp: các môn cùng lớp trong một tuần lấp lần lượt các buổi 4h, không chồng nhau
    function tcWeekPlan(cls, wkIdx, holidayMap) {
      const firstMon = parseISO(getMondayOf(state.settings.semesterStart || '2026-07-27'));
      const monDt = addDays(firstMon, (wkIdx - 1) * 7);
      const firstWeek = a => Math.min(...Object.keys(a.excelWeeklyHours).filter(k => Number(a.excelWeeklyHours[k]) > 0).map(Number));
      const list = state.assignments
        .filter(a => a.classId === cls.id && Number(a.excelWeeklyHours?.[wkIdx]) > 0)
        .sort((a, b) => firstWeek(a) - firstWeek(b)); // môn đang dạy dở xếp trước
      const used = {}, plan = {};
      for (const a of list) {
        const seg = (a.segments && a.segments[0]) || {};
        const main = (seg.shift || seg.mainShift || cls.mainShift) === 'C' ? 'C' : 'S';
        let rem = Number(a.excelWeeklyHours[wkIdx]);
        let first = wkIdx === firstWeek(a) ? (Number(seg.firstSessionHours) || 0) : 0; // số giờ gối đã chọn
        plan[a.id] = [];
        for (const sh of [main, main === 'S' ? 'C' : 'S']) {
          for (let d = 0; d < 5 && rem > 0; d++) {
            const cur = addDays(monDt, d), iso = formatISO(cur);
            const hrs = holidayMap.has(iso) ? 0 : Math.min(4 - (used[iso + sh] || 0), rem, first || 4);
            if (hrs <= 0) continue;
            first = 0;
            used[iso + sh] = (used[iso + sh] || 0) + hrs;
            plan[a.id].push({ date: iso, dow: cur.getDay(), shift: sh, hours: hrs });
            rem -= hrs;
          }
        }
        if (rem > 0) plan[a.id].push({ date: formatISO(monDt), dow: 1, shift: main, hours: rem }); // hết buổi trong tuần
      }
      return plan;
    }

    // Môn khác đang dạy cùng lớp, cùng ngày, cùng buổi
    function tcChainNotice(seg) {
      const clsId = document.getElementById('asgClass')?.value;
      const id = document.getElementById('asgId')?.value;
      const holidayMap = getHolidayMap();
      const own = state.assignments.find(a => a.id === id);
      const date = own?.excelWeeklyHours ? expandAssignment(own, holidayMap).startDate : seg.startDate;
      const shift = seg.mainShift || seg.shift || 'S';
      const busy = state.assignments.filter(a => a.classId === clsId && a.id !== id).map(a => ({
        name: a.moduleCodeOverride || a.moduleNameOverride || 'Môn khác',
        hours: expandAssignment(a, holidayMap).sessions.filter(s => s.date === date && s.shift === shift).reduce((t, s) => t + s.hours, 0)
      })).filter(x => x.hours);
      if (!date || !busy.length) return { over: false, text: '' };
      const free = Math.max(0, 4 - busy.reduce((t, x) => t + x.hours, 0));
      const want = Number(seg.firstSessionHours) || 4;
      return {
        over: want > free,
        text: `Ngày ${formatVN(date)}, buổi ${shift === 'S' ? 'sáng' : 'chiều'} đang dạy ${busy.map(x => `${x.name} (${x.hours}h)`).join(', ')}. ${free ? `Còn trống ${free}h, chọn gối ${free}h.` : 'Buổi này đã đủ 4h, chọn ngày hoặc buổi khác.'}`
      };
    }

    function openCarryProgressModal() {
      const terms = (state.terms || []).filter(t => t.id !== state.activeTermId);
      openModal('Sao chép tiến độ toàn bộ', `
        <div class="space-y-3 text-sm">
          <label class="block">Nguồn
            <select id="carrySrc" class="w-full border rounded-lg px-2 py-1.5">
              ${terms.map(t => `<option value="t:${t.id}">Tất cả các lớp, từ ${t.termName} (${(t.assignments || []).length} phân công)</option>`).join('')}
              ${state.classes.map(c => `<option value="c:${c.id}">Từ lớp ${c.code} sang các lớp cùng CTĐT</option>`).join('')}
            </select>
          </label>
          <label class="flex gap-2"><input type="checkbox" id="carryAsg" checked> Đưa môn còn dở sang kỳ này (chỉ khi lấy từ kỳ học)</label>
          <button type="button" onclick="runCarryProgress()" class="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold">Sao chép tiến độ</button>
        </div>`);
    }

    function runCarryProgress() {
      const [kind, id] = document.getElementById('carrySrc').value.split(':');
      const addAsg = document.getElementById('carryAsg').checked;
      if (!state.progressByClass) state.progressByClass = {};
      const clone = x => JSON.parse(JSON.stringify(x));
      let classes = 0, modules = 0;
      if (kind === 'c') {
        const src = state.classes.find(c => c.id === id);
        const targets = state.classes.filter(c => c.id !== id && c.curriculumId === src.curriculumId);
        if (!confirm(`Ghi đè tiến độ của ${targets.length} lớp: ${targets.map(c => c.code).join(', ')}?`)) return;
        const items = state.curriculums.find(x => x.id === src.curriculumId)?.items || [];
        targets.forEach(c => {
          state.progressByClass[c.id] = Object.fromEntries(items.map(it => [it.id, getCurItemProgress(src.curriculumId, it.id, src.id)]));
          classes++;
        });
      } else {
        const term = state.terms.find(t => t.id === id);
        Object.entries(term.progressByClass || {}).forEach(([cid, map]) => {
          state.progressByClass[cid] = { ...clone(map), ...(state.progressByClass[cid] || {}) };
        });
        const touched = new Set();
        const key = a => `${a.classId}|${canonicalModuleName(a.moduleNameOverride || state.modules.find(m => m.id === a.moduleId)?.name || a.moduleId).toLowerCase()}`;
        const have = new Set(state.assignments.map(key));
        const groups = {}; // một môn có thể chia nhiều phân công
        (term.assignments || []).forEach(a => (groups[key(a)] = groups[key(a)] || []).push(a));
        Object.entries(groups).forEach(([k, list]) => {
          const a = list[0];
          const cls = state.classes.find(c => c.id === a.classId);
          if (!cls) return;
          const total = Math.max(...list.map(x => Number(x.totalHours) || 0));
          const done = Math.max(...list.map(x => Number(x.taughtBefore ?? x.hoursAlreadyTaught) || 0)) + list.reduce((s, x) => s + (Number(x.hoursInTerm) || 0), 0);
          if (done >= total) {
            const name = k.split('|')[1];
            const it = state.curriculums.find(x => x.id === cls.curriculumId)?.items?.find(x => canonicalModuleName(x.name).toLowerCase() === name);
            if (it) {
              const sem = getCurItemProgress(cls.curriculumId, it.id, cls.id).semester;
              (state.progressByClass[cls.id] = state.progressByClass[cls.id] || {})[it.id] = { status: 'studied', semester: sem };
              touched.add(cls.id);
            }
          } else if (addAsg && !have.has(k)) {
            const next = clone(a);
            delete next.excelWeeklyHours;
            Object.assign(next, {
              id: 'a' + Date.now() + '_' + modules, totalHours: total, taughtBefore: done, hoursAlreadyTaught: done,
              hoursInTerm: total - done, hoursNextTerm: 0,
              segments: [{ startDate: '', endDate: '', hours: total - done, mainShift: cls.mainShift || 'S', shift: cls.mainShift || 'S' }]
            });
            state.assignments.push(next);
            modules++; touched.add(cls.id);
          }
        });
        classes = touched.size;
      }
      saveState(); closeModal(); renderAll();
      showToast(`Đã cập nhật tiến độ ${classes} lớp, thêm ${modules} môn còn dở.`, 'success');
    }

    // 3. Lưu và mở riêng từng kỳ, không đè các kỳ khác
    function saveActiveTermFile() {
      saveState();
      const term = (state.terms || []).find(t => t.id === state.activeTermId);
      if (!term) return showToast('Database chưa có danh sách kỳ học.', 'error');
      const url = URL.createObjectURL(new Blob([JSON.stringify({ ...buildPersistableState(state), terms: [term], singleTerm: true }, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = `kehoach_${term.id}.json`; a.click();
      URL.revokeObjectURL(url);
    }

    function withSingleTerm(parsed) {
      if (!parsed.singleTerm) return parsed;
      const { singleTerm, ...db } = parsed;
      if (!(state.terms || []).length) return db;
      const term = db.terms[0];
      syncActiveTermBack();
      const i = state.terms.findIndex(t => t.id === term.id);
      if (i >= 0 && !confirm(`Thay dữ liệu "${term.termName}" đang có bằng dữ liệu trong file? Các kỳ khác giữ nguyên.`)) return state;
      const terms = [...state.terms];
      if (i >= 0) terms[i] = term; else terms.push(term);
      return { ...state, terms, activeTermId: term.id };
    }

    function openTcOddHoursModal() {
      const rows = [];
      state.classes.filter(c => c.level === 'TC').forEach(c => {
        const weeks = {};
        state.assignments.filter(a => a.classId === c.id).forEach(a =>
          Object.entries(a.excelWeeklyHours || {}).forEach(([k, v]) => { weeks[k] = (weeks[k] || 0) + Number(v); }));
        Object.keys(weeks).map(Number).sort((a, b) => a - b).forEach(k => {
          const odd = weeks[k] % 4;
          const mon = addDays(parseISO(getMondayOf(state.settings.semesterStart || '2026-07-27')), (k - 1) * 7);
          const cap = [0, 1, 2, 3, 4].filter(d => !getHolidayMap().has(formatISO(addDays(mon, d)))).length * 8;
          if (weeks[k] > cap) rows.push(`<tr class="border-b text-red-700"><td class="py-1">${c.code}</td><td>Tuần ${k}</td><td>${weeks[k]}h</td><td>vượt ${weeks[k] - cap}h so với số buổi (có ngày nghỉ): chuyển sang tuần khác hoặc học bù T7</td></tr>`);
          if (odd) rows.push(`<tr class="border-b"><td class="py-1">${c.code}</td><td>Tuần ${k}</td><td>${weeks[k]}h</td><td>thêm ${4 - odd}h hoặc bớt ${odd}h</td></tr>`);
        });
      });
      openModal('Tuần cần chỉnh giờ (lớp Trung cấp)', rows.length
        ? `<p class="text-xs mb-2">Dòng đỏ là tuần thiếu buổi. Dòng thường là tuần có tổng giờ không chia hết cho 4.</p><table class="w-full text-xs text-left"><tr class="border-b font-bold"><th>Lớp</th><th>Tuần</th><th>Tổng</th><th>Cách xử lý</th></tr>${rows.join('')}</table>`
        : '<p class="text-sm">Không có tuần nào cần chỉnh.</p>');
    }

    function expandAssignment(asg, holidayMap) {
      const cls = state.classes.find(c => c.id === asg.classId);
      const mod = state.modules.find(m => m.id === asg.moduleId)
        || (asg.moduleNameOverride ? { id: asg.moduleId || '', code: asg.moduleCodeOverride || '', name: asg.moduleNameOverride, totalHours: asg.totalHours || 50 } : null);
      const sessionHrs = getHoursPerSession(cls);
      const sessions = [];

      // Nếu phân công có phân bổ giờ chuẩn theo từng tuần từ Excel (hoặc sau khi kéo trượt tuần)
      if (asg.excelWeeklyHours && Object.keys(asg.excelWeeklyHours).length > 0) {
        const firstMon = parseISO(getMondayOf(state.settings.semesterStart || '2026-07-27'));
        const mainSh = (asg.segments && asg.segments[0] && (asg.segments[0].shift || asg.segments[0].mainShift)) || (cls && cls.mainShift) || 'S';
        const wkEntries = Object.entries(asg.excelWeeklyHours)
          .map(([k, v]) => [Number(k), Number(v)])
          .filter(([k, v]) => k >= 1 && v > 0)
          .sort((a, b) => a[0] - b[0]);
        for (const [wkIdx, wkHours] of wkEntries) {
          const monDt = addDays(firstMon, (wkIdx - 1) * 7);
          const monIso = formatISO(monDt);
          if (cls && cls.level === 'TC') {
            for (const s of tcWeekPlan(cls, wkIdx, holidayMap)[asg.id] || []) {
              sessions.push({
                ...s, monday: monIso, assignmentId: asg.id, classId: asg.classId, moduleId: asg.moduleId,
                teacher1Id: asg.teacher1Id, room1: asg.room1 || '',
                teacher2Id: asg.teacher2Id || '', room2: asg.room2 || '', level: 'TC'
              });
            }
            continue;
          }
          let rem = wkHours;
          const useBoth = wkHours > 5 * sessionHrs;
          const shList = useBoth ? ['S', 'C'] : [mainSh];
          for (let d = 0; d < 5 && rem > 0; d++) {
            const cur = addDays(monDt, d);
            const iso = formatISO(cur);
            if (holidayMap.has(iso)) continue;
            for (const sh of shList) {
              if (rem <= 0) break;
              const hrs = Math.min(sessionHrs, rem);
              sessions.push({
                date: iso,
                dow: cur.getDay(),
                monday: monIso,
                shift: sh,
                hours: hrs,
                assignmentId: asg.id,
                classId: asg.classId,
                moduleId: asg.moduleId,
                teacher1Id: asg.teacher1Id,
                room1: asg.room1 || '',
                teacher2Id: asg.teacher2Id || '',
                room2: asg.room2 || '',
                level: cls ? cls.level : 'CD'
              });
              rem -= hrs;
            }
          }
          if (rem > 0) {
            sessions.push({
              date: monIso,
              dow: 1,
              monday: monIso,
              shift: mainSh,
              hours: rem,
              assignmentId: asg.id,
              classId: asg.classId,
              moduleId: asg.moduleId,
              teacher1Id: asg.teacher1Id,
              room1: asg.room1 || '',
              teacher2Id: asg.teacher2Id || '',
              room2: asg.room2 || '',
              level: cls ? cls.level : 'CD'
            });
          }
        }
        const startDate = sessions.length ? sessions[0].date : '';
        const endDate = sessions.length ? sessions[sessions.length - 1].date : '';
        const scheduledHours = sessions.reduce((s, x) => s + x.hours, 0);
        return { asg, cls, mod, sessions, startDate, endDate, scheduledHours };
      }

      const segs = (asg.segments && asg.segments.length > 0)
        ? asg.segments
        : [];

      for (const seg of segs) {
        let remaining = Number(seg.hours) || 0;
        if (!seg.startDate) continue;
        const ds = getSegmentDayShifts(seg);
        const makeups = normalizeHolidayMakeups(seg.holidayMakeups, sessionHrs);
        const makeupsByDate = new Map();
        makeups.forEach((m, mi) => {
          if (!makeupsByDate.has(m.date)) makeupsByDate.set(m.date, []);
          makeupsByDate.get(m.date).push({ ...m, _idx: mi });
        });
        const usedMakeups = new Set();
        const hasAnyDay = [1, 2, 3, 4, 5, 6, 0].some(d => (ds[d] || []).length > 0);
        if (!hasAnyDay && !makeups.length) continue;
        let cur = parseISO(seg.startDate);
        const hasCapEnd = Boolean(seg.useEndDate && seg.endDate && seg.endDate >= seg.startDate);
        const endDt = hasCapEnd ? parseISO(seg.endDate) : null;
        if (!hasCapEnd && remaining <= 0) continue;
        const firstH = (cls && cls.level === 'TC' && Number(seg.firstSessionHours) > 0 && Number(seg.firstSessionHours) < sessionHrs)
          ? Number(seg.firstSessionHours) : 0;
        let segSessionIdx = 0;
        let guard = 0;

        const pushMakeupSession = (m) => {
          const hrs = hasCapEnd ? m.hours : Math.min(m.hours, remaining);
          if (hrs <= 0) return;
          const mDt = parseISO(m.date);
          sessions.push({
            date: m.date,
            dow: mDt.getDay(),
            monday: getMondayOf(m.date),
            shift: m.shift,
            hours: hrs,
            isHolidayMakeup: true,
            assignmentId: asg.id,
            classId: asg.classId,
            moduleId: asg.moduleId,
            teacher1Id: asg.teacher1Id,
            room1: asg.room1 || '',
            teacher2Id: asg.teacher2Id || '',
            room2: asg.room2 || '',
            level: cls ? cls.level : 'CD'
          });
          if (!hasCapEnd) remaining -= hrs;
        };

        makeups.forEach((m, mi) => {
          if (m.date < seg.startDate && (hasCapEnd || remaining > 0)) {
            usedMakeups.add(mi);
            pushMakeupSession(m);
          }
        });

        while (guard < 1000) {
          guard++;
          if (hasCapEnd && cur > endDt) break;
          if (!hasCapEnd && remaining <= 0) break;
          const iso = formatISO(cur);
          const shList = !holidayMap.has(iso) ? (ds[cur.getDay()] || []) : [];
          if (shList.length) {
            for (const sh of shList) {
              if (!hasCapEnd && remaining <= 0) break;
              const isChainedFirst = (segSessionIdx === 0 && firstH > 0);
              const cap = isChainedFirst ? firstH : sessionHrs;
              const hrs = hasCapEnd ? cap : Math.min(cap, remaining);
              sessions.push({
                date: iso,
                dow: cur.getDay(), // 1..5, 6=T7, 0=CN
                monday: getMondayOf(iso),
                shift: sh,
                hours: hrs,
                isChainedFirst,
                assignmentId: asg.id,
                classId: asg.classId,
                moduleId: asg.moduleId,
                teacher1Id: asg.teacher1Id,
                room1: asg.room1 || '',
                teacher2Id: asg.teacher2Id || '',
                room2: asg.room2 || '',
                level: cls ? cls.level : 'CD'
              });
              segSessionIdx++;
              if (!hasCapEnd) remaining -= hrs;
            }
          }
          const mkList = makeupsByDate.get(iso) || [];
          for (const m of mkList) {
            if (!hasCapEnd && remaining <= 0) break;
            usedMakeups.add(m._idx);
            pushMakeupSession(m);
          }
          cur = addDays(cur, 1);
        }

        makeups.forEach((m, mi) => {
          if (usedMakeups.has(mi)) return;
          if (hasCapEnd || remaining > 0) {
            usedMakeups.add(mi);
            pushMakeupSession(m);
          }
        });
      }

      // Sắp xếp theo ngày và luôn đặt Sáng (S) trước Chiều (C) để TKB hiển thị chuẩn dạng S5+C5
      sessions.sort((a, b) => {
        const dc = a.date.localeCompare(b.date);
        if (dc !== 0) return dc;
        return (a.shift === 'S' ? 0 : 1) - (b.shift === 'S' ? 0 : 1);
      });

      const startDate = sessions.length ? sessions[0].date : '';
      const endDate = sessions.length ? sessions[sessions.length - 1].date : '';
      const scheduledHours = sessions.reduce((s, x) => s + x.hours, 0);

      return { asg, cls, mod, sessions, startDate, endDate, scheduledHours };
    }

    // Build TKB rows for a single assignment (grouping consecutive weeks with identical T2..T6 pattern!)
    function buildTkbRowsForAssignment(expanded) {
      const { asg, sessions } = expanded;
      if (!sessions.length) return [];

      // Group sessions by Monday of week
      const weekMap = new Map();
      sessions.forEach(s => {
        if (!weekMap.has(s.monday)) {
          weekMap.set(s.monday, {
            monday: s.monday,
            days: { 1: '', 2: '', 3: '', 4: '', 5: '', 6: '', 0: '' },
            hours: 0,
            minDate: s.date,
            maxDate: s.date
          });
        }
        const wk = weekMap.get(s.monday);
        const label = `${s.shift}${s.hours}`;
        wk.days[s.dow] = wk.days[s.dow] ? `${wk.days[s.dow]}+${label}` : label;
        wk.hours += s.hours;
        if (s.date < wk.minDate) wk.minDate = s.date;
        if (s.date > wk.maxDate) wk.maxDate = s.date;
      });

      const weeks = Array.from(weekMap.values()).sort((a, b) => a.monday.localeCompare(b.monday));
      const groups = [];

      weeks.forEach(wk => {
        const pattern = [1, 2, 3, 4, 5, 6, 0].map(d => wk.days[d]).join('|');
        const prev = groups[groups.length - 1];
        // Check consecutive week and identical pattern
        const isConsecutive = prev && formatISO(addDays(parseISO(prev.lastMonday), 7)) === wk.monday;
        if (prev && isConsecutive && prev.pattern === pattern) {
          prev.lastMonday = wk.monday;
          prev.endDate = wk.maxDate;
          prev.hours += wk.hours;
        } else {
          groups.push({
            pattern,
            days: { ...wk.days },
            firstMonday: wk.monday,
            lastMonday: wk.monday,
            startDate: wk.minDate,
            endDate: wk.maxDate,
            hours: wk.hours
          });
        }
      });

      // Calculate running Đã dạy / Dạy trong kỳ / Kỳ sau matching the official PDF!
      let runningTaught = Number(asg.hoursAlreadyTaught) || 0;
      const totalModHours = Number(asg.totalHours) || expanded.scheduledHours;

      return groups.map(g => {
        const taughtBefore = runningTaught;
        const teachInRow = g.hours;
        runningTaught += teachInRow;
        const remainAfter = Math.max(0, totalModHours - runningTaught);
        return {
          days: g.days,
          totalHours: totalModHours,
          alreadyTaught: taughtBefore,
          hoursInRow: teachInRow,
          afterRow: remainAfter,
          startDate: g.startDate,
          endDate: g.endDate
        };
      });
    }

    // Master recompute: calculates all sessions, weekly buckets, teacher hours, and ALL errors/conflicts
    // Thực tập sản xuất / thực tập tốt nghiệp / thực tập nghề nghiệp cho lớp Cao Đẳng:
    // Giáo viên chỉ quản lý, KHÔNG lên lớp, KHÔNG đi theo lớp, KHÔNG tính giờ lên lớp / trùng ca / trùng coi thi.
    function isCdInternshipManagement(asg, cls = null, mod = null) {
      if (!asg) return false;
      const c = cls || (state.classes || []).find(x => x.id === asg.classId);
      const isCd = c ? (c.level === 'CD' || /^CĐ\b|^CD\b/i.test(String(c.code || '').trim())) : false;
      if (!isCd) return false;
      const m = mod || (state.modules || []).find(x => x.id === asg.moduleId);
      const rawName = `${asg.moduleCodeOverride || (m ? m.code : '')} ${asg.moduleNameOverride || (m ? m.name : '')}`.trim();
      return /thực\s*tập\s*(sản\s*xuất|tốt\s*nghiệp|nghề\s*nghiệp|doanh\s*nghiệp)|tt\s*(sản\s*xuất|tốt\s*nghiệp|sx|tn)\b|ttsx|tttn/i.test(rawName);
    }

    function recomputeSchedule() {
      const holidayMap = getHolidayMap();
      const expandedList = state.assignments.map(a => expandAssignment(a, holidayMap));

      // Maps for conflict & overload detection
      // teacherDayMap: key `${teacherId}|${date}` -> { hours, shifts: {S: [...], C: [...]}, entries: [...] }
      const teacherDayMap = new Map();
      // classSlotMap: key `${classId}|${date}|${shift}` -> [...]
      const classSlotMap = new Map();
      // roomSlotMap: key `${room}|${date}|${shift}` -> [...]
      const roomSlotMap = new Map();

      const teacherTotals = new Map();
      state.teachers.forEach(t => {
        teacherTotals.set(t.id, {
          teacher: t,
          totalHours: 0,
          daysSet: new Set(),
          maxDailyHours: 0,
          overloadDays: 0,
          byDate: new Map(),
          managedInternships: []
        });
      });

      const assignmentErrors = new Map(); // assignmentId -> [errorStrings]
      const addAsgErr = (asgId, msg) => {
        if (!assignmentErrors.has(asgId)) assignmentErrors.set(asgId, []);
        if (!assignmentErrors.get(asgId).includes(msg)) assignmentErrors.get(asgId).push(msg);
      };

      const conflicts = [];
      const cv = getConflictVisibility();

      // 1. Check competency mismatch (skip CD internship management)
      expandedList.forEach(exp => {
        const { asg, mod, cls } = exp;
        const isCdMgmt = isCdInternshipManagement(asg, cls, mod);
        exp.isCdInternshipMgmt = isCdMgmt;
        if (isCdMgmt) {
          [asg.teacher1Id, asg.teacher2Id].filter(Boolean).forEach(tid => {
            const tt = teacherTotals.get(tid);
            if (tt) tt.managedInternships.push({ cls, mod, asg });
          });
          return;
        }
        [asg.teacher1Id, asg.teacher2Id].filter(Boolean).forEach(tid => {
          const t = state.teachers.find(x => x.id === tid);
          if (cv.competency && t && mod && !(t.qualifiedModules || []).includes(mod.id)) {
            const msg = `GV ${t.name} chưa được tích chuyên môn cho ${mod.code} (${cls ? cls.code : ''})`;
            conflicts.push({ type: 'competency', severity: 'warning', date: exp.startDate, teacherId: tid, assignmentId: asg.id, message: msg });
            addAsgErr(asg.id, msg);
          }
        });
      });

      // 2. Populate daily maps
      expandedList.forEach(exp => {
        const { asg, cls, mod, sessions } = exp;
        const isCdMgmt = Boolean(exp.isCdInternshipMgmt);
        sessions.forEach(s => {
          // Class slot check (vẫn giữ lịch thực tập của lớp sinh viên)
          const cKey = `${s.classId}|${s.date}|${s.shift}`;
          if (!classSlotMap.has(cKey)) classSlotMap.set(cKey, []);
          classSlotMap.get(cKey).push({ s, cls, mod, asg });

          // Nếu là Thực tập SX/TN lớp Cao đẳng: GV chỉ quản lý, KHÔNG tính lên lớp / không cộng giờ đứng lớp / không trùng ca / không chiếm phòng
          if (isCdMgmt) return;

          // Teacher(s) & Room(s)
          const pairs = [];
          if (s.teacher1Id) pairs.push({ tid: s.teacher1Id, room: s.room1, ca: s.teacher2Id ? 'Ca 1' : '' });
          if (s.teacher2Id) pairs.push({ tid: s.teacher2Id, room: s.room2, ca: 'Ca 2' });

          pairs.forEach(({ tid, room, ca }) => {
            const tdKey = `${tid}|${s.date}`;
            if (!teacherDayMap.has(tdKey)) {
              teacherDayMap.set(tdKey, { teacherId: tid, date: s.date, hours: 0, S: [], C: [], entries: [] });
            }
            const td = teacherDayMap.get(tdKey);
            td.hours += s.hours;
            const entry = { s, cls, mod, asg, room, ca };
            td[s.shift].push(entry);
            td.entries.push(entry);

            const tt = teacherTotals.get(tid);
            if (tt) {
              tt.totalHours += s.hours;
              tt.daysSet.add(s.date);
              if (!tt.byDate.has(s.date)) tt.byDate.set(s.date, []);
              tt.byDate.get(s.date).push(entry);
            }

            if (room && room.trim()) {
              const rKey = `${room.trim().toLowerCase()}|${s.date}|${s.shift}`;
              if (!roomSlotMap.has(rKey)) roomSlotMap.set(rKey, []);
              roomSlotMap.get(rKey).push({ s, cls, mod, asg, room: room.trim(), tid });
            }
          });
        });
      });

      // 3. Evaluate teacher daily overload (>10h/day) & same-shift conflict
      const maxH = Number(state.settings.maxHoursPerDay) || 10;
      teacherDayMap.forEach(td => {
        const t = state.teachers.find(x => x.id === td.teacherId);
        const tName = t ? t.name : td.teacherId;
        const tt = teacherTotals.get(td.teacherId);
        if (tt && td.hours > tt.maxDailyHours) tt.maxDailyHours = td.hours;

        if (td.hours > maxH) {
          if (tt) tt.overloadDays++;
          if (cv.overload) {
            const detail = td.entries.map(e => `${e.cls?.code} (${e.mod?.code}, ${e.s.shift}${e.s.hours})`).join(' + ');
            const msg = `QUÁ ${maxH}H/NGÀY: GV ${tName} ngày ${formatVN(td.date)} dạy ${td.hours} giờ [${detail}]`;
            conflicts.push({ type: 'overload', severity: 'error', date: td.date, teacherId: td.teacherId, message: msg });
            td.entries.forEach(e => addAsgErr(e.asg.id, `GV ${tName} dạy ${td.hours}h ngày ${formatVN(td.date)} (> ${maxH}h)`));
          }
        }

        ['S', 'C'].forEach(sh => {
          if (cv.teacher_clash && td[sh].length > 1) {
            const allTc = td[sh].every(e => e.cls?.level === 'TC');
            const sumShiftH = td[sh].reduce((acc, e) => acc + (Number(e.s.hours) || 0), 0);
            if (allTc && sumShiftH <= 4) return; // Hợp lệ: gối môn Trung cấp trong cùng buổi 4h
            const detail = td[sh].map(e => `${e.cls?.code} - ${e.mod?.code}`).join(' & ');
            const msg = `TRÙNG CA ${sh === 'S' ? 'SÁNG' : 'CHIỀU'}: GV ${tName} ngày ${formatVN(td.date)} dạy cùng lúc ${detail}`;
            conflicts.push({ type: 'teacher_clash', severity: 'error', date: td.date, teacherId: td.teacherId, message: msg });
            td[sh].forEach(e => addAsgErr(e.asg.id, `GV ${tName} trùng ca ${sh} ngày ${formatVN(td.date)}`));
          }
        });
      });

      // 4. Evaluate class same-shift conflict
      classSlotMap.forEach((arr, key) => {
        if (cv.class_clash && arr.length > 1) {
          const isTc = arr[0].cls?.level === 'TC';
          const sumShiftH = arr.reduce((acc, e) => acc + (Number(e.s.hours) || 0), 0);
          if (isTc && sumShiftH <= 4) return; // Hợp lệ: gối môn Trung cấp (VD 2h+2h hoặc 3h+1h = 4h)
          const [, date, sh] = key.split('|');
          const cCode = arr[0].cls?.code || '';
          const detail = arr.map(e => e.mod?.code).join(' & ');
          const msg = `TRÙNG LỊCH LỚP: ${cCode} ngày ${formatVN(date)} ca ${sh} học cùng lúc ${detail}`;
          conflicts.push({ type: 'class_clash', severity: 'error', date, classId: arr[0].s.classId, message: msg });
          arr.forEach(e => addAsgErr(e.asg.id, `Lớp ${cCode} trùng môn ca ${sh} ngày ${formatVN(date)}`));
        }
      });

      // 5. Evaluate room conflict
      roomSlotMap.forEach((arr, key) => {
        if (cv.room_clash && arr.length > 1) {
          const allTc = arr.every(e => e.cls?.level === 'TC');
          const sumShiftH = arr.reduce((acc, e) => acc + (Number(e.s.hours) || 0), 0);
          if (allTc && sumShiftH <= 4) return; // Hợp lệ: gối môn Trung cấp cùng phòng trong buổi 4h
          const [, date, sh] = key.split('|');
          const roomName = arr[0].room;
          const detail = arr.map(e => `${e.cls?.code} (${e.mod?.code})`).join(' & ');
          const msg = `TRÙNG PHÒNG ${roomName}: Ngày ${formatVN(date)} ca ${sh} xếp chung ${detail}`;
          conflicts.push({ type: 'room_clash', severity: 'warning', date, message: msg });
          arr.forEach(e => addAsgErr(e.asg.id, `Trùng phòng ${roomName} ngày ${formatVN(date)}`));
        }
      });

      // Sort conflicts: errors first, then by date
      conflicts.sort((a, b) => {
        if (a.severity !== b.severity) return a.severity === 'error' ? -1 : 1;
        return (a.date || '').localeCompare(b.date || '');
      });

      // Build semester week columns
      const weeks = [];
      const firstMonday = getMondayOf(state.settings.semesterStart || '2026-07-27');
      const weeksCount = Number(state.settings.weeksCount) || 16;
      for (let i = 0; i < weeksCount; i++) {
        const mon = addDays(parseISO(firstMonday), i * 7);
        const fri = addDays(mon, 4);
        const monIso = formatISO(mon);
        const friIso = formatISO(fri);
        // Check if any holiday falls in this week (Mon..Fri)
        const holInfoMap = getHolidayInfoMap();
        const wkHolidays = [];
        for (let d = 0; d < 5; d++) {
          const di = formatISO(addDays(mon, d));
          if (holInfoMap.has(di)) {
            const hi = holInfoMap.get(di);
            wkHolidays.push({ date: di, name: hi.name, isMakeup: hi.isMakeup, noteType: hi.noteType });
          }
        }
        weeks.push({ index: i + 1, monday: monIso, friday: friIso, holidays: wkHolidays });
      }

      computedCache = {
        holidayMap,
        expandedList,
        teacherDayMap,
        teacherTotals,
        conflicts,
        assignmentErrors,
        weeks
      };
      return computedCache;
    }

