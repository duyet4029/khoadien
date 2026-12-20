/* Style Excel, biểu mẫu in, TKB, tab giáo viên */
    /* =========================================================================
       EXCEL BORDER & STYLE ENGINE (xlsx-js-style)
       ========================================================================= */
    const XL_THIN_BORDER = {
      top: { style: 'thin', color: { rgb: '000000' } },
      bottom: { style: 'thin', color: { rgb: '000000' } },
      left: { style: 'thin', color: { rgb: '000000' } },
      right: { style: 'thin', color: { rgb: '000000' } }
    };
    const XL_MED_BOTTOM_BORDER = {
      top: { style: 'thin', color: { rgb: '000000' } },
      bottom: { style: 'medium', color: { rgb: '000000' } },
      left: { style: 'thin', color: { rgb: '000000' } },
      right: { style: 'thin', color: { rgb: '000000' } }
    };

    function applyXlRangeStyle(ws, r1, c1, r2, c2, styleFactory) {
      for (let r = r1; r <= r2; r++) {
        for (let c = c1; c <= c2; c++) {
          const addr = XLSX.utils.encode_cell({ r, c });
          if (!ws[addr]) ws[addr] = { t: 's', v: '' };
          const st = typeof styleFactory === 'function' ? styleFactory(r, c, ws[addr].v) : styleFactory;
          if (st) ws[addr].s = st;
        }
      }
    }

    function makeXlStyle({ bold = false, italic = false, sz = 10, color = '000000', fill = null, h = 'center', v = 'center', wrap = true, border = XL_THIN_BORDER, underline = false } = {}) {
      const s = {
        font: { name: 'Times New Roman', sz, bold, italic, underline, color: { rgb: color } },
        alignment: { horizontal: h, vertical: v, wrapText: wrap }
      };
      if (fill) s.fill = { patternType: 'solid', fgColor: { rgb: fill } };
      if (border) s.border = border;
      return s;
    }

    function styleGenericDataSheet(ws, rowCount, colCount, leftCols = [], colWidths = null) {
      const leftSet = new Set(leftCols);
      applyXlRangeStyle(ws, 0, 0, 0, colCount - 1, () => makeXlStyle({
        bold: true, sz: 10, fill: 'DCE6F1', h: 'center', v: 'center', wrap: true, border: XL_THIN_BORDER
      }));
      if (rowCount > 1) {
        applyXlRangeStyle(ws, 1, 0, rowCount - 1, colCount - 1, (r, c, val) => {
          const strVal = String(val ?? '');
          const isCombo = strVal.includes('+');
          return makeXlStyle({
            bold: isCombo,
            sz: 10,
            color: isCombo ? 'B45309' : '000000',
            fill: isCombo ? 'FEF3C7' : null,
            h: leftSet.has(c) ? 'left' : 'center',
            v: 'center',
            wrap: true,
            border: XL_THIN_BORDER
          });
        });
      }
      ws['!rows'] = [{ hpt: 28 }];
      if (colWidths) ws['!cols'] = colWidths;
    }

    function exportPlanFormExcel(filterMode = null) {
      if (typeof XLSX === 'undefined') {
        showToast('Thư viện xuất Excel chưa tải xong.', 'error');
        return;
      }
      const mode = (typeof filterMode === 'string') ? filterMode : (document.getElementById('filterPlanTeacherType')?.value || 'all');
      const { weeks, monthGroups, classGroups } = buildFacultyPlanMatrixData(mode);
      const s = state.settings;
      const getTeacherShort = (tid) => {
        const t = state.teachers.find(x => x.id === tid);
        if (!t) return '';
        return t.shortName || t.name.split(' ').pop();
      };

      const totalCols = 6 + weeks.length + 1;
      const rows = [];
      const merges = [];
      const titleSuffix = mode === 'kiem_chuc' ? ' (GIÁO VIÊN KIÊM CHỨC)' : mode === 'co_huu' ? ' (GIÁO VIÊN CƠ HỮU)' : '';

      const r0 = new Array(totalCols).fill('');
      r0[0] = s.schoolName; r0[6] = 'KẾ HOẠCH GIẢNG DẠY' + titleSuffix;
      rows.push(r0);
      merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 5 } }, { s: { r: 0, c: 6 }, e: { r: 0, c: totalCols - 1 } });

      const r1 = new Array(totalCols).fill('');
      r1[0] = s.deptName; r1[6] = s.termName;
      rows.push(r1);
      merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 5 } }, { s: { r: 1, c: 6 }, e: { r: 1, c: totalCols - 1 } });

      rows.push(new Array(totalCols).fill(''));

      const hMonth = ['TT', '', 'Tháng năm', '', '', ''];
      let colPtr = 6;
      monthGroups.forEach(mg => {
        hMonth.push(mg.label);
        for (let k = 1; k < mg.span; k++) hMonth.push('');
        if (mg.span > 1) merges.push({ s: { r: 3, c: colPtr }, e: { r: 3, c: colPtr + mg.span - 1 } });
        colPtr += mg.span;
      });
      hMonth.push('Tổng cộng');
      rows.push(hMonth);

      rows.push(['', '', 'Tuần', '', '', '', ...weeks.map(w => w.index), '']);
      rows.push(['', '', '', '', 'Từ ngày', '', ...weeks.map(w => w._fromDay), '']);
      rows.push(['', '', '', '', 'Đến ngày', '', ...weeks.map(w => w._toDay), '']);
      rows.push(['Lớp/Sĩ số', 'Mã MH/MĐ', 'MÔN HỌC', 'Lớp (S/C)', 'G.Viên', 'Số giờ', ...weeks.map(() => ''), '']);
      merges.push({ s: { r: 3, c: totalCols - 1 }, e: { r: 7, c: totalCols - 1 } });

      classGroups.forEach((grp, gIdx) => {
        const { cls, items } = grp;
        const clsLabel = cls.studentCount ? `${cls.code} (${cls.studentCount})` : cls.code;
        const markers = getClassWeekMarkers(cls.id);
        const clsTotal = items.reduce((acc, e) => acc + e.scheduledHours, 0);
        const clsWk = weeks.map(w => {
          if (w._isTet) return 'Tết';
          let sum = 0;
          items.forEach(e => e.sessions.forEach(ss => { if (ss.monday === w.monday) sum += ss.hours; }));
          return sum || markers[String(w.index)] || '';
        });
        const rIdx = rows.length;
        rows.push([gIdx + 1, clsLabel, '', cls.homeroomTeacher || '', '', clsTotal, ...clsWk, clsTotal]);
        merges.push({ s: { r: rIdx, c: 1 }, e: { r: rIdx, c: 2 } });

        items.forEach((exp, idx) => {
          const { asg, mod, sessions, scheduledHours, _caLabel, _teacherId } = exp;
          const shifts = [...new Set(sessions.map(x => x.shift))].join('+');
          const gvText = getTeacherShort(_teacherId);
          const hrsDisp = (asg.totalHours && scheduledHours !== asg.totalHours) ? `${scheduledHours}/${asg.totalHours}` : scheduledHours;
          const rowWk = weeks.map(w => {
            if (w._isTet) return 'Tết';
            const sum = sessions.filter(ss => ss.monday === w.monday).reduce((a, b) => a + b.hours, 0);
            return sum || '';
          });
          const kiText = asg.kiLabel || (asg.semester ? `${idx + 1} ${asg.semester}` : `${idx + 1}`);
          rows.push([
            kiText,
            asg.moduleCodeOverride || mod?.code || '',
            (asg.moduleNameOverride || mod?.name || '') + _caLabel,
            `${cls.code}${shifts ? ' (' + shifts + ')' : ''}`,
            gvText,
            hrsDisp,
            ...rowWk,
            scheduledHours
          ]);
        });
      });

      rows.push(new Array(totalCols).fill(''));
      const sigPlan = getSignatureColumns(s);
      const rSigDate = new Array(totalCols).fill('');
      rSigDate[Math.max(12, totalCols - 6)] = sigPlan.signDate;
      rows.push(rSigDate);
      const rSig1 = new Array(totalCols).fill('');
      rSig1[0] = sigPlan.col1Title;
      rSig1[6] = sigPlan.col2Title;
      rSig1[Math.max(12, totalCols - 6)] = sigPlan.col3Title;
      rows.push(rSig1, new Array(totalCols).fill(''), new Array(totalCols).fill(''));
      const rSig2 = new Array(totalCols).fill('');
      rSig2[0] = sigPlan.col1Name;
      rSig2[6] = sigPlan.col2Name;
      rSig2[Math.max(12, totalCols - 6)] = sigPlan.col3Name;
      rows.push(rSig2);

      merges.push(
        { s: { r: 3, c: 0 }, e: { r: 6, c: 1 } },
        { s: { r: 3, c: 2 }, e: { r: 3, c: 5 } },
        { s: { r: 4, c: 2 }, e: { r: 4, c: 5 } },
        { s: { r: 5, c: 2 }, e: { r: 5, c: 5 } },
        { s: { r: 6, c: 2 }, e: { r: 6, c: 5 } }
      );
      const sigStartIdx = rows.length - 5;
      const sigRightCol = Math.max(12, totalCols - 6);
      merges.push(
        { s: { r: sigStartIdx + 1, c: 0 }, e: { r: sigStartIdx + 1, c: 5 } },
        { s: { r: sigStartIdx + 1, c: 6 }, e: { r: sigStartIdx + 1, c: Math.max(10, sigRightCol - 1) } },
        { s: { r: sigStartIdx + 1, c: sigRightCol }, e: { r: sigStartIdx + 1, c: totalCols - 1 } },
        { s: { r: sigStartIdx + 4, c: 0 }, e: { r: sigStartIdx + 4, c: 5 } },
        { s: { r: sigStartIdx + 4, c: 6 }, e: { r: sigStartIdx + 4, c: Math.max(10, sigRightCol - 1) } },
        { s: { r: sigStartIdx + 4, c: sigRightCol }, e: { r: sigStartIdx + 4, c: totalCols - 1 } }
      );

      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws['!merges'] = merges;

      applyXlRangeStyle(ws, 0, 0, 0, 5, () => makeXlStyle({ bold: true, sz: 11, border: null }));
      applyXlRangeStyle(ws, 0, 6, 0, totalCols - 1, () => makeXlStyle({ bold: true, sz: 14, border: null }));
      applyXlRangeStyle(ws, 1, 0, 1, 5, () => makeXlStyle({ bold: true, sz: 11, underline: true, border: null }));
      applyXlRangeStyle(ws, 1, 6, 1, totalCols - 1, () => makeXlStyle({ bold: true, sz: 11, italic: true, border: null }));

      applyXlRangeStyle(ws, 3, 0, 7, totalCols - 1, () => makeXlStyle({
        bold: true, sz: 10, fill: 'DCE6F1', h: 'center', v: 'center', wrap: true, border: XL_THIN_BORDER
      }));

      const classRowSet = new Set();
      let scanR = 8;
      classGroups.forEach(grp => {
        classRowSet.add(scanR);
        scanR += 1 + grp.items.length;
      });
      if (sigStartIdx - 1 >= 8) {
        applyXlRangeStyle(ws, 8, 0, sigStartIdx - 1, totalCols - 1, (r, c, val) => {
          const isClassRow = classRowSet.has(r);
          const isTet = val === 'Tết';
          return makeXlStyle({
            bold: isClassRow || isTet || c === totalCols - 1,
            sz: 10,
            color: isTet ? 'B91C1C' : '000000',
            fill: isTet ? 'FEE2E2' : (isClassRow ? 'E8F0FE' : null),
            h: (c === 2 || (isClassRow && c === 1) || c === 3) ? 'left' : 'center',
            v: 'center',
            wrap: true,
            border: XL_THIN_BORDER
          });
        });
      }

      applyXlRangeStyle(ws, sigStartIdx + 1, 0, sigStartIdx + 4, totalCols - 1, () => makeXlStyle({
        bold: true, sz: 10, h: 'center', v: 'center', border: null
      }));

      ws['!rows'] = [
        { hpt: 22 }, { hpt: 20 }, { hpt: 8 },
        { hpt: 22 }, { hpt: 18 }, { hpt: 18 }, { hpt: 18 }, { hpt: 26 }
      ];
      ws['!cols'] = [
        { wch: 9 }, { wch: 10 }, { wch: 28 }, { wch: 18 }, { wch: 12 }, { wch: 9 },
        ...weeks.map(() => ({ wch: 5 })),
        { wch: 9 }
      ];
      const wb = XLSX.utils.book_new();
      const sheetName = mode === 'kiem_chuc' ? 'KHGD Kiêm chức' : 'KHGD Toàn Khoa';
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
      const safeTerm = (state.activeTermId || 'KHGD').replace(/[^a-zA-Z0-9_-]/g, '_');
      const fileName = mode === 'kiem_chuc' ? `KHGD_Kiem_Chuc_${safeTerm}.xlsx` : `KHGD_Toan_Khoa_${safeTerm}.xlsx`;
      XLSX.writeFile(wb, fileName);
      showToast(`Đã xuất Excel "${fileName}" (đã kẻ bảng chuẩn)!`, 'success');
    }

    /* ---------- FORM MẪU SỐ 02: TỔNG HỢP KẾ HOẠCH GIÁO VIÊN (TH KH GV - CƠ HỮU) ---------- */
    function toRomanNumeral(num) {
      const vals = [[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];
      let n = num, out = '';
      for (const [v, sym] of vals) { while (n >= v) { out += sym; n -= v; } }
      return out || String(num);
    }

    function buildThKhGvData() {
      const { expandedList, weeks } = computedCache;
      const activeWeeks = weeks.filter(w => !w.holidays.some(h => /tết nguyên đán/i.test(h.name || '')));
      const monthGroups = [];
      activeWeeks.forEach(w => {
        const dt = parseISO(w.monday);
        const endDt = addDays(dt, 5);
        const label = `${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
        w._fromDay = dt.getDate();
        w._toDay = endDt.getDate();
        if (!monthGroups.length || monthGroups[monthGroups.length - 1].label !== label) {
          monthGroups.push({ label, span: 1 });
        } else {
          monthGroups[monthGroups.length - 1].span++;
        }
      });

      const coreTeachers = state.teachers.filter(t => t.teacherType === 'co_huu');
      const blocks = coreTeachers.map((t, idx) => {
        const q = t.quotaInfo || {};
        const stdQuota = Number(q.standardQuota || t.quota || 280);
        const examHours = typeof q.examHours === 'number' ? q.examHours : 50;
        const researchHours = typeof q.researchHours === 'number' ? q.researchHours : 56;
        const practiceHours = typeof q.practiceHours === 'number' ? q.practiceHours : 0;
        const deductions = Array.isArray(q.deductions) ? q.deductions : [];

        const taughtRows = [];
        expandedList.forEach(exp => {
          const { asg, cls, mod, sessions, scheduledHours } = exp;
          const isT1 = asg.teacher1Id === t.id;
          const isT2 = asg.teacher2Id === t.id;
          if (!isT1 && !isT2) return;
          const shifts = [...new Set(sessions.map(x => x.shift))].join('+');
          const wkMap = activeWeeks.map(w => sessions.filter(ss => ss.monday === w.monday).reduce((a, b) => a + b.hours, 0));
          const caSuffix = asg.teacher2Id ? (isT1 ? ' (Ca1)' : ' (Ca2)') : '';
          taughtRows.push({
            code: asg.moduleCodeOverride || mod?.code || '',
            name: (asg.moduleNameOverride || mod?.name || '') + caSuffix,
            classLabel: `${cls?.code || ''}${shifts ? ' (' + shifts + ')' : ''}`,
            wkHours: wkMap,
            totalHours: scheduledHours
          });
        });

        const wkTotals = activeWeeks.map((_, wi) => taughtRows.reduce((s, r) => s + (r.wkHours[wi] || 0), 0));
        const teachTotal = taughtRows.reduce((s, r) => s + r.totalHours, 0);
        const convertedTotal = teachTotal + examHours;
        const deduct1 = deductions.reduce((s, d) => s + (Number(d.totalHours) || 0), 0);
        const deduct2 = researchHours + practiceHours;
        const totalInTerm = convertedTotal;
        const diff = totalInTerm + deduct1 + deduct2 - stdQuota;
        return {
          roman: toRomanNumeral(idx + 1),
          teacher: t,
          taughtRows,
          deductions,
          wkTotals,
          teachTotal,
          examHours,
          convertedTotal,
          deduct1,
          researchHours,
          practiceHours,
          deduct2,
          totalInTerm,
          stdQuota,
          excess: diff > 0 ? diff : 0,
          deficit: diff < 0 ? Math.abs(diff) : 0
        };
      });

      return { activeWeeks, monthGroups, blocks };
    }

    function renderThKhGvPrintForm() {
      const { activeWeeks, monthGroups, blocks } = buildThKhGvData();
      const s = state.settings;
      const totTeach = blocks.reduce((a, b) => a + b.teachTotal, 0);
      const totConv = blocks.reduce((a, b) => a + b.convertedTotal, 0);
      const totD1 = blocks.reduce((a, b) => a + b.deduct1, 0);
      const totD2 = blocks.reduce((a, b) => a + b.deduct2, 0);
      const totTerm = blocks.reduce((a, b) => a + b.totalInTerm, 0);
      const totStd = blocks.reduce((a, b) => a + b.stdQuota, 0);
      const totExc = blocks.reduce((a, b) => a + b.excess, 0);
      const totDef = blocks.reduce((a, b) => a + b.deficit, 0);

      let html = `<div class="plan-print-paper">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px;">
          <div style="text-align:center;width:30%;font-size:10px;line-height:1.3;">
            <div style="font-weight:700;text-transform:uppercase;">${s.schoolName}</div>
            <div style="font-weight:700;text-transform:uppercase;text-decoration:underline;">${s.deptName}</div>
          </div>
          <div style="text-align:center;width:46%;line-height:1.3;">
            <div style="font-size:14px;font-weight:700;text-transform:uppercase;">TỔNG HỢP KẾ HOẠCH GIÁO VIÊN</div>
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;">${s.termName}</div>
          </div>
          <div style="text-align:right;width:24%;font-size:10px;font-weight:700;">Mẫu số: 02</div>
        </div>
        <table>
          <thead>
            <tr>
              <th rowspan="5" style="width:24px;">TT</th>
              <th rowspan="5" style="min-width:92px;">Giáo viên / Mã MĐ</th>
              <th rowspan="5" style="min-width:115px;">Môn</th>
              <th rowspan="2" style="min-width:85px;">Lớp / Tháng</th>
              ${monthGroups.map(mg => `<th colspan="${mg.span}">${mg.label}</th>`).join('')}
              <th rowspan="5" style="width:36px;">Giờ giảng HK</th>
              <th rowspan="5" style="width:36px;">Giờ quy đổi</th>
              <th colspan="2" rowspan="3">Giảm trừ</th>
              <th rowspan="5" style="width:36px;">Tổng giờ HK</th>
              <th rowspan="5" style="width:36px;">Giờ tiêu chuẩn</th>
              <th colspan="2" rowspan="2">So sánh</th>
            </tr>
            <tr>${activeWeeks.map(w => `<th>${w.index}</th>`).join('')}</tr>
            <tr><th>Tuần / Từ</th>${activeWeeks.map(w => `<th>${w._fromDay}</th>`).join('')}<th rowspan="3">Thừa</th><th rowspan="3">Thiếu</th></tr>
            <tr><th rowspan="2">Đến ngày</th>${activeWeeks.map(w => `<th rowspan="2">${w._toDay}</th>`).join('')}<th rowspan="2">GT 1</th><th rowspan="2">GT 2</th></tr>
            <tr></tr>
          </thead>
          <tbody>
            <tr class="cls-sum-row"><td style="text-align:center;">A.</td><td colspan="${activeWeeks.length + 11}" style="text-align:left;padding-left:6px;">GIÁO VIÊN CƠ HỮU</td></tr>`;

      blocks.forEach(b => {
        html += `<tr class="cls-sum-row">
          <td style="text-align:center;">${b.roman}</td>
          <td colspan="3" style="text-align:left;padding-left:4px;">${b.teacher.name}</td>
          ${b.wkTotals.map(v => `<td style="text-align:center;">${v || 0}</td>`).join('')}
          <td style="text-align:center;">${b.teachTotal}</td>
          <td style="text-align:center;">${b.convertedTotal}</td>
          <td style="text-align:center;">${b.deduct1}</td>
          <td style="text-align:center;">${b.deduct2}</td>
          <td style="text-align:center;">${b.totalInTerm}</td>
          <td style="text-align:center;">${b.stdQuota}</td>
          <td style="text-align:center;">${b.excess || ''}</td>
          <td style="text-align:center;">${b.deficit || ''}</td>
        </tr>`;
        b.taughtRows.forEach((r, ri) => {
          html += `<tr>
            <td style="text-align:center;">${ri + 1}</td>
            <td style="text-align:center;">${r.code}</td>
            <td style="text-align:left;">${r.name}</td>
            <td style="text-align:center;">${r.classLabel}</td>
            ${r.wkHours.map(v => `<td style="text-align:center;">${v || ''}</td>`).join('')}
            <td style="text-align:center;">${r.totalHours}</td>
            <td style="text-align:center;">${r.totalHours}</td>
            <td></td><td></td><td></td><td></td><td></td><td></td>
          </tr>`;
        });
        b.deductions.forEach(d => {
          html += `<tr>
            <td></td><td></td>
            <td style="text-align:left;">${d.label}</td>
            <td style="text-align:center;">${d.detail || ''}</td>
            ${activeWeeks.map(() => `<td style="text-align:center;">${d.weeklyHours || ''}</td>`).join('')}
            <td></td><td></td>
            <td style="text-align:center;">${d.totalHours || 0}</td>
            <td></td><td></td><td></td><td></td><td></td>
          </tr>`;
        });
        html += `<tr><td></td><td></td><td style="text-align:left;">Coi chấm thi</td><td></td>${activeWeeks.map(() => '<td></td>').join('')}<td></td><td style="text-align:center;">${b.examHours}</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`;
        html += `<tr><td></td><td></td><td style="text-align:left;">Học tập BD, NCKH</td><td style="text-align:center;">4 tuần/học kỳ</td>${activeWeeks.map(() => '<td></td>').join('')}<td></td><td></td><td></td><td style="text-align:center;">${b.researchHours}</td><td></td><td></td><td></td><td></td></tr>`;
      });

      html += `<tr class="cls-sum-row">
        <td></td><td colspan="3" style="text-align:center;">Cộng</td>
        ${activeWeeks.map(() => '<td></td>').join('')}
        <td style="text-align:center;">${totTeach}</td>
        <td style="text-align:center;">${totConv}</td>
        <td style="text-align:center;">${totD1}</td>
        <td style="text-align:center;">${totD2}</td>
        <td style="text-align:center;">${totTerm}</td>
        <td style="text-align:center;">${totStd}</td>
        <td style="text-align:center;">${totExc || ''}</td>
        <td style="text-align:center;">${totDef || ''}</td>
      </tr></tbody></table>
      ${renderPrintSignatureBlock(s, 11, 48, 16)}</div>`;
      document.getElementById('planPrintContainer').innerHTML = html;
    }

    function printThKhGvForm() {
      renderThKhGvPrintForm();
      document.body.classList.add('printing-plan');
      setTimeout(() => {
        window.print();
        setTimeout(() => document.body.classList.remove('printing-plan'), 300);
      }, 100);
    }

    function exportThKhGvExcel() {
      if (typeof XLSX === 'undefined') {
        showToast('Thư viện xuất Excel chưa tải xong.', 'error');
        return;
      }
      const { activeWeeks, monthGroups, blocks } = buildThKhGvData();
      const s = state.settings;
      const totalCols = 4 + activeWeeks.length + 8;
      const rows = [];
      const merges = [];

      const r0 = new Array(totalCols).fill('');
      r0[0] = s.schoolName; r0[4] = 'TỔNG HỢP KẾ HOẠCH GIÁO VIÊN'; r0[totalCols - 2] = 'Mẫu số: 02';
      rows.push(r0);
      merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }, { s: { r: 0, c: 4 }, e: { r: 0, c: totalCols - 3 } });

      const r1 = new Array(totalCols).fill('');
      r1[0] = s.deptName; r1[4] = s.termName;
      rows.push(r1);
      merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 3 } }, { s: { r: 1, c: 4 }, e: { r: 1, c: totalCols - 3 } });

      rows.push(new Array(totalCols).fill(''));

      const h3 = ['TT', 'Giáo viên', '', 'Tháng'];
      let cp = 4;
      monthGroups.forEach(mg => {
        h3.push(mg.label);
        for (let k = 1; k < mg.span; k++) h3.push('');
        if (mg.span > 1) merges.push({ s: { r: 3, c: cp }, e: { r: 3, c: cp + mg.span - 1 } });
        cp += mg.span;
      });
      h3.push('Số giờ giảng học kì', 'Số giờ giảng quy đổi', 'Giảm trừ', '', 'Tổng giờ trong học kì', 'Giờ tiêu chuẩn trong học kì', 'So sánh', '');
      rows.push(h3);
      merges.push({ s: { r: 3, c: 4 + activeWeeks.length + 2 }, e: { r: 3, c: 4 + activeWeeks.length + 3 } });
      merges.push({ s: { r: 3, c: 4 + activeWeeks.length + 6 }, e: { r: 3, c: 4 + activeWeeks.length + 7 } });

      rows.push(['', '', '', 'Tuần', ...activeWeeks.map(w => w.index), '', '', 'Giảm trừ 1', 'Giảm trừ 2', '', '', 'Giờ thừa', 'Giờ thiếu']);
      rows.push(['', '', '', 'Từ ngày', ...activeWeeks.map(w => w._fromDay), '', '', '', '', '', '', '', '']);
      rows.push(['', 'Mã MĐ', 'Môn', 'Đến ngày / Lớp', ...activeWeeks.map(w => w._toDay), '', '', '', '', '', '', '', '']);

      rows.push(['A.', 'GIÁO VIÊN CƠ HỮU', ...new Array(totalCols - 2).fill('')]);

      blocks.forEach(b => {
        rows.push([
          b.roman, b.teacher.name, '', '',
          ...b.wkTotals,
          b.teachTotal, b.convertedTotal, b.deduct1, b.deduct2, b.totalInTerm, b.stdQuota, b.excess || '', b.deficit || ''
        ]);
        b.taughtRows.forEach((r, ri) => {
          rows.push([
            ri + 1, r.code, r.name, r.classLabel,
            ...r.wkHours.map(v => v || ''),
            r.totalHours, r.totalHours, '', '', '', '', '', ''
          ]);
        });
        b.deductions.forEach(d => {
          rows.push([
            '', '', d.label, d.detail || '',
            ...activeWeeks.map(() => d.weeklyHours || ''),
            '', '', d.totalHours || 0, '', '', '', '', ''
          ]);
        });
        rows.push(['', '', 'Coi chấm thi', '', ...activeWeeks.map(() => ''), '', b.examHours, '', '', '', '', '', '']);
        rows.push(['', '', 'Học tập BD, NCKH', '4 tuần/học kỳ', ...activeWeeks.map(() => ''), '', '', '', b.researchHours, '', '', '', '']);
        rows.push(['', '', 'Thực tế sản xuất', '', ...activeWeeks.map(() => ''), '', '', '', b.practiceHours, '', '', '', '']);
      });

      rows.push([
        '', 'Cộng', '', '',
        ...activeWeeks.map(() => ''),
        blocks.reduce((a, b) => a + b.teachTotal, 0),
        blocks.reduce((a, b) => a + b.convertedTotal, 0),
        blocks.reduce((a, b) => a + b.deduct1, 0),
        blocks.reduce((a, b) => a + b.deduct2, 0),
        blocks.reduce((a, b) => a + b.totalInTerm, 0),
        blocks.reduce((a, b) => a + b.stdQuota, 0),
        blocks.reduce((a, b) => a + b.excess, 0),
        blocks.reduce((a, b) => a + b.deficit, 0) || ''
      ]);

      rows.push(new Array(totalCols).fill(''));
      const sigTh = getSignatureColumns(s);
      const sigDateRow = new Array(totalCols).fill('');
      sigDateRow[totalCols - 5] = sigTh.signDate;
      rows.push(sigDateRow);
      const sig1 = new Array(totalCols).fill('');
      sig1[1] = sigTh.col1Title; sig1[12] = sigTh.col2Title; sig1[totalCols - 5] = sigTh.col3Title;
      rows.push(sig1, new Array(totalCols).fill(''), new Array(totalCols).fill(''));
      const sig2 = new Array(totalCols).fill('');
      sig2[1] = sigTh.col1Name; sig2[12] = sigTh.col2Name; sig2[totalCols - 5] = sigTh.col3Name;
      rows.push(sig2);

      const sumColStart = 4 + activeWeeks.length;
      merges.push(
        { s: { r: 3, c: 0 }, e: { r: 6, c: 0 } },
        { s: { r: 3, c: 1 }, e: { r: 5, c: 2 } },
        { s: { r: 3, c: sumColStart }, e: { r: 6, c: sumColStart } },
        { s: { r: 3, c: sumColStart + 1 }, e: { r: 6, c: sumColStart + 1 } },
        { s: { r: 4, c: sumColStart + 2 }, e: { r: 6, c: sumColStart + 2 } },
        { s: { r: 4, c: sumColStart + 3 }, e: { r: 6, c: sumColStart + 3 } },
        { s: { r: 3, c: sumColStart + 4 }, e: { r: 6, c: sumColStart + 4 } },
        { s: { r: 3, c: sumColStart + 5 }, e: { r: 6, c: sumColStart + 5 } },
        { s: { r: 4, c: sumColStart + 6 }, e: { r: 6, c: sumColStart + 6 } },
        { s: { r: 4, c: sumColStart + 7 }, e: { r: 6, c: sumColStart + 7 } },
        { s: { r: 7, c: 1 }, e: { r: 7, c: totalCols - 1 } }
      );

      const teacherRowSet = new Set();
      let tr = 8;
      blocks.forEach(b => {
        teacherRowSet.add(tr);
        merges.push({ s: { r: tr, c: 1 }, e: { r: tr, c: 3 } });
        tr += 1 + b.taughtRows.length + b.deductions.length + 3;
      });
      const grandTotalRow = tr;
      const sigStart = rows.length - 5;
      merges.push(
        { s: { r: sigStart + 1, c: 1 }, e: { r: sigStart + 1, c: 6 } },
        { s: { r: sigStart + 1, c: 10 }, e: { r: sigStart + 1, c: Math.max(14, totalCols - 7) } },
        { s: { r: sigStart + 1, c: totalCols - 6 }, e: { r: sigStart + 1, c: totalCols - 1 } },
        { s: { r: sigStart + 4, c: 1 }, e: { r: sigStart + 4, c: 6 } },
        { s: { r: sigStart + 4, c: 10 }, e: { r: sigStart + 4, c: Math.max(14, totalCols - 7) } },
        { s: { r: sigStart + 4, c: totalCols - 6 }, e: { r: sigStart + 4, c: totalCols - 1 } }
      );

      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws['!merges'] = merges;

      applyXlRangeStyle(ws, 0, 0, 0, 3, () => makeXlStyle({ bold: true, sz: 11, border: null }));
      applyXlRangeStyle(ws, 0, 4, 0, totalCols - 3, () => makeXlStyle({ bold: true, sz: 14, border: null }));
      applyXlRangeStyle(ws, 0, totalCols - 2, 0, totalCols - 1, () => makeXlStyle({ bold: true, italic: true, sz: 10, border: null }));
      applyXlRangeStyle(ws, 1, 0, 1, 3, () => makeXlStyle({ bold: true, sz: 11, underline: true, border: null }));
      applyXlRangeStyle(ws, 1, 4, 1, totalCols - 3, () => makeXlStyle({ bold: true, italic: true, sz: 11, border: null }));

      applyXlRangeStyle(ws, 3, 0, 6, totalCols - 1, () => makeXlStyle({
        bold: true, sz: 10, fill: 'DCE6F1', h: 'center', v: 'center', wrap: true, border: XL_THIN_BORDER
      }));

      applyXlRangeStyle(ws, 7, 0, 7, totalCols - 1, (r, c) => makeXlStyle({
        bold: true, sz: 10, fill: 'F1F5F9', h: c === 0 ? 'center' : 'left', v: 'center', border: XL_THIN_BORDER
      }));

      applyXlRangeStyle(ws, 8, 0, grandTotalRow, totalCols - 1, (r, c) => {
        const isTeacher = teacherRowSet.has(r);
        const isTotal = r === grandTotalRow;
        return makeXlStyle({
          bold: isTeacher || isTotal,
          sz: 10,
          fill: isTotal ? 'FEF3C7' : (isTeacher ? 'E8F0FE' : null),
          h: (c === 2 || c === 3 || (isTeacher && c === 1) || (isTotal && c === 1)) ? 'left' : 'center',
          v: 'center',
          wrap: true,
          border: isTotal ? XL_MED_BOTTOM_BORDER : XL_THIN_BORDER
        });
      });

      applyXlRangeStyle(ws, sigStart + 1, 0, sigStart + 4, totalCols - 1, () => makeXlStyle({
        bold: true, sz: 10, h: 'center', v: 'center', border: null
      }));

      ws['!rows'] = [
        { hpt: 22 }, { hpt: 20 }, { hpt: 8 },
        { hpt: 24 }, { hpt: 22 }, { hpt: 18 }, { hpt: 22 }
      ];
      ws['!cols'] = [
        { wch: 5 }, { wch: 20 }, { wch: 26 }, { wch: 18 },
        ...activeWeeks.map(() => ({ wch: 4.5 })),
        { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'TH KH GV');
      const safeTerm = (state.activeTermId || 'KHGV').replace(/[^a-zA-Z0-9_-]/g, '_');
      XLSX.writeFile(wb, `TH_KH_GV_${safeTerm}.xlsx`);
      showToast(`Đã xuất Excel Tổng hợp Kế hoạch Giáo viên (Mẫu 02 — đã kẻ bảng)!`, 'success');
    }

    /* ---------- TAB 2: PRINTABLE TKB (EXACT OFFICIAL VIETNAMESE TEMPLATE) ---------- */
    function renderTkbTab() {
      const sel = document.getElementById('tkbSelectEntity');
      const prevVal = sel.value;

      document.getElementById('tkbModeClass').className = tkbMode === 'class'
        ? 'px-3 py-1 rounded-md text-xs sm:text-sm font-medium transition bg-blue-600 text-white'
        : 'px-3 py-1 rounded-md text-xs sm:text-sm font-medium transition text-slate-700 hover:bg-slate-200';
      document.getElementById('tkbModeTeacher').className = tkbMode === 'teacher'
        ? 'px-3 py-1 rounded-md text-xs sm:text-sm font-medium transition bg-blue-600 text-white'
        : 'px-3 py-1 rounded-md text-xs sm:text-sm font-medium transition text-slate-700 hover:bg-slate-200';

      if (tkbMode === 'class') {
        const activeCls = getActiveClasses();
        sel.innerHTML = `<option value="ALL">Tất cả các lớp (${activeCls.length} trang in)</option>` +
          activeCls.map(c => `<option value="${c.id}">${c.code} — ${c.name}</option>`).join('');
      } else {
        sel.innerHTML = `<option value="ALL">Tất cả giáo viên (${state.teachers.length} trang in)</option>` +
          state.teachers.map(t => `<option value="${t.id}">${t.name} (${t.title})</option>`).join('');
      }

      if (prevVal && Array.from(sel.options).some(o => o.value === prevVal)) {
        sel.value = prevVal;
      } else if (sel.options.length > 1) {
        sel.selectedIndex = 1; // Default to first class/teacher so user immediately sees 1 crisp sheet
      }

      renderTkbSheets();
    }

    function renderTkbSheets() {
      const container = document.getElementById('tkbPreviewContainer');
      const selected = document.getElementById('tkbSelectEntity').value;
      const { expandedList } = computedCache;
      const s = state.settings;

      if (tkbMode === 'class') {
        const activeCls = getActiveClasses();
        const targets = selected === 'ALL' ? activeCls : activeCls.filter(c => c.id === selected);
        container.innerHTML = targets.map(cls => {
          const items = expandedList.filter(e => e.asg.classId === cls.id).sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
          const minDate = items.length ? items.reduce((m, e) => (!m || (e.startDate && e.startDate < m) ? e.startDate : m), '') : '';
          const maxDate = items.length ? items.reduce((m, e) => (!m || (e.endDate && e.endDate > m) ? e.endDate : m), '') : '';

          let tbody = '';
          if (!items.length) {
            tbody = `<tr><td colspan="15" style="text-align:center; padding: 18px; font-style:italic;">Chưa có môn học nào được phân công cho lớp này.</td></tr>`;
          } else {
            items.forEach((exp, idx) => {
              const { asg, mod } = exp;
              const rows = buildTkbRowsForAssignment(exp);
              const t1 = state.teachers.find(t => t.id === asg.teacher1Id);
              const t2 = state.teachers.find(t => t.id === asg.teacher2Id);
              const span = Math.max(1, rows.length);

              const teacherHtml = t2
                ? `<div style="margin-bottom:8px;">${t1 ? t1.name : ''} (Ca 1)</div><div>${t2.name} (Ca 2)</div>`
                : `<div>${t1 ? t1.name : ''}</div>`;
              const roomHtml = t2
                ? `<div style="margin-bottom:8px;">${asg.room1 || ''}</div><div>${asg.room2 || ''}</div>`
                : `<div>${asg.room1 || ''}</div>`;

              rows.forEach((r, rIdx) => {
                tbody += `<tr>`;
                if (rIdx === 0) {
                  tbody += `<td rowspan="${span}" style="text-align:center;">${idx + 1}</td>`;
                  tbody += `<td rowspan="${span}" style="text-align:left;">${(asg.moduleCodeOverride || (mod ? mod.code : '')) ? `<strong>${asg.moduleCodeOverride || mod.code}.</strong> ` : ''}${mod ? mod.name : ''}</td>`;
                  tbody += `<td rowspan="${span}" style="text-align:center;">${teacherHtml}</td>`;
                  tbody += `<td rowspan="${span}" style="text-align:center;">${roomHtml}</td>`;
                }
                tbody += `<td style="text-align:center;">${r.days[1] || ''}</td>`;
                tbody += `<td style="text-align:center;">${r.days[2] || ''}</td>`;
                tbody += `<td style="text-align:center;">${r.days[3] || ''}</td>`;
                tbody += `<td style="text-align:center;">${r.days[4] || ''}</td>`;
                tbody += `<td style="text-align:center;">${r.days[5] || ''}</td>`;
                if (rIdx === 0) {
                  tbody += `<td rowspan="${span}" style="text-align:center;">${r.totalHours}</td>`;
                }
                tbody += `<td style="text-align:center;">${r.alreadyTaught}</td>`;
                tbody += `<td style="text-align:center;">${r.hoursInRow}</td>`;
                tbody += `<td style="text-align:center;">${r.afterRow}</td>`;
                tbody += `<td style="text-align:center;">${formatVN(r.startDate)}</td>`;
                tbody += `<td style="text-align:center;">${formatVN(r.endDate)}</td>`;
                if (rIdx === 0) {
                  tbody += `<td rowspan="${span}" style="text-align:left;">${buildAssignmentTkbNote(asg, rows)}</td>`;
                }
                tbody += `</tr>`;
              });
            });
          }

          return `<div class="tkb-paper">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:12px;">
              <div style="text-align:center; width:46%;">
                <div style="font-weight:700; font-size:13px;">${s.schoolName}</div>
                <div style="font-weight:700; font-size:13px; text-decoration:underline;">${s.deptName}</div>
              </div>
              <div style="text-align:center; width:48%;">
                <div style="font-weight:700; font-size:13px;">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                <div style="font-weight:700; font-size:13px; text-decoration:underline;">Độc lập - Tự do - Hạnh phúc</div>
              </div>
            </div>

            <div style="text-align:center; margin-bottom:14px;">
              <div style="font-size:18px; font-weight:700; letter-spacing:0.5px;">THỜI KHÓA BIỂU</div>
              <div style="font-size:14px; font-weight:700; margin-top:2px;">${s.termName} - ${cls.name} (${cls.campus || 'Trụ sở chính'})</div>
              <div style="font-size:13px; font-style:italic; margin-top:2px;">(Áp dụng từ ngày ${minDate ? formatVN(minDate) : '...'} đến ngày ${maxDate ? formatVN(maxDate) : '...'})</div>
            </div>

            <table>
              <thead>
                <tr>
                  <th rowspan="2" style="width:28px;">TT</th>
                  <th rowspan="2" style="width:18%;">TÊN MÔN HỌC/ MÔ ĐUN</th>
                  <th rowspan="2" style="width:16%;">Tên giáo viên</th>
                  <th rowspan="2" style="width:7%;">Địa điểm</th>
                  <th colspan="5">Số giờ học các ngày trong tuần</th>
                  <th colspan="4">Số giờ môn học/ mô đun</th>
                  <th colspan="2">Thời gian học</th>
                  <th rowspan="2" style="width:7%;">Ghi chú</th>
                </tr>
                <tr>
                  <th style="width:36px;">Thứ 2</th>
                  <th style="width:36px;">Thứ 3</th>
                  <th style="width:36px;">Thứ 4</th>
                  <th style="width:36px;">Thứ 5</th>
                  <th style="width:36px;">Thứ 6</th>
                  <th style="width:40px;">Tổng số</th>
                  <th style="width:38px;">Đã dạy</th>
                  <th style="width:42px;">Dạy trong kỳ</th>
                  <th style="width:38px;">Kỳ sau</th>
                  <th style="width:72px;">Từ ngày</th>
                  <th style="width:72px;">Đến ngày</th>
                </tr>
              </thead>
              <tbody>${tbody}</tbody>
            </table>

            ${(() => {
              const holNotes = collectClassHolidayMakeupNotes(items);
              return `<div style="font-size:12px; font-style:italic; margin-top:8px; line-height:1.5;">
                <div><strong>Ghi chú:</strong> - Học buổi sáng (S) từ 7h; học buổi chiều (C) từ 13h. Hệ ${cls.level === 'CD' ? 'Cao đẳng 5 giờ/buổi' : 'Trung cấp 4 giờ/buổi'}. Nghỉ Thứ 7, Chủ nhật và các ngày Lễ theo quy định.</div>
                ${holNotes.map(n => `<div style="padding-left:48px;">- ${n}.</div>`).join('')}
              </div>`;
            })()}

            ${renderPrintSignatureBlock(s, 13, 56, 20)}
          </div>`;
        }).join('');
      } else {
        // Teacher TKB mode
        const targets = selected === 'ALL' ? state.teachers : state.teachers.filter(t => t.id === selected);
        container.innerHTML = targets.map(t => {
          const items = expandedList
            .filter(e => e.asg.teacher1Id === t.id || e.asg.teacher2Id === t.id)
            .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));

          let totalT = 0;
          let tbody = '';
          if (!items.length) {
            tbody = `<tr><td colspan="12" style="text-align:center; padding:18px; font-style:italic;">Giáo viên chưa được phân công lịch giảng dạy.</td></tr>`;
          } else {
            items.forEach((exp, idx) => {
              const { asg, cls, mod } = exp;
              const isCa2 = asg.teacher2Id === t.id;
              const room = isCa2 ? asg.room2 : asg.room1;
              const caLabel = asg.teacher2Id ? (isCa2 ? ' (Ca 2)' : ' (Ca 1)') : '';
              const isCdMgmt = isCdInternshipManagement(asg, cls, mod);
              const rows = buildTkbRowsForAssignment(exp);
              const span = Math.max(1, rows.length);
              if (!isCdMgmt) totalT += exp.scheduledHours;

              rows.forEach((r, rIdx) => {
                tbody += `<tr>`;
                if (rIdx === 0) {
                  tbody += `<td rowspan="${span}" style="text-align:center;">${idx + 1}</td>`;
                  tbody += `<td rowspan="${span}" style="text-align:center; font-weight:700;">${cls ? cls.code : ''}</td>`;
                  tbody += `<td rowspan="${span}" style="text-align:left;">${(asg.moduleCodeOverride || (mod ? mod.code : '')) ? `<strong>${asg.moduleCodeOverride || mod.code}.</strong> ` : ''}${mod ? mod.name : ''}${caLabel}${isCdMgmt ? ' <em>(Quản lý thực tập)</em>' : ''}</td>`;
                  tbody += `<td rowspan="${span}" style="text-align:center;">${isCdMgmt ? 'QL TT' : (room || '')}</td>`;
                }
                tbody += `<td style="text-align:center;">${isCdMgmt ? '—' : (r.days[1] || '')}</td>`;
                tbody += `<td style="text-align:center;">${isCdMgmt ? '—' : (r.days[2] || '')}</td>`;
                tbody += `<td style="text-align:center;">${isCdMgmt ? '—' : (r.days[3] || '')}</td>`;
                tbody += `<td style="text-align:center;">${isCdMgmt ? '—' : (r.days[4] || '')}</td>`;
                tbody += `<td style="text-align:center;">${isCdMgmt ? '—' : (r.days[5] || '')}</td>`;
                tbody += `<td style="text-align:center; font-weight:700;">${isCdMgmt ? 'QL' : r.hoursInRow}</td>`;
                tbody += `<td style="text-align:center;">${formatVN(r.startDate)}</td>`;
                tbody += `<td style="text-align:center;">${formatVN(r.endDate)}</td>`;
                tbody += `</tr>`;
              });
            });
          }

          return `<div class="tkb-paper">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:12px;">
              <div style="text-align:center; width:46%;">
                <div style="font-weight:700; font-size:13px;">${s.schoolName}</div>
                <div style="font-weight:700; font-size:13px; text-decoration:underline;">${s.deptName}</div>
              </div>
              <div style="text-align:center; width:48%;">
                <div style="font-weight:700; font-size:13px;">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                <div style="font-weight:700; font-size:13px; text-decoration:underline;">Độc lập - Tự do - Hạnh phúc</div>
              </div>
            </div>
            <div style="text-align:center; margin-bottom:14px;">
              <div style="font-size:18px; font-weight:700;">LỊCH GIẢNG DẠY CÁ NHÂN GIÁO VIÊN</div>
              <div style="font-size:14px; font-weight:700; margin-top:2px;">${s.termName} — GIẢNG VIÊN: ${t.name.toUpperCase()}</div>
              <div style="font-size:13px; font-style:italic; margin-top:2px;">Tổng số giờ phân công trong kỳ: <strong>${totalT} giờ</strong> (Định mức: ${t.quota} giờ)</div>
            </div>
            <table>
              <thead>
                <tr>
                  <th rowspan="2" style="width:30px;">TT</th>
                  <th rowspan="2" style="width:12%;">Lớp</th>
                  <th rowspan="2" style="width:24%;">Tên môn học / Mô đun</th>
                  <th rowspan="2" style="width:8%;">Phòng</th>
                  <th colspan="5">Số giờ các ngày trong tuần</th>
                  <th rowspan="2" style="width:52px;">Số giờ</th>
                  <th colspan="2">Thời gian</th>
                </tr>
                <tr>
                  <th style="width:38px;">Thứ 2</th>
                  <th style="width:38px;">Thứ 3</th>
                  <th style="width:38px;">Thứ 4</th>
                  <th style="width:38px;">Thứ 5</th>
                  <th style="width:38px;">Thứ 6</th>
                  <th style="width:76px;">Từ ngày</th>
                  <th style="width:76px;">Đến ngày</th>
                </tr>
              </thead>
              <tbody>${tbody}</tbody>
            </table>
            <div style="font-size:12px; font-style:italic; margin-top:8px;">
              <strong>Ghi chú:</strong> Buổi sáng (S) từ 7h00; Buổi chiều (C) từ 13h00. Tổng giờ giảng tối đa không quá ${s.maxHoursPerDay} giờ/ngày.
            </div>
          </div>`;
        }).join('');
      }
    }


    function exportTkbExcel() {
      if (typeof XLSX === 'undefined') {
        showToast('Thư viện xuất Excel chưa tải xong.', 'error');
        return;
      }
      const { expandedList } = computedCache;
      const s = state.settings;
      const selected = document.getElementById('tkbSelectEntity')?.value || 'ALL';
      const wb = XLSX.utils.book_new();
      const usedSheetNames = new Set();
      const makeSheetName = (raw) => {
        let base = String(raw || 'TKB').replace(/[\\/?*[\]:]/g, '_').trim().slice(0, 28) || 'TKB';
        let name = base, idx = 1;
        while (usedSheetNames.has(name)) {
          name = `${base.slice(0, 25)}_${idx++}`;
        }
        usedSheetNames.add(name);
        return name;
      };

      if (tkbMode === 'class') {
        const activeCls = getActiveClasses();
        const targets = selected === 'ALL' ? activeCls : activeCls.filter(c => c.id === selected);
        if (!targets.length) return showToast('Không có lớp nào để xuất TKB.', 'error');

        targets.forEach(cls => {
          const items = expandedList
            .filter(e => e.asg.classId === cls.id)
            .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
          const allDates = items.flatMap(e => [e.startDate, e.endDate]).filter(Boolean).sort();
          const minDate = allDates[0] || '';
          const maxDate = allDates[allDates.length - 1] || '';

          const totalCols = 16;
          const rows = [];
          const merges = [];

          const r0 = new Array(totalCols).fill('');
          r0[0] = s.schoolName; r0[7] = 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM';
          rows.push(r0);
          merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 6 } }, { s: { r: 0, c: 7 }, e: { r: 0, c: 15 } });

          const r1 = new Array(totalCols).fill('');
          r1[0] = s.deptName; r1[7] = 'Độc lập - Tự do - Hạnh phúc';
          rows.push(r1);
          merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 6 } }, { s: { r: 1, c: 7 }, e: { r: 1, c: 15 } });

          rows.push(new Array(totalCols).fill(''));
          const r3 = new Array(totalCols).fill(''); r3[0] = 'THỜI KHÓA BIỂU'; rows.push(r3);
          merges.push({ s: { r: 3, c: 0 }, e: { r: 3, c: 15 } });

          const r4 = new Array(totalCols).fill(''); r4[0] = `${s.termName} - ${cls.name} (${cls.campus || 'Trụ sở chính'})`; rows.push(r4);
          merges.push({ s: { r: 4, c: 0 }, e: { r: 4, c: 15 } });

          const r5 = new Array(totalCols).fill(''); r5[0] = `(Áp dụng từ ngày ${minDate ? formatVN(minDate) : '...'} đến ngày ${maxDate ? formatVN(maxDate) : '...'})`; rows.push(r5);
          merges.push({ s: { r: 5, c: 0 }, e: { r: 5, c: 15 } });

          rows.push(new Array(totalCols).fill(''));

          rows.push(['TT', 'TÊN MÔN HỌC/ MÔ ĐUN', 'Tên giáo viên', 'Địa điểm', 'Số giờ học các ngày trong tuần', '', '', '', '', 'Số giờ môn học/ mô đun', '', '', '', 'Thời gian học', '', 'Ghi chú']);
          rows.push(['', '', '', '', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Tổng số', 'Đã dạy', 'Dạy trong kỳ', 'Kỳ sau', 'Từ ngày', 'Đến ngày', '']);
          merges.push(
            { s: { r: 7, c: 0 }, e: { r: 8, c: 0 } },
            { s: { r: 7, c: 1 }, e: { r: 8, c: 1 } },
            { s: { r: 7, c: 2 }, e: { r: 8, c: 2 } },
            { s: { r: 7, c: 3 }, e: { r: 8, c: 3 } },
            { s: { r: 7, c: 4 }, e: { r: 7, c: 8 } },
            { s: { r: 7, c: 9 }, e: { r: 7, c: 12 } },
            { s: { r: 7, c: 13 }, e: { r: 7, c: 14 } },
            { s: { r: 7, c: 15 }, e: { r: 8, c: 15 } }
          );

          const dataStart = rows.length;
          if (!items.length) {
            const emptyR = new Array(totalCols).fill('');
            emptyR[0] = 'Lớp chưa có lịch giảng dạy trong kỳ.';
            rows.push(emptyR);
            merges.push({ s: { r: dataStart, c: 0 }, e: { r: dataStart, c: 15 } });
          } else {
            items.forEach((exp, idx) => {
              const { asg, mod } = exp;
              const t1 = state.teachers.find(t => t.id === asg.teacher1Id)?.name || '';
              const t2 = state.teachers.find(t => t.id === asg.teacher2Id)?.name || '';
              const teacherTxt = t2 ? `${t1} (Ca 1)\n${t2} (Ca 2)` : t1;
              const roomTxt = t2 ? `${asg.room1 || ''}\n${asg.room2 || ''}` : (asg.room1 || '');
              const modCode = asg.moduleCodeOverride || (mod ? mod.code : '');
              const modName = (modCode ? `${modCode}. ` : '') + (asg.moduleNameOverride || (mod ? mod.name : ''));
              const tkbRows = buildTkbRowsForAssignment(exp);
              const noteTxt = buildAssignmentTkbNote(asg, tkbRows);
              const startRowIdx = rows.length;
              tkbRows.forEach((r, rIdx) => {
                rows.push([
                  rIdx === 0 ? idx + 1 : '',
                  rIdx === 0 ? modName : '',
                  rIdx === 0 ? teacherTxt : '',
                  rIdx === 0 ? roomTxt : '',
                  r.days[1] || '', r.days[2] || '', r.days[3] || '', r.days[4] || '', r.days[5] || '',
                  rIdx === 0 ? r.totalHours : '',
                  r.alreadyTaught, r.hoursInRow, r.afterRow,
                  formatVN(r.startDate), formatVN(r.endDate),
                  rIdx === 0 ? noteTxt : ''
                ]);
              });
              if (tkbRows.length > 1) {
                const endRowIdx = rows.length - 1;
                [0, 1, 2, 3, 9, 15].forEach(c => merges.push({ s: { r: startRowIdx, c }, e: { r: endRowIdx, c } }));
              }
            });
          }
          const dataEnd = rows.length - 1;

          const noteStart = rows.length;
          const noteR = new Array(totalCols).fill('');
          noteR[0] = `Ghi chú: - Học buổi sáng (S) từ 7h; học buổi chiều (C) từ 13h. Hệ ${cls.level === 'CD' ? 'Cao đẳng 5 giờ/buổi' : 'Trung cấp 4 giờ/buổi'}. Nghỉ Thứ 7, Chủ nhật và các ngày Lễ theo quy định.`;
          rows.push(noteR);
          merges.push({ s: { r: noteStart, c: 0 }, e: { r: noteStart, c: 15 } });
          const holNotes = collectClassHolidayMakeupNotes(items);
          holNotes.forEach(n => {
            const hRowIdx = rows.length;
            const hR = new Array(totalCols).fill('');
            hR[0] = `        - ${n}.`;
            rows.push(hR);
            merges.push({ s: { r: hRowIdx, c: 0 }, e: { r: hRowIdx, c: 15 } });
          });
          const noteEnd = rows.length - 1;
          rows.push(new Array(totalCols).fill(''));

          const sigTkb = getSignatureColumns(s);
          const sigDateIdx = rows.length;
          const sigDateR = new Array(totalCols).fill('');
          sigDateR[11] = sigTkb.signDate;
          rows.push(sigDateR);
          const sigTop = rows.length;
          const sigR1 = new Array(totalCols).fill('');
          sigR1[0] = sigTkb.col1Title; sigR1[5] = sigTkb.col2Title; sigR1[11] = sigTkb.col3Title;
          rows.push(sigR1, new Array(totalCols).fill(''), new Array(totalCols).fill(''));
          const sigR2 = new Array(totalCols).fill('');
          sigR2[0] = sigTkb.col1Name; sigR2[5] = sigTkb.col2Name; sigR2[11] = sigTkb.col3Name;
          rows.push(sigR2);
          merges.push(
            { s: { r: sigDateIdx, c: 11 }, e: { r: sigDateIdx, c: 15 } },
            { s: { r: sigTop, c: 0 }, e: { r: sigTop, c: 4 } },
            { s: { r: sigTop, c: 5 }, e: { r: sigTop, c: 10 } },
            { s: { r: sigTop, c: 11 }, e: { r: sigTop, c: 15 } },
            { s: { r: sigTop + 3, c: 0 }, e: { r: sigTop + 3, c: 4 } },
            { s: { r: sigTop + 3, c: 5 }, e: { r: sigTop + 3, c: 10 } },
            { s: { r: sigTop + 3, c: 11 }, e: { r: sigTop + 3, c: 15 } }
          );

          const ws = XLSX.utils.aoa_to_sheet(rows);
          ws['!merges'] = merges;

          applyXlRangeStyle(ws, 0, 0, 0, 15, () => makeXlStyle({ bold: true, sz: 11, border: null }));
          applyXlRangeStyle(ws, 1, 0, 1, 15, () => makeXlStyle({ bold: true, sz: 11, underline: true, border: null }));
          applyXlRangeStyle(ws, 3, 0, 3, 15, () => makeXlStyle({ bold: true, sz: 15, border: null }));
          applyXlRangeStyle(ws, 4, 0, 4, 15, () => makeXlStyle({ bold: true, sz: 12, border: null }));
          applyXlRangeStyle(ws, 5, 0, 5, 15, () => makeXlStyle({ italic: true, sz: 11, border: null }));

          applyXlRangeStyle(ws, 7, 0, 8, 15, () => makeXlStyle({
            bold: true, sz: 10, fill: 'DCE6F1', h: 'center', v: 'center', wrap: true, border: XL_THIN_BORDER
          }));
          applyXlRangeStyle(ws, dataStart, 0, dataEnd, 15, (r, c, val) => {
            const isCombo = c >= 4 && c <= 8 && String(val ?? '').includes('+');
            return makeXlStyle({
              bold: isCombo,
              sz: 10,
              color: isCombo ? 'B45309' : '000000',
              fill: isCombo ? 'FEF3C7' : null,
              h: (c === 1 || c === 2 || c === 15) ? 'left' : 'center',
              v: 'center',
              wrap: true,
              border: XL_THIN_BORDER
            });
          });
          applyXlRangeStyle(ws, noteStart, 0, noteEnd, 15, () => makeXlStyle({ italic: true, sz: 10, h: 'left', border: null }));
          applyXlRangeStyle(ws, sigTop, 0, sigTop + 3, 15, () => makeXlStyle({ bold: true, sz: 10, h: 'center', v: 'center', wrap: true, border: null }));

          ws['!rows'] = [
            { hpt: 20 }, { hpt: 20 }, { hpt: 6 },
            { hpt: 24 }, { hpt: 20 }, { hpt: 18 }, { hpt: 6 },
            { hpt: 24 }, { hpt: 24 }
          ];
          ws['!cols'] = [
            { wch: 5 }, { wch: 28 }, { wch: 22 }, { wch: 11 },
            { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 9 },
            { wch: 8 }, { wch: 8 }, { wch: 9 }, { wch: 8 },
            { wch: 11 }, { wch: 11 }, { wch: 16 }
          ];
          XLSX.utils.book_append_sheet(wb, ws, makeSheetName(cls.code));
        });
      } else {
        const targets = selected === 'ALL' ? state.teachers : state.teachers.filter(t => t.id === selected);
        if (!targets.length) return showToast('Không có giáo viên nào để xuất TKB.', 'error');

        targets.forEach(t => {
          const items = expandedList
            .filter(e => e.asg.teacher1Id === t.id || e.asg.teacher2Id === t.id)
            .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
          const totalCols = 12;
          const rows = [];
          const merges = [];

          const r0 = new Array(totalCols).fill(''); r0[0] = s.schoolName; r0[6] = 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM'; rows.push(r0);
          merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 5 } }, { s: { r: 0, c: 6 }, e: { r: 0, c: 11 } });
          const r1 = new Array(totalCols).fill(''); r1[0] = s.deptName; r1[6] = 'Độc lập - Tự do - Hạnh phúc'; rows.push(r1);
          merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 5 } }, { s: { r: 1, c: 6 }, e: { r: 1, c: 11 } });
          rows.push(new Array(totalCols).fill(''));
          const r3 = new Array(totalCols).fill(''); r3[0] = `LỊCH GIẢNG DẠY CÁ NHÂN - ${t.name.toUpperCase()}`; rows.push(r3);
          merges.push({ s: { r: 3, c: 0 }, e: { r: 3, c: 11 } });
          const r4 = new Array(totalCols).fill(''); r4[0] = `${s.termName}`; rows.push(r4);
          merges.push({ s: { r: 4, c: 0 }, e: { r: 4, c: 11 } });
          rows.push(new Array(totalCols).fill(''));

          rows.push(['TT', 'Lớp', 'Môn học / Mô đun', 'Phòng', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Số giờ', 'Từ ngày', 'Đến ngày']);
          const dataStart = rows.length;
          if (!items.length) {
            const emptyR = new Array(totalCols).fill(''); emptyR[0] = 'Giáo viên chưa có lịch giảng dạy.'; rows.push(emptyR);
            merges.push({ s: { r: dataStart, c: 0 }, e: { r: dataStart, c: 11 } });
          } else {
            items.forEach((exp, idx) => {
              const { asg, cls, mod } = exp;
              const isCa2 = asg.teacher2Id === t.id;
              const room = isCa2 ? asg.room2 : asg.room1;
              const caLabel = asg.teacher2Id ? (isCa2 ? ' (Ca 2)' : ' (Ca 1)') : '';
              const modCode = asg.moduleCodeOverride || (mod ? mod.code : '');
              const modName = (modCode ? `${modCode}. ` : '') + (asg.moduleNameOverride || (mod ? mod.name : '')) + caLabel;
              const tkbRows = buildTkbRowsForAssignment(exp);
              const startRowIdx = rows.length;
              tkbRows.forEach((r, rIdx) => {
                rows.push([
                  rIdx === 0 ? idx + 1 : '',
                  rIdx === 0 ? (cls ? cls.code : '') : '',
                  rIdx === 0 ? modName : '',
                  rIdx === 0 ? (room || '') : '',
                  r.days[1] || '', r.days[2] || '', r.days[3] || '', r.days[4] || '', r.days[5] || '',
                  r.hoursInRow, formatVN(r.startDate), formatVN(r.endDate)
                ]);
              });
              if (tkbRows.length > 1) {
                const endRowIdx = rows.length - 1;
                [0, 1, 2, 3].forEach(c => merges.push({ s: { r: startRowIdx, c }, e: { r: endRowIdx, c } }));
              }
            });
          }
          const dataEnd = rows.length - 1;

          const ws = XLSX.utils.aoa_to_sheet(rows);
          ws['!merges'] = merges;
          applyXlRangeStyle(ws, 0, 0, 0, 11, () => makeXlStyle({ bold: true, sz: 11, border: null }));
          applyXlRangeStyle(ws, 1, 0, 1, 11, () => makeXlStyle({ bold: true, sz: 11, underline: true, border: null }));
          applyXlRangeStyle(ws, 3, 0, 3, 11, () => makeXlStyle({ bold: true, sz: 13, border: null }));
          applyXlRangeStyle(ws, 4, 0, 4, 11, () => makeXlStyle({ italic: true, sz: 11, border: null }));
          applyXlRangeStyle(ws, 6, 0, 6, 11, () => makeXlStyle({ bold: true, sz: 10, fill: 'DCE6F1', border: XL_THIN_BORDER }));
          applyXlRangeStyle(ws, dataStart, 0, dataEnd, 11, (r, c, val) => {
            const isCombo = c >= 4 && c <= 8 && String(val ?? '').includes('+');
            return makeXlStyle({
              bold: isCombo,
              sz: 10,
              color: isCombo ? 'B45309' : '000000',
              fill: isCombo ? 'FEF3C7' : null,
              h: c === 2 ? 'left' : 'center',
              v: 'center',
              wrap: true,
              border: XL_THIN_BORDER
            });
          });
          ws['!cols'] = [
            { wch: 5 }, { wch: 15 }, { wch: 28 }, { wch: 10 },
            { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 9 },
            { wch: 9 }, { wch: 11 }, { wch: 11 }
          ];
          XLSX.utils.book_append_sheet(wb, ws, makeSheetName(t.shortName || t.name));
        });
      }

      const safeTerm = (state.activeTermId || 'TKB').replace(/[^a-zA-Z0-9_-]/g, '_');
      const fname = tkbMode === 'class' ? `TKB_Lop_${safeTerm}.xlsx` : `TKB_GiaoVien_${safeTerm}.xlsx`;
      XLSX.writeFile(wb, fname);
      showToast(`Đã xuất Excel Thời khóa biểu "${fname}" (đã kẻ bảng chuẩn)!`, 'success');
    }

    /* ---------- TAB 3: TEACHERS WORKLOAD & DAILY INSPECTOR ---------- */
    function renderTeachersTab() {
      const { teacherTotals } = computedCache;
      const tbody = document.getElementById('teacherWorkloadTbody');
      const maxH = Number(state.settings.maxHoursPerDay) || 10;
      const fTypeEl = document.getElementById('filterTeacherTabType');
      const fType = fTypeEl ? fTypeEl.value : 'co_huu';

      const rows = Array.from(teacherTotals.values()).filter(r => fType === 'all' || r.teacher.teacherType === fType);
      if ((!selectedTeacherDailyId || !rows.some(r => r.teacher.id === selectedTeacherDailyId)) && rows.length) {
        selectedTeacherDailyId = rows[0].teacher.id;
      }

      tbody.innerHTML = rows.map(r => {
        const pct = r.teacher.quota > 0 ? Math.round((r.totalHours / r.teacher.quota) * 100) : 0;
        const isOver = r.maxDailyHours > maxH;
        const selectedCls = r.teacher.id === selectedTeacherDailyId ? 'bg-blue-50/70' : 'hover:bg-slate-50';
        const typeBadge = r.teacher.teacherType === 'co_huu'
          ? '<span class="ml-1.5 px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">Cơ hữu</span>'
          : '<span class="ml-1.5 px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-bold">Kiêm chức</span>';
        return `<tr class="cursor-pointer transition ${selectedCls}" onclick="selectTeacherForDaily('${r.teacher.id}')">
          <td class="px-3 py-2.5">
            <div class="font-semibold text-slate-900">${r.teacher.name}${typeBadge}${(r.managedInternships && r.managedInternships.length) ? `<span class="ml-1.5 px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 text-[10px] font-bold" title="Chỉ quản lý thực tập Cao đẳng, không tính giờ lên lớp">QL TT: ${r.managedInternships.length} lớp</span>` : ''}</div>
            <div class="text-[11px] text-slate-500">${r.teacher.title || 'Giảng viên'}</div>
          </td>
          <td class="px-3 py-2.5 text-right text-slate-600">${r.teacher.quota}h</td>
          <td class="px-3 py-2.5 text-right font-bold text-slate-900">${r.totalHours}h</td>
          <td class="px-3 py-2.5">
            <div class="flex items-center gap-2 justify-center">
              <div class="w-20 h-2 bg-slate-200 rounded-full overflow-hidden">
                <div class="h-full ${pct > 110 ? 'bg-amber-500' : 'bg-blue-600'}" style="width:${Math.min(100, pct)}%"></div>
              </div>
              <span class="text-xs font-medium text-slate-600 w-9 text-right">${pct}%</span>
            </div>
          </td>
          <td class="px-3 py-2.5 text-right text-slate-700">${r.daysSet.size} ngày</td>
          <td class="px-3 py-2.5 text-center">
            <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${isOver ? 'bg-red-100 text-red-700 border border-red-300' : r.maxDailyHours === maxH ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}">
              ${r.maxDailyHours}h${isOver ? ' (!)' : ''}
            </span>
          </td>
        </tr>`;
      }).join('');

      // Render Chart.js
      const ctx = document.getElementById('workloadChart');
      if (ctx && window.Chart) {
        if (workloadChartInstance) workloadChartInstance.destroy();
        workloadChartInstance = new Chart(ctx, {
          type: 'bar',
          data: {
            labels: rows.map(r => r.teacher.name.split(' ').slice(-2).join(' ')),
            datasets: [
              {
                label: 'Giờ đã xếp',
                data: rows.map(r => r.totalHours),
                backgroundColor: rows.map(r => r.maxDailyHours > maxH ? '#dc2626' : '#2563eb'),
                borderRadius: 6
              },
              {
                label: 'Định mức kỳ',
                data: rows.map(r => r.teacher.quota),
                backgroundColor: '#cbd5e1',
                borderRadius: 6
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } }
            },
            scales: {
              y: { beginAtZero: true, title: { display: true, text: 'Số giờ', font: { size: 11 } } },
              x: { ticks: { font: { size: 11 } } }
            }
          }
        });
      }

      // Populate daily teacher select
      const selDaily = document.getElementById('selectTeacherDaily');
      selDaily.innerHTML = state.teachers.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
      selDaily.value = selectedTeacherDailyId;
      renderTeacherDailyGrid();
    }

    function selectTeacherForDaily(tid) {
      selectedTeacherDailyId = tid;
      renderTeachersTab();
    }

    function renderTeacherDailyGrid() {
      const container = document.getElementById('teacherDailyGrid');
      const { teacherTotals, weeks, holidayMap } = computedCache;
      const maxH = Number(state.settings.maxHoursPerDay) || 10;
      const tt = teacherTotals.get(selectedTeacherDailyId);

      if (!tt) {
        container.innerHTML = '<div class="text-sm text-slate-500 py-4 text-center">Chưa chọn giáo viên.</div>';
        return;
      }

      let html = `<table class="w-full border-collapse text-xs">
        <thead>
          <tr class="bg-slate-100 text-slate-700 border-b border-slate-300">
            <th class="border border-slate-200 px-2.5 py-2 text-left w-28">Tuần</th>
            <th class="border border-slate-200 px-2 py-2 text-center">Thứ 2</th>
            <th class="border border-slate-200 px-2 py-2 text-center">Thứ 3</th>
            <th class="border border-slate-200 px-2 py-2 text-center">Thứ 4</th>
            <th class="border border-slate-200 px-2 py-2 text-center">Thứ 5</th>
            <th class="border border-slate-200 px-2 py-2 text-center">Thứ 6</th>
            <th class="border border-slate-200 px-2 py-2 text-center w-20">Tổng tuần</th>
          </tr>
        </thead>
        <tbody>`;

      weeks.forEach(w => {
        let wkTotal = 0;
        let cells = '';
        for (let d = 0; d < 5; d++) {
          const dtIso = formatISO(addDays(parseISO(w.monday), d));
          const holName = holidayMap.get(dtIso);
          const entries = tt.byDate.get(dtIso) || [];
          const dayH = entries.reduce((sum, e) => sum + e.s.hours, 0);
          wkTotal += dayH;

          const sList = entries.filter(e => e.s.shift === 'S');
          const cList = entries.filter(e => e.s.shift === 'C');
          const hasClash = sList.length > 1 || cList.length > 1;
          const isOver = dayH > maxH;

          const holInfoAll = getHolidayInfoMap();
          const holObj = holInfoAll.get(dtIso);
          const isMakeupHol = Boolean((holObj && holObj.isMakeup) || (holName && isHolidayMakeupNote(holName)));
          let bg = 'bg-white';
          if (holName) bg = isMakeupHol ? 'bg-sky-50' : 'bg-amber-50';
          if (isOver || hasClash) bg = 'bg-red-100';

          cells += `<td class="border border-slate-200 p-1.5 align-top min-w-[140px] ${bg}">
            <div class="flex items-center justify-between mb-1">
              <span class="text-[10px] font-medium text-slate-500">${formatShortVN(dtIso)}</span>
              ${dayH > 0 ? `<span class="px-1.5 py-0.2 rounded text-[10px] font-bold ${isOver || hasClash ? 'bg-red-600 text-white' : 'bg-slate-200 text-slate-800'}">${dayH}h</span>` : ''}
            </div>`;

          if (holName) {
            cells += isMakeupHol
              ? `<div class="text-[10px] text-sky-800 font-semibold italic">Học bù: ${holName}</div>`
              : `<div class="text-[10px] text-amber-800 font-medium italic">Nghỉ: ${holName}</div>`;
          } else if (entries.length) {
            entries.forEach(e => {
              const badgeCls = e.s.shift === 'S' ? 'bg-blue-100 text-blue-800 border-blue-200' : 'bg-amber-100 text-amber-900 border-amber-200';
              cells += `<div class="mt-1 px-1.5 py-1 rounded border text-[10px] leading-tight ${badgeCls}">
                <div class="font-bold">${e.s.shift}${e.s.hours} • ${e.cls?.code || ''}</div>
                <div class="truncate">${e.mod?.code || ''} ${e.room ? `(${e.room})` : ''}</div>
              </div>`;
            });
            if (isOver) cells += `<div class="mt-1 text-[10px] font-bold text-red-700">⚠ Vượt ${maxH}h/ngày!</div>`;
            if (hasClash) cells += `<div class="mt-1 text-[10px] font-bold text-red-700">⚠ Trùng ca!</div>`;
          }
          cells += `</td>`;
        }

        html += `<tr>
          <td class="border border-slate-200 px-2.5 py-2 bg-slate-50 font-semibold text-slate-700">
            <div>Tuần ${w.index}</div>
            <div class="text-[10px] font-normal text-slate-500">${formatShortVN(w.monday)} - ${formatShortVN(w.friday)}</div>
          </td>
          ${cells}
          <td class="border border-slate-200 px-2 py-2 text-center font-bold ${wkTotal > 0 ? 'text-blue-700 bg-blue-50/40' : 'text-slate-400'}">${wkTotal ? wkTotal + 'h' : '-'}</td>
        </tr>`;
      });

      html += `</tbody></table>`;
      container.innerHTML = html;
    }

    /* ---------- TAB 4: COMPETENCY MATRIX (90-DEG ROTATED HEADERS, CONSOLIDATED MÁY ĐIỆN) ---------- */
    function renderMatrixTab() {
      const container = document.getElementById('matrixContainer');
      const q = (document.getElementById('searchMatrix').value || '').toLowerCase().trim();

      // Loại bỏ Máy điện 1 & Máy điện 2 khỏi ma trận chuyên môn (chỉ giữ Máy điện)
      const baseMods = state.modules.filter(m => {
        const nm = (m.name || '').trim().toLowerCase();
        return nm !== 'máy điện 1' && nm !== 'máy điện 2';
      });

      const mods = baseMods.filter(m => !q || (m.code || '').toLowerCase().includes(q) || (m.name || '').toLowerCase().includes(q) || state.teachers.some(t => t.name.toLowerCase().includes(q)));
      const teachers = state.teachers.filter(t => !q || t.name.toLowerCase().includes(q) || mods.length > 0);

      if (!teachers.length || !mods.length) {
        container.innerHTML = '<div class="p-8 text-center text-sm text-slate-400">Chưa có dữ liệu Giáo viên hoặc Môn học. Hãy mở file Database (.json) ở thanh công cụ phía trên.</div>';
        return;
      }

      let html = `<table class="matrix-table w-full text-xs">
        <thead>
          <tr class="text-slate-700">
            <th class="matrix-sticky-corner px-3 py-2 text-left min-w-[185px] align-bottom font-bold text-slate-800">Giáo viên \ Môn học</th>`;
      mods.forEach(m => {
        html += `<th class="matrix-th-rot text-center hover:bg-blue-50 transition" title="${m.code ? m.code + ' - ' : ''}${m.name}">
          <div class="rot-inner text-slate-800">${m.name}</div>
        </th>`;
      });
      html += `<th class="px-2 py-2 text-center w-14 align-bottom font-bold text-slate-800">Tổng</th></tr></thead><tbody>`;

      teachers.forEach(t => {
        const qList = t.qualifiedModules || [];
        html += `<tr>
          <td class="matrix-sticky-teacher px-3 py-1.5 font-semibold text-slate-900 whitespace-nowrap">
            ${t.name}
            <div class="text-[10px] font-normal text-slate-500">${t.title || 'Giảng viên'}</div>
          </td>`;
        mods.forEach(m => {
          const checked = qList.includes(m.id);
          html += `<td class="p-0.5 text-center" title="${t.name} • ${m.name}">
            <label class="inline-flex items-center justify-center w-7 h-7 rounded cursor-pointer transition ${checked ? 'bg-blue-100 hover:bg-blue-200' : 'hover:bg-slate-100'}">
              <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleCompetency('${t.id}', '${m.id}', this.checked)" class="w-3.5 h-3.5 accent-blue-600 cursor-pointer" />
            </label>
          </td>`;
        });
        html += `<td class="px-2 py-1.5 text-center font-bold text-blue-700">${qList.length}</td></tr>`;
      });

      html += `</tbody></table>`;
      container.innerHTML = html;
    }

    function toggleCompetency(tid, mid, checked) {
      const t = state.teachers.find(x => x.id === tid);
      if (!t) return;
      if (!t.qualifiedModules) t.qualifiedModules = [];
      if (checked && !t.qualifiedModules.includes(mid)) t.qualifiedModules.push(mid);
      if (!checked) t.qualifiedModules = t.qualifiedModules.filter(id => id !== mid);
      saveState();
      renderAll();
    }

    /* ---------- TAB 5: CATALOG & HOLIDAYS ---------- */
    function renderCatalogTab() {
      document.querySelectorAll('.sub-tab').forEach(btn => {
        const isAct = btn.dataset.subtab === activeSubTab;
        btn.className = `sub-tab px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition ${isAct ? 'bg-blue-600 text-white shadow-sm' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'}`;
      });
      document.querySelectorAll('.subtab-panel').forEach(p => {
        p.classList.toggle('hidden', p.id !== `subtab-${activeSubTab}`);
      });

      // Classes (lớp đã gán CTĐT lên trên, lớp chưa gán CTĐT dồn hết xuống dưới)
      const assignedClasses = state.classes.filter(c => Boolean(c.curriculumId));
      const unassignedClasses = state.classes.filter(c => !c.curriculumId);
      const renderClassRow = (c) => {
        const cur = (state.curriculums || []).find(x => x.id === c.curriculumId);
        const isSub = isShiftSubClass(c);
        const sib = !isSub ? getShiftSiblingClasses(c.id) : null;
        const alreadySplit = sib && sib.ca1 && sib.ca2;
        const splitBtnHtml = isSub
          ? ''
          : alreadySplit
            ? `<span class="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold mr-1" title="Đã tạo lớp Ca 1 và Ca 2">Đã chia 2 ca</span>`
            : `<button onclick="splitClassIntoShifts('${c.id}')" title="Tạo 2 lớp Ca 1 và Ca 2 tương thích với hệ thống" class="inline-flex items-center gap-1 px-2 py-1 rounded border border-purple-300 bg-purple-50 hover:bg-purple-100 text-purple-800 text-[11px] font-semibold mr-1 transition"><i data-lucide="split" class="w-3.5 h-3.5"></i> Chia ca</button>`;
        const stuCount = Number(c.studentCount) || 0;
        return `
        <tr class="hover:bg-slate-50 ${!c.curriculumId ? 'bg-slate-50/60 text-slate-500' : ''}">
          <td class="px-3 py-2.5 font-bold ${c.curriculumId ? 'text-slate-900' : 'text-slate-500'}">${isSub ? '<span class="text-purple-500 mr-1">↳</span>' : ''}${c.code}</td>
          <td class="px-3 py-2.5 ${c.curriculumId ? 'text-slate-700' : 'text-slate-500'}">${c.name}</td>
          <td class="px-3 py-2.5 text-center"><span class="px-2 py-0.5 rounded-full text-xs font-bold ${c.level === 'CD' ? 'bg-blue-100 text-blue-800' : 'bg-teal-100 text-teal-800'}">${c.level === 'CD' ? 'Cao đẳng' : 'Trung cấp'}</span></td>
          <td class="px-3 py-2.5 text-center"><span class="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-semibold">${getMajorCode(c.majorId || detectMajorFromCode(c.code))}</span></td>
          <td class="px-3 py-2.5 text-center font-semibold">${getHoursPerSession(c)}h</td>
          <td class="px-3 py-2.5 text-center font-semibold ${stuCount > 0 ? 'text-slate-800' : 'text-slate-400'}">${stuCount > 0 ? stuCount : '—'}</td>
          <td class="px-3 py-2.5 text-xs whitespace-nowrap">${(() => {
            const ht = resolveHomeroomTeacher(c);
            const lbl = ht ? ht.name : (c.homeroomTeacher || '');
            return lbl ? `<span class="inline-flex items-center px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 font-medium">${lbl}</span>` : '<span class="text-slate-400">—</span>';
          })()}</td>
          <td class="px-3 py-2.5 text-xs">${cur ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200 font-medium">${cur.name}</span>` : '<span class="text-slate-400 italic">Chưa gán CTĐT (đang ẩn khỏi KH/TKB)</span>'}</td>
          <td class="px-3 py-2.5 text-right whitespace-nowrap">
            ${splitBtnHtml}
            <button onclick="openClassModal('${c.id}')" class="p-1.5 rounded hover:bg-blue-50 text-blue-600"><i data-lucide="pencil" class="w-4 h-4"></i></button>
            <button onclick="deleteClass('${c.id}')" class="p-1.5 rounded hover:bg-red-50 text-red-600"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
          </td>
        </tr>`;
      };
      document.getElementById('catalogClassesTbody').innerHTML = [
        ...assignedClasses.map(renderClassRow),
        ...(unassignedClasses.length ? [`<tr class="bg-slate-200/80 text-slate-700 font-bold text-xs"><td colspan="9" class="px-3 py-2">LỚP CHƯA GÁN CHƯƠNG TRÌNH ĐÀO TẠO — TỰ ĐỘNG ẨN KHỎI KẾ HOẠCH &amp; TKB (${unassignedClasses.length} lớp)</td></tr>`] : []),
        ...unassignedClasses.map(renderClassRow)
      ].join('');

      // Teachers: Phân tách rõ 2 nhóm (Giáo viên Cơ hữu của Khoa & Giáo viên Kiêm chức) + nút chuyển đổi nhanh
      const coHuuList = state.teachers.filter(t => t.teacherType !== 'kiem_chuc');
      const kiemChucList = state.teachers.filter(t => t.teacherType === 'kiem_chuc');
      const renderTeacherRow = (t) => {
        const isCore = t.teacherType !== 'kiem_chuc';
        const modNames = (t.qualifiedModules || []).map(mid => {
          const m = state.modules.find(x => x.id === mid);
          return m ? `<span class="inline-block px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-100 text-[11px] mr-1 mb-1">${m.name}</span>` : '';
        }).join('');
        return `<tr class="hover:bg-slate-50">
          <td class="px-3 py-2.5 font-bold text-slate-900">${t.name} ${t.shortName ? `<span class="text-[11px] font-normal text-slate-400">(${t.shortName})</span>` : ''} ${getTeacherDefaultRoom(t) ? `<span class="ml-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold">${getTeacherDefaultRoom(t)}</span>` : ''}</td>
          <td class="px-3 py-2.5 whitespace-nowrap">
            <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${isCore ? 'bg-blue-100 text-blue-800' : 'bg-teal-100 text-teal-800'}">${isCore ? 'Cơ hữu (Khoa)' : 'Kiêm chức'}</span>
            <button onclick="toggleTeacherType('${t.id}')" title="Chuyển sang nhóm ${isCore ? 'Kiêm chức' : 'Cơ hữu'}" class="ml-1.5 px-2 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-medium text-slate-700 transition">⇄ Chuyển</button>
          </td>
          <td class="px-3 py-2.5 text-slate-600">${t.title || 'Giảng viên'}</td>
          <td class="px-3 py-2.5 text-right font-semibold">${t.quota || 280}h</td>
          <td class="px-3 py-2.5">${(() => {
            const hmCls = getTeacherHomeroomClasses(t.id);
            return hmCls.length
              ? hmCls.map(cl => `<span class="inline-block px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 text-[11px] font-semibold mr-1 mb-1">${cl.code}</span>`).join('')
              : '<span class="text-slate-400 text-xs">—</span>';
          })()}</td>
          <td class="px-3 py-2.5">${modNames || '<span class="text-slate-400 italic text-xs">Chưa tích môn</span>'}</td>
          <td class="px-3 py-2.5 text-right whitespace-nowrap">
            <button onclick="openTeacherModal('${t.id}')" class="p-1.5 rounded hover:bg-blue-50 text-blue-600"><i data-lucide="pencil" class="w-4 h-4"></i></button>
            <button onclick="deleteTeacher('${t.id}')" class="p-1.5 rounded hover:bg-red-50 text-red-600"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
          </td>
        </tr>`;
      };
      document.getElementById('catalogTeachersTbody').innerHTML = `
        <tr class="bg-blue-900 text-white font-bold text-xs">
          <td colspan="7" class="px-3 py-2">A. GIÁO VIÊN CƠ HỮU — KHOA ĐIỆN - ĐIỆN TỬ (${coHuuList.length} giáo viên)</td>
        </tr>
        ${coHuuList.map(renderTeacherRow).join('') || '<tr><td colspan="7" class="px-4 py-3 text-center text-slate-400 italic">Chưa có giáo viên cơ hữu</td></tr>'}
        <tr class="bg-teal-800 text-white font-bold text-xs">
          <td colspan="7" class="px-3 py-2">B. GIÁO VIÊN KIÊM CHỨC (${kiemChucList.length} giáo viên)</td>
        </tr>
        ${kiemChucList.map(renderTeacherRow).join('') || '<tr><td colspan="7" class="px-4 py-3 text-center text-slate-400 italic">Chưa có giáo viên kiêm chức</td></tr>'}
      `;

      // Modules (Đồng bộ từ CTĐT + thay Tổng giờ chuẩn bằng Danh sách GV có thể dạy được)
      document.getElementById('catalogModulesTbody').innerHTML = state.modules.map(m => {
        const qualTeachers = state.teachers.filter(t => (t.qualifiedModules || []).includes(m.id));
        const hrsText = (m.curriculumHours && m.curriculumHours.length)
          ? m.curriculumHours.map(h => h + 'h').join(' / ')
          : `${m.totalHours || 0}h`;
        const srcBadge = m.isExternal
          ? `<span class="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">Ngoài CTĐT • ${m.totalHours || 0}h</span>`
          : `<span class="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">CTĐT • ${hrsText}</span>`;
        const teacherChips = qualTeachers.length
          ? qualTeachers.map(t => `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-medium mr-1 mb-1">${t.name}</span>`).join('')
          : '<span class="text-slate-400 italic text-xs">Chưa gán giáo viên</span>';
        return `<tr class="hover:bg-slate-50">
          <td class="px-3 py-2.5 font-bold text-blue-800 whitespace-nowrap">${m.code || '-'}</td>
          <td class="px-3 py-2.5">
            <span class="font-medium text-slate-900">${m.name}</span>${srcBadge}
          </td>
          <td class="px-3 py-2">
            <div class="flex flex-wrap items-center">
              ${teacherChips}
              <button onclick="openModuleModal('${m.id}')" title="Chọn giáo viên dạy môn này" class="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 text-[10px] font-semibold mb-1">+ Chọn GV</button>
            </div>
          </td>
          <td class="px-3 py-2.5 text-center">${m.splitShifts ? '<span class="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-xs font-medium">Chia 2 ca</span>' : '<span class="text-slate-400 text-xs">1 ca</span>'}</td>
          <td class="px-3 py-2.5 text-slate-600">${[m.defaultRoom1, m.defaultRoom2].filter(Boolean).join(' / ') || '-'}</td>
          <td class="px-3 py-2.5 text-right whitespace-nowrap">
            <button onclick="openModuleModal('${m.id}')" class="p-1.5 rounded hover:bg-blue-50 text-blue-600"><i data-lucide="pencil" class="w-4 h-4"></i></button>
            <button onclick="deleteModule('${m.id}')" class="p-1.5 rounded hover:bg-red-50 text-red-600"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
          </td>
        </tr>`;
      }).join('') || '<tr><td colspan="6" class="px-4 py-6 text-center text-slate-400 italic">Chưa có môn học nào. Hãy nạp Database (.json) hoặc thêm môn ngoài CTĐT.</td></tr>';

      // Holidays & Settings (Danh mục xuyên suốt tất cả các năm, đúng thứ tự chuẩn)
      const sortedHols = [...(state.holidays || [])].sort((a, b) => getHolidayRuleSortKey(a) - getHolidayRuleSortKey(b));
      // Đồng bộ checkbox Tết ÂL theo state.holidays hiện tại
      const activeTetKeys = new Set(
        sortedHols
          .filter(h => h.calType === 'lunar' && ((h.month === 12 && h.day >= 25) || (h.month === 1 && h.day <= 10)))
          .map(h => `${Number(h.day)}-${Number(h.month)}`)
      );
      document.querySelectorAll('.tet-day-cb').forEach(cb => {
        cb.checked = activeTetKeys.has(cb.value);
      });

      const termYears = getActiveTermYears();
      const resolvedInTerm = resolveHolidaysForYears(termYears, sortedHols);
      const resolvedByRule = new Map();
      resolvedInTerm.forEach(r => {
        if (!resolvedByRule.has(r.ruleKey)) resolvedByRule.set(r.ruleKey, []);
        resolvedByRule.get(r.ruleKey).push(formatVN(r.date));
      });

      document.getElementById('holidaysList').innerHTML = sortedHols.map(h => {
        const rKey = getHolidayRuleKey(h);
        const codeLbl = formatHolidayRuleCode(h);
        const isMk = isHolidayMakeupNote(h);
        const isLunar = h.calType === 'lunar';
        const sampleDates = (resolvedByRule.get(rKey) || []).slice(0, 2);
        return `
        <div class="px-3 py-2 flex items-center justify-between gap-2 text-xs sm:text-sm hover:bg-slate-50">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-bold min-w-[54px] ${isLunar ? 'text-rose-800' : 'text-slate-900'}">${codeLbl}</span>
            ${isMk
              ? '<span class="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-bold text-[10px]">Học bù</span>'
              : '<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">Lễ</span>'}
            <span class="text-slate-800 font-medium">${h.name}</span>
            ${isLunar && sampleDates.length ? `<span class="text-[10px] text-slate-400">(DL: ${sampleDates.join(', ')})</span>` : ''}
          </div>
          <button onclick="deleteHoliday('${rKey}')" class="p-1 rounded hover:bg-red-50 text-red-600 shrink-0" title="Xóa ngày này khỏi danh mục chung"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
        </div>`;
      }).join('') || '<div class="p-4 text-center text-xs text-slate-400">Chưa có ngày lễ nào. Bấm "Đồng bộ bộ Ngày lễ chuẩn (mọi năm)" để tạo nhanh!</div>';

      const s = state.settings;
      const sigCols = getSignatureColumns(s);
      document.getElementById('setSchool').value = s.schoolName;
      document.getElementById('setDept').value = s.deptName;
      document.getElementById('setTerm').value = s.termName;
      document.getElementById('setStartDate').value = formatVN(s.semesterStart);
      const setEndEl = document.getElementById('setEndDate');
      if (setEndEl) setEndEl.value = formatVN(s.semesterEnd || computeSemesterEndISO(s.semesterStart, s.weeksCount));
      document.getElementById('setWeeks').value = s.weeksCount;
      document.getElementById('setSignDate').value = s.signDateText;
      const elCol1 = document.getElementById('setSignCol1Title');
      const elCol2 = document.getElementById('setSignCol2Title');
      const elCol3 = document.getElementById('setSignCol3Title');
      if (elCol1) elCol1.value = sigCols.col1Title;
      if (elCol2) elCol2.value = sigCols.col2Title;
      if (elCol3) elCol3.value = sigCols.col3Title;
      document.getElementById('setVicePrincipal').value = s.vicePrincipal;
      document.getElementById('setTrainingDept').value = s.trainingDept;
      document.getElementById('setDean').value = s.deanName;

      const cv = getConflictVisibility(s);
      const setCb = (id, val) => { const el = document.getElementById(id); if (el) el.checked = Boolean(val); };
      setCb('setShowErrOverload', cv.overload);
      setCb('setShowErrTeacherClash', cv.teacher_clash);
      setCb('setShowErrClassClash', cv.class_clash);
      setCb('setShowErrRoomClash', cv.room_clash);
      setCb('setShowErrCompetency', cv.competency);
    }

