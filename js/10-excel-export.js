/* Xuất Excel nhiều sheet */
    /* =========================================================================
       MULTI-SHEET EXCEL (.XLSX) EXPORT (SheetJS)
       ========================================================================= */
    function exportToExcel() {
      if (typeof XLSX === 'undefined') {
        showToast('Thư viện xuất Excel chưa tải xong. Vui lòng kiểm tra kết nối mạng.', 'error');
        return;
      }
      const { expandedList, weeks, teacherTotals, conflicts } = computedCache;
      const wb = XLSX.utils.book_new();

      // Sheet 1: Kế hoạch giảng dạy Khoa (Theo tuần)
      const s1Header = ['Lớp', 'Hệ', 'Giờ/buổi', 'Mã MĐ/MH', 'Tên môn học / Mô đun', 'Giáo viên Ca 1', 'Phòng 1', 'Giáo viên Ca 2', 'Phòng 2', 'Tổng giờ MĐ', 'Giờ trong kỳ', 'Từ ngày', 'Đến ngày', ...weeks.map(w => `Tuần ${w.index} (${formatShortVN(w.monday)})`)];
      const s1Rows = [s1Header];
      expandedList.forEach(exp => {
        const { asg, cls, mod, sessions } = exp;
        const t1 = state.teachers.find(t => t.id === asg.teacher1Id)?.name || '';
        const t2 = state.teachers.find(t => t.id === asg.teacher2Id)?.name || '';
        const wkVals = weeks.map(w => {
          const sum = sessions.filter(s => s.monday === w.monday).reduce((a, b) => a + b.hours, 0);
          return sum || '';
        });
        s1Rows.push([
          cls?.code || '', cls?.level || '', getHoursPerSession(cls),
          mod?.code || '', mod?.name || '', t1, asg.room1 || '', t2, asg.room2 || '',
          asg.totalHours, exp.scheduledHours, formatVN(exp.startDate), formatVN(exp.endDate), ...wkVals
        ]);
      });
      const ws1 = XLSX.utils.aoa_to_sheet(s1Rows);
      styleGenericDataSheet(ws1, s1Rows.length, s1Header.length, [0, 4, 5, 7], [
        { wch: 14 }, { wch: 6 }, { wch: 8 }, { wch: 10 }, { wch: 28 }, { wch: 18 }, { wch: 10 }, { wch: 18 }, { wch: 10 },
        { wch: 10 }, { wch: 10 }, { wch: 11 }, { wch: 11 }, ...weeks.map(() => ({ wch: 10 }))
      ]);
      XLSX.utils.book_append_sheet(wb, ws1, 'KeHoachGiangDay');

      // Sheet 2: Thời khóa biểu chi tiết các lớp
      const s2Header = ['Lớp', 'TT', 'Tên Môn học / Mô đun', 'Giáo viên', 'Địa điểm', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Tổng số', 'Đã dạy', 'Dạy trong kỳ', 'Kỳ sau', 'Từ ngày', 'Đến ngày', 'Ghi chú'];
      const s2Rows = [s2Header];
      getActiveClasses().forEach(cls => {
        const items = expandedList.filter(e => e.asg.classId === cls.id).sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
        items.forEach((exp, idx) => {
          const { asg, mod } = exp;
          const t1 = state.teachers.find(t => t.id === asg.teacher1Id)?.name || '';
          const t2 = state.teachers.find(t => t.id === asg.teacher2Id)?.name || '';
          const teacherTxt = t2 ? `${t1} (Ca 1) / ${t2} (Ca 2)` : t1;
          const roomTxt = t2 ? `${asg.room1 || ''} / ${asg.room2 || ''}` : (asg.room1 || '');
          const rows = buildTkbRowsForAssignment(exp);
          rows.forEach(r => {
            s2Rows.push([
              cls.code, idx + 1, `${mod?.code || ''}. ${mod?.name || ''}`, teacherTxt, roomTxt,
              r.days[1], r.days[2], r.days[3], r.days[4], r.days[5],
              r.totalHours, r.alreadyTaught, r.hoursInRow, r.afterRow,
              formatVN(r.startDate), formatVN(r.endDate), buildAssignmentTkbNote(asg, rows)
            ]);
          });
        });
      });
      const ws2 = XLSX.utils.aoa_to_sheet(s2Rows);
      styleGenericDataSheet(ws2, s2Rows.length, s2Header.length, [0, 2, 3, 16], [
        { wch: 14 }, { wch: 5 }, { wch: 28 }, { wch: 22 }, { wch: 12 },
        { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 9 },
        { wch: 9 }, { wch: 8 }, { wch: 10 }, { wch: 8 }, { wch: 11 }, { wch: 11 }, { wch: 18 }
      ]);
      XLSX.utils.book_append_sheet(wb, ws2, 'ThoiKhoaBieu_Lop');

      // Sheet 3: Tổng hợp giờ giảng Giáo viên
      const s3Header = ['Giáo viên', 'Chức vụ', 'Định mức kỳ (giờ)', 'Tổng giờ đã xếp', 'Tỷ lệ (%)', 'Số ngày giảng dạy', 'Max giờ/ngày', 'Trạng thái (≤10h/ngày)'];
      const s3Rows = [s3Header];
      const maxH = Number(state.settings.maxHoursPerDay) || 10;
      teacherTotals.forEach(r => {
        const pct = r.teacher.quota > 0 ? Math.round((r.totalHours / r.teacher.quota) * 100) : 0;
        s3Rows.push([
          r.teacher.name, r.teacher.title || '', r.teacher.quota, r.totalHours, `${pct}%`,
          r.daysSet.size, r.maxDailyHours, r.maxDailyHours > maxH ? `LỖI QUÁ ${maxH}H` : 'Hợp lệ'
        ]);
      });
      const ws3 = XLSX.utils.aoa_to_sheet(s3Rows);
      styleGenericDataSheet(ws3, s3Rows.length, s3Header.length, [0, 1], [
        { wch: 22 }, { wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 10 }, { wch: 14 }, { wch: 12 }, { wch: 18 }
      ]);
      XLSX.utils.book_append_sheet(wb, ws3, 'TongHopGio_GV');

      // Sheet 4: Ma trận chuyên môn
      const s4Header = ['Giáo viên', ...state.modules.map(m => `${m.code} - ${m.name}`)];
      const s4Rows = [s4Header];
      state.teachers.forEach(t => {
        const q = t.qualifiedModules || [];
        s4Rows.push([t.name, ...state.modules.map(m => q.includes(m.id) ? 'X' : '')]);
      });
      const ws4 = XLSX.utils.aoa_to_sheet(s4Rows);
      styleGenericDataSheet(ws4, s4Rows.length, s4Header.length, [0], [
        { wch: 22 }, ...state.modules.map(() => ({ wch: 14 }))
      ]);
      XLSX.utils.book_append_sheet(wb, ws4, 'MaTranChuyenMon');

      // Sheet 5: Cảnh báo & Xung đột
      const s5Rows = [['Mức độ', 'Loại', 'Ngày', 'Chi tiết cảnh báo']];
      if (!conflicts.length) {
        s5Rows.push(['OK', 'Hợp lệ', '', 'Không phát hiện lỗi xung đột hay vượt quá 10 giờ/ngày.']);
      } else {
        conflicts.forEach(c => s5Rows.push([c.severity.toUpperCase(), c.type, formatVN(c.date), c.message]));
      }
      const ws5 = XLSX.utils.aoa_to_sheet(s5Rows);
      styleGenericDataSheet(ws5, s5Rows.length, 4, [3], [
        { wch: 12 }, { wch: 18 }, { wch: 12 }, { wch: 56 }
      ]);
      XLSX.utils.book_append_sheet(wb, ws5, 'KiemTraXungDot');

      // Sheet 6: Chương trình đào tạo & Lớp áp dụng
      const s6Rows = [['Chương trình đào tạo', 'Nghề', 'Hệ', 'Phiên bản', 'Các lớp áp dụng', 'Nhóm', 'Mã MH/MĐ', 'Tên môn học / Mô đun', 'Số tín chỉ', 'Tổng số giờ']];
      (state.curriculums || []).forEach(cur => {
        const applied = state.classes.filter(c => c.curriculumId === cur.id).map(c => c.code).join(', ');
        const majName = getMajorName(cur.majorId);
        if (!cur.items || !cur.items.length) {
          s6Rows.push([cur.name, majName, cur.level, cur.version || '', applied, '', '', '(Chưa có môn)', 0, 0]);
        } else {
          cur.items.forEach(it => {
            s6Rows.push([cur.name, majName, cur.level, cur.version || '', applied, it.group, it.code, it.name, it.credits, it.hours]);
          });
        }
      });
      const ws6 = XLSX.utils.aoa_to_sheet(s6Rows);
      styleGenericDataSheet(ws6, s6Rows.length, 10, [0, 1, 4, 5, 7], [
        { wch: 28 }, { wch: 20 }, { wch: 8 }, { wch: 12 }, { wch: 26 }, { wch: 16 }, { wch: 10 }, { wch: 30 }, { wch: 10 }, { wch: 12 }
      ]);
      XLSX.utils.book_append_sheet(wb, ws6, 'ChuongTrinhDaoTao');

      const fname = `KeHoachGiangDay_TKB_${state.settings.semesterStart || '2026'}.xlsx`;
      XLSX.writeFile(wb, fname);
      showToast(`Đã xuất file Excel (${fname}) với 6 trang tính (đã kẻ bảng)!`, 'success');
    }


