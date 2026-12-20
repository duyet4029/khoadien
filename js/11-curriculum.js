/* Chương trình đào tạo và tiến độ */
    /* =========================================================================
       CURRICULUM MANAGEMENT (CHƯƠNG TRÌNH ĐÀO TẠO — 4 NGHỀ, CĐ/TC, CẢI CÁCH)
       ========================================================================= */
    function detectMajorFromCode(codeStr) {
      const u = (codeStr || '').toUpperCase();
      if (u.includes('ĐTCN') || u.includes('DTCN')) return 'DTCN';
      if (u.includes('CĐT') || u.includes('CDT')) return 'CDT';
      if (u.includes('ĐDD') || u.includes('DDD')) return 'DDD';
      return 'DCN';
    }

    function getMajorName(majId) {
      const m = (state.majors || []).find(x => x.id === majId);
      return m ? m.name : majId;
    }

    function getMajorCode(majId) {
      const m = (state.majors || []).find(x => x.id === majId);
      return m ? m.code : majId;
    }

    function refreshClassModalCurriculums(presetId = '') {
      const maj = document.getElementById('clsMajor')?.value || 'DCN';
      const lvl = document.getElementById('clsLevel')?.value || 'CD';
      const sel = document.getElementById('clsCurriculum');
      if (!sel) return;
      const curVal = presetId || sel.value;
      const matching = (state.curriculums || []).filter(c => c.majorId === maj && c.level === lvl);
      sel.innerHTML = '<option value="">-- Chưa áp dụng CTĐT --</option>' +
        matching.map(c => `<option value="${c.id}" ${c.id === curVal ? 'selected' : ''}>${c.name}${c.isReformed ? ' [Cải cách]' : ''}</option>`).join('');
    }

    function renderCurriculumTab() {
      if (!state.curriculums) state.curriculums = [];
      const fMajor = document.getElementById('filterCurMajor').value;
      const fLevel = document.getElementById('filterCurLevel').value;

      const list = state.curriculums.filter(c => {
        if (fMajor && c.majorId !== fMajor) return false;
        if (fLevel && c.level !== fLevel) return false;
        return true;
      });

      if (!list.some(c => c.id === selectedCurriculumId)) {
        selectedCurriculumId = list.length ? list[0].id : '';
      }

      const listEl = document.getElementById('curriculumListContainer');
      if (!list.length) {
        listEl.innerHTML = '<div class="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-400">Không có chương trình đào tạo nào khớp bộ lọc.</div>';
        document.getElementById('curriculumDetailContainer').innerHTML = '';
        return;
      }

      listEl.innerHTML = list.map(cur => {
        const isSel = cur.id === selectedCurriculumId;
        const appliedCount = state.classes.filter(c => c.curriculumId === cur.id).length;
        const totTC = (cur.items || []).reduce((s, x) => s + (Number(x.credits) || 0), 0);
        const totH = (cur.items || []).reduce((s, x) => s + (Number(x.hours) || 0), 0);
        return `<div onclick="selectCurriculum('${cur.id}')" class="cursor-pointer rounded-xl p-3.5 border transition ${isSel ? 'bg-blue-50/70 border-blue-400 shadow-sm' : 'bg-white border-slate-200 hover:border-slate-300'}">
          <div class="flex items-start justify-between gap-2">
            <div class="font-bold text-sm text-slate-900 leading-snug">${cur.name}</div>
            <span class="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${cur.level === 'CD' ? 'bg-blue-100 text-blue-800' : 'bg-teal-100 text-teal-800'}">${cur.level}</span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px]">
            <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">${getMajorName(cur.majorId)}</span>
            ${cur.version ? `<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">Khóa/Bản ${cur.version}</span>` : ''}
            ${cur.isReformed ? `<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Cải cách</span>` : ''}
          </div>
          <div class="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span><strong>${(cur.items || []).length}</strong> môn • <strong>${totTC}</strong> TC • <strong>${totH}</strong>h</span>
            <span class="font-semibold text-indigo-700">${appliedCount} lớp áp dụng</span>
          </div>
        </div>`;
      }).join('');

      renderCurriculumDetail();
    }

    function selectCurriculum(id) {
      selectedCurriculumId = id;
      renderCurriculumTab();
      if (window.lucide) lucide.createIcons();
    }

    function openCopyProgressFromTermModal(curId, classId) {
      const otherTerms = (state.terms || []).filter(t => t.id !== state.activeTermId);
      if (!otherTerms.length) {
        showToast('Chưa có học kỳ nào khác trong Database để lấy tiến độ.', 'info');
        return;
      }
      const clsObj = state.classes.find(c => c.id === classId);
      openModal('Lấy tiến độ Chương trình đào tạo từ kỳ trước', `
        <form id="formCopyProgressTerm" class="space-y-3 text-xs sm:text-sm">
          <p class="text-slate-600">Sao chép trạng thái <strong>Đã học / Chưa học / Kỳ tiến độ</strong> vào học kỳ hiện tại (<strong>${state.settings.termName}</strong>) mà không ảnh hưởng dữ liệu của kỳ cũ.</p>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Chọn học kỳ nguồn (kỳ trước)</label>
            <select id="copySrcTermId" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold">
              ${otherTerms.map(t => `<option value="${t.id}">${t.termName || t.id}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Phạm vi áp dụng</label>
            <select id="copyScope" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white">
              ${clsObj ? `<option value="single">Chỉ lớp ${clsObj.code}</option>` : ''}
              <option value="curriculum">Tất cả các lớp thuộc CTĐT này</option>
              <option value="all">Toàn bộ các lớp trong Khoa</option>
            </select>
          </div>
          <label class="flex items-start gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 cursor-pointer">
            <input type="checkbox" id="copyPromoteStudied" checked class="mt-0.5 accent-emerald-600" />
            <span class="text-xs text-emerald-900"><strong>Tự động chuyển môn đã học ở kỳ trước thành "Đã học":</strong> Các môn ở trạng thái "Học kỳ này" ở kỳ nguồn sẽ tự đánh dấu <em>Đã học</em> cho kỳ mới.</span>
          </label>
          <div class="pt-3 border-t flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-1.5 rounded-lg border border-slate-300">Hủy</button>
            <button type="submit" class="px-5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">Sao chép tiến độ</button>
          </div>
        </form>`);
      document.getElementById('formCopyProgressTerm').addEventListener('submit', e => {
        e.preventDefault();
        const srcTerm = (state.terms || []).find(t => t.id === document.getElementById('copySrcTermId').value);
        if (!srcTerm) return;
        const scope = document.getElementById('copyScope').value;
        const promote = document.getElementById('copyPromoteStudied').checked;
        const srcProg = srcTerm.progressByClass || {};
        if (!state.progressByClass) state.progressByClass = {};

        const targetClasses = scope === 'single' && clsObj
          ? [clsObj]
          : scope === 'curriculum'
            ? state.classes.filter(c => c.curriculumId === curId)
            : state.classes;

        let copiedCls = 0;
        targetClasses.forEach(c => {
          const cur = (state.curriculums || []).find(x => x.id === c.curriculumId);
          if (!cur) return;
          const prevMap = srcProg[c.id] || {};
          const nextMap = {};
          (cur.items || []).forEach(it => {
            const rec = prevMap[it.id];
            const prevStatus = rec ? rec.status : (it.status || (it.studied ? 'studied' : ''));
            const prevSem = rec && rec.semester ? rec.semester : (Number(it.semester) || 1);
            let newStatus = prevStatus;
            if (promote && prevStatus === '') newStatus = 'studied';
            nextMap[it.id] = { status: newStatus, semester: prevSem };
          });
          state.progressByClass[c.id] = nextMap;
          copiedCls++;
        });
        saveState();
        closeModal();
        renderCurriculumDetail();
        if (window.lucide) lucide.createIcons();
        showToast(`Đã lấy tiến độ từ "${srcTerm.termName}" cho ${copiedCls} lớp (lưu riêng vào ${state.settings.termName})!`, 'success');
      });
    }

    function renderCurriculumDetail() {
      const container = document.getElementById('curriculumDetailContainer');
      const cur = (state.curriculums || []).find(x => x.id === selectedCurriculumId);
      if (!cur) {
        container.innerHTML = '<div class="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-400">Chọn một chương trình đào tạo ở danh sách bên trái (hoặc mở file Database .json).</div>';
        return;
      }

      const appliedClasses = state.classes.filter(c => c.curriculumId === cur.id && !/\(CA\s*[12]\)/i.test(c.name || ''));
      if (selectedCurriculumProgressClassId && !appliedClasses.some(c => c.id === selectedCurriculumProgressClassId)) {
        selectedCurriculumProgressClassId = '';
      }
      if (!selectedCurriculumProgressClassId && appliedClasses.length > 0) {
        selectedCurriculumProgressClassId = appliedClasses[0].id;
      }

      const shiftSibs = selectedCurriculumProgressClassId ? getShiftSiblingClasses(selectedCurriculumProgressClassId) : { base: null, ca1: null, ca2: null };
      const hasSplitShifts = Boolean(selectedCurriculumProgressClassId && shiftSibs.ca1 && shiftSibs.ca2);
      const ca1Id = hasSplitShifts ? shiftSibs.ca1.id : selectedCurriculumProgressClassId;
      const ca2Id = hasSplitShifts ? shiftSibs.ca2.id : '';

      const allItems = cur.items || [];
      const items = filterCurriculumSemester
        ? allItems.filter(x => String(getCurItemProgress(cur.id, x.id, selectedCurriculumProgressClassId).semester) === String(filterCurriculumSemester))
        : allItems;

      const grpI = items.filter(x => x.group === 'I');
      const grpII1 = items.filter(x => x.group === 'II.1');
      const grpII2 = items.filter(x => x.group === 'II.2');

      const sumTC = arr => arr.reduce((s, x) => s + (Number(x.credits) || 0), 0);
      const sumH = arr => arr.reduce((s, x) => s + (Number(x.hours) || 0), 0);
      const totTC = sumTC(allItems);
      const totH = sumH(allItems);

      const countProgress = (cid) => {
        let inTerm = 0, studied = 0, notYet = 0;
        allItems.forEach(it => {
          const st = getCurItemProgress(cur.id, it.id, cid).status;
          if (st === 'studied') studied++;
          else if (st === 'not_yet') notYet++;
          else inTerm++;
        });
        return { inTerm, studied, notYet };
      };
      const counts1 = countProgress(ca1Id);
      const counts2 = hasSplitShifts ? countProgress(ca2Id) : null;

      const isAllStatus = (cid, st) => items.length > 0 && items.every(it => getCurItemProgress(cur.id, it.id, cid).status === st);
      const allStudied1 = isAllStatus(ca1Id, 'studied');
      const allNotYet1 = isAllStatus(ca1Id, 'not_yet');
      const allStudied2 = hasSplitShifts ? isAllStatus(ca2Id, 'studied') : false;
      const allNotYet2 = hasSplitShifts ? isAllStatus(ca2Id, 'not_yet') : false;

      const eligibleClasses = state.classes.filter(c => (c.majorId || detectMajorFromCode(c.code)) === cur.majorId && c.level === cur.level && !isShiftSubClass(c));

      const formatStatusBadge = (st, prefix = '') => {
        const p = prefix ? `${prefix}: ` : '';
        if (st === 'studied') return `<span class="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700 inline-block">${p}Đã học</span>`;
        if (st === 'not_yet') return `<span class="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 inline-block">${p}Chưa học</span>`;
        return `<span class="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 inline-block">${p}Học kỳ này</span>`;
      };

      const renderGroupRows = (arr) => arr.map(it => {
        const progBase = getCurItemProgress(cur.id, it.id, selectedCurriculumProgressClassId);
        if (hasSplitShifts) {
          const p1 = getCurItemProgress(cur.id, it.id, ca1Id);
          const p2 = getCurItemProgress(cur.id, it.id, ca2Id);
          const bothExcluded = (p1.status === 'studied' || p1.status === 'not_yet') && (p2.status === 'studied' || p2.status === 'not_yet');
          const bothStudied = p1.status === 'studied' && p2.status === 'studied';
          const bothNotYet = p1.status === 'not_yet' && p2.status === 'not_yet';
          const rowBg = bothStudied ? 'bg-emerald-50/50 text-slate-400' : bothNotYet ? 'bg-amber-50/50 text-slate-400' : 'bg-white';
          const statusBadge = p1.status === p2.status
            ? formatStatusBadge(p1.status)
            : `${formatStatusBadge(p1.status, 'Ca 1')}${formatStatusBadge(p2.status, 'Ca 2')}`;
          return `
          <tr class="hover:bg-slate-50 transition ${rowBg}">
            <td class="px-1.5 py-2 text-center bg-blue-50/30">
              <input type="checkbox" ${p1.status === 'studied' ? 'checked' : ''} onchange="setCurItemStatus('${cur.id}', '${it.id}', 'studied', this.checked, '${ca1Id}')" title="Ca 1: Đã học" class="w-4 h-4 accent-emerald-600 cursor-pointer" />
            </td>
            <td class="px-1.5 py-2 text-center bg-blue-50/30 border-r border-slate-200">
              <input type="checkbox" ${p1.status === 'not_yet' ? 'checked' : ''} onchange="setCurItemStatus('${cur.id}', '${it.id}', 'not_yet', this.checked, '${ca1Id}')" title="Ca 1: Chưa học" class="w-4 h-4 accent-amber-600 cursor-pointer" />
            </td>
            <td class="px-1.5 py-2 text-center bg-purple-50/30">
              <input type="checkbox" ${p2.status === 'studied' ? 'checked' : ''} onchange="setCurItemStatus('${cur.id}', '${it.id}', 'studied', this.checked, '${ca2Id}')" title="Ca 2: Đã học" class="w-4 h-4 accent-emerald-600 cursor-pointer" />
            </td>
            <td class="px-1.5 py-2 text-center bg-purple-50/30 border-r border-slate-200">
              <input type="checkbox" ${p2.status === 'not_yet' ? 'checked' : ''} onchange="setCurItemStatus('${cur.id}', '${it.id}', 'not_yet', this.checked, '${ca2Id}')" title="Ca 2: Chưa học" class="w-4 h-4 accent-amber-600 cursor-pointer" />
            </td>
            <td class="px-2 py-2 text-center">
              <select onchange="updateCurItemSemester('${cur.id}', '${it.id}', this.value, '${selectedCurriculumProgressClassId}')" title="Kỳ học theo tiến độ" class="px-1.5 py-0.5 rounded border border-slate-300 bg-white text-xs font-semibold text-indigo-700">
                ${[1,2,3,4,5,6].map(k => `<option value="${k}" ${progBase.semester === k ? 'selected' : ''}>Kì ${k}</option>`).join('')}
              </select>
            </td>
            <td class="px-3 py-2 font-semibold ${bothExcluded ? 'line-through text-slate-400' : 'text-blue-800'} whitespace-nowrap">${it.code}</td>
            <td class="px-3 py-2 ${bothExcluded ? 'text-slate-500' : 'text-slate-900'}">
              <span class="${bothExcluded ? 'line-through' : 'font-medium'}">${it.name}</span>${statusBadge}
            </td>
            <td class="px-3 py-2 text-center font-medium">${it.credits}</td>
            <td class="px-3 py-2 text-center font-bold ${bothExcluded ? 'text-slate-400' : 'text-slate-800'}">${it.hours}</td>
            <td class="px-2 py-2 text-right whitespace-nowrap">
              <button onclick="openCurriculumItemModal('${cur.id}', '${it.id}')" class="p-1 rounded hover:bg-blue-50 text-blue-600"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
              <button onclick="deleteCurriculumItem('${cur.id}', '${it.id}')" class="p-1 rounded hover:bg-red-50 text-red-600"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
            </td>
          </tr>`;
        }

        const isStudied = progBase.status === 'studied';
        const isNotYet = progBase.status === 'not_yet';
        const isExcluded = isStudied || isNotYet;
        const rowBg = isStudied ? 'bg-emerald-50/50 text-slate-400' : isNotYet ? 'bg-amber-50/50 text-slate-400' : 'bg-white';
        const statusBadge = formatStatusBadge(progBase.status);

        return `
        <tr class="hover:bg-slate-50 transition ${rowBg}">
          <td class="px-2 py-2 text-center">
            <input type="checkbox" ${isStudied ? 'checked' : ''} onchange="setCurItemStatus('${cur.id}', '${it.id}', 'studied', this.checked, '${selectedCurriculumProgressClassId}')" title="Tích Đã học để loại khỏi danh sách giảng dạy kỳ này" class="w-4 h-4 accent-emerald-600 cursor-pointer" />
          </td>
          <td class="px-2 py-2 text-center">
            <input type="checkbox" ${isNotYet ? 'checked' : ''} onchange="setCurItemStatus('${cur.id}', '${it.id}', 'not_yet', this.checked, '${selectedCurriculumProgressClassId}')" title="Tích Chưa học (để kỳ sau) để loại khỏi danh sách giảng dạy kỳ này" class="w-4 h-4 accent-amber-600 cursor-pointer" />
          </td>
          <td class="px-2 py-2 text-center">
            <select onchange="updateCurItemSemester('${cur.id}', '${it.id}', this.value, '${selectedCurriculumProgressClassId}')" title="Kỳ học theo tiến độ (có thể điều chỉnh linh hoạt giữa các kỳ)" class="px-1.5 py-0.5 rounded border border-slate-300 bg-white text-xs font-semibold text-indigo-700">
              ${[1,2,3,4,5,6].map(k => `<option value="${k}" ${progBase.semester === k ? 'selected' : ''}>Kì ${k}</option>`).join('')}
            </select>
          </td>
          <td class="px-3 py-2 font-semibold ${isExcluded ? 'line-through text-slate-400' : 'text-blue-800'} whitespace-nowrap">${it.code}</td>
          <td class="px-3 py-2 ${isExcluded ? 'text-slate-500' : 'text-slate-900'}">
            <span class="${isExcluded ? 'line-through' : 'font-medium'}">${it.name}</span>${statusBadge}
          </td>
          <td class="px-3 py-2 text-center font-medium">${it.credits}</td>
          <td class="px-3 py-2 text-center font-bold ${isExcluded ? 'text-slate-400' : 'text-slate-800'}">${it.hours}</td>
          <td class="px-2 py-2 text-right whitespace-nowrap">
            <button onclick="openCurriculumItemModal('${cur.id}', '${it.id}')" class="p-1 rounded hover:bg-blue-50 text-blue-600"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
            <button onclick="deleteCurriculumItem('${cur.id}', '${it.id}')" class="p-1 rounded hover:bg-red-50 text-red-600"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
          </td>
        </tr>`;
      }).join('');
      const leadColSpan = hasSplitShifts ? 5 : 3;
      const totalColSpan = hasSplitShifts ? 7 : 5;

      container.innerHTML = `
        <!-- Header Card -->
        <div class="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-base font-bold text-slate-900">${cur.name}</h2>
                <span class="px-2 py-0.5 rounded-full text-xs font-bold ${cur.level === 'CD' ? 'bg-blue-100 text-blue-800' : 'bg-teal-100 text-teal-800'}">${cur.level === 'CD' ? 'Cao đẳng (5h/buổi)' : 'Trung cấp (4h/buổi)'}</span>
                ${cur.isReformed ? '<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">Chương trình riêng / Cải cách</span>' : ''}
              </div>
              <p class="text-xs text-slate-500 mt-1">${getMajorName(cur.majorId)} ${cur.version ? '• ' + cur.version : ''} ${cur.note ? '— ' + cur.note : ''}</p>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <button onclick="cloneCurriculum('${cur.id}')" title="Nhân bản thành chương trình cải cách mới" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold">
                <i data-lucide="copy" class="w-3.5 h-3.5"></i> Nhân bản
              </button>
              <button onclick="openCurriculumModal('${cur.id}')" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold">
                <i data-lucide="pencil" class="w-3.5 h-3.5"></i> Sửa tên
              </button>
              <button onclick="deleteCurriculum('${cur.id}')" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i> Xóa CT
              </button>
            </div>
          </div>

          <!-- Applied Classes Box -->
          <div class="p-3 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                <i data-lucide="check-square" class="w-4 h-4 text-indigo-600"></i>
                Áp dụng cho các lớp cùng nghề (${getMajorCode(cur.majorId)} - Hệ ${cur.level}) — Mỗi lớp chỉ học 1 CTĐT:
              </div>
              <span class="text-[11px] text-indigo-700 font-medium">Đã chọn: ${appliedClasses.length}/${eligibleClasses.length} lớp</span>
            </div>
            ${eligibleClasses.length ? `
              <div class="flex flex-wrap gap-2">
                ${eligibleClasses.map(c => {
                  const isMine = c.curriculumId === cur.id;
                  const otherCur = (!isMine && c.curriculumId) ? state.curriculums.find(x => x.id === c.curriculumId) : null;
                  return `<label class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition ${isMine ? 'bg-indigo-600 text-white border-indigo-600 font-semibold shadow-sm' : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-400'}">
                    <input type="checkbox" ${isMine ? 'checked' : ''} onchange="toggleClassCurriculum('${c.id}', '${cur.id}', this.checked)" class="accent-white w-3.5 h-3.5 cursor-pointer" />
                    <span>${c.code}</span>
                    ${otherCur ? `<span class="text-[10px] px-1 rounded bg-amber-100 text-amber-800 font-normal" title="Tích chọn sẽ chuyển lớp này sang ${cur.name}">Đang học: ${otherCur.version || otherCur.name}</span>` : ''}
                  </label>`;
                }).join('')}
              </div>` : `<div class="text-xs text-slate-500 italic">Chưa có lớp nào thuộc ${getMajorName(cur.majorId)} hệ ${cur.level} trong Danh mục Lớp học.</div>`}
          </div>
        </div>

        <!-- Curriculum Content & Progress Table -->
        <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div class="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
            <div>
              <div class="text-sm font-bold text-slate-800">Nội dung &amp; Tiến độ chương trình (${totTC} tín chỉ • ${totH.toLocaleString('vi-VN')} giờ)</div>
              <div class="text-[11px] text-slate-600 mt-0.5">
                ${hasSplitShifts ? `
                  <span class="font-bold text-blue-900">Ca 1:</span>
                  <span class="text-blue-700 font-bold">Kỳ này ${counts1.inTerm}</span> •
                  <span class="text-emerald-700 font-semibold">Đã học ${counts1.studied}</span> •
                  <span class="text-amber-700 font-semibold">Chưa học ${counts1.notYet}</span>
                  <span class="mx-1.5 text-slate-300">|</span>
                  <span class="font-bold text-purple-900">Ca 2:</span>
                  <span class="text-blue-700 font-bold">Kỳ này ${counts2.inTerm}</span> •
                  <span class="text-emerald-700 font-semibold">Đã học ${counts2.studied}</span> •
                  <span class="text-amber-700 font-semibold">Chưa học ${counts2.notYet}</span>
                ` : `
                  <span class="text-blue-700 font-bold">Học kỳ này (không tick): ${counts1.inTerm}</span> •
                  <span class="text-emerald-700 font-semibold">Đã học: ${counts1.studied}</span> •
                  <span class="text-amber-700 font-semibold">Chưa học: ${counts1.notYet}</span>
                  <span class="text-slate-400 ml-1">(Môn không tick mặc định sẽ hiện ở danh sách phân công kỳ này; Kỳ học gắn theo tiến độ lớp)</span>
                `}
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[11px] font-bold text-blue-900">Đang lưu vào: ${state.settings.termName}</span>
              <select onchange="selectedCurriculumProgressClassId = this.value; renderCurriculumDetail(); if(window.lucide) lucide.createIcons();" class="px-2.5 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50/50 text-xs font-semibold text-indigo-900" title="Mỗi lớp lưu tiến độ (Đã dạy / Chưa dạy / Kỳ) riêng trong học kỳ này">
                <option value="" ${!selectedCurriculumProgressClassId ? 'selected' : ''}>Tiến độ: Mặc định chung CTĐT</option>
                ${appliedClasses.map(c => `<option value="${c.id}" ${selectedCurriculumProgressClassId === c.id ? 'selected' : ''}>Tiến độ lớp: ${c.code}</option>`).join('')}
              </select>
              <button onclick="openCopyProgressFromTermModal('${cur.id}', '${selectedCurriculumProgressClassId}')" title="Sao chép tiến độ Đã học/Chưa học từ một học kỳ trước sang kỳ hiện tại để chỉnh sửa nhanh" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm">
                <i data-lucide="history" class="w-3.5 h-3.5"></i> Lấy tiến độ từ kỳ trước
              </button>
              <select onchange="filterCurriculumSemester = this.value; renderCurriculumDetail(); if(window.lucide) lucide.createIcons();" class="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium">
                <option value="" ${!filterCurriculumSemester ? 'selected' : ''}>Tất cả các kỳ</option>
                ${[1,2,3,4,5,6].map(k => `<option value="${k}" ${String(filterCurriculumSemester) === String(k) ? 'selected' : ''}>Lọc Kì ${k}</option>`).join('')}
              </select>
              <button onclick="openCurriculumItemModal('${cur.id}')" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold">
                <i data-lucide="plus" class="w-3.5 h-3.5"></i> Thêm MH/MĐ
              </button>
            </div>
          </div>
          <div class="overflow-x-auto custom-scroll">
            <table class="w-full text-xs sm:text-sm text-left border-collapse">
              <thead class="bg-slate-100 text-slate-700 border-b border-slate-200">
                ${hasSplitShifts ? `
                <tr>
                  <th colspan="2" class="px-2 py-1.5 text-center bg-blue-100/80 text-blue-900 border-r border-slate-300 text-xs font-bold">Ca 1</th>
                  <th colspan="2" class="px-2 py-1.5 text-center bg-purple-100/80 text-purple-900 border-r border-slate-300 text-xs font-bold">Ca 2</th>
                  <th rowspan="2" class="px-2 py-2 text-center w-20" title="Kỳ học theo tiến độ thực tế">Kỳ (Tiến độ)</th>
                  <th rowspan="2" class="px-3 py-2 w-24">Mã MH, MĐ</th>
                  <th rowspan="2" class="px-3 py-2">Tên môn học, mô đun</th>
                  <th rowspan="2" class="px-3 py-2 text-center w-16">TC</th>
                  <th rowspan="2" class="px-3 py-2 text-center w-16">Giờ</th>
                  <th rowspan="2" class="px-2 py-2 text-right w-16">Sửa</th>
                </tr>
                <tr class="border-t border-slate-200">
                  <th class="px-1.5 py-1.5 text-center w-14 bg-blue-50 text-emerald-800" title="Chọn tất cả Đã học cho Ca 1">
                    <div class="text-[11px] leading-tight">Đã học</div>
                    <label class="inline-flex items-center gap-0.5 text-[10px] font-normal text-slate-600 cursor-pointer mt-0.5"><input type="checkbox" ${allStudied1 ? 'checked' : ''} onchange="setAllCurItemsStatus('${cur.id}', 'studied', this.checked, '${ca1Id}')" class="w-3.5 h-3.5 accent-emerald-600 cursor-pointer" /> Tất cả</label>
                  </th>
                  <th class="px-1.5 py-1.5 text-center w-14 bg-blue-50 text-amber-800 border-r border-slate-300" title="Chọn tất cả Chưa học cho Ca 1">
                    <div class="text-[11px] leading-tight">Chưa học</div>
                    <label class="inline-flex items-center gap-0.5 text-[10px] font-normal text-slate-600 cursor-pointer mt-0.5"><input type="checkbox" ${allNotYet1 ? 'checked' : ''} onchange="setAllCurItemsStatus('${cur.id}', 'not_yet', this.checked, '${ca1Id}')" class="w-3.5 h-3.5 accent-amber-600 cursor-pointer" /> Tất cả</label>
                  </th>
                  <th class="px-1.5 py-1.5 text-center w-14 bg-purple-50 text-emerald-800" title="Chọn tất cả Đã học cho Ca 2">
                    <div class="text-[11px] leading-tight">Đã học</div>
                    <label class="inline-flex items-center gap-0.5 text-[10px] font-normal text-slate-600 cursor-pointer mt-0.5"><input type="checkbox" ${allStudied2 ? 'checked' : ''} onchange="setAllCurItemsStatus('${cur.id}', 'studied', this.checked, '${ca2Id}')" class="w-3.5 h-3.5 accent-emerald-600 cursor-pointer" /> Tất cả</label>
                  </th>
                  <th class="px-1.5 py-1.5 text-center w-14 bg-purple-50 text-amber-800 border-r border-slate-300" title="Chọn tất cả Chưa học cho Ca 2">
                    <div class="text-[11px] leading-tight">Chưa học</div>
                    <label class="inline-flex items-center gap-0.5 text-[10px] font-normal text-slate-600 cursor-pointer mt-0.5"><input type="checkbox" ${allNotYet2 ? 'checked' : ''} onchange="setAllCurItemsStatus('${cur.id}', 'not_yet', this.checked, '${ca2Id}')" class="w-3.5 h-3.5 accent-amber-600 cursor-pointer" /> Tất cả</label>
                  </th>
                </tr>
                ` : `
                <tr>
                  <th class="px-2 py-2 text-center w-16 text-emerald-800" title="Tích để loại môn đã học khỏi kỳ này">
                    <div>Đã học</div>
                    <label class="inline-flex items-center gap-0.5 text-[10px] font-normal text-slate-600 cursor-pointer mt-0.5"><input type="checkbox" ${allStudied1 ? 'checked' : ''} onchange="setAllCurItemsStatus('${cur.id}', 'studied', this.checked, '${selectedCurriculumProgressClassId}')" class="w-3.5 h-3.5 accent-emerald-600 cursor-pointer" /> Tất cả</label>
                  </th>
                  <th class="px-2 py-2 text-center w-16 text-amber-800" title="Tích để loại môn chưa học (để kỳ sau) khỏi kỳ này">
                    <div>Chưa học</div>
                    <label class="inline-flex items-center gap-0.5 text-[10px] font-normal text-slate-600 cursor-pointer mt-0.5"><input type="checkbox" ${allNotYet1 ? 'checked' : ''} onchange="setAllCurItemsStatus('${cur.id}', 'not_yet', this.checked, '${selectedCurriculumProgressClassId}')" class="w-3.5 h-3.5 accent-amber-600 cursor-pointer" /> Tất cả</label>
                  </th>
                  <th class="px-2 py-2 text-center w-20" title="Kỳ học theo tiến độ thực tế">Kỳ (Tiến độ)</th>
                  <th class="px-3 py-2 w-24">Mã MH, MĐ</th>
                  <th class="px-3 py-2">Tên môn học, mô đun</th>
                  <th class="px-3 py-2 text-center w-16">TC</th>
                  <th class="px-3 py-2 text-center w-16">Giờ</th>
                  <th class="px-2 py-2 text-right w-16">Sửa</th>
                </tr>
                `}
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr class="bg-slate-200/70 font-bold text-slate-900">
                  <td colspan="${leadColSpan}"></td>
                  <td class="px-3 py-2 text-center">I</td>
                  <td class="px-3 py-2">Các môn học chung</td>
                  <td class="px-3 py-2 text-center">${sumTC(grpI)}</td>
                  <td class="px-3 py-2 text-center">${sumH(grpI)}</td>
                  <td></td>
                </tr>
                ${renderGroupRows(grpI)}
                <tr class="bg-slate-200/70 font-bold text-slate-900">
                  <td colspan="${leadColSpan}"></td>
                  <td class="px-3 py-2 text-center">II</td>
                  <td class="px-3 py-2">Các môn học, mô đun chuyên môn</td>
                  <td class="px-3 py-2 text-center">${sumTC(grpII1) + sumTC(grpII2)}</td>
                  <td class="px-3 py-2 text-center">${sumH(grpII1) + sumH(grpII2)}</td>
                  <td></td>
                </tr>
                <tr class="bg-blue-50/70 font-bold text-blue-950">
                  <td colspan="${leadColSpan}"></td>
                  <td class="px-3 py-1.5 text-center">II.1</td>
                  <td class="px-3 py-1.5">Môn học, mô đun cơ sở</td>
                  <td class="px-3 py-1.5 text-center">${sumTC(grpII1)}</td>
                  <td class="px-3 py-1.5 text-center">${sumH(grpII1)}</td>
                  <td></td>
                </tr>
                ${renderGroupRows(grpII1)}
                <tr class="bg-blue-50/70 font-bold text-blue-950">
                  <td colspan="${leadColSpan}"></td>
                  <td class="px-3 py-1.5 text-center">II.2</td>
                  <td class="px-3 py-1.5">Môn học, mô đun chuyên môn</td>
                  <td class="px-3 py-1.5 text-center">${sumTC(grpII2)}</td>
                  <td class="px-3 py-1.5 text-center">${sumH(grpII2)}</td>
                  <td></td>
                </tr>
                ${renderGroupRows(grpII2)}
                <tr class="bg-slate-900 text-white font-bold">
                  <td class="px-3 py-2.5 text-center" colspan="${totalColSpan}">TỔNG CỘNG TOÀN CHƯƠNG TRÌNH</td>
                  <td class="px-3 py-2.5 text-center">${totTC}</td>
                  <td class="px-3 py-2.5 text-center">${totH}</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>`;
    }

    function toggleClassCurriculum(classId, curId, checked) {
      const cls = state.classes.find(c => c.id === classId);
      if (!cls) return;
      const sibs = getShiftSiblingClasses(classId);
      if (checked) {
        const prevCur = cls.curriculumId ? state.curriculums.find(x => x.id === cls.curriculumId) : null;
        cls.curriculumId = curId;
        if (sibs.ca1) sibs.ca1.curriculumId = curId;
        if (sibs.ca2) sibs.ca2.curriculumId = curId;
        saveState();
        renderCurriculumTab();
        if (window.lucide) lucide.createIcons();
        if (prevCur && prevCur.id !== curId) {
          showToast(`Đã chuyển lớp ${cls.code} từ "${prevCur.name}" sang CTĐT hiện tại (mỗi lớp chỉ học 1 CTĐT).`, 'info');
        } else {
          showToast(`Đã áp dụng CTĐT cho lớp ${cls.code}.`, 'success');
        }
      } else {
        if (cls.curriculumId === curId) cls.curriculumId = '';
        if (sibs.ca1 && sibs.ca1.curriculumId === curId) sibs.ca1.curriculumId = '';
        if (sibs.ca2 && sibs.ca2.curriculumId === curId) sibs.ca2.curriculumId = '';
        saveState();
        renderCurriculumTab();
        if (window.lucide) lucide.createIcons();
        showToast(`Đã gỡ CTĐT khỏi lớp ${cls.code}.`, 'info');
      }
    }

    function openCurriculumModal(id = null) {
      const cur = id ? (state.curriculums || []).find(x => x.id === id) : null;
      openModal(cur ? 'Sửa Chương trình đào tạo' : 'Tạo Chương trình đào tạo mới', `
        <form id="formCurriculum" class="space-y-3 text-xs sm:text-sm">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Tên chương trình đào tạo</label>
            <input type="text" id="curName" required value="${cur ? cur.name : ''}" placeholder="VD: CTĐT TC Điện công nghiệp 2025 (Cải cách)" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Nghề đào tạo</label>
              <select id="curMajor" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white">
                ${(state.majors || []).map(mj => `<option value="${mj.id}" ${(cur ? cur.majorId : 'DCN') === mj.id ? 'selected' : ''}>${mj.name}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Hệ đào tạo</label>
              <select id="curLevel" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white">
                <option value="TC" ${!cur || cur.level === 'TC' ? 'selected' : ''}>Trung cấp (TC)</option>
                <option value="CD" ${cur && cur.level === 'CD' ? 'selected' : ''}>Cao đẳng (CĐ)</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Năm / Phiên bản</label>
              <input type="text" id="curVersion" value="${cur ? (cur.version || '') : '2025'}" placeholder="VD: 2025" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
          </div>
          <label class="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" id="curReformed" class="accent-amber-600" ${cur && cur.isReformed ? 'checked' : ''} />
            <span class="text-xs font-medium text-slate-700">Đánh dấu là chương trình cải cách</span>
          </label>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
            <input type="text" id="curNote" value="${cur ? (cur.note || '') : ''}" placeholder="Mô tả khóa áp dụng hoặc điểm cải cách..." class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
          <div class="pt-3 border-t flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-1.5 rounded-lg border border-slate-300">Hủy</button>
            <button type="submit" class="px-5 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Lưu chương trình</button>
          </div>
        </form>`);

      document.getElementById('formCurriculum').addEventListener('submit', e => {
        e.preventDefault();
        const obj = {
          id: cur ? cur.id : 'cur_' + Date.now(),
          name: document.getElementById('curName').value.trim(),
          majorId: document.getElementById('curMajor').value,
          level: document.getElementById('curLevel').value,
          version: document.getElementById('curVersion').value.trim(),
          isReformed: document.getElementById('curReformed').checked,
          note: document.getElementById('curNote').value.trim(),
          items: cur ? cur.items : []
        };
        if (cur) {
          // If major or level changed, unbind classes that no longer match
          state.classes.forEach(c => {
            if (c.curriculumId === cur.id && ((c.majorId || detectMajorFromCode(c.code)) !== obj.majorId || c.level !== obj.level)) {
              c.curriculumId = '';
            }
          });
          Object.assign(cur, obj);
        } else {
          state.curriculums.push(obj);
          selectedCurriculumId = obj.id;
        }
        saveState();
        closeModal();
        renderAll();
        showToast('Đã lưu chương trình đào tạo!', 'success');
      });
    }

    function cloneCurriculum(id) {
      const src = (state.curriculums || []).find(x => x.id === id);
      if (!src) return;
      const copy = JSON.parse(JSON.stringify(src));
      copy.id = 'cur_' + Date.now();
      copy.name = src.name + ' (Cải cách)';
      copy.isReformed = true;
      copy.items = (copy.items || []).map((it, idx) => ({ ...it, id: 'ci_' + Date.now() + '_' + idx }));
      state.curriculums.push(copy);
      selectedCurriculumId = copy.id;
      saveState();
      renderAll();
      showToast(`Đã nhân bản "${src.name}" thành phiên bản cải cách!`, 'success');
    }

    function deleteCurriculum(id) {
      state.curriculums = (state.curriculums || []).filter(x => x.id !== id);
      state.classes.forEach(c => { if (c.curriculumId === id) c.curriculumId = ''; });
      if (selectedCurriculumId === id) selectedCurriculumId = state.curriculums[0]?.id || '';
      saveState();
      renderAll();
      showToast('Đã xóa chương trình đào tạo.', 'info');
    }

    function openCurriculumItemModal(curId, itemId = null) {
      const cur = (state.curriculums || []).find(x => x.id === curId);
      if (!cur) return;
      const it = itemId ? (cur.items || []).find(x => x.id === itemId) : null;
      openModal(it ? 'Sửa môn trong Chương trình đào tạo' : 'Thêm môn vào Chương trình đào tạo', `
        <form id="formCurItem" class="space-y-3 text-xs sm:text-sm">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Nhóm kiến thức</label>
              <select id="ciGroup" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white">
                <option value="I" ${it && it.group === 'I' ? 'selected' : ''}>I. Các môn học chung</option>
                <option value="II.1" ${it && it.group === 'II.1' ? 'selected' : ''}>II.1. Môn học, mô đun cơ sở</option>
                <option value="II.2" ${!it || it.group === 'II.2' ? 'selected' : ''}>II.2. Môn học, mô đun chuyên môn</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Mã MH / MĐ</label>
              <input type="text" id="ciCode" required value="${it ? it.code : ''}" placeholder="VD: MĐ 21 hoặc MH 07" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Tên môn học / mô đun</label>
            <input type="text" id="ciName" list="allModuleNamesList" required value="${it ? it.name : ''}" placeholder="Nhập hoặc chọn từ danh mục môn..." class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            <datalist id="allModuleNamesList">${state.modules.map(m => `<option value="${m.name}"></option>`).join('')}</datalist>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Số tín chỉ</label>
              <input type="number" id="ciCredits" min="0" step="0.5" required value="${it ? it.credits : 3}" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Tổng số giờ</label>
              <input type="number" id="ciHours" min="1" required value="${it ? it.hours : 75}" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
          </div>
          <div class="pt-3 border-t flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-1.5 rounded-lg border border-slate-300">Hủy</button>
            <button type="submit" class="px-5 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Lưu môn học</button>
          </div>
        </form>`);

      document.getElementById('formCurItem').addEventListener('submit', e => {
        e.preventDefault();
        const obj = {
          id: it ? it.id : 'ci_' + Date.now(),
          group: document.getElementById('ciGroup').value,
          code: document.getElementById('ciCode').value.trim(),
          name: document.getElementById('ciName').value.trim(),
          credits: Number(document.getElementById('ciCredits').value) || 0,
          hours: Number(document.getElementById('ciHours').value) || 0
        };
        if (it) Object.assign(it, obj);
        else cur.items.push(obj);
        syncModulesFromCurriculums(state);
        saveState();
        closeModal();
        renderAll();
        showToast('Đã cập nhật môn trong CTĐT và đồng bộ Danh mục môn học!', 'success');
      });
    }

    function deleteCurriculumItem(curId, itemId) {
      const cur = (state.curriculums || []).find(x => x.id === curId);
      if (!cur) return;
      cur.items = (cur.items || []).filter(x => x.id !== itemId);
      syncModulesFromCurriculums(state);
      saveState();
      renderAll();
      showToast('Đã xóa môn khỏi CTĐT và cập nhật Danh mục môn học.', 'info');
    }

