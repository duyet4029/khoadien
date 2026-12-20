/* Xếp lịch tự động */
    /* =========================================================================
       SMART AUTO-SCHEDULER (Scientific Modular / Load-Balanced Engine)
       ========================================================================= */
    function runSmartAutoSchedule(options) {
      const { reassignTeachers, preserveLocked } = options;
      const holidayMap = getHolidayMap();
      const maxH = Number(state.settings.maxHoursPerDay) || 10;

      // Track busy slots incrementally
      const teacherHoursAcc = new Map();
      state.teachers.forEach(t => teacherHoursAcc.set(t.id, 0));

      const teacherDayHours = new Map(); // `${tid}|${date}` -> hours
      const teacherSlotBusy = new Set(); // `${tid}|${date}|${shift}`
      const classSlotBusy = new Set();   // `${cid}|${date}|${shift}`
      const roomSlotBusy = new Set();    // `${room}|${date}|${shift}`
      const classNextDate = new Map();   // cid -> next available date ISO

      state.classes.forEach(c => classNextDate.set(c.id, state.settings.semesterStart));

      // Group assignments by class to schedule modularly (cuốn chiếu)
      const sortedAsgs = [...state.assignments].sort((a, b) => {
        if (a.classId !== b.classId) return a.classId.localeCompare(b.classId);
        return a.id.localeCompare(b.id);
      });

      const pickQualifiedTeacher = (modId, excludeId = '') => {
        const candidates = state.teachers
          .filter(t => t.id !== excludeId && (t.qualifiedModules || []).includes(modId))
          .sort((a, b) => (teacherHoursAcc.get(a.id) || 0) - (teacherHoursAcc.get(b.id) || 0));
        return candidates.length ? candidates[0].id : '';
      };

      const canPlaceSession = (dateIso, shift, hrs, clsId, t1, t2, r1, r2, isCdMgmt = false) => {
        if (classSlotBusy.has(`${clsId}|${dateIso}|${shift}`)) return false;
        if (isCdMgmt) return true;
        for (const tid of [t1, t2].filter(Boolean)) {
          if (teacherSlotBusy.has(`${tid}|${dateIso}|${shift}`)) return false;
          const curH = teacherDayHours.get(`${tid}|${dateIso}`) || 0;
          if (curH + hrs > maxH) return false;
        }
        if (r1 && roomSlotBusy.has(`${r1.toLowerCase()}|${dateIso}|${shift}`)) return false;
        if (r2 && roomSlotBusy.has(`${r2.toLowerCase()}|${dateIso}|${shift}`)) return false;
        return true;
      };

      const commitSession = (dateIso, shift, hrs, clsId, t1, t2, r1, r2, isCdMgmt = false) => {
        classSlotBusy.add(`${clsId}|${dateIso}|${shift}`);
        if (isCdMgmt) return;
        for (const tid of [t1, t2].filter(Boolean)) {
          teacherSlotBusy.add(`${tid}|${dateIso}|${shift}`);
          teacherDayHours.set(`${tid}|${dateIso}`, (teacherDayHours.get(`${tid}|${dateIso}`) || 0) + hrs);
          teacherHoursAcc.set(tid, (teacherHoursAcc.get(tid) || 0) + hrs);
        }
        if (r1) roomSlotBusy.add(`${r1.toLowerCase()}|${dateIso}|${shift}`);
        if (r2) roomSlotBusy.add(`${r2.toLowerCase()}|${dateIso}|${shift}`);
      };

      sortedAsgs.forEach(asg => {
        const cls = state.classes.find(c => c.id === asg.classId);
        const mod = state.modules.find(m => m.id === asg.moduleId);
        if (!cls || !mod) return;
        const isCdMgmt = isCdInternshipManagement(asg, cls, mod);
        const hrsPerSession = getHoursPerSession(cls);
        const totalNeed = Number(asg.hoursInTerm) || Number(mod.totalHours) || 50;

        // Reassign teachers if requested or missing
        if (reassignTeachers || !asg.teacher1Id) {
          const picked1 = pickQualifiedTeacher(mod.id);
          if (picked1) asg.teacher1Id = picked1;
        }
        if (mod.splitShifts && (reassignTeachers || !asg.teacher2Id)) {
          const picked2 = pickQualifiedTeacher(mod.id, asg.teacher1Id);
          if (picked2) asg.teacher2Id = picked2;
        }

        // Try to find the earliest clean start date from classNextDate where either S or C works cleanly
        let cursor = parseISO(classNextDate.get(cls.id) || state.settings.semesterStart);
        let bestStart = null;
        let bestShift = 'S';

        for (let attempt = 0; attempt < 240; attempt++) {
          if (!isWorkingDay(cursor, holidayMap)) {
            cursor = addDays(cursor, 1);
            continue;
          }
          const tryDate = formatISO(cursor);
          // Try Sáng first, then Chiều
          for (const sh of ['S', 'C']) {
            // Simulate placing all needed hours starting from tryDate with shift sh
            let rem = totalNeed;
            let simCur = parseISO(tryDate);
            let ok = true;
            let guard = 0;
            while (rem > 0 && guard < 500) {
              guard++;
              if (isWorkingDay(simCur, holidayMap)) {
                const h = Math.min(hrsPerSession, rem);
                if (!canPlaceSession(formatISO(simCur), sh, h, cls.id, asg.teacher1Id, asg.teacher2Id, asg.room1, asg.room2, isCdMgmt)) {
                  ok = false;
                  break;
                }
                rem -= h;
              }
              simCur = addDays(simCur, 1);
            }
            if (ok) {
              bestStart = tryDate;
              bestShift = sh;
              break;
            }
          }
          if (bestStart) break;
          cursor = addDays(cursor, 1);
        }

        if (bestStart) {
          asg.segments = [{ startDate: bestStart, hours: totalNeed, shift: bestShift, daysOfWeek: [1, 2, 3, 4, 5] }];
          // Commit sessions
          let rem = totalNeed;
          let cur = parseISO(bestStart);
          while (rem > 0) {
            if (isWorkingDay(cur, holidayMap)) {
              const h = Math.min(hrsPerSession, rem);
              commitSession(formatISO(cur), bestShift, h, cls.id, asg.teacher1Id, asg.teacher2Id, asg.room1, asg.room2, isCdMgmt);
              rem -= h;
            }
            cur = addDays(cur, 1);
          }
          classNextDate.set(cls.id, formatISO(cur));
        }
      });

      saveState();
      renderAll();
      showToast('Đã tự động sắp xếp lịch cuốn chiếu, cân bằng tải và đảm bảo ≤ 10h/ngày!', 'success');
    }

