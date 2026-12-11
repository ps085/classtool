/**
 * 클래스보드 메인 앱 컨트롤러
 */
(() => {
  const $ = (sel) => document.querySelector(sel);

  function applyTheme() {
    const { theme } = AppStore.getState();
    const html = document.documentElement;
    if (theme === 'dark') {
      html.classList.add('dark');
      $('#icon-sun').classList.remove('hidden');
      $('#icon-moon').classList.add('hidden');
    } else {
      html.classList.remove('dark');
      $('#icon-sun').classList.add('hidden');
      $('#icon-moon').classList.remove('hidden');
    }
  }

  function applySoundUI() {
    const { soundEnabled } = AppStore.getState();
    $('#icon-sound-on').classList.toggle('hidden', !soundEnabled);
    $('#icon-sound-off').classList.toggle('hidden', soundEnabled);
  }

  function applyPresentationMode() {
    const { presentationMode } = AppStore.getState();
    document.body.classList.toggle('presentation-mode', presentationMode);
  }

  function applyBackground() {
    const { background } = AppStore.getState();
    const bgLayer = $('#bg-layer');
    const bgOverlay = $('#bg-overlay');

    if (background.imageUrl) {
      bgLayer.style.backgroundImage = `url("${background.imageUrl}")`;
    } else {
      const preset = AppStore.BG_PRESETS.find((p) => p.id === background.presetId) || AppStore.BG_PRESETS[0];
      bgLayer.style.backgroundImage = preset.style;
    }

    bgLayer.style.filter = background.blur > 0 ? `blur(${background.blur}px)` : 'none';
    bgLayer.style.transform = background.blur > 0 ? 'scale(1.03)' : 'none';
    bgOverlay.style.backgroundColor = `rgba(0, 0, 0, ${(background.dim || 0) / 100})`;
  }

  function renderPresetSelect() {
    const { presets, activePresetId } = AppStore.getState();
    const select = $('#preset-select');
    select.innerHTML = presets
      .map((p) => `<option value="${p.id}" ${p.id === activePresetId ? 'selected' : ''}>${p.name}</option>`)
      .join('');
  }

  function updateRosterBadge() {
    $('#roster-count-badge').textContent = AppStore.getState().roster.length;
  }

  function openModal(id) {
    document.getElementById(id).classList.remove('hidden');
  }

  function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
  }

  function parseRosterText(raw) {
    return raw
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function renderBackgroundPresetsGrid() {
    const grid = $('#bg-presets-grid');
    const { background } = AppStore.getState();
    grid.innerHTML = AppStore.BG_PRESETS.map((p) => {
      const active = !background.imageUrl && background.presetId === p.id;
      return `
        <button data-bg-preset="${p.id}" class="group rounded-xl overflow-hidden border-2 transition ${active ? 'border-indigo-500 ring-2 ring-indigo-500/40' : 'border-transparent hover:border-current/30'}">
          <div class="h-14 w-full" style="background: ${p.style};"></div>
          <div class="text-[11px] font-bold py-1 text-center truncate px-1">${p.name}</div>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('[data-bg-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const presetId = btn.dataset.bgPreset;
        const preset = AppStore.BG_PRESETS.find((p) => p.id === presetId);
        AppStore.updateBackground({ presetId, imageUrl: '' });
        if (preset) {
          AppStore.setTheme(preset.darkRecommended ? 'dark' : 'light');
          applyTheme();
        }
        applyBackground();
        renderBackgroundPresetsGrid();
      });
    });
  }

  function renderPresetListModal() {
    const { presets, activePresetId } = AppStore.getState();
    const listEl = $('#preset-list');
    listEl.innerHTML = presets.map((p) => `
      <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl border ${p.id === activePresetId ? 'border-indigo-500 bg-indigo-500/10' : 'border-current/15'}">
        <button data-pick-preset="${p.id}" class="flex-1 text-left font-bold text-sm truncate">
          ${p.name} <span class="text-xs opacity-60 font-normal">(${p.widgets.length}개 위젯)</span>
        </button>
        ${presets.length > 1 ? `<button data-del-preset="${p.id}" class="text-xs text-rose-500 font-bold px-2 py-1 rounded hover:bg-rose-500/10">삭제</button>` : ''}
      </div>
    `).join('');

    listEl.querySelectorAll('[data-pick-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AppStore.setActivePreset(btn.dataset.pickPreset);
        renderPresetSelect();
        WidgetEngine.renderAll();
        renderPresetListModal();
      });
    });

    listEl.querySelectorAll('[data-del-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AppStore.deletePreset(btn.dataset.delPreset);
        renderPresetSelect();
        WidgetEngine.renderAll();
        renderPresetListModal();
      });
    });
  }

  function bindEvents() {
    // Dock widget creation
    document.querySelectorAll('[data-add-widget]').forEach((btn) => {
      btn.addEventListener('click', () => {
        WidgetEngine.addAndRenderWidget(btn.dataset.addWidget);
      });
    });

    // Widget Organizer & Auto-tile
    const organizerPopover = $('#organizer-popover');
    const TYPE_ICONS = {
      timer: '⏱️',
      randomizer: '🎲',
      poll: '📊',
      schedule: '🗓️',
      calendar: '📅',
      memo: '✏️'
    };

    function renderOrganizer() {
      const widgets = AppStore.getActivePreset().widgets;
      $('#widget-count-badge').textContent = widgets.length;
      const listEl = $('#organizer-list');
      if (!widgets.length) {
        listEl.innerHTML = '<div class="text-xs opacity-60 text-center py-4">열린 위젯이 없습니다.</div>';
        return;
      }
      listEl.innerHTML = widgets.map((w) => `
        <div class="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-xl bg-current/5 hover:bg-current/10 transition">
          <button data-org-focus="${w.id}" class="flex items-center gap-1.5 min-w-0 flex-1 text-left font-bold text-xs truncate">
            <span>${TYPE_ICONS[w.type] || '🧩'}</span>
            <span class="truncate">${w.title}</span>
            ${w.collapsed ? '<span class="text-[10px] opacity-60">(접힘)</span>' : ''}
          </button>
          <button data-org-collapse="${w.id}" class="px-1.5 py-0.5 rounded hover:bg-current/15 text-xs font-bold" title="${w.collapsed ? '펼치기' : '접기'}">${w.collapsed ? '▢' : '—'}</button>
          <button data-org-del="${w.id}" class="px-1.5 py-0.5 rounded hover:bg-rose-500/20 text-rose-500 text-xs font-bold" title="닫기">✕</button>
        </div>
      `).join('');

      listEl.querySelectorAll('[data-org-focus]').forEach((btn) => {
        btn.addEventListener('click', () => {
          WidgetEngine.focusWidget(btn.dataset.orgFocus);
          organizerPopover.classList.add('hidden');
        });
      });
      listEl.querySelectorAll('[data-org-collapse]').forEach((btn) => {
        btn.addEventListener('click', () => {
          WidgetEngine.toggleCollapseById(btn.dataset.orgCollapse);
        });
      });
      listEl.querySelectorAll('[data-org-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          WidgetEngine.removeWidgetById(btn.dataset.orgDel);
        });
      });
    }

    window.addEventListener('widgets:changed', renderOrganizer);
    renderOrganizer();

    $('#btn-tile-widgets').addEventListener('click', () => {
      WidgetEngine.tileAllWidgets();
    });

    $('#btn-organizer').addEventListener('click', (e) => {
      e.stopPropagation();
      renderOrganizer();
      organizerPopover.classList.toggle('hidden');
    });

    document.addEventListener('click', (e) => {
      if (!organizerPopover.classList.contains('hidden') && !e.target.closest('#organizer-popover') && !e.target.closest('#btn-organizer')) {
        organizerPopover.classList.add('hidden');
      }
    });

    $('#btn-org-tile').addEventListener('click', () => {
      WidgetEngine.tileAllWidgets();
      organizerPopover.classList.add('hidden');
    });
    $('#btn-org-collapse').addEventListener('click', () => {
      WidgetEngine.collapseAll(true);
    });
    $('#btn-org-expand').addEventListener('click', () => {
      WidgetEngine.collapseAll(false);
    });
    $('#btn-org-clear').addEventListener('click', () => {
      if (AppStore.getActivePreset().widgets.length && confirm('현재 화면의 모든 위젯을 닫을까요?')) {
        WidgetEngine.clearAllWidgets();
        organizerPopover.classList.add('hidden');
      }
    });

    // Preset select
    $('#preset-select').addEventListener('change', (e) => {
      AppStore.setActivePreset(e.target.value);
      WidgetEngine.renderAll();
    });

    // Theme toggle
    $('#btn-theme-toggle').addEventListener('click', () => {
      const next = AppStore.getState().theme === 'dark' ? 'light' : 'dark';
      AppStore.setTheme(next);
      applyTheme();
    });

    // Sound toggle
    $('#btn-sound-toggle').addEventListener('click', () => {
      AppStore.setSoundEnabled(!AppStore.getState().soundEnabled);
      applySoundUI();
      ClassroomAudio.click();
    });

    // Fullscreen
    $('#btn-fullscreen').addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    });

    // Presentation mode
    $('#btn-mode-toggle').addEventListener('click', () => {
      AppStore.setPresentationMode(true);
      applyPresentationMode();
    });
    $('#btn-exit-presentation').addEventListener('click', () => {
      AppStore.setPresentationMode(false);
      applyPresentationMode();
    });

    // Modal close buttons & backdrop click
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) bd.classList.add('hidden');
      });
    });

    // Roster Modal
    const rosterTa = $('#roster-textarea');
    const syncRosterPreview = () => {
      $('#roster-preview-count').textContent = `총 ${parseRosterText(rosterTa.value).length}명`;
    };
    $('#btn-roster').addEventListener('click', () => {
      rosterTa.value = AppStore.getState().roster.join('\n');
      syncRosterPreview();
      openModal('modal-roster');
    });
    rosterTa.addEventListener('input', syncRosterPreview);
    $('#btn-roster-sample').addEventListener('click', () => {
      rosterTa.value = AppStore.DEFAULT_ROSTER.join('\n');
      syncRosterPreview();
    });
    $('#btn-roster-save').addEventListener('click', () => {
      const list = parseRosterText(rosterTa.value);
      if (!list.length) {
        alert('최소 1명 이상의 이름을 입력해 주세요.');
        return;
      }
      AppStore.setRoster(list);
      updateRosterBadge();
      WidgetEngine.renderAll();
      closeModal('modal-roster');
    });

    // Background Modal
    const dimRange = $('#bg-dim-range');
    const blurRange = $('#bg-blur-range');
    $('#btn-background').addEventListener('click', () => {
      const { background } = AppStore.getState();
      $('#bg-url-input').value = background.imageUrl && !background.imageUrl.startsWith('data:') ? background.imageUrl : '';
      dimRange.value = background.dim || 0;
      $('#bg-dim-val').textContent = `${dimRange.value}%`;
      blurRange.value = background.blur || 0;
      $('#bg-blur-val').textContent = `${blurRange.value}px`;
      renderBackgroundPresetsGrid();
      openModal('modal-background');
    });
    $('#btn-bg-url-apply').addEventListener('click', () => {
      const url = $('#bg-url-input').value.trim();
      if (!url) return;
      AppStore.updateBackground({ imageUrl: url });
      applyBackground();
      renderBackgroundPresetsGrid();
    });
    $('#bg-file-input').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        AppStore.updateBackground({ imageUrl: reader.result });
        applyBackground();
        renderBackgroundPresetsGrid();
      };
      reader.readAsDataURL(file);
    });
    $('#btn-bg-clear').addEventListener('click', () => {
      AppStore.updateBackground({ imageUrl: '' });
      $('#bg-url-input').value = '';
      applyBackground();
      renderBackgroundPresetsGrid();
    });
    dimRange.addEventListener('input', () => {
      $('#bg-dim-val').textContent = `${dimRange.value}%`;
      AppStore.updateBackground({ dim: Number(dimRange.value) });
      applyBackground();
    });
    blurRange.addEventListener('input', () => {
      $('#bg-blur-val').textContent = `${blurRange.value}px`;
      AppStore.updateBackground({ blur: Number(blurRange.value) });
      applyBackground();
    });

    // Preset Manager Modal
    $('#btn-preset-manage').addEventListener('click', () => {
      renderPresetListModal();
      openModal('modal-presets');
    });
    $('#btn-preset-create').addEventListener('click', () => {
      const inp = $('#new-preset-name');
      AppStore.createPreset(inp.value);
      inp.value = '';
      renderPresetSelect();
      WidgetEngine.renderAll();
      renderPresetListModal();
    });
    $('#btn-reset-default').addEventListener('click', () => {
      if (confirm('현재 화면의 위젯 배치를 기본값으로 초기화할까요?')) {
        AppStore.resetActivePresetToDefault();
        WidgetEngine.renderAll();
        closeModal('modal-presets');
      }
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape') document.activeElement.blur();
        return;
      }
      if (e.key === 'p' || e.key === 'P') {
        AppStore.setPresentationMode(!AppStore.getState().presentationMode);
        applyPresentationMode();
      } else if (e.key === 'Escape') {
        organizerPopover.classList.add('hidden');
        document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
        if (AppStore.getState().presentationMode) {
          AppStore.setPresentationMode(false);
          applyPresentationMode();
        }
      }
    });
  }

  function init() {
    applyTheme();
    applySoundUI();
    applyPresentationMode();
    applyBackground();
    renderPresetSelect();
    updateRosterBadge();
    WidgetEngine.renderAll();
    bindEvents();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
