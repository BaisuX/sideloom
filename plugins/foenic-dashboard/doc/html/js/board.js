/**
 * Task Board — selection, edit, TSV clipboard (MVP prototype)
 */
(function () {
  const STATUS_ORDER = ['', '执行中', '已暂停', '已完成', 'Fork', '废弃'];
  const STATUS_CLASS = {
    '': 'status-empty',
    '执行中': 'status-active',
    '已暂停': 'status-paused',
    '已完成': 'status-done',
    'Fork': 'status-fork',
    '废弃': 'status-discard',
  };

  let selection = null;
  let anchor = null;
  let isDragging = false;
  let editingCell = null;
  let saveTimer = null;
  const menu = document.getElementById('status-menu');
  let menuTarget = null;

  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function allCells() {
    return Array.from(document.querySelectorAll('.board-table .cell[data-row][data-col]'));
  }

  function cellAt(table, row, col) {
    const t = table || selection?.table || 'next';
    return document.querySelector(
      `.cell[data-table="${t}"][data-row="${row}"][data-col="${col}"]`
    );
  }

  function maxColFor(table) {
    return table === 'next' ? 2 : 1;
  }

  function parseCoord(el) {
    return { row: +el.dataset.row, col: +el.dataset.col, table: el.dataset.table };
  }

  function clearSelection() {
    document.querySelectorAll('.cell.selected').forEach((c) => c.classList.remove('selected'));
    selection = null;
  }

  function normalizeRange(a, b) {
    const tables = [a.table, b.table].sort();
    const sameTable = a.table === b.table;
    if (!sameTable) {
      return { table: a.table, r0: a.row, r1: a.row, c0: a.col, c1: a.col };
    }
    return {
      table: a.table,
      r0: Math.min(a.row, b.row),
      r1: Math.max(a.row, b.row),
      c0: Math.min(a.col, b.col),
      c1: Math.max(a.col, b.col),
    };
  }

  function applySelection(range) {
    clearSelection();
    selection = range;
    for (let r = range.r0; r <= range.r1; r++) {
      for (let c = range.c0; c <= range.c1; c++) {
        const cell = cellAt(range.table, r, c);
        if (cell) cell.classList.add('selected');
      }
    }
  }

  function getCellValue(cell) {
    if (cell.classList.contains('status-cell')) {
      return cell.dataset.status || '';
    }
    const t = cell.querySelector('.item-text') || cell;
    return (t.textContent || '').trim();
  }

  function setCellValue(cell, value, opts = {}) {
    if (cell.classList.contains('status-cell')) {
      const v = STATUS_ORDER.includes(value) ? value : '';
      if (value && !v && opts.fromPaste) {
        toast('无效状态已忽略：' + value);
        return false;
      }
      cell.dataset.status = v;
      cell.className = 'cell status-cell selected ' + (STATUS_CLASS[v] || 'status-empty');
      const pill = cell.querySelector('.status-pill');
      if (pill) pill.textContent = v || '空';
      return true;
    }
    const t = cell.querySelector('.item-text') || cell;
    t.textContent = value;
    if (cell.classList.contains('status-discard') || cell.closest('tr')?.querySelector('.status-discard')) {
      /* noop */
    }
    return true;
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const hint = document.getElementById('save-hint');
      if (hint) {
        hint.textContent = '已保存 · ' + new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
      }
    }, 300);
  }

  function startEdit(cell) {
    if (cell.classList.contains('status-cell')) return;
    endEdit();
    editingCell = cell;
    cell.classList.add('editing');
    cell.focus();
    if (window.getSelection) {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(cell.querySelector('.item-text') || cell);
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }

  function endEdit(revert) {
    if (!editingCell) return;
    if (revert && editingCell.dataset.prev !== undefined) {
      const t = editingCell.querySelector('.item-text') || editingCell;
      t.textContent = editingCell.dataset.prev;
    }
    editingCell.classList.remove('editing');
    editingCell.removeAttribute('data-prev');
    editingCell = null;
    scheduleSave();
  }

  function openStatusMenu(cell, x, y) {
    menuTarget = cell;
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    menu.classList.add('open');
    menu.querySelectorAll('button').forEach((btn) => {
      btn.onclick = () => {
        setCellValue(cell, btn.dataset.v || '', {});
        menu.classList.remove('open');
        scheduleSave();
      };
    });
  }

  document.addEventListener('mousedown', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell || !cell.dataset.row) return;
    if (e.button !== 0) return;
    if (menu && !e.target.closest('#status-menu')) menu.classList.remove('open');

    const coord = parseCoord(cell);
    if (e.shiftKey && selection) {
      applySelection(normalizeRange(anchor || coord, coord));
      return;
    }
    anchor = coord;
    isDragging = true;
    applySelection({ table: coord.table, r0: coord.row, r1: coord.row, c0: coord.col, c1: coord.col });
  });

  document.addEventListener('mouseover', (e) => {
    if (!isDragging) return;
    const cell = e.target.closest('.cell');
    if (!cell || !cell.dataset.row) return;
    applySelection(normalizeRange(anchor, parseCoord(cell)));
  });

  document.addEventListener('mouseup', () => {
    isDragging = false;
  });

  document.addEventListener('click', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell || !cell.dataset.row) return;
    if (cell.classList.contains('status-cell')) {
      const rect = cell.getBoundingClientRect();
      openStatusMenu(cell, rect.left, rect.bottom + 4);
    }
  });

  document.addEventListener('dblclick', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell || !cell.dataset.row || cell.classList.contains('status-cell')) return;
    if (!cell.classList.contains('editing')) {
      cell.dataset.prev = getCellValue(cell);
      startEdit(cell);
    }
  });

  document.addEventListener('keydown', (e) => {
    const cell =
      document.activeElement?.closest?.('.cell') ||
      (selection ? cellAt(selection.table, selection.r0, selection.c0) : null);

    if (e.key === 'Escape') {
      if (editingCell) {
        endEdit(true);
        e.preventDefault();
        return;
      }
      clearSelection();
      menu?.classList.remove('open');
      return;
    }

    if ((e.metaKey || e.ctrlKey) && e.key === 'c' && selection) {
      e.preventDefault();
      const rows = [];
      for (let r = selection.r0; r <= selection.r1; r++) {
        const cols = [];
        for (let c = selection.c0; c <= selection.c1; c++) {
          const cl = cellAt(selection.table, r, c);
          cols.push(cl ? getCellValue(cl) : '');
        }
        rows.push(cols.join('\t'));
      }
      const tsv = rows.join('\n');
      navigator.clipboard?.writeText(tsv).then(() => toast('已复制 TSV（' + rows.length + '×' + (selection.c1 - selection.c0 + 1) + '）'));
      return;
    }

    if ((e.metaKey || e.ctrlKey) && e.key === 'v' && selection) {
      e.preventDefault();
      navigator.clipboard?.readText().then((text) => pasteTsv(text, selection.r0, selection.c0));
      return;
    }

    if (editingCell) {
      const isNote = editingCell.dataset.col === '1';
      if (e.key === 'Enter' && !isNote && !e.shiftKey) {
        e.preventDefault();
        endEdit(false);
        return;
      }
      if (e.key === 'Enter' && isNote && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        endEdit(false);
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        endEdit(false);
        moveFocus(e.shiftKey ? -1 : 1, 0);
        return;
      }
    }

    if (!editingCell && selection && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      const dRow = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      const dCol = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (e.shiftKey && anchor) {
        const next = {
          table: selection.table,
          row: selection.r1 + dRow,
          col: selection.c1 + dCol,
        };
        const target = cellAt(selection.table, next.row, next.col);
        if (target) applySelection(normalizeRange(anchor, parseCoord(target)));
      } else {
        moveFocus(dCol, dRow);
      }
    }

    if (!editingCell && e.key === 'Tab' && cell) {
      e.preventDefault();
      moveFocus(e.shiftKey ? -1 : 1, 0);
    }
  });

  function moveFocus(dCol, dRow) {
    if (!selection) return;
    let { row, col } = { row: selection.r0, col: selection.c0 };
    row += dRow;
    col += dCol;
    const maxCol = maxColFor(selection.table);
    const table = document.querySelector(`[data-table-id="${selection.table}"]`);
    const maxRow = table ? table.querySelectorAll('tbody tr').length - 1 : 0;
    if (col < 0) { col = maxCol; row--; }
    if (col > maxCol) { col = 0; row++; }
    if (row < 0) row = 0;
    if (row > maxRow) row = maxRow;
    const target = cellAt(selection.table, row, col);
    if (!target) return;
    const coord = parseCoord(target);
    anchor = coord;
    applySelection({ table: coord.table, r0: row, r1: row, c0: col, c1: col });
    const wrap = target.closest('.board-table-wrap');
    if (wrap) {
      const tr = target.closest('tr');
      if (tr) {
        const top = tr.offsetTop - wrap.clientHeight / 2;
        wrap.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
      }
    }
  }

  function pasteTsv(text, startRow, startCol) {
    const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const table = selection?.table || 'next';
    const maxCol = maxColFor(table);
    let expanded = 0;
    lines.forEach((line, ri) => {
      const parts = line.split('\t');
      parts.forEach((val, ci) => {
        const r = startRow + ri;
        const c = startCol + ci;
        if (c > maxCol) return;
        let cell = cellAt(table, r, c);
        if (!cell) {
          addRowToTable(table);
          cell = cellAt(table, r, c);
          expanded++;
        }
        if (cell) setCellValue(cell, val, { fromPaste: true });
      });
    });
    scheduleSave();
    if (expanded) toast('粘贴时已自动扩行');
  }

  function addRowToTable(tableId) {
    const wrap = document.querySelector(`[data-table-id="${tableId}"] tbody`);
    if (!wrap) return;
    const idx = wrap.querySelectorAll('tr').length;
    const hasStatus = tableId === 'next';
    const tr = document.createElement('tr');
    tr.innerHTML = hasStatus
      ? `<td><div class="cell" data-table="${tableId}" data-row="${idx}" data-col="0" tabindex="-1"><span class="item-text"></span></div></td>
         <td><div class="cell" data-table="${tableId}" data-row="${idx}" data-col="1" tabindex="-1"><span class="item-text"></span></div></td>
         <td><div class="cell status-cell status-empty" data-table="${tableId}" data-row="${idx}" data-col="2" data-status="" tabindex="-1"><span class="status-pill">空</span></div></td>`
      : `<td><div class="cell" data-table="${tableId}" data-row="${idx}" data-col="0" tabindex="-1"><span class="item-text"></span></div></td>
         <td><div class="cell" data-table="${tableId}" data-row="${idx}" data-col="1" tabindex="-1"><span class="item-text"></span></div></td>`;
    wrap.appendChild(tr);
  }

  document.querySelectorAll('[data-add-row]').forEach((btn) => {
    btn.addEventListener('click', () => {
      addRowToTable(btn.dataset.addRow);
      scheduleSave();
    });
  });

  document.getElementById('btn-archive')?.addEventListener('click', () => {
    toast('已归档至 archives/2026-05-23.json（原型演示）');
    scheduleSave();
  });

  document.addEventListener('click', (e) => {
    if (menu && !e.target.closest('#status-menu') && !e.target.closest('.status-cell')) {
      menu.classList.remove('open');
    }
  });

  document.querySelectorAll('.theme-switch button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const theme = btn.dataset.theme;
      document.documentElement.dataset.theme = theme;
      document.querySelectorAll('.theme-switch button').forEach((b) => b.classList.toggle('active', b === btn));
      try { localStorage.setItem('task-board-theme', theme); } catch (_) {}
    });
  });

  const boardDateEl = document.getElementById('board-date');
  if (boardDateEl) {
    const today = new Date();
    const iso = today.toISOString().slice(0, 10);
    boardDateEl.textContent = iso;
    boardDateEl.setAttribute('datetime', iso);
  }

  const savedTheme = localStorage.getItem('task-board-theme') || localStorage.getItem('glad-board-theme');
  if (savedTheme) {
    document.documentElement.dataset.theme = savedTheme;
    document.querySelector(`.theme-switch button[data-theme="${savedTheme}"]`)?.classList.add('active');
  } else {
    document.querySelector('.theme-switch button[data-theme="light"]')?.classList.add('active');
  }
})();
