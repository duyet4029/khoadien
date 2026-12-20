/* Hàm ngày tháng cơ bản và lịch âm */
    /* =========================================================================
       DATE & SCHEDULING ENGINE
       ========================================================================= */
    function parseISO(str) {
      const [y, m, d] = str.split('-').map(Number);
      return new Date(y, m - 1, d);
    }

    function formatISO(dt) {
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }

    function formatVN(iso) {
      if (!iso) return '';
      const [y, m, d] = iso.split('-');
      return `${d}/${m}/${y}`;
    }

    function formatShortVN(iso) {
      if (!iso) return '';
      const [, m, d] = iso.split('-');
      return `${d}/${m}`;
    }

    function parseVNToISO(str) {
      if (!str) return '';
      const s = str.trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
      const m = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
      if (!m) return '';
      const dd = String(Number(m[1])).padStart(2, '0');
      const mm = String(Number(m[2])).padStart(2, '0');
      const yy = m[3];
      const dt = new Date(Number(yy), Number(mm) - 1, Number(dd));
      if (dt.getFullYear() !== Number(yy) || dt.getMonth() !== Number(mm) - 1 || dt.getDate() !== Number(dd)) return '';
      return `${yy}-${mm}-${dd}`;
    }

    /* =========================================================================
       VIETNAMESE ASTRONOMICAL LUNAR CALENDAR ENGINE (UTC+7, Hồ Ngọc Đức)
       ========================================================================= */
    function _vInt(d) { return Math.floor(d); }
    function _jdFromDate(dd, mm, yy) {
      const a = _vInt((14 - mm) / 12);
      const y = yy + 4800 - a;
      const m = mm + 12 * a - 3;
      let jd = dd + _vInt((153 * m + 2) / 5) + 365 * y + _vInt(y / 4) - _vInt(y / 100) + _vInt(y / 400) - 32045;
      if (jd < 2299161) jd = dd + _vInt((153 * m + 2) / 5) + 365 * y + _vInt(y / 4) - 32083;
      return jd;
    }
    function _jdToDate(jd) {
      let a, b, c;
      if (jd > 2299160) {
        a = jd + 32044;
        b = _vInt((4 * a + 3) / 146097);
        c = a - _vInt((b * 146097) / 4);
      } else { b = 0; c = jd + 32082; }
      const d = _vInt((4 * c + 3) / 1461);
      const e = c - _vInt((1461 * d) / 4);
      const m = _vInt((5 * e + 2) / 153);
      const day = e - _vInt((153 * m + 2) / 5) + 1;
      const month = m + 3 - 12 * _vInt(m / 10);
      const year = b * 100 + d - 4800 + _vInt(m / 10);
      return [day, month, year];
    }
    function _getNewMoonDay(k, tz) {
      const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = Math.PI / 180;
      let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
      Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
      const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
      const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
      const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
      let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
      C1 -= 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
      C1 -= 0.0004 * Math.sin(dr * 3 * Mpr);
      C1 += 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
      C1 -= 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
      C1 -= 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
      C1 += 0.0010 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
      const deltat = T < -11
        ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
        : -0.000278 + 0.000265 * T + 0.000262 * T2;
      return _vInt(Jd1 + C1 - deltat + 0.5 + tz / 24);
    }
    function _getSunLongitude(jdn, tz) {
      const T = (jdn - 2451545.5 - tz / 24) / 36525, T2 = T * T, dr = Math.PI / 180;
      const M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
      const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
      let DL = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
      DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.000290 * Math.sin(dr * 3 * M);
      let L = (L0 + DL) * dr;
      L -= Math.PI * 2 * _vInt(L / (Math.PI * 2));
      return _vInt(L / Math.PI * 6);
    }
    function _getLunarMonth11(yy, tz) {
      const off = _jdFromDate(31, 12, yy) - 2415021;
      const k = _vInt(off / 29.530588853);
      let nm = _getNewMoonDay(k, tz);
      if (_getSunLongitude(nm, tz) >= 9) nm = _getNewMoonDay(k - 1, tz);
      return nm;
    }
    function _getLeapMonthOffset(a11, tz) {
      const k = _vInt((a11 - 2415021.076998695) / 29.530588853 + 0.5);
      let last = 0, i = 1, arc = _getSunLongitude(_getNewMoonDay(k + i, tz), tz);
      do { last = arc; i++; arc = _getSunLongitude(_getNewMoonDay(k + i, tz), tz); } while (arc !== last && i < 14);
      return i - 1;
    }
    function convertSolar2Lunar(dd, mm, yy, tz = 7) {
      const dayNumber = _jdFromDate(dd, mm, yy);
      const k = _vInt((dayNumber - 2415021.076998695) / 29.530588853);
      let monthStart = _getNewMoonDay(k + 1, tz);
      if (monthStart > dayNumber) monthStart = _getNewMoonDay(k, tz);
      let a11 = _getLunarMonth11(yy, tz), b11 = a11, lunarYear;
      if (a11 >= monthStart) { lunarYear = yy; a11 = _getLunarMonth11(yy - 1, tz); }
      else { lunarYear = yy + 1; b11 = _getLunarMonth11(yy + 1, tz); }
      const lunarDay = dayNumber - monthStart + 1;
      const diff = _vInt((monthStart - a11) / 29);
      let lunarLeap = 0, lunarMonth = diff + 11;
      if (b11 - a11 > 365) {
        const leapMonthDiff = _getLeapMonthOffset(a11, tz);
        if (diff >= leapMonthDiff) { lunarMonth = diff + 10; if (diff === leapMonthDiff) lunarLeap = 1; }
      }
      if (lunarMonth > 12) lunarMonth -= 12;
      if (lunarMonth >= 11 && diff < 4) lunarYear -= 1;
      return { day: lunarDay, month: lunarMonth, year: lunarYear, leap: lunarLeap };
    }
    function convertLunar2Solar(lunarDay, lunarMonth, lunarYear, lunarLeap = 0, tz = 7) {
      let a11, b11;
      if (lunarMonth < 11) { a11 = _getLunarMonth11(lunarYear - 1, tz); b11 = _getLunarMonth11(lunarYear, tz); }
      else { a11 = _getLunarMonth11(lunarYear, tz); b11 = _getLunarMonth11(lunarYear + 1, tz); }
      const k = _vInt(0.5 + (a11 - 2415021.076998695) / 29.530588853);
      let off = lunarMonth - 11;
      if (off < 0) off += 12;
      if (b11 - a11 > 365) {
        const leapOff = _getLeapMonthOffset(a11, tz);
        let leapMonth = leapOff - 2;
        if (leapMonth < 0) leapMonth += 12;
        if (lunarLeap !== 0 && lunarMonth !== leapMonth) return null;
        else if (lunarLeap !== 0 || off >= leapOff) off += 1;
      }
      const monthStart = _getNewMoonDay(k + off, tz);
      const [d, m, y] = _jdToDate(monthStart + lunarDay - 1);
      return { day: d, month: m, year: y, iso: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` };
    }

    function getActiveTermYears() {
      const startISO = state.settings.semesterStart || '2026-07-27';
      const startDt = parseISO(startISO);
      const endDt = addDays(startDt, (Number(state.settings.weeksCount) || 24) * 7);
      const y1 = startDt.getFullYear();
      const y2 = endDt.getFullYear();
      return y1 === y2 ? [y1] : [y1, y2];
    }

    function getSelectedTetLunarDays() {
      const cbs = document.querySelectorAll('.tet-day-cb');
      if (!cbs || !cbs.length) {
        return ['27-12','28-12','29-12','1-1','2-1','3-1','4-1','5-1'];
      }
      return Array.from(cbs).filter(cb => cb.checked).map(cb => cb.value);
    }

    function generateLunarAndSolarHolidaysForTerm(customTetDays = null) {
      const selectedTet = Array.isArray(customTetDays) ? customTetDays : getSelectedTetLunarDays();
      const tetSet = new Set(selectedTet);

      // Giữ lại các ngày tùy chỉnh ngoài bộ Tết ÂL
      const map = new Map();
      (state.holidays || []).forEach(h => {
        const r = (h && h.calType && h.day && h.month) ? h : normalizeSingleHolidayToRule(h);
        if (!r) return;
        const isTetRule = r.calType === 'lunar' && ((r.month === 12 && r.day >= 25) || (r.month === 1 && r.day <= 10));
        if (!isTetRule) map.set(getHolidayRuleKey(r), r);
      });

      // Đồng bộ toàn bộ ngày lễ chuẩn (ngoài Tết)
      getDefaultStandardHolidayRules().forEach(r => {
        const isTetRule = r.calType === 'lunar' && ((r.month === 12 && r.day >= 25) || (r.month === 1 && r.day <= 10));
        if (!isTetRule) map.set(getHolidayRuleKey(r), Object.assign({}, r));
      });

      // Đồng bộ các ngày Tết Nguyên Đán Âm lịch theo checkbox đã tick
      const tetMeta = {
        '26-12': { day: 26, month: 12, lunarLabel: '26/12AL', name: 'Nghỉ Tết Nguyên đán (26 Tết)' },
        '27-12': { day: 27, month: 12, lunarLabel: '27/12AL', name: 'Nghỉ Tết Nguyên đán' },
        '28-12': { day: 28, month: 12, lunarLabel: '28AL', name: 'Tết Nguyên Đán (28 Tết)' },
        '29-12': { day: 29, month: 12, lunarLabel: '29AL', name: 'Tết Nguyên Đán (29 Tết)' },
        '30-12': { day: 30, month: 12, lunarLabel: '30AL', name: 'Tết Nguyên Đán (30 Tết)' },
        '1-1':   { day: 1,  month: 1,  lunarLabel: '01AL', name: 'Tết Nguyên Đán (Mùng 1)' },
        '2-1':   { day: 2,  month: 1,  lunarLabel: '02AL', name: 'Tết Nguyên Đán (Mùng 2)' },
        '3-1':   { day: 3,  month: 1,  lunarLabel: '03AL', name: 'Tết Nguyên Đán (Mùng 3)' },
        '4-1':   { day: 4,  month: 1,  lunarLabel: '04AL', name: 'Tết Nguyên Đán (Mùng 4)' },
        '5-1':   { day: 5,  month: 1,  lunarLabel: '05AL', name: 'Tết Nguyên Đán (Mùng 5)' },
        '6-1':   { day: 6,  month: 1,  lunarLabel: '06AL', name: 'Tết Nguyên Đán (Mùng 6)' },
        '7-1':   { day: 7,  month: 1,  lunarLabel: '07AL', name: 'Tết Nguyên Đán (Mùng 7)' },
        '8-1':   { day: 8,  month: 1,  lunarLabel: '08AL', name: 'Tết Nguyên Đán (Mùng 8)' },
        '9-1':   { day: 9,  month: 1,  lunarLabel: '09AL', name: 'Tết Nguyên Đán (Mùng 9)' }
      };
      tetSet.forEach(k => {
        const tm = tetMeta[k];
        if (tm) {
          const rule = { calType: 'lunar', day: tm.day, month: tm.month, name: tm.name, lunarLabel: tm.lunarLabel, noteType: 'holiday' };
          map.set(getHolidayRuleKey(rule), rule);
        }
      });

      state.holidays = Array.from(map.values()).sort((a, b) => getHolidayRuleSortKey(a) - getHolidayRuleSortKey(b));
      state.holidaysGlobalMigrated = true;
      saveState();
      renderAll();
      showToast('Đã đồng bộ bộ Ngày lễ chuẩn xuyên suốt tất cả các năm & học kỳ!', 'success');
    }

