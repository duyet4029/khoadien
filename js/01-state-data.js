/* Dữ liệu, trạng thái, chuẩn hóa database, tiến độ CTĐT */
    /* =========================================================================
       DATA MODEL & DEFAULT SAMPLE DATA (Grounded in CĐ Việt - Hàn Quảng Ninh)
       ========================================================================= */
    const STORAGE_KEY = 'vhqn_teaching_plan_v3';
    // GITHUB_CFG_KEY & ADMIN_CFG_KEY đã được khai báo ở đầu script cùng EMBEDDED_BOOT_CONFIG
    let PRISTINE_HTML_SNAPSHOT = '';

    // Cấu hình GitHub/Admin lấy từ index.html (khối khgdBootCfgScript) hoặc khgd_config.js, không lưu lại ở đây.
    var EMBEDDED_BOOT_CONFIG = (typeof window !== 'undefined' && window.EMBEDDED_BOOT_CONFIG) ? window.EMBEDDED_BOOT_CONFIG : { githubConfig: {}, adminConfig: {} };

    function hashAdminPassword(raw) {
      const s = String(raw || '');
      let h1 = 0x811c9dc5;
      let h2 = 0x9e3779b9;
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        h1 ^= c;
        h1 = Math.imul(h1, 0x01000193) >>> 0;
        h2 = (Math.imul(h2, 33) ^ c) >>> 0;
        h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
      }
      for (let r = 0; r < 4; r++) {
        h1 = Math.imul((h1 ^ (h1 >>> 16)) >>> 0, 0x45d9f3b) >>> 0;
        h2 = Math.imul((h2 ^ (h2 >>> 15)) >>> 0, 0x27d4eb2d) >>> 0;
      }
      return 'vhqn_' + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
    }

    const DEFAULT_ADMIN_PASSWORD_HASH = hashAdminPassword('Vhqn@123');

    // Mã hóa nhẹ Token thành chuỗi vhqn_k1_... để không lộ nguyên văn prefix github_pat_ / ghp_
    function encodeGitHubToken(rawToken) {
      const t = String(rawToken || '').trim();
      if (!t) return '';
      const key = 'VHQN_KHGD_2026_KEY';
      const bytes = new TextEncoder().encode(t);
      const out = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) {
        out[i] = bytes[i] ^ key.charCodeAt(i % key.length) ^ ((i * 13 + 7) & 0xff);
      }
      let bin = '';
      for (let i = 0; i < out.length; i++) bin += String.fromCharCode(out[i]);
      return 'vhqn_k1_' + btoa(bin);
    }

    function decodeGitHubToken(enc) {
      const s = String(enc || '').trim();
      if (!s || !s.startsWith('vhqn_k1_')) return '';
      try {
        const key = 'VHQN_KHGD_2026_KEY';
        const bin = atob(s.slice(8));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) {
          bytes[i] = bin.charCodeAt(i) ^ key.charCodeAt(i % key.length) ^ ((i * 13 + 7) & 0xff);
        }
        return new TextDecoder('utf-8').decode(bytes);
      } catch {
        return '';
      }
    }

    function getExternalBootConfig() {
      const ext = (typeof window !== 'undefined' && window.KHGD_BOOT_CONFIG && typeof window.KHGD_BOOT_CONFIG === 'object')
        ? window.KHGD_BOOT_CONFIG
        : null;
      return ext;
    }

    function resolveTokenFromObj(obj) {
      if (!obj || typeof obj !== 'object') return '';
      const raw = String(obj.token || '').trim();
      if (raw) return raw;
      const enc = String(obj.tokenEnc || '').trim();
      if (enc) return decodeGitHubToken(enc);
      return '';
    }

    // Chuẩn hóa mã MH/MĐ ghi liền (VD: MH 10 -> MH10, MĐ 20 -> MĐ20)
    function normalizeModuleCode(code) {
      return String(code || '').trim().replace(/\b(MH|MĐ|MD)\s+(\d+)/gi, (_, p, n) => p.toUpperCase() + n);
    }

    function isHolidayMakeupNote(h) {
      if (!h) return false;
      if (typeof h === 'string') return /20\/11|nhà giáo việt nam/i.test(h);
      if (h.noteType === 'makeup') return true;
      if (h.calType === 'solar' && Number(h.day) === 20 && Number(h.month) === 11) return true;
      if (h.date && String(h.date).endsWith('-11-20')) return true;
      return /20\/11|nhà giáo việt nam/i.test(String(h.name || ''));
    }

    function getConflictVisibility(settingsObj = (typeof state !== 'undefined' && state && state.settings) ? state.settings : {}) {
      const cv = (settingsObj && settingsObj.conflictVisibility && typeof settingsObj.conflictVisibility === 'object') ? settingsObj.conflictVisibility : {};
      return {
        overload: cv.overload !== false,
        teacher_clash: cv.teacher_clash !== false,
        class_clash: cv.class_clash !== false,
        room_clash: cv.room_clash !== false,
        competency: cv.competency !== false
      };
    }

    function getDefaultStandardHolidayRules() {
      return [
        { calType: 'solar', day: 1,  month: 1,  name: 'Tết Dương lịch', lunarLabel: '', noteType: 'holiday' },
        { calType: 'lunar', day: 27, month: 12, name: 'Nghỉ Tết Nguyên đán', lunarLabel: '27/12AL', noteType: 'holiday' },
        { calType: 'lunar', day: 28, month: 12, name: 'Tết Nguyên Đán (28 Tết)', lunarLabel: '28AL', noteType: 'holiday' },
        { calType: 'lunar', day: 29, month: 12, name: 'Tết Nguyên Đán (29 Tết)', lunarLabel: '29AL', noteType: 'holiday' },
        { calType: 'lunar', day: 1,  month: 1,  name: 'Tết Nguyên Đán (Mùng 1)', lunarLabel: '01AL', noteType: 'holiday' },
        { calType: 'lunar', day: 2,  month: 1,  name: 'Tết Nguyên Đán (Mùng 2)', lunarLabel: '02AL', noteType: 'holiday' },
        { calType: 'lunar', day: 3,  month: 1,  name: 'Tết Nguyên Đán (Mùng 3)', lunarLabel: '03AL', noteType: 'holiday' },
        { calType: 'lunar', day: 4,  month: 1,  name: 'Tết Nguyên Đán (Mùng 4)', lunarLabel: '04AL', noteType: 'holiday' },
        { calType: 'lunar', day: 5,  month: 1,  name: 'Tết Nguyên Đán (Mùng 5)', lunarLabel: '05AL', noteType: 'holiday' },
        { calType: 'lunar', day: 10, month: 3,  name: 'Giỗ Tổ Hùng Vương', lunarLabel: '10/03AL', noteType: 'holiday' },
        { calType: 'solar', day: 30, month: 4,  name: 'Ngày Giải Phóng Miền Nam', lunarLabel: '', noteType: 'holiday' },
        { calType: 'solar', day: 1,  month: 5,  name: 'Ngày Quốc Tế Lao Động', lunarLabel: '', noteType: 'holiday' },
        { calType: 'solar', day: 27, month: 7,  name: 'Ngày Thương Binh Liệt Sỹ', lunarLabel: '', noteType: 'holiday' },
        { calType: 'solar', day: 2,  month: 9,  name: 'Nghỉ Lễ Quốc khánh (2/9)', lunarLabel: '', noteType: 'holiday' },
        { calType: 'solar', day: 20, month: 11, name: 'Ngày Nhà Giáo Việt Nam (20/11)', lunarLabel: '', noteType: 'makeup' },
        { calType: 'solar', day: 24, month: 11, name: 'Ngày Văn Hóa Việt Nam', lunarLabel: '', noteType: 'holiday' }
      ];
    }

    function getHolidayRuleKey(h) {
      if (!h) return '';
      const ct = h.calType === 'lunar' ? 'lunar' : 'solar';
      const d = Number(h.day) || 0;
      const m = Number(h.month) || 0;
      return `${ct}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }

    function getHolidayRuleSortKey(h) {
      if (!h) return 99999;
      const ct = h.calType === 'lunar' ? 'lunar' : 'solar';
      const d = Number(h.day) || 1;
      const m = Number(h.month) || 1;
      if (ct === 'solar' && m === 1 && d === 1) return 101;
      if (ct === 'lunar' && m === 12 && d >= 20) return 150 + d; // 26/12AL..30/12AL -> 176..180
      if (ct === 'lunar' && m === 1 && d <= 15) return 200 + d;  // 01AL..15AL -> 201..215
      if (ct === 'lunar') return m * 100 + d + 50;               // 10/03AL -> 360 (between Tet & 30/04)
      return m * 100 + d;                                        // 30/04=430, 01/05=501, 27/07=727, 02/09=902, 20/11=1120, 24/11=1124
    }

    function formatHolidayRuleCode(h) {
      if (!h) return '';
      const d = String(Number(h.day) || 1).padStart(2, '0');
      const m = String(Number(h.month) || 1).padStart(2, '0');
      if (h.calType === 'lunar') {
        if (h.lunarLabel && h.lunarLabel.trim()) return h.lunarLabel.trim();
        if (Number(h.month) === 12 && Number(h.day) >= 28) return `${d}AL`;
        if (Number(h.month) === 1 && Number(h.day) <= 9) return `${d}AL`;
        return `${d}/${m}AL`;
      }
      return `${d}/${m}`;
    }

    function normalizeSingleHolidayToRule(raw) {
      if (!raw || typeof raw !== 'object') return null;
      let calType = raw.calType === 'lunar' ? 'lunar' : (raw.calType === 'solar' ? 'solar' : '');
      let day = Number(raw.day) || 0;
      let month = Number(raw.month) || 0;
      let lunarLabel = raw.lunarLabel ? String(raw.lunarLabel).trim() : '';
      let name = String(raw.name || '').replace(/\s+20\d{2}\b/g, '').trim();
      const noteType = isHolidayMakeupNote(raw) ? 'makeup' : 'holiday';

      if ((!calType || !day || !month) && raw.date) {
        const mIso = String(raw.date).match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (mIso) {
          const y = Number(mIso[1]), mo = Number(mIso[2]), da = Number(mIso[3]);
          const isLunarHint = Boolean(lunarLabel) || /tết nguyên đán|giỗ tổ|âm lịch|\bAL\b|mùng\s*\d/i.test(name);
          if (isLunarHint && typeof convertSolar2Lunar === 'function') {
            const lun = convertSolar2Lunar(da, mo, y);
            calType = 'lunar';
            day = lun.day;
            month = lun.month;
            if (!lunarLabel) {
              if (month === 12 && day >= 28) lunarLabel = `${String(day).padStart(2, '0')}AL`;
              else if (month === 1 && day <= 9) lunarLabel = `${String(day).padStart(2, '0')}AL`;
              else lunarLabel = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}AL`;
            }
          } else {
            calType = 'solar';
            day = da;
            month = mo;
            lunarLabel = '';
          }
        }
      }
      if (!day || !month) return null;
      if (!calType) calType = lunarLabel ? 'lunar' : 'solar';
      if (calType === 'lunar' && !lunarLabel) {
        if (month === 12 && day >= 28) lunarLabel = `${String(day).padStart(2, '0')}AL`;
        else if (month === 1 && day <= 9) lunarLabel = `${String(day).padStart(2, '0')}AL`;
        else lunarLabel = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}AL`;
      }
      return { calType, day, month, name: name || formatHolidayRuleCode({ calType, day, month, lunarLabel }), lunarLabel, noteType };
    }

    function normalizeGlobalHolidayRules(topList, termLists = [], alreadyMigrated = false) {
      const map = new Map();
      const stdDefaults = getDefaultStandardHolidayRules();
      const stdMap = new Map(stdDefaults.map(r => [getHolidayRuleKey(r), r]));

      if (!alreadyMigrated) {
        // Nạp bộ chuẩn 15 ngày Lễ + 20/11 Học bù làm nền tảng xuyên suốt các năm
        stdDefaults.forEach(r => map.set(getHolidayRuleKey(r), Object.assign({}, r)));
      }

      const ingest = (arr) => {
        (Array.isArray(arr) ? arr : []).forEach(item => {
          const rule = normalizeSingleHolidayToRule(item);
          if (!rule) return;
          const k = getHolidayRuleKey(rule);
          if (stdMap.has(k) && !alreadyMigrated) {
            // Ưu tiên tên chuẩn gọn, đồng nhất cho 15 ngày Lễ chuẩn khi chuyển đổi lần đầu từ dữ liệu cũ theo kỳ
            return;
          }
          if (!map.has(k)) map.set(k, rule);
        });
      };

      ingest(topList);
      if (!alreadyMigrated) {
        (termLists || []).forEach(arr => ingest(arr));
      }

      return Array.from(map.values()).sort((a, b) => getHolidayRuleSortKey(a) - getHolidayRuleSortKey(b));
    }

    function resolveHolidaysForYears(years, rules = (typeof state !== 'undefined' && state && Array.isArray(state.holidays)) ? state.holidays : []) {
      const yrSet = new Set((years || []).map(Number).filter(y => y >= 1990 && y <= 2100));
      if (!yrSet.size) yrSet.add(new Date().getFullYear());
      const byDate = new Map();

      yrSet.forEach(yr => {
        const mung1 = (typeof convertLunar2Solar === 'function') ? convertLunar2Solar(1, 1, yr) : null;
        const mung1Jd = mung1 ? _jdFromDate(mung1.day, mung1.month, mung1.year) : 0;

        (rules || []).forEach(raw => {
          const r = (raw && raw.day && raw.month && raw.calType) ? raw : normalizeSingleHolidayToRule(raw);
          if (!r) return;
          const rKey = getHolidayRuleKey(r);
          const isMk = isHolidayMakeupNote(r);
          const lbl = formatHolidayRuleCode(r);

          if (r.calType === 'solar') {
            const dt = new Date(yr, r.month - 1, r.day);
            if (dt.getFullYear() === yr && dt.getMonth() === r.month - 1 && dt.getDate() === r.day) {
              const iso = `${yr}-${String(r.month).padStart(2, '0')}-${String(r.day).padStart(2, '0')}`;
              byDate.set(iso, {
                date: iso,
                name: r.name,
                lunarLabel: '',
                calType: 'solar',
                day: r.day,
                month: r.month,
                noteType: isMk ? 'makeup' : 'holiday',
                isMakeup: isMk,
                ruleKey: rKey,
                codeLabel: lbl
              });
            }
          } else if (r.calType === 'lunar') {
            if (r.month === 12 && r.day >= 20 && mung1Jd) {
              // Các ngày cuối tháng Chạp (26..30AL) của năm âm lịch trước Tết năm yr
              for (let off = -10; off <= -1; off++) {
                const [d, m, y] = _jdToDate(mung1Jd + off);
                const lun = convertSolar2Lunar(d, m, y);
                if (lun.month === 12 && lun.day === r.day) {
                  const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                  byDate.set(iso, {
                    date: iso,
                    name: r.name,
                    lunarLabel: lbl,
                    calType: 'lunar',
                    day: r.day,
                    month: r.month,
                    noteType: isMk ? 'makeup' : 'holiday',
                    isMakeup: isMk,
                    ruleKey: rKey,
                    codeLabel: lbl
                  });
                  break;
                }
              }
            } else if (typeof convertLunar2Solar === 'function') {
              const conv = convertLunar2Solar(r.day, r.month, yr);
              if (conv && conv.iso) {
                byDate.set(conv.iso, {
                  date: conv.iso,
                  name: r.name,
                  lunarLabel: lbl,
                  calType: 'lunar',
                  day: r.day,
                  month: r.month,
                  noteType: isMk ? 'makeup' : 'holiday',
                  isMakeup: isMk,
                  ruleKey: rKey,
                  codeLabel: lbl
                });
              }
            }
          }
        });
      });

      return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
    }

    function renderSignatureTitleHtml(titleText) {
      const lines = String(titleText || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
      return lines.map(line => `<div style="font-weight:700;line-height:1.35;">${line}</div>`).join('') || '<div style="font-weight:700;">&nbsp;</div>';
    }

    function getSignatureColumns(s) {
      const col1Title = (s && s.signCol1Title && s.signCol1Title.trim()) ? s.signCol1Title.trim() : 'KT. HIỆU TRƯỞNG\nPHÓ HIỆU TRƯỞNG';
      const col2Title = (s && s.signCol2Title && s.signCol2Title.trim()) ? s.signCol2Title.trim() : 'PHÒNG CT - HSSV';
      const col3Title = (s && s.signCol3Title && s.signCol3Title.trim()) ? s.signCol3Title.trim() : ((s && s.deptName) || 'KHOA ĐIỆN - ĐIỆN TỬ');
      return {
        col1Title,
        col2Title,
        col3Title,
        col1Name: (s && s.vicePrincipal) || 'Lưu Văn Minh',
        col2Name: (s && s.trainingDept) || 'Lưu Văn Uy',
        col3Name: (s && s.deanName) || 'Trịnh Biên Thùy',
        signDate: (s && s.signDateText) || 'Quảng Ninh, ngày ..... tháng ..... năm 2026'
      };
    }

    function renderPrintSignatureBlock(s, fontSizePx = 13, signGapPx = 56, marginTopPx = 18) {
      const sig = getSignatureColumns(s);
      const minH = signGapPx + 58;
      return `
        <div style="margin-top:${marginTopPx}px;font-size:${fontSizePx}px;">
          <div style="display:flex;justify-content:flex-end;margin-bottom:4px;">
            <div style="width:34%;text-align:center;font-style:italic;">${sig.signDate}</div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:stretch;text-align:center;">
            <div style="width:32%;display:flex;flex-direction:column;justify-content:space-between;min-height:${minH}px;">
              <div>${renderSignatureTitleHtml(sig.col1Title)}</div>
              <div style="font-weight:700;">${sig.col1Name}</div>
            </div>
            <div style="width:32%;display:flex;flex-direction:column;justify-content:space-between;min-height:${minH}px;">
              <div>${renderSignatureTitleHtml(sig.col2Title)}</div>
              <div style="font-weight:700;">${sig.col2Name}</div>
            </div>
            <div style="width:34%;display:flex;flex-direction:column;justify-content:space-between;min-height:${minH}px;">
              <div>${renderSignatureTitleHtml(sig.col3Title)}</div>
              <div style="font-weight:700;">${sig.col3Name}</div>
            </div>
          </div>
        </div>`;
    }

    function _getMondayDate(dt) {
      const d = new Date(dt.getTime());
      const day = d.getDay();
      const diff = day === 0 ? -6 : 1 - day;
      d.setDate(d.getDate() + diff);
      return d;
    }

    function computeSemesterEndISO(startISO, weeksCount) {
      if (!startISO || typeof parseISO !== 'function') return '';
      const mon = _getMondayDate(parseISO(startISO));
      const wks = Math.max(1, Number(weeksCount) || 20);
      return formatISO(addDays(mon, wks * 7 - 1));
    }

    function computeWeeksFromDateRange(startISO, endISO) {
      const m1 = _getMondayDate(parseISO(startISO));
      const m2 = _getMondayDate(parseISO(endISO));
      const diffWks = Math.floor((m2.getTime() - m1.getTime()) / (7 * 86400000)) + 1;
      return Math.max(1, Math.min(52, diffWks));
    }

    // Chương trình chỉ lưu KHUNG DỮ LIỆU (Schema) — Mọi dữ liệu được nạp từ file database (.json)
    function getDefaultState() {
      return {
        schemaVersion: '2.0',
        settings: {
          schoolName: 'TRƯỜNG CAO ĐẲNG VIỆT - HÀN QUẢNG NINH',
          deptName: 'KHOA ĐIỆN - ĐIỆN TỬ',
          termName: 'HỌC KÌ I NĂM HỌC 2026-2027',
          semesterStart: '2026-07-27',
          weeksCount: 29,
          maxHoursPerDay: 10,
          signDateText: 'Quảng Ninh, ngày ..... tháng ..... năm 2026',
          signCol1Title: 'KT. HIỆU TRƯỞNG\nPHÓ HIỆU TRƯỞNG',
          signCol2Title: 'PHÒNG CT - HSSV',
          signCol3Title: 'KHOA ĐIỆN - ĐIỆN TỬ',
          vicePrincipal: 'Lưu Văn Minh',
          trainingDept: 'Lưu Văn Uy',
          deanName: 'Trịnh Biên Thùy',
          conflictVisibility: {
            overload: true,
            teacher_clash: true,
            class_clash: true,
            room_clash: true,
            competency: true
          }
        },
        activeTermId: '',
        terms: [],
        majors: [
          { id: 'DCN', code: 'ĐCN', name: 'Nghề Điện công nghiệp' },
          { id: 'DTCN', code: 'ĐTCN', name: 'Nghề Điện tử công nghiệp' },
          { id: 'CDT', code: 'CĐT', name: 'Nghề Cơ điện tử' },
          { id: 'DDD', code: 'ĐDD', name: 'Nghề Điện dân dụng' }
        ],
        moduleCodes: [
          'MH01','MH02','MH03','MH04','MH05','MH06','MH07','MH08','MH09','MH10',
          'MĐ11','MĐ12','MĐ13','MĐ14','MĐ15','MĐ16','MĐ17','MĐ18','MĐ19','MĐ20',
          'MĐ21','MĐ22','MĐ23','MĐ24','MĐ25','MĐ26','MĐ27','MĐ28','MĐ29','MĐ30'
        ],
        holidays: [],
        exams: [],
        classes: [],
        teachers: [],
        modules: [],
        curriculums: [],
        studiedByClass: {},
        progressByClass: {},
        weekMarkersByClass: {},
        assignments: [],
        githubConfig: {
          owner: 'duyet4029',
          repo: 'khgd-khoa--dien',
          branch: 'main',
          path: 'database_khoa_dien_dien_tu.json',
          token: '',
          autoLoad: true,
          lastSha: '',
          lastSyncAt: ''
        },
        adminConfig: {
          passwordHash: 'vhqn_6e1ec5074c6c5173',
          updatedAt: ''
        }
      };
    }

    let dbFileHandle = null;
    let selectedCurriculumProgressClassId = '';
    let filterCurriculumSemester = '';

    // Chuẩn hóa tên môn chung: gộp các môn tách phần (Máy điện 1/2 -> Máy điện, Trang bị điện 1/2 -> Trang bị điện, ...)
    function canonicalModuleName(name) {
      const s = (name || '').replace(/\s+/g, ' ').trim();
      const low = s.toLowerCase();
      if (low === 'máy điện 1' || low === 'máy điện 2' || low === 'máy điện') return 'Máy điện';
      if (low === 'trang bị điện 1' || low === 'trang bị điện 2' || low === 'trang bị điện') return 'Trang bị điện';
      if (low === 'điện tử cơ bản 1' || low === 'điện tử cơ bản 2' || low === 'đt cơ bản 1' || low === 'đt cơ bản 2' || low === 'điện tử cơ bản') return 'Điện tử cơ bản';
      if (low === 'kỹ thuật lắp đặt điện 1' || low === 'kỹ thuật lắp đặt điện 2' || low === 'kĩ thuật lắp đặt điện' || low === 'kỹ thuật lắp đặt điện') return 'Kỹ thuật lắp đặt điện';
      return s;
    }

    // Đồng bộ danh sách Môn học/Mô đun & Tổng giờ từ tất cả Chương trình đào tạo (giữ lại các môn ngoài CTĐT)
    function syncModulesFromCurriculums(targetState = state) {
      if (!targetState) return;
      if (!Array.isArray(targetState.modules)) targetState.modules = [];
      if (!Array.isArray(targetState.curriculums)) targetState.curriculums = [];
      if (!Array.isArray(targetState.teachers)) targetState.teachers = [];

      const idRemap = new Map();
      const byNorm = new Map();
      const kept = [];

      // 1. Gộp các module trùng/tách phần trong targetState.modules hiện có
      targetState.modules.forEach(m => {
        const canon = canonicalModuleName(m.name);
        const key = canon.toLowerCase();
        if (byNorm.has(key)) {
          idRemap.set(m.id, byNorm.get(key).id);
        } else {
          m.name = canon;
          byNorm.set(key, m);
          kept.push(m);
          idRemap.set(m.id, m.id);
        }
      });

      // 2. Quét toàn bộ môn học trong tất cả CTĐT để cập nhật tên + tổng giờ
      const curHoursMap = new Map();
      const curCodeMap = new Map();
      targetState.curriculums.forEach(cur => {
        (cur.items || []).forEach(it => {
          const canon = canonicalModuleName(it.name);
          const key = canon.toLowerCase();
          if (!curHoursMap.has(key)) curHoursMap.set(key, new Set());
          if (Number(it.hours) > 0) curHoursMap.get(key).add(Number(it.hours));
          if (it.code && !curCodeMap.has(key)) curCodeMap.set(key, it.code);

          if (!byNorm.has(key)) {
            const newMod = {
              id: 'mc_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
              code: it.code || '',
              name: canon,
              totalHours: Number(it.hours) || 50,
              curriculumHours: [Number(it.hours) || 50],
              splitShifts: false,
              defaultRoom1: '',
              defaultRoom2: '',
              isExternal: false,
              fromCurriculum: true
            };
            byNorm.set(key, newMod);
            kept.push(newMod);
          }
        });
      });

      // 3. Cập nhật metadata giờ CTĐT & giữ các môn từ CTĐT hoặc môn ngoài CTĐT (isExternal)
      const hasCurriculums = targetState.curriculums.some(c => (c.items || []).length > 0);
      const finalMods = kept.filter(m => {
        const key = (m.name || '').trim().toLowerCase();
        if (curHoursMap.has(key)) {
          const hrsList = Array.from(curHoursMap.get(key)).sort((a, b) => a - b);
          m.curriculumHours = hrsList;
          m.fromCurriculum = true;
          m.isExternal = false;
          if (hrsList.length) m.totalHours = hrsList[0];
          if (!m.code && curCodeMap.has(key)) m.code = curCodeMap.get(key);
          return true;
        }
        return !hasCurriculums || Boolean(m.isExternal);
      });

      const validIds = new Set(finalMods.map(m => m.id));
      targetState.modules = finalMods;

      // 4. Đồng bộ lại qualifiedModules của toàn bộ Giáo viên
      targetState.teachers.forEach(t => {
        const nextQ = [];
        (t.qualifiedModules || []).forEach(mid => {
          const mapped = idRemap.get(mid) || mid;
          if (validIds.has(mapped) && !nextQ.includes(mapped)) nextQ.push(mapped);
        });
        t.qualifiedModules = nextQ;
      });

      // 5. Đồng bộ lại moduleId trong toàn bộ phân công (assignments & terms[].assignments)
      const remapAssignmentList = list => {
        if (!Array.isArray(list)) return;
        list.forEach(a => {
          if (!a) return;
          const mapped = idRemap.get(a.moduleId);
          if (mapped && validIds.has(mapped)) {
            a.moduleId = mapped;
            return;
          }
          if (!validIds.has(a.moduleId) && a.moduleNameOverride) {
            const key = canonicalModuleName(a.moduleNameOverride).toLowerCase();
            const matched = byNorm.get(key);
            if (matched && validIds.has(matched.id)) {
              a.moduleId = matched.id;
            }
          }
        });
      };
      remapAssignmentList(targetState.assignments);
      if (Array.isArray(targetState.terms)) {
        targetState.terms.forEach(tm => remapAssignmentList(tm && tm.assignments));
      }
    }

    function normalizeDatabase(db) {
      if (!db || typeof db !== 'object') return getDefaultState();
      const base = getDefaultState();
      const merged = Object.assign({}, base, db);
      merged.settings = Object.assign({}, base.settings, db.settings || {});
      merged.settings.conflictVisibility = Object.assign(
        {},
        base.settings.conflictVisibility,
        (db.settings && db.settings.conflictVisibility && typeof db.settings.conflictVisibility === 'object') ? db.settings.conflictVisibility : {}
      );
      if (!merged.settings.signCol1Title) merged.settings.signCol1Title = base.settings.signCol1Title;
      if (!merged.settings.signCol2Title) merged.settings.signCol2Title = base.settings.signCol2Title;
      if (!merged.settings.signCol3Title) merged.settings.signCol3Title = merged.settings.deptName || base.settings.signCol3Title;
      merged.githubConfig = Object.assign({}, base.githubConfig, (db.githubConfig && typeof db.githubConfig === 'object') ? db.githubConfig : {});
      merged.adminConfig = Object.assign({}, base.adminConfig, (db.adminConfig && typeof db.adminConfig === 'object') ? db.adminConfig : {});
      // Đồng bộ githubConfig & adminConfig từ JSON nạp vào sang localStorage (bảo toàn token hợp lệ từ local / khgd_config.js / HTML)
      try {
        if (typeof localStorage !== 'undefined') {
          const localGhRaw = localStorage.getItem(GITHUB_CFG_KEY);
          const localGh = localGhRaw ? JSON.parse(localGhRaw) : {};
          const extBootGh = (getExternalBootConfig() && getExternalBootConfig().githubConfig) || {};
          const embBootGh = (EMBEDDED_BOOT_CONFIG && EMBEDDED_BOOT_CONFIG.githubConfig) || {};
          const incomingGh = (db.githubConfig && typeof db.githubConfig === 'object') ? db.githubConfig : null;

          const resolvedToken = resolveTokenFromObj(incomingGh)
            || resolveTokenFromObj(localGh)
            || resolveTokenFromObj(extBootGh)
            || resolveTokenFromObj(embBootGh);

          if (incomingGh && (incomingGh.owner || incomingGh.repo || incomingGh.token || incomingGh.tokenEnc || incomingGh.path)) {
            const syncedGh = Object.assign({}, base.githubConfig, embBootGh, extBootGh, localGh, incomingGh);
            syncedGh.token = resolvedToken;
            syncedGh.tokenEnc = resolvedToken ? encodeGitHubToken(resolvedToken) : (syncedGh.tokenEnc || '');
            merged.githubConfig = syncedGh;
            localStorage.setItem(GITHUB_CFG_KEY, JSON.stringify(syncedGh));
          } else {
            const syncedGh = Object.assign({}, base.githubConfig, embBootGh, extBootGh, localGh);
            syncedGh.token = resolvedToken;
            syncedGh.tokenEnc = resolvedToken ? encodeGitHubToken(resolvedToken) : (syncedGh.tokenEnc || '');
            merged.githubConfig = syncedGh;
          }

          const localAdmRaw = localStorage.getItem(ADMIN_CFG_KEY);
          const localAdm = localAdmRaw ? JSON.parse(localAdmRaw) : {};
          const extBootAdm = (getExternalBootConfig() && getExternalBootConfig().adminConfig) || {};
          const embBootAdm = (EMBEDDED_BOOT_CONFIG && EMBEDDED_BOOT_CONFIG.adminConfig) || {};
          const incomingAdm = (db.adminConfig && typeof db.adminConfig === 'object') ? db.adminConfig : null;
          if (incomingAdm && incomingAdm.passwordHash) {
            merged.adminConfig = Object.assign({}, base.adminConfig, embBootAdm, extBootAdm, incomingAdm);
            localStorage.setItem(ADMIN_CFG_KEY, JSON.stringify(merged.adminConfig));
          } else {
            merged.adminConfig = Object.assign({}, base.adminConfig, embBootAdm, extBootAdm, localAdm);
          }
        }
      } catch (e) {}
      if (!Array.isArray(merged.majors) || !merged.majors.length) merged.majors = base.majors;
      if (!Array.isArray(merged.classes)) merged.classes = [];
      if (!Array.isArray(merged.teachers)) merged.teachers = [];
      if (!Array.isArray(merged.modules)) merged.modules = [];
      if (!Array.isArray(merged.curriculums)) merged.curriculums = [];
      if (!Array.isArray(merged.holidays)) merged.holidays = [];
      if (!Array.isArray(merged.assignments)) merged.assignments = [];
      if (!Array.isArray(merged.exams)) merged.exams = [];
      if (!Array.isArray(merged.terms)) merged.terms = [];
      if (!merged.studiedByClass || typeof merged.studiedByClass !== 'object') merged.studiedByClass = {};
      if (!merged.progressByClass || typeof merged.progressByClass !== 'object') merged.progressByClass = {};
      // Tự động chuẩn hóa mã MH/MĐ ghi liền (MH10, MĐ20) cho toàn bộ dữ liệu nạp vào
      if (Array.isArray(merged.moduleCodes)) {
        merged.moduleCodes = merged.moduleCodes.map(c => normalizeModuleCode(c));
      }
      merged.modules.forEach(m => { if (m && m.code) m.code = normalizeModuleCode(m.code); });
      merged.curriculums.forEach(cur => {
        if (cur && Array.isArray(cur.items)) {
          cur.items.forEach(it => { if (it && it.code) it.code = normalizeModuleCode(it.code); });
        }
      });
      merged.assignments.forEach(a => {
        if (a && a.moduleCodeOverride) a.moduleCodeOverride = normalizeModuleCode(a.moduleCodeOverride);
        if (a && (!a.weekNotes || typeof a.weekNotes !== 'object')) a.weekNotes = {};
      });
      merged.exams.forEach(ex => { if (ex && ex.moduleCode) ex.moduleCode = normalizeModuleCode(ex.moduleCode); });
      merged.terms.forEach(tm => {
        if (tm && Array.isArray(tm.assignments)) {
          tm.assignments.forEach(a => {
            if (a && a.moduleCodeOverride) a.moduleCodeOverride = normalizeModuleCode(a.moduleCodeOverride);
            if (a && (!a.weekNotes || typeof a.weekNotes !== 'object')) a.weekNotes = {};
          });
        }
        if (tm && Array.isArray(tm.exams)) {
          tm.exams.forEach(ex => { if (ex && ex.moduleCode) ex.moduleCode = normalizeModuleCode(ex.moduleCode); });
        }
      });

      // Di chuyển dữ liệu studiedByClass cũ sang progressByClass nếu có
      Object.entries(merged.studiedByClass).forEach(([cid, map]) => {
        if (!merged.progressByClass[cid]) merged.progressByClass[cid] = {};
        Object.entries(map || {}).forEach(([iid, val]) => {
          if (!merged.progressByClass[cid][iid]) {
            merged.progressByClass[cid][iid] = { status: val ? 'studied' : '', semester: null };
          }
        });
      });

      // Đảm bảo các môn trong CTĐT có semester và status ('', 'studied', 'not_yet')
      merged.curriculums.forEach(cur => {
        (cur.items || []).forEach(it => {
          if (typeof it.semester === 'undefined') it.semester = 1;
          if (typeof it.status === 'undefined') it.status = it.studied ? 'studied' : '';
        });
      });

      // Đồng bộ danh mục môn học & tổng giờ từ CTĐT (và loại bỏ Máy điện 1, 2...)
      syncModulesFromCurriculums(merged);

      // Chuẩn hóa phân loại Giáo viên Cơ hữu vs Kiêm chức & Phòng mặc định theo giáo viên
      const DEFAULT_TEACHER_ROOM_MAP = {
        'diệp': '501-T3', 'tùng': '502-T3', 'duyệt': '503-T3', 'giang': '505-T3',
        'hạnh': '506-T3', 'đồng': '507-T3', 'ngà': '508-T3', 'hòa': '509-T3',
        'cường': '401-T3', 'huân': '402-T3', 'luyến': '403-T3', 'truyện': '407-T3',
        'khuyến': '409-T3'
      };
      const CORE_FACULTY_NAMES = new Set([
        'trịnh biên thùy', 'nguyễn văn khuyến', 'võ văn thống', 'đinh ngọc diệp',
        'nguyễn thị luyến', 'nguyễn thị ngà', 'bùi thị minh hòa', 'vũ hương giang',
        'trương thế đồng', 'lê thị bích hạnh', 'đào danh cường', 'đinh thế duyệt',
        'nguyễn thanh tùng', 'trần văn huân', 'bùi đức truyện'
      ]);
      (merged.teachers || []).forEach(t => {
        if (t.name && t.name.replace(/\s+/g, '').toLowerCase() === 'vũhươnggiang') t.name = 'Vũ Hương Giang';
        if (!t.teacherType) {
          t.teacherType = CORE_FACULTY_NAMES.has((t.name || '').trim().toLowerCase()) ? 'co_huu' : 'kiem_chuc';
        }
        if (!t.shortName && t.name) {
          const parts = t.name.trim().split(/\s+/);
          t.shortName = parts.length > 1 ? parts[parts.length - 1] : t.name.trim();
        }
        if (typeof t.quota !== 'number' || isNaN(t.quota)) {
          t.quota = (t.quotaInfo && t.quotaInfo.standardQuota) ? t.quotaInfo.standardQuota : 280;
        }
        if (!t.defaultRoom) {
          const shortKey = String(t.shortName || (t.name || '').trim().split(/\s+/).pop() || '').trim().toLowerCase();
          if (DEFAULT_TEACHER_ROOM_MAP[shortKey]) t.defaultRoom = DEFAULT_TEACHER_ROOM_MAP[shortKey];
        }
      });

      // Đồng bộ phòng mặc định theo giáo viên cho các phân công giảng dạy chưa điền phòng
      const fillDefaultRooms = (asgList) => {
        (asgList || []).forEach(a => {
          if (!a) return;
          if (!a.room1 && a.teacher1Id) {
            const t1 = (merged.teachers || []).find(t => t.id === a.teacher1Id);
            if (t1 && t1.defaultRoom) a.room1 = t1.defaultRoom;
          }
          if (!a.room2 && a.teacher2Id) {
            const t2 = (merged.teachers || []).find(t => t.id === a.teacher2Id);
            if (t2 && t2.defaultRoom) a.room2 = t2.defaultRoom;
          }
        });
      };
      fillDefaultRooms(merged.assignments);
      (merged.terms || []).forEach(tm => fillDefaultRooms(tm.assignments));

      if (!merged.weekMarkersByClass || typeof merged.weekMarkersByClass !== 'object') merged.weekMarkersByClass = {};

      // Chuẩn hóa liên kết Giáo viên chủ nhiệm (homeroomTeacherId <-> homeroomTeacher)
      (merged.classes || []).forEach(c => {
        if (!c.homeroomTeacherId && c.homeroomTeacher) {
          const raw = String(c.homeroomTeacher).trim().toLowerCase();
          const matched = (merged.teachers || []).find(t => {
            const full = String(t.name || '').trim().toLowerCase();
            const short = String(t.shortName || '').trim().toLowerCase();
            const last = full.split(/\s+/).pop() || '';
            return full === raw || short === raw || last === raw;
          });
          if (matched) {
            c.homeroomTeacherId = matched.id;
            c.homeroomTeacher = matched.shortName || matched.name;
          }
        } else if (c.homeroomTeacherId) {
          const matched = (merged.teachers || []).find(t => t.id === c.homeroomTeacherId);
          if (matched) c.homeroomTeacher = matched.shortName || matched.name;
        }
      });

      // Xóa ghi chú mặc định cũ 'Đồng bộ từ CTĐT' khỏi tất cả phân công
      const cleanSyncNote = (arr) => {
        (arr || []).forEach(a => {
          if (a && typeof a.note === 'string' && a.note.trim().toLowerCase() === 'đồng bộ từ ctđt') {
            a.note = '';
          }
        });
      };
      cleanSyncNote(merged.assignments);
      (merged.terms || []).forEach(tm => cleanSyncNote(tm.assignments));

      // Đồng bộ activeTerm nếu có mảng terms (bao gồm progressByClass & weekMarkersByClass riêng theo từng kỳ!)
      if (merged.terms.length > 0) {
        let active = merged.terms.find(t => t.id === merged.activeTermId) || merged.terms[0];
        merged.terms.forEach(tm => {
          if (!tm.progressByClass || typeof tm.progressByClass !== 'object') tm.progressByClass = {};
          if (!tm.weekMarkersByClass || typeof tm.weekMarkersByClass !== 'object') tm.weekMarkersByClass = {};
          if (!Array.isArray(tm.exams)) tm.exams = [];
        });
        // Di chuyển weekMarkers cũ trên từng lớp sang kỳ đầu tiên (chỉ 1 lần, không mang sang kỳ mới!)
        const firstTerm = merged.terms[0];
        if (Object.keys(firstTerm.weekMarkersByClass).length === 0) {
          merged.classes.forEach(c => {
            if (c.weekMarkers && typeof c.weekMarkers === 'object' && Object.keys(c.weekMarkers).length > 0) {
              firstTerm.weekMarkersByClass[c.id] = JSON.parse(JSON.stringify(c.weekMarkers));
            }
          });
        }
        merged.classes.forEach(c => { if (c.weekMarkers) delete c.weekMarkers; });

        if (Object.keys(active.progressByClass).length === 0 && Object.keys(merged.progressByClass || {}).length > 0) {
          active.progressByClass = JSON.parse(JSON.stringify(merged.progressByClass));
        }
        merged.activeTermId = active.id;
        merged.settings.termName = active.termName || merged.settings.termName;
        merged.settings.semesterStart = active.semesterStart || merged.settings.semesterStart;
        merged.settings.weeksCount = active.weeksCount || merged.settings.weeksCount;
        merged.assignments = Array.isArray(active.assignments) ? active.assignments : merged.assignments;
        merged.exams = Array.isArray(active.exams) ? active.exams : merged.exams;
        merged.progressByClass = active.progressByClass;
        merged.weekMarkersByClass = active.weekMarkersByClass;
      }

      // Ngày Lễ dùng chung xuyên suốt tất cả các năm & học kỳ (gộp từ dữ liệu cũ theo kỳ nếu có)
      const legacyTermHolidays = (merged.terms || []).map(tm => (tm && Array.isArray(tm.holidays)) ? tm.holidays : []);
      const alreadyGlobal = Boolean(db.holidaysGlobalMigrated) && Array.isArray(db.holidays) && db.holidays.length > 0 && db.holidays.every(h => h && h.calType && h.day && h.month);
      merged.holidays = normalizeGlobalHolidayRules(merged.holidays, legacyTermHolidays, alreadyGlobal);
      merged.holidaysGlobalMigrated = true;

      return merged;
    }

    function getActiveClasses() {
      return (state.classes || []).filter(c => Boolean(c.curriculumId));
    }

    function getClassWeekMarkers(classId) {
      return (state.weekMarkersByClass && state.weekMarkersByClass[classId]) || {};
    }

    function resolveHomeroomTeacher(cls) {
      if (!cls) return null;
      if (cls.homeroomTeacherId) {
        const byId = (state.teachers || []).find(t => t.id === cls.homeroomTeacherId);
        if (byId) return byId;
      }
      if (cls.homeroomTeacher) {
        const raw = String(cls.homeroomTeacher).trim().toLowerCase();
        const byName = (state.teachers || []).find(t => {
          const full = String(t.name || '').trim().toLowerCase();
          const short = String(t.shortName || '').trim().toLowerCase();
          const last = full.split(/\s+/).pop() || '';
          return full === raw || short === raw || last === raw;
        });
        if (byName) return byName;
      }
      return null;
    }

    function getTeacherHomeroomClasses(teacherId) {
      if (!teacherId) return [];
      return (state.classes || []).filter(c => !isShiftSubClass(c) && resolveHomeroomTeacher(c)?.id === teacherId);
    }

    const STANDARD_ROOMS = [
      '401-T3','402-T3','403-T3','404-T3','405-T3','406-T3','407-T3','408-T3','409-T3',
      '501-T3','502-T3','503-T3','504-T3','505-T3','506-T3','507-T3','508-T3','509-T3'
    ];
    const THEORY_ROOMS = ['403-T3', '406-T3'];
    const DEFAULT_TEACHER_ROOMS = {
      'diệp': '501-T3', 'tùng': '502-T3', 'duyệt': '503-T3', 'giang': '505-T3',
      'hạnh': '506-T3', 'đồng': '507-T3', 'ngà': '508-T3', 'hòa': '509-T3',
      'cường': '401-T3', 'huân': '402-T3', 'luyến': '403-T3', 'truyện': '407-T3',
      'khuyến': '409-T3'
    };

    function getTeacherDefaultRoom(teacherIdOrObj) {
      const t = typeof teacherIdOrObj === 'string'
        ? (state.teachers || []).find(x => x.id === teacherIdOrObj)
        : teacherIdOrObj;
      if (!t) return '';
      if (t.defaultRoom) return t.defaultRoom;
      const shortKey = String(t.shortName || (t.name || '').trim().split(/\s+/).pop() || '').trim().toLowerCase();
      return DEFAULT_TEACHER_ROOMS[shortKey] || '';
    }

    function syncTeacherDefaultRoomsToPlan() {
      let updatedAsg = 0, updatedExam = 0;
      (state.assignments || []).forEach(a => {
        const r1 = getTeacherDefaultRoom(a.teacher1Id);
        if (r1 && !a.room1) { a.room1 = r1; updatedAsg++; }
        const r2 = getTeacherDefaultRoom(a.teacher2Id);
        if (r2 && !a.room2) { a.room2 = r2; updatedAsg++; }
      });
      (state.exams || []).forEach(ex => {
        if (!ex.room) {
          if (ex.examType === 'ly_thuyet') {
            ex.room = '406-T3';
            updatedExam++;
          } else {
            const r = getTeacherDefaultRoom(ex.questionTeacherId || ex.proctor1Id);
            if (r) { ex.room = r; updatedExam++; }
          }
        }
      });
      saveState();
      renderAll();
      showToast(`Đã đồng bộ phòng mặc định: cập nhật ${updatedAsg} ô phòng giảng dạy và ${updatedExam} phòng thi.`, 'success');
    }

    function syncActiveTermBack() {
      if (!Array.isArray(state.terms) || !state.terms.length) return;
      const t = state.terms.find(x => x.id === state.activeTermId);
      if (t) {
        t.termName = state.settings.termName;
        t.semesterStart = state.settings.semesterStart;
        t.semesterEnd = state.settings.semesterEnd || computeSemesterEndISO(state.settings.semesterStart, state.settings.weeksCount);
        t.weeksCount = state.settings.weeksCount;
        t.assignments = state.assignments;
        t.exams = Array.isArray(state.exams) ? state.exams : [];
        t.progressByClass = state.progressByClass || {};
        t.weekMarkersByClass = state.weekMarkersByClass || {};
      }
    }

    function buildPersistableState(srcState = state) {
      const ghCfg = (typeof getGitHubConfig === 'function') ? getGitHubConfig() : (srcState.githubConfig || {});
      const admCfg = (typeof getAdminConfig === 'function') ? getAdminConfig() : (srcState.adminConfig || {});
      const ghForJson = Object.assign({}, ghCfg);
      if (ghForJson.token && typeof encodeGitHubToken === 'function') {
        ghForJson.tokenEnc = encodeGitHubToken(ghForJson.token);
        ghForJson.token = ''; // Không để nguyên văn github_pat_/ghp_ trong JSON để tránh bị GitHub tự thu hồi
      }
      const enriched = Object.assign({}, srcState, {
        githubConfig: ghForJson,
        adminConfig: Object.assign({}, admCfg)
      });
      if (Array.isArray(enriched.terms) && enriched.terms.length > 0) {
        const { assignments, exams, progressByClass, weekMarkersByClass, ...rest } = enriched;
        return rest;
      }
      return enriched;
    }

    function switchActiveTerm(termId) {
      syncActiveTermBack();
      const target = (state.terms || []).find(t => t.id === termId);
      if (!target) return;
      if (!target.progressByClass || typeof target.progressByClass !== 'object') target.progressByClass = {};
      if (!target.weekMarkersByClass || typeof target.weekMarkersByClass !== 'object') target.weekMarkersByClass = {};
      state.activeTermId = target.id;
      state.settings.termName = target.termName;
      state.settings.semesterStart = target.semesterStart;
      state.settings.weeksCount = target.weeksCount || 20;
      state.settings.semesterEnd = target.semesterEnd || computeSemesterEndISO(target.semesterStart, state.settings.weeksCount);
      state.assignments = Array.isArray(target.assignments) ? target.assignments : [];
      state.exams = Array.isArray(target.exams) ? target.exams : [];
      state.progressByClass = target.progressByClass;
      state.weekMarkersByClass = target.weekMarkersByClass;
      saveState();
      renderAll();
      showToast(`Đã chuyển sang ${target.termName}`, 'info');
    }

    function openAddTermModal() {
      const html = `
        <form id="formAddTerm" class="space-y-3 text-xs sm:text-sm">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Năm học</label>
              <input type="text" id="newTermYear" required placeholder="VD: 2027-2028" value="2027-2028" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Học kỳ</label>
              <select id="newTermSem" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white">
                <option value="HK1">Học kì I</option>
                <option value="HK2">Học kì II</option>
                <option value="HK3">Học kì phụ / Hè</option>
              </select>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Ngày bắt đầu học kỳ (Thứ 2)</label>
              <input type="date" id="newTermStart" required value="2027-07-26" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Số tuần hiển thị</label>
              <input type="number" id="newTermWeeks" min="4" max="40" value="24" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
          </div>
          <div class="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-1.5 rounded-lg border border-slate-300 text-slate-700">Hủy</button>
            <button type="submit" class="px-5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold">Tạo kỳ học</button>
          </div>
        </form>`;
      openModal('Thêm Học kỳ / Năm học mới vào Database', html);
      document.getElementById('formAddTerm').addEventListener('submit', e => {
        e.preventDefault();
        syncActiveTermBack();
        const yr = document.getElementById('newTermYear').value.trim();
        const semCode = document.getElementById('newTermSem').value;
        const semLabel = semCode === 'HK1' ? 'Học kì I' : semCode === 'HK2' ? 'Học kì II' : 'Học kì phụ';
        const id = `${yr}_${semCode}`;
        if (!Array.isArray(state.terms)) state.terms = [];
        if (state.terms.some(t => t.id === id)) {
          showToast('Học kỳ này đã tồn tại trong Database!', 'error');
          return;
        }
        const newTerm = {
          id,
          academicYear: yr,
          semesterName: semLabel,
          termName: `${semLabel.toUpperCase()} NĂM HỌC ${yr}`,
          semesterStart: document.getElementById('newTermStart').value,
          weeksCount: Number(document.getElementById('newTermWeeks').value) || 20,
          holidays: [],
          assignments: [],
          exams: [],
          progressByClass: {},
          weekMarkersByClass: {}
        };
        state.terms.push(newTerm);
        closeModal();
        switchActiveTerm(id);
      });
    }

    function normalizeCompetencyName(name) {
      return canonicalModuleName(name).toLowerCase();
    }

    function resolveCompetencyModuleId(modIdOrName) {
      if (!modIdOrName) return '';
      const direct = state.modules.find(m => m.id === modIdOrName);
      if (direct) return direct.id;
      const targetNm = normalizeCompetencyName(modIdOrName);
      const byName = state.modules.find(m => normalizeCompetencyName(m.name) === targetNm);
      return byName ? byName.id : '';
    }

    // TIẾN ĐỘ CTĐT (thuộc tiến độ từng lớp hoặc chung CTĐT):
    // status: '' (mặc định = Học trong kỳ này), 'studied' (Đã học -> loại), 'not_yet' (Chưa học -> loại)
    // semester: Kỳ học theo tiến độ lớp (cho phép môn kỳ 2 dạy ở kỳ 3 và ngược lại)
    function isShiftSubClass(cls) {
      if (!cls) return false;
      return /\bca\s*[12]\b/i.test(cls.code || '') || /\(CA\s*[12]\)/i.test(cls.name || '');
    }

    function getShiftBaseCode(code) {
      return String(code || '').trim().replace(/\s+ca\s*[12]$/i, '').trim();
    }

    function getShiftSiblingClasses(classId) {
      const cls = (state.classes || []).find(c => c.id === classId);
      if (!cls) return { base: null, ca1: null, ca2: null };
      const baseCodeNorm = getShiftBaseCode(cls.code).toLowerCase();
      if (!baseCodeNorm) return { base: cls, ca1: null, ca2: null };
      let base = null, ca1 = null, ca2 = null;
      (state.classes || []).forEach(c => {
        const cCode = String(c.code || '').trim().toLowerCase();
        const cName = String(c.name || '').trim();
        if (cCode === baseCodeNorm) base = c;
        else if (cCode === `${baseCodeNorm} ca1` || cCode === `${baseCodeNorm} ca 1` || (getShiftBaseCode(c.code).toLowerCase() === baseCodeNorm && /\(CA\s*1\)/i.test(cName))) ca1 = c;
        else if (cCode === `${baseCodeNorm} ca2` || cCode === `${baseCodeNorm} ca 2` || (getShiftBaseCode(c.code).toLowerCase() === baseCodeNorm && /\(CA\s*2\)/i.test(cName))) ca2 = c;
      });
      return { base: base || (isShiftSubClass(cls) ? null : cls), ca1, ca2 };
    }

    function getCurItemProgress(curId, itemId, classId = '') {
      const cur = (state.curriculums || []).find(c => c.id === curId);
      const it = cur ? (cur.items || []).find(x => x.id === itemId) : null;
      const baseStatus = it ? (it.status || (it.studied ? 'studied' : '')) : '';
      const baseSem = it ? (Number(it.semester) || 1) : 1;

      if (classId && state.progressByClass && state.progressByClass[classId] && state.progressByClass[classId][itemId]) {
        const rec = state.progressByClass[classId][itemId];
        return {
          status: typeof rec.status === 'string' ? rec.status : baseStatus,
          semester: rec.semester ? Number(rec.semester) : baseSem
        };
      }
      if (classId && state.progressByClass) {
        const cls = (state.classes || []).find(c => c.id === classId);
        if (cls && isShiftSubClass(cls)) {
          const sib = getShiftSiblingClasses(classId);
          if (sib.base && state.progressByClass[sib.base.id] && state.progressByClass[sib.base.id][itemId]) {
            const rec = state.progressByClass[sib.base.id][itemId];
            return {
              status: typeof rec.status === 'string' ? rec.status : baseStatus,
              semester: rec.semester ? Number(rec.semester) : baseSem
            };
          }
        }
      }
      return { status: baseStatus, semester: baseSem };
    }

    function setCurItemStatus(curId, itemId, newStatus, checked, classId = '') {
      const val = checked ? newStatus : '';
      if (classId) {
        if (!state.progressByClass) state.progressByClass = {};
        if (!state.progressByClass[classId]) state.progressByClass[classId] = {};
        const prev = getCurItemProgress(curId, itemId, classId);
        state.progressByClass[classId][itemId] = { status: val, semester: prev.semester };
      } else {
        const cur = (state.curriculums || []).find(c => c.id === curId);
        const it = cur ? (cur.items || []).find(x => x.id === itemId) : null;
        if (it) {
          it.status = val;
          it.studied = (val === 'studied');
        }
      }
      saveState();
      renderCurriculumDetail();
      if (window.lucide) lucide.createIcons();
    }

    function setAllCurItemsStatus(curId, newStatus, checked, classId = '') {
      const cur = (state.curriculums || []).find(c => c.id === curId);
      if (!cur) return;
      const allItems = cur.items || [];
      const refClassId = classId || selectedCurriculumProgressClassId || '';
      const visibleItems = filterCurriculumSemester
        ? allItems.filter(x => String(getCurItemProgress(cur.id, x.id, refClassId).semester) === String(filterCurriculumSemester))
        : allItems;
      const val = checked ? newStatus : '';
      visibleItems.forEach(it => {
        if (classId) {
          if (!state.progressByClass) state.progressByClass = {};
          if (!state.progressByClass[classId]) state.progressByClass[classId] = {};
          const prev = getCurItemProgress(curId, it.id, classId);
          state.progressByClass[classId][it.id] = { status: val, semester: prev.semester };
        } else {
          it.status = val;
          it.studied = (val === 'studied');
        }
      });
      saveState();
      renderCurriculumDetail();
      if (window.lucide) lucide.createIcons();
      const lbl = newStatus === 'studied' ? 'Đã học' : 'Chưa học';
      showToast(checked ? `Đã chọn tất cả (${visibleItems.length} môn) là "${lbl}".` : `Đã bỏ chọn tất cả "${lbl}" (${visibleItems.length} môn).`, 'info');
    }

    function updateCurItemSemester(curId, itemId, semVal, classId = '') {
      const semNum = Number(semVal) || 1;
      if (classId) {
        if (!state.progressByClass) state.progressByClass = {};
        if (!state.progressByClass[classId]) state.progressByClass[classId] = {};
        const prev = getCurItemProgress(curId, itemId, classId);
        state.progressByClass[classId][itemId] = { status: prev.status, semester: semNum };
      } else {
        const cur = (state.curriculums || []).find(c => c.id === curId);
        const it = cur ? (cur.items || []).find(x => x.id === itemId) : null;
        if (it) it.semester = semNum;
      }
      saveState();
      renderCurriculumDetail();
      if (window.lucide) lucide.createIcons();
    }

    let state = loadState();
    let activeTab = 'plan';
    let activeSubTab = 'classes';
    let tkbMode = 'class'; // 'class' | 'teacher'
    let selectedTeacherDailyId = '';
    let selectedCurriculumId = 'cur_tc_dcn_2025';
    let workloadChartInstance = null;
    let computedCache = null;

    function loadState() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.settings && Array.isArray(parsed.classes) && Array.isArray(parsed.teachers)) {
            return normalizeDatabase(parsed);
          }
        }
      } catch (e) {
        // Fallback to empty schema
      }
      return getDefaultState();
    }

