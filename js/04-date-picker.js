/* Bộ chọn ngày dd/mm/yyyy */
    /* =========================================================================
       CUSTOM VIETNAMESE DATE PICKER (dd/mm/yyyy, MONDAY-FIRST, STUDY-DAY MARKERS)
       ========================================================================= */
    let _vndpCtx = null;

    function openVnDatePicker(inputEl, opts = {}) {
      if (!inputEl) return;
      const curISO = parseVNToISO(inputEl.value) || state.settings.semesterStart || formatISO(new Date());
      const curDt = parseISO(curISO);
      _vndpCtx = {
        inputEl,
        year: curDt.getFullYear(),
        month: curDt.getMonth(), // 0..11
        selectedISO: curISO,
        studyMap: opts.studyMap || new Map(), // iso -> ['S'] | ['C'] | ['S','C']
        onSelect: opts.onSelect || null
      };
      renderVnDatePicker();
      const pop = document.getElementById('vnDatePickerPopover');
      pop.classList.remove('hidden');
      const rect = inputEl.getBoundingClientRect();
      const top = Math.min(window.innerHeight - 315, rect.bottom + 6);
      const left = Math.min(window.innerWidth - 300, Math.max(8, rect.left));
      pop.style.top = `${Math.max(8, top)}px`;
      pop.style.left = `${left}px`;
    }

    function closeVnDatePicker() {
      const pop = document.getElementById('vnDatePickerPopover');
      if (pop) pop.classList.add('hidden');
      _vndpCtx = null;
    }

    function shiftVnDatePickerMonth(delta) {
      if (!_vndpCtx) return;
      const d = new Date(_vndpCtx.year, _vndpCtx.month + delta, 1);
      _vndpCtx.year = d.getFullYear();
      _vndpCtx.month = d.getMonth();
      renderVnDatePicker();
    }

    function pickVnDate(iso) {
      if (!_vndpCtx) return;
      const { inputEl, onSelect } = _vndpCtx;
      inputEl.value = formatVN(iso);
      closeVnDatePicker();
      if (typeof onSelect === 'function') onSelect(iso);
      else inputEl.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function renderVnDatePicker() {
      const pop = document.getElementById('vnDatePickerPopover');
      if (!pop || !_vndpCtx) return;
      const { year, month, selectedISO, studyMap } = _vndpCtx;
      const holMap = getHolidayInfoMap([year - 1, year, year + 1]);

      const firstDay = new Date(year, month, 1);
      const firstDowMon = (firstDay.getDay() + 6) % 7; // 0=T2 .. 6=CN (Lịch bắt đầu từ Thứ 2!)
      const startGrid = new Date(year, month, 1 - firstDowMon);

      let cells = '';
      for (let i = 0; i < 42; i++) {
        const dt = addDays(startGrid, i);
        const iso = formatISO(dt);
        const isOtherMonth = dt.getMonth() !== month;
        const hol = holMap.get(iso);
        const studyShifts = studyMap.get(iso);
        const isSel = iso === selectedISO;

        let cls = 'vndp-day';
        let badge = '';
        let tip = formatVN(iso);
        if (isOtherMonth) cls += ' is-muted';
        if (hol) {
          cls += ' is-holiday';
          badge = `<span style="font-size:8px;line-height:1;">${hol.lunarLabel || 'Lễ'}</span>`;
          tip += ` • ${hol.lunarLabel ? '[' + hol.lunarLabel + '] ' : ''}${hol.name}`;
        } else if (studyShifts && studyShifts.length) {
          const hasS = studyShifts.includes('S'), hasC = studyShifts.includes('C');
          if (hasS && hasC) { cls += ' is-study-SC'; badge = '<span style="font-size:8px;line-height:1;">S+C</span>'; tip += ' • Học Sáng + Chiều'; }
          else if (hasS) { cls += ' is-study-S'; badge = '<span style="font-size:8px;line-height:1;">S</span>'; tip += ' • Ngày học (Sáng)'; }
          else { cls += ' is-study-C'; badge = '<span style="font-size:8px;line-height:1;">C</span>'; tip += ' • Ngày học (Chiều)'; }
        }
        if (isSel) cls += ' is-selected';

        cells += `<div class="${cls}" title="${tip}" onclick="pickVnDate('${iso}')">
          <span style="line-height:1.1;">${dt.getDate()}</span>${badge}
        </div>`;
      }

      pop.innerHTML = `
        <div class="flex items-center justify-between mb-2">
          <button type="button" onclick="shiftVnDatePickerMonth(-1)" class="px-2 py-1 rounded hover:bg-slate-100 font-bold text-slate-700">&lsaquo;</button>
          <div class="font-bold text-slate-800 text-xs">Tháng ${String(month + 1).padStart(2, '0')} / ${year}</div>
          <button type="button" onclick="shiftVnDatePickerMonth(1)" class="px-2 py-1 rounded hover:bg-slate-100 font-bold text-slate-700">&rsaquo;</button>
        </div>
        <div class="vndp-grid text-[10px] font-bold text-slate-500 mb-1">
          <div>T2</div><div>T3</div><div>T4</div><div>T5</div><div>T6</div><div class="text-rose-600">T7</div><div class="text-rose-600">CN</div>
        </div>
        <div class="vndp-grid">${cells}</div>
        <div class="mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-600">
          <div class="flex items-center gap-2">
            <span class="inline-flex items-center gap-0.5"><span class="w-2.5 h-2.5 rounded bg-blue-200 inline-block"></span>Sáng</span>
            <span class="inline-flex items-center gap-0.5"><span class="w-2.5 h-2.5 rounded bg-amber-200 inline-block"></span>Chiều</span>
            <span class="inline-flex items-center gap-0.5"><span class="w-2.5 h-2.5 rounded bg-indigo-200 inline-block"></span>S+C</span>
            <span class="inline-flex items-center gap-0.5"><span class="w-2.5 h-2.5 rounded bg-rose-200 inline-block"></span>Lễ</span>
          </div>
          <button type="button" onclick="closeVnDatePicker()" class="text-slate-500 hover:text-slate-800 font-semibold">Đóng</button>
        </div>`;
    }

    function addDays(dt, n) {
      const copy = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n);
      return copy;
    }

