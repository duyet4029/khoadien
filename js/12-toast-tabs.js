/* Thông báo và chuyển tab */
    /* =========================================================================
       TOAST HELPER & TAB SWITCHING
       ========================================================================= */
    function showToast(msg, type = 'info') {
      const box = document.getElementById('toastContainer');
      const colors = {
        success: 'bg-emerald-600 text-white',
        error: 'bg-red-600 text-white',
        info: 'bg-slate-800 text-white'
      };
      const el = document.createElement('div');
      el.className = `toast-anim px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-medium flex items-center gap-2 ${colors[type] || colors.info}`;
      el.textContent = msg;
      box.appendChild(el);
      setTimeout(() => el.remove(), 3500);
    }


