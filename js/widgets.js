/**
 * 교실 위젯 렌더링, 드래그·크기조절 엔진 및 6종 모듈 구현
 */
const WidgetEngine = (() => {
  const MIN_W = 260;
  const MIN_H = 220;
  const activeTimers = new Map(); // widgetId -> intervalId

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatMMSS(totalSec) {
    const sec = Math.max(0, Math.floor(totalSec));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function clearAllTimers() {
    for (const id of activeTimers.values()) {
      clearInterval(id);
    }
    activeTimers.clear();
  }

  function createWidgetDefaults(type) {
    const count = AppStore.getActivePreset().widgets.length;
    const offset = (count % 6) * 28;
    const base = {
      id: 'w_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      type,
      x: 80 + offset,
      y: 90 + offset,
      z: AppStore.getMaxZ() + 1,
      locked: false
    };

    switch (type) {
      case 'timer':
        return {
          ...base,
          title: '수업 타이머',
          w: 350,
          h: 340,
          data: {
            mode: 'countdown',
            durationSec: 300,
            remainingSec: 300,
            elapsedSec: 0,
            loopWorkSec: 300,
            loopBreakSec: 60,
            loopPhase: 'work',
            loopCount: 0
          }
        };
      case 'randomizer':
        return {
          ...base,
          title: '뽑기 · 모둠 · 자리',
          w: 460,
          h: 450,
          data: {
            tab: 'picker',
            excludePicked: true,
            pickedList: [],
            lastWinner: '',
            groupCount: 6,
            groups: [],
            rows: 4,
            cols: 6,
            aisleEvery: 2,
            disabledSeats: [],
            seatAssignments: []
          }
        };
      case 'poll':
        return {
          ...base,
          title: '객관식 투표',
          w: 370,
          h: 360,
          data: {
            question: '오늘 가장 기대되는 활동은?',
            blind: false,
            options: [
              { label: '선택지 1', votes: 0 },
              { label: '선택지 2', votes: 0 },
              { label: '선택지 3', votes: 0 }
            ]
          }
        };
      case 'schedule':
        return {
          ...base,
          title: '시간표 · 일정',
          w: 420,
          h: 430,
          data: {
            tab: 'timetable',
            rows: [
              { period: '1교시', time: '09:00~09:40', subject: '국어', note: '' },
              { period: '2교시', time: '09:50~10:30', subject: '수학', note: '' },
              { period: '3교시', time: '10:40~11:20', subject: '사회', note: '' },
              { period: '4교시', time: '11:30~12:10', subject: '과학', note: '' }
            ],
            todos: [
              { text: '오늘의 학습 목표 확인하기', done: false },
              { text: '준비물 책상 위에 꺼내기', done: false }
            ]
          }
        };
      case 'calendar': {
        const now = new Date();
        return {
          ...base,
          title: '학급 캘린더',
          w: 370,
          h: 400,
          data: {
            year: now.getFullYear(),
            month: now.getMonth(),
            selectedDate: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
            events: {}
          }
        };
      }
      case 'memo':
      default:
        return {
          ...base,
          title: '메모 · 드로잉',
          w: 380,
          h: 380,
          data: {
            mode: 'text',
            text: '여기에 칠판 안내 문구를 입력하세요.',
            fontSize: 24,
            noteColor: 'default',
            drawingDataUrl: ''
          }
        };
    }
  }

  function bringToFront(card, widget) {
    const nextZ = AppStore.getMaxZ() + 1;
    widget.z = nextZ;
    card.style.zIndex = nextZ;
    AppStore.save();
  }

  function attachDragAndResize(card, widget) {
    const header = card.querySelector('.widget-header');
    const handle = card.querySelector('.resize-handle');

    header.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, input, select')) return;
      bringToFront(card, widget);
      if (widget.locked) return;

      e.preventDefault();
      card.classList.add('is-dragging');
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = widget.x;
      const origY = widget.y;

      function onMove(ev) {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        const maxX = Math.max(0, window.innerWidth - 120);
        const maxY = Math.max(0, window.innerHeight - 80);
        widget.x = Math.max(-widget.w + 120, Math.min(maxX, origX + dx));
        widget.y = Math.max(0, Math.min(maxY, origY + dy));
        card.style.left = widget.x + 'px';
        card.style.top = widget.y + 'px';
      }

      function onUp() {
        card.classList.remove('is-dragging');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        AppStore.save();
      }

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      bringToFront(card, widget);
      if (widget.locked) return;

      const startX = e.clientX;
      const startY = e.clientY;
      const origW = widget.w;
      const origH = widget.h;

      function onMove(ev) {
        widget.w = Math.max(MIN_W, origW + (ev.clientX - startX));
        widget.h = Math.max(MIN_H, origH + (ev.clientY - startY));
        card.style.width = widget.w + 'px';
        card.style.height = widget.h + 'px';
      }

      function onUp() {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        AppStore.save();
        if (widget.type === 'memo' && widget.data.mode === 'draw') {
          renderWidgetBody(card, widget);
        }
      }

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    card.addEventListener('pointerdown', () => {
      bringToFront(card, widget);
    });
  }

  function notifyChange() {
    window.dispatchEvent(new CustomEvent('widgets:changed'));
  }

  function renderAll() {
    clearAllTimers();
    const canvas = document.getElementById('canvas');
    canvas.innerHTML = '';
    const preset = AppStore.getActivePreset();
    preset.widgets.forEach((widget) => {
      const el = createWidgetElement(widget);
      canvas.appendChild(el);
    });
    notifyChange();
  }

  function addAndRenderWidget(type) {
    const widget = createWidgetDefaults(type);
    AppStore.addWidget(widget);
    const el = createWidgetElement(widget);
    document.getElementById('canvas').appendChild(el);
    ClassroomAudio.click();
    notifyChange();
  }

  function createWidgetElement(widget) {
    const card = document.createElement('section');
    card.className = 'widget-card animate-pop' + (widget.collapsed ? ' is-collapsed' : '');
    card.dataset.widgetId = widget.id;
    card.style.left = widget.x + 'px';
    card.style.top = widget.y + 'px';
    card.style.width = widget.w + 'px';
    card.style.height = widget.h + 'px';
    card.style.zIndex = widget.z || 1;

    card.innerHTML = `
      <div class="widget-header">
        <div class="flex items-center gap-2 min-w-0 flex-1">
          <input type="text" class="widget-title-input font-extrabold text-sm bg-transparent border-b border-transparent focus:border-indigo-500 focus:outline-none truncate w-full max-w-[200px]" value="${escapeHtml(widget.title)}" title="제목 클릭하여 수정" />
        </div>
        <div class="widget-header-actions flex items-center gap-1 ml-2">
          <button class="btn-collapse p-1 rounded-lg hover:bg-current/10 text-xs font-bold transition" title="${widget.collapsed ? '펼치기' : '접기'}">
            ${widget.collapsed ? '▢' : '—'}
          </button>
          <button class="btn-lock p-1 rounded-lg hover:bg-current/10 text-xs transition" title="${widget.locked ? '위치 고정 해제' : '위치 고정'}">
            ${widget.locked ? '🔒' : '🔓'}
          </button>
          <button class="btn-remove p-1 rounded-lg hover:bg-rose-500/20 hover:text-rose-500 text-xs font-bold transition" title="위젯 닫기">✕</button>
        </div>
      </div>
      <div class="widget-body"></div>
      <div class="resize-handle" title="드래그하여 크기 조절">
        <svg class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="currentColor"><path d="M14 14H10V12H12V10H14V14ZM14 7H12V5H14V7ZM7 14H5V12H7V14Z"/></svg>
      </div>
    `;

    const titleInput = card.querySelector('.widget-title-input');
    titleInput.addEventListener('change', () => {
      widget.title = titleInput.value.trim() || widget.title;
      AppStore.save();
      notifyChange();
    });

    card.querySelector('.btn-collapse').addEventListener('click', () => {
      toggleCollapseById(widget.id);
    });

    card.querySelector('.btn-lock').addEventListener('click', () => {
      widget.locked = !widget.locked;
      card.querySelector('.btn-lock').textContent = widget.locked ? '🔒' : '🔓';
      card.querySelector('.btn-lock').title = widget.locked ? '위치 고정 해제' : '위치 고정';
      AppStore.save();
    });

    card.querySelector('.btn-remove').addEventListener('click', () => {
      removeWidgetById(widget.id);
    });

    attachDragAndResize(card, widget);
    renderWidgetBody(card, widget);
    return card;
  }

  function renderWidgetBody(card, widget) {
    const body = card.querySelector('.widget-body');
    switch (widget.type) {
      case 'timer':
        mountTimer(card, body, widget);
        break;
      case 'randomizer':
        mountRandomizer(body, widget);
        break;
      case 'poll':
        mountPoll(body, widget);
        break;
      case 'schedule':
        mountSchedule(body, widget);
        break;
      case 'calendar':
        mountCalendar(body, widget);
        break;
      case 'memo':
        mountMemo(body, widget);
        break;
    }
  }

  /* ==================== 1. 타이머 위젯 ==================== */
  function mountTimer(card, body, widget) {
    const d = widget.data;
    let running = false;

    function stopInterval() {
      if (activeTimers.has(widget.id)) {
        clearInterval(activeTimers.get(widget.id));
        activeTimers.delete(widget.id);
      }
      running = false;
    }

    function draw() {
      const displaySec = d.mode === 'countup' ? (d.elapsedSec || 0) : (d.remainingSec ?? d.durationSec);
      const totalForPct = d.mode === 'loop'
        ? (d.loopPhase === 'work' ? d.loopWorkSec : d.loopBreakSec)
        : d.durationSec;
      const pct = d.mode === 'countup'
        ? 100
        : totalForPct > 0 ? Math.max(0, Math.min(100, (displaySec / totalForPct) * 100)) : 0;

      body.innerHTML = `
        <div class="flex flex-col h-full justify-between gap-3">
          <div class="flex items-center justify-center gap-1 bg-current/5 p-1 rounded-xl text-xs font-bold">
            <button data-tmode="countdown" class="flex-1 py-1.5 rounded-lg transition ${d.mode === 'countdown' ? 'bg-indigo-600 text-white shadow' : 'opacity-70 hover:opacity-100'}">카운트다운</button>
            <button data-tmode="countup" class="flex-1 py-1.5 rounded-lg transition ${d.mode === 'countup' ? 'bg-indigo-600 text-white shadow' : 'opacity-70 hover:opacity-100'}">카운트업</button>
            <button data-tmode="loop" class="flex-1 py-1.5 rounded-lg transition ${d.mode === 'loop' ? 'bg-indigo-600 text-white shadow' : 'opacity-70 hover:opacity-100'}">루프</button>
          </div>

          ${d.mode === 'loop' ? `
            <div class="text-center text-xs font-bold px-2 py-1 rounded-lg ${d.loopPhase === 'work' ? 'bg-amber-500/15 text-amber-500' : 'bg-emerald-500/15 text-emerald-500'}">
              ${d.loopPhase === 'work' ? '🔥 집중 시간' : '☕ 휴식 시간'} · ${d.loopCount || 0}회 완료
            </div>
          ` : ''}

          <div class="flex-1 flex flex-col items-center justify-center">
            <div class="timer-display font-mono font-extrabold text-5xl sm:text-6xl tracking-tight tabular-nums leading-none">
              ${formatMMSS(displaySec)}
            </div>
            <div class="w-full h-2.5 bg-current/10 rounded-full overflow-hidden mt-4">
              <div class="h-full rounded-full transition-all duration-300 ${d.mode === 'loop' && d.loopPhase === 'break' ? 'bg-emerald-500' : 'bg-indigo-500'}" style="width: ${pct}%"></div>
            </div>
          </div>

          ${d.mode === 'countdown' ? `
            <div class="flex flex-wrap items-center justify-center gap-1.5">
              ${[60, 180, 300, 600].map((s) => `
                <button data-preset="${s}" class="px-2.5 py-1 rounded-lg text-xs font-bold bg-current/10 hover:bg-indigo-500 hover:text-white transition">${s / 60}분</button>
              `).join('')}
              <div class="flex items-center gap-1 ml-1">
                <input type="number" min="1" max="120" value="${Math.max(1, Math.round(d.durationSec / 60))}" class="timer-custom-min w-12 text-center text-xs font-bold py-1 rounded-lg border border-current/20 bg-transparent" />
                <button class="btn-apply-min px-2 py-1 rounded-lg text-xs font-bold bg-current/10 hover:bg-current/20">설정</button>
              </div>
            </div>
          ` : ''}

          ${d.mode === 'loop' ? `
            <div class="flex items-center justify-center gap-2 text-xs font-semibold">
              <label class="flex items-center gap-1">집중(분)
                <input type="number" min="1" max="60" value="${Math.round(d.loopWorkSec / 60)}" class="loop-work-input w-11 text-center py-0.5 rounded border border-current/20 bg-transparent" />
              </label>
              <label class="flex items-center gap-1">휴식(분)
                <input type="number" min="1" max="30" value="${Math.round(d.loopBreakSec / 60)}" class="loop-break-input w-11 text-center py-0.5 rounded border border-current/20 bg-transparent" />
              </label>
              <button class="btn-apply-loop px-2 py-1 rounded-lg bg-current/10 hover:bg-current/20 font-bold">적용</button>
            </div>
          ` : ''}

          <div class="flex items-center gap-2">
            <button class="btn-timer-toggle flex-1 py-2.5 rounded-xl font-extrabold text-base text-white transition shadow ${running ? 'bg-amber-500 hover:bg-amber-600' : 'bg-indigo-600 hover:bg-indigo-700'}">
              ${running ? '일시정지' : '시작'}
            </button>
            <button class="btn-timer-reset px-4 py-2.5 rounded-xl font-bold text-sm bg-current/10 hover:bg-current/20 transition">초기화</button>
          </div>
        </div>
      `;

      body.querySelectorAll('[data-tmode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          stopInterval();
          card.classList.remove('timer-finished');
          d.mode = btn.dataset.tmode;
          if (d.mode === 'countdown') d.remainingSec = d.durationSec;
          if (d.mode === 'countup') d.elapsedSec = 0;
          if (d.mode === 'loop') {
            d.loopPhase = 'work';
            d.remainingSec = d.loopWorkSec;
          }
          AppStore.save();
          draw();
        });
      });

      body.querySelectorAll('[data-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          stopInterval();
          card.classList.remove('timer-finished');
          const sec = Number(btn.dataset.preset);
          d.durationSec = sec;
          d.remainingSec = sec;
          AppStore.save();
          draw();
        });
      });

      const applyMinBtn = body.querySelector('.btn-apply-min');
      if (applyMinBtn) {
        applyMinBtn.addEventListener('click', () => {
          const mins = Math.max(1, Math.min(180, Number(body.querySelector('.timer-custom-min').value) || 5));
          stopInterval();
          card.classList.remove('timer-finished');
          d.durationSec = mins * 60;
          d.remainingSec = mins * 60;
          AppStore.save();
          draw();
        });
      }

      const applyLoopBtn = body.querySelector('.btn-apply-loop');
      if (applyLoopBtn) {
        applyLoopBtn.addEventListener('click', () => {
          const wMin = Math.max(1, Number(body.querySelector('.loop-work-input').value) || 5);
          const bMin = Math.max(1, Number(body.querySelector('.loop-break-input').value) || 1);
          stopInterval();
          card.classList.remove('timer-finished');
          d.loopWorkSec = wMin * 60;
          d.loopBreakSec = bMin * 60;
          d.loopPhase = 'work';
          d.remainingSec = d.loopWorkSec;
          AppStore.save();
          draw();
        });
      }

      body.querySelector('.btn-timer-toggle').addEventListener('click', () => {
        card.classList.remove('timer-finished');
        if (running) {
          stopInterval();
          draw();
          return;
        }
        running = true;
        const iv = setInterval(() => {
          if (d.mode === 'countup') {
            d.elapsedSec = (d.elapsedSec || 0) + 1;
          } else {
            d.remainingSec = Math.max(0, (d.remainingSec ?? 0) - 1);
            if (d.remainingSec <= 3 && d.remainingSec > 0) {
              ClassroomAudio.tick();
            }
            if (d.remainingSec === 0) {
              if (d.mode === 'loop') {
                ClassroomAudio.loopSwitch();
                if (d.loopPhase === 'work') {
                  d.loopPhase = 'break';
                  d.remainingSec = d.loopBreakSec;
                } else {
                  d.loopPhase = 'work';
                  d.loopCount = (d.loopCount || 0) + 1;
                  d.remainingSec = d.loopWorkSec;
                }
              } else {
                stopInterval();
                card.classList.add('timer-finished');
                ClassroomAudio.timerFinish();
              }
            }
          }
          AppStore.save();
          draw();
        }, 1000);
        activeTimers.set(widget.id, iv);
        draw();
      });

      body.querySelector('.btn-timer-reset').addEventListener('click', () => {
        stopInterval();
        card.classList.remove('timer-finished');
        if (d.mode === 'countup') d.elapsedSec = 0;
        else if (d.mode === 'loop') {
          d.loopPhase = 'work';
          d.loopCount = 0;
          d.remainingSec = d.loopWorkSec;
        } else {
          d.remainingSec = d.durationSec;
        }
        AppStore.save();
        draw();
      });
    }

    draw();
  }

  /* ==================== 2. 뽑기 · 모둠 · 자리 배치 ==================== */
  function mountRandomizer(body, widget) {
    const d = widget.data;
    const GROUP_COLORS = [
      'bg-rose-500/15 border-rose-500/40',
      'bg-amber-500/15 border-amber-500/40',
      'bg-emerald-500/15 border-emerald-500/40',
      'bg-sky-500/15 border-sky-500/40',
      'bg-indigo-500/15 border-indigo-500/40',
      'bg-purple-500/15 border-purple-500/40',
      'bg-teal-500/15 border-teal-500/40',
      'bg-pink-500/15 border-pink-500/40'
    ];

    function draw() {
      const roster = AppStore.getState().roster;
      const pickedSet = new Set(d.pickedList || []);
      const remaining = d.excludePicked ? roster.filter((n) => !pickedSet.has(n)) : roster;

      body.innerHTML = `
        <div class="flex flex-col h-full gap-3">
          <div class="flex items-center gap-1 bg-current/5 p-1 rounded-xl text-xs font-bold shrink-0">
            <button data-rtab="picker" class="flex-1 py-1.5 rounded-lg transition ${d.tab === 'picker' ? 'bg-emerald-600 text-white shadow' : 'opacity-70 hover:opacity-100'}">이름 뽑기</button>
            <button data-rtab="groups" class="flex-1 py-1.5 rounded-lg transition ${d.tab === 'groups' ? 'bg-emerald-600 text-white shadow' : 'opacity-70 hover:opacity-100'}">모둠 배정</button>
            <button data-rtab="seats" class="flex-1 py-1.5 rounded-lg transition ${d.tab === 'seats' ? 'bg-emerald-600 text-white shadow' : 'opacity-70 hover:opacity-100'}">자리 배치</button>
          </div>

          ${d.tab === 'picker' ? `
            <div class="flex-1 flex flex-col justify-between gap-3">
              <div class="flex items-center justify-between text-xs font-semibold">
                <label class="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" class="chk-exclude accent-emerald-600" ${d.excludePicked ? 'checked' : ''} />
                  <span>뽑힌 학생 제외 (${remaining.length}/${roster.length}명)</span>
                </label>
                <button class="btn-reset-picked underline opacity-75 hover:opacity-100">기록 초기화</button>
              </div>

              <div class="flex-1 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-current/20 p-4 text-center">
                <div class="text-xs font-bold opacity-60 mb-1">오늘의 주인공</div>
                <div class="picker-result text-4xl sm:text-5xl font-extrabold tracking-tight text-emerald-500 min-h-[3.2rem] flex items-center justify-center">
                  ${d.lastWinner ? escapeHtml(d.lastWinner) : '두근두근!'}
                </div>
              </div>

              ${(d.pickedList && d.pickedList.length) ? `
                <div class="text-xs opacity-80 max-h-14 overflow-y-auto flex flex-wrap gap-1">
                  ${d.pickedList.map((n) => `<span class="px-2 py-0.5 rounded-full bg-current/10 font-semibold">${escapeHtml(n)}</span>`).join('')}
                </div>
              ` : ''}

              <button class="btn-pick-one w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-base shadow transition">
                🎲 한 명 뽑기
              </button>
            </div>
          ` : ''}

          ${d.tab === 'groups' ? `
            <div class="flex-1 flex flex-col gap-2.5 min-h-0">
              <div class="flex items-center justify-between gap-2 text-xs font-bold shrink-0">
                <div class="flex items-center gap-2">
                  <span>모둠 수:</span>
                  <input type="number" min="2" max="12" value="${d.groupCount || 6}" class="input-group-count w-14 text-center py-1 rounded-lg border border-current/20 bg-transparent" />
                </div>
                <button class="btn-make-groups px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow">랜덤 배정</button>
              </div>
              <div class="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2 content-start">
                ${(d.groups && d.groups.length)
                  ? d.groups.map((grp, idx) => `
                    <div class="rounded-xl border p-2.5 ${GROUP_COLORS[idx % GROUP_COLORS.length]}">
                      <div class="text-xs font-extrabold mb-1.5">${idx + 1}모둠 (${grp.length}명)</div>
                      <div class="flex flex-wrap gap-1">
                        ${grp.map((name) => `<span class="text-sm font-bold px-1.5 py-0.5 rounded bg-white/50 dark:bg-black/25">${escapeHtml(name)}</span>`).join('')}
                      </div>
                    </div>
                  `).join('')
                  : '<div class="col-span-full text-center text-sm opacity-60 py-10">상단의 [랜덤 배정] 버튼을 눌러 모둠을 나누세요.</div>'}
              </div>
            </div>
          ` : ''}

          ${d.tab === 'seats' ? `
            <div class="flex-1 flex flex-col gap-2 min-h-0">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-bold shrink-0">
                <div class="flex items-center gap-1.5">
                  <label>행 <input type="number" min="2" max="8" value="${d.rows || 4}" class="input-seat-rows w-10 text-center py-0.5 rounded border border-current/20 bg-transparent" /></label>
                  <label>열 <input type="number" min="2" max="10" value="${d.cols || 6}" class="input-seat-cols w-10 text-center py-0.5 rounded border border-current/20 bg-transparent" /></label>
                </div>
                <button class="btn-shuffle-seats px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow">자리 섞기</button>
              </div>
              <div class="text-center text-[11px] font-extrabold py-1 rounded-lg bg-current/10 tracking-widest shrink-0">🏫 교탁 (앞) — 클릭 시 빈자리 전환</div>
              <div class="flex-1 overflow-auto grid gap-1.5 content-start" style="grid-template-columns: repeat(${d.cols || 6}, minmax(0, 1fr));">
                ${Array.from({ length: (d.rows || 4) * (d.cols || 6) }).map((_, idx) => {
                  const disabled = (d.disabledSeats || []).includes(idx);
                  const student = !disabled && d.seatAssignments ? d.seatAssignments[idx] : '';
                  return `
                    <button data-seat-idx="${idx}" class="seat-cell rounded-lg border p-1.5 text-center transition min-h-[2.6rem] flex items-center justify-center ${
                      disabled
                        ? 'border-dashed border-current/20 opacity-35 text-[10px]'
                        : 'border-current/20 bg-current/5 hover:border-emerald-500 font-bold text-xs sm:text-sm'
                    }">
                      ${disabled ? '빈자리' : (student ? escapeHtml(student) : `${idx + 1}`)}
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;

      body.querySelectorAll('[data-rtab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          d.tab = btn.dataset.rtab;
          AppStore.save();
          draw();
        });
      });

      if (d.tab === 'picker') {
        body.querySelector('.chk-exclude').addEventListener('change', (e) => {
          d.excludePicked = e.target.checked;
          AppStore.save();
          draw();
        });
        body.querySelector('.btn-reset-picked').addEventListener('click', () => {
          d.pickedList = [];
          d.lastWinner = '';
          AppStore.save();
          draw();
        });
        body.querySelector('.btn-pick-one').addEventListener('click', () => {
          const pool = d.excludePicked
            ? roster.filter((n) => !(d.pickedList || []).includes(n))
            : roster;
          if (!pool.length) {
            alert('뽑을 학생이 남아있지 않습니다. [기록 초기화]를 눌러주세요.');
            return;
          }
          const resultEl = body.querySelector('.picker-result');
          let ticks = 0;
          const spin = setInterval(() => {
            const temp = pool[Math.floor(Math.random() * pool.length)];
            resultEl.textContent = temp;
            ClassroomAudio.tick();
            ticks++;
            if (ticks >= 10) {
              clearInterval(spin);
              const winner = pool[Math.floor(Math.random() * pool.length)];
              d.lastWinner = winner;
              if (!d.pickedList) d.pickedList = [];
              d.pickedList.push(winner);
              AppStore.save();
              ClassroomAudio.winner();
              draw();
            }
          }, 70);
        });
      }

      if (d.tab === 'groups') {
        const countInput = body.querySelector('.input-group-count');
        body.querySelector('.btn-make-groups').addEventListener('click', () => {
          const gCount = Math.max(2, Math.min(12, Number(countInput.value) || 6));
          d.groupCount = gCount;
          const shuffled = shuffleArray(roster);
          const groups = Array.from({ length: gCount }, () => []);
          shuffled.forEach((name, idx) => {
            groups[idx % gCount].push(name);
          });
          d.groups = groups;
          AppStore.save();
          ClassroomAudio.winner();
          draw();
        });
      }

      if (d.tab === 'seats') {
        const rowInput = body.querySelector('.input-seat-rows');
        const colInput = body.querySelector('.input-seat-cols');
        const syncDims = () => {
          d.rows = Math.max(2, Math.min(8, Number(rowInput.value) || 4));
          d.cols = Math.max(2, Math.min(10, Number(colInput.value) || 6));
          AppStore.save();
        };
        rowInput.addEventListener('change', () => { syncDims(); draw(); });
        colInput.addEventListener('change', () => { syncDims(); draw(); });

        body.querySelectorAll('.seat-cell').forEach((cell) => {
          cell.addEventListener('click', () => {
            const idx = Number(cell.dataset.seatIdx);
            if (!d.disabledSeats) d.disabledSeats = [];
            if (d.disabledSeats.includes(idx)) {
              d.disabledSeats = d.disabledSeats.filter((i) => i !== idx);
            } else {
              d.disabledSeats.push(idx);
            }
            AppStore.save();
            draw();
          });
        });

        body.querySelector('.btn-shuffle-seats').addEventListener('click', () => {
          syncDims();
          const total = d.rows * d.cols;
          const disabledSet = new Set(d.disabledSeats || []);
          const shuffled = shuffleArray(roster);
          const assignments = new Array(total).fill('');
          let sIdx = 0;
          for (let i = 0; i < total; i++) {
            if (!disabledSet.has(i) && sIdx < shuffled.length) {
              assignments[i] = shuffled[sIdx++];
            }
          }
          d.seatAssignments = assignments;
          AppStore.save();
          ClassroomAudio.winner();
          draw();
        });
      }
    }

    draw();
  }

  /* ==================== 3. 객관식 투표 위젯 ==================== */
  function mountPoll(body, widget) {
    const d = widget.data;
    const BAR_COLORS = ['bg-sky-500', 'bg-emerald-500', 'bg-amber-500', 'bg-rose-500', 'bg-indigo-500', 'bg-purple-500'];

    function draw() {
      const totalVotes = d.options.reduce((sum, o) => sum + (o.votes || 0), 0);
      body.innerHTML = `
        <div class="flex flex-col h-full gap-3">
          <input type="text" class="poll-question font-extrabold text-lg bg-transparent border-b border-current/15 pb-1.5 focus:outline-none focus:border-sky-500" value="${escapeHtml(d.question)}" />

          <div class="flex-1 overflow-y-auto space-y-2 pr-0.5">
            ${d.options.map((opt, idx) => {
              const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
              return `
                <div class="rounded-xl border border-current/15 p-2 relative overflow-hidden">
                  <div class="absolute inset-y-0 left-0 ${BAR_COLORS[idx % BAR_COLORS.length]} opacity-20 transition-all duration-300" style="width: ${d.blind ? 0 : pct}%"></div>
                  <div class="relative flex items-center justify-between gap-2">
                    <input type="text" data-opt-label="${idx}" class="font-bold text-sm sm:text-base bg-transparent focus:outline-none flex-1 min-w-0" value="${escapeHtml(opt.label)}" />
                    <div class="flex items-center gap-1.5 shrink-0">
                      <span class="text-sm font-extrabold tabular-nums min-w-[3.5rem] text-right">
                        ${d.blind ? '비공개' : `${opt.votes}표 (${pct}%)`}
                      </span>
                      <button data-vote-minus="${idx}" class="w-7 h-7 rounded-lg bg-current/10 hover:bg-current/20 font-bold text-sm">-</button>
                      <button data-vote-plus="${idx}" class="w-7 h-7 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm">+</button>
                      ${d.options.length > 2 ? `<button data-opt-del="${idx}" class="text-xs opacity-50 hover:opacity-100 hover:text-rose-500 px-1">✕</button>` : ''}
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="flex items-center justify-between gap-2 text-xs font-bold pt-1 border-t border-current/10">
            <div class="flex items-center gap-2">
              <button class="btn-add-opt px-2.5 py-1 rounded-lg bg-current/10 hover:bg-current/20">+ 선택지</button>
              <button class="btn-toggle-blind px-2.5 py-1 rounded-lg bg-current/10 hover:bg-current/20">${d.blind ? '👁️ 결과 보기' : '🙈 블라인드'}</button>
            </div>
            <button class="btn-reset-poll text-rose-500 hover:underline">초기화 (${totalVotes}명)</button>
          </div>
        </div>
      `;

      body.querySelector('.poll-question').addEventListener('change', (e) => {
        d.question = e.target.value.trim() || '투표';
        AppStore.save();
      });

      body.querySelectorAll('[data-opt-label]').forEach((inp) => {
        inp.addEventListener('change', () => {
          d.options[Number(inp.dataset.optLabel)].label = inp.value;
          AppStore.save();
        });
      });

      body.querySelectorAll('[data-vote-plus]').forEach((btn) => {
        btn.addEventListener('click', () => {
          d.options[Number(btn.dataset.votePlus)].votes++;
          ClassroomAudio.click();
          AppStore.save();
          draw();
        });
      });

      body.querySelectorAll('[data-vote-minus]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = Number(btn.dataset.voteMinus);
          d.options[i].votes = Math.max(0, d.options[i].votes - 1);
          AppStore.save();
          draw();
        });
      });

      body.querySelectorAll('[data-opt-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          d.options.splice(Number(btn.dataset.optDel), 1);
          AppStore.save();
          draw();
        });
      });

      body.querySelector('.btn-add-opt').addEventListener('click', () => {
        if (d.options.length >= 6) return;
        d.options.push({ label: `선택지 ${d.options.length + 1}`, votes: 0 });
        AppStore.save();
        draw();
      });

      body.querySelector('.btn-toggle-blind').addEventListener('click', () => {
        d.blind = !d.blind;
        AppStore.save();
        draw();
      });

      body.querySelector('.btn-reset-poll').addEventListener('click', () => {
        d.options.forEach((o) => (o.votes = 0));
        AppStore.save();
        draw();
      });
    }

    draw();
  }

  /* ==================== 4. 시간표 · 일정 위젯 ==================== */
  function mountSchedule(body, widget) {
    const d = widget.data;

    function isCurrentPeriod(timeRange) {
      const match = String(timeRange || '').match(/(\d{1,2}):(\d{2})\s*~\s*(\d{1,2}):(\d{2})/);
      if (!match) return false;
      const now = new Date();
      const curMin = now.getHours() * 60 + now.getMinutes();
      const start = Number(match[1]) * 60 + Number(match[2]);
      const end = Number(match[3]) * 60 + Number(match[4]);
      return curMin >= start && curMin <= end;
    }

    function draw() {
      body.innerHTML = `
        <div class="flex flex-col h-full gap-2.5">
          <div class="flex items-center gap-1 bg-current/5 p-1 rounded-xl text-xs font-bold shrink-0">
            <button data-stab="timetable" class="flex-1 py-1.5 rounded-lg transition ${d.tab === 'timetable' ? 'bg-indigo-600 text-white shadow' : 'opacity-70 hover:opacity-100'}">오늘의 시간표</button>
            <button data-stab="todos" class="flex-1 py-1.5 rounded-lg transition ${d.tab === 'todos' ? 'bg-indigo-600 text-white shadow' : 'opacity-70 hover:opacity-100'}">수업 할 일</button>
          </div>

          ${d.tab === 'timetable' ? `
            <div class="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
              ${d.rows.map((row, idx) => {
                const active = isCurrentPeriod(row.time);
                return `
                  <div class="flex items-center gap-2 rounded-xl px-2.5 py-2 border transition ${active ? 'border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500' : 'border-current/15 bg-current/5'}">
                    <input data-rfield="period" data-ridx="${idx}" class="w-12 font-extrabold text-xs sm:text-sm bg-transparent focus:outline-none" value="${escapeHtml(row.period)}" />
                    <input data-rfield="time" data-ridx="${idx}" class="w-24 font-mono text-xs opacity-75 bg-transparent focus:outline-none" value="${escapeHtml(row.time)}" />
                    <input data-rfield="subject" data-ridx="${idx}" class="flex-1 min-w-0 font-extrabold text-sm sm:text-base bg-transparent focus:outline-none" value="${escapeHtml(row.subject)}" />
                    <input data-rfield="note" data-ridx="${idx}" placeholder="메모" class="w-20 text-xs opacity-75 bg-transparent text-right focus:outline-none" value="${escapeHtml(row.note)}" />
                    <button data-rdel="${idx}" class="text-xs opacity-40 hover:opacity-100 hover:text-rose-500">✕</button>
                  </div>
                `;
              }).join('')}
            </div>
            <button class="btn-add-row w-full py-1.5 rounded-xl text-xs font-bold bg-current/10 hover:bg-current/20 transition">+ 교시 추가</button>
          ` : `
            <div class="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
              ${d.todos.map((t, idx) => `
                <div class="flex items-center gap-2 rounded-xl px-3 py-2 border border-current/15 bg-current/5">
                  <input type="checkbox" data-tchk="${idx}" class="w-4 h-4 accent-indigo-600 cursor-pointer" ${t.done ? 'checked' : ''} />
                  <input type="text" data-ttxt="${idx}" class="flex-1 text-sm sm:text-base font-bold bg-transparent focus:outline-none ${t.done ? 'line-through opacity-50' : ''}" value="${escapeHtml(t.text)}" />
                  <button data-tdel="${idx}" class="text-xs opacity-40 hover:opacity-100 hover:text-rose-500">✕</button>
                </div>
              `).join('')}
            </div>
            <div class="flex gap-1.5">
              <input type="text" class="input-new-todo flex-1 rounded-xl px-3 py-1.5 text-sm border border-current/20 bg-transparent focus:outline-none" placeholder="새 할 일 입력 후 Enter" />
              <button class="btn-add-todo px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold">추가</button>
            </div>
          `}
        </div>
      `;

      body.querySelectorAll('[data-stab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          d.tab = btn.dataset.stab;
          AppStore.save();
          draw();
        });
      });

      if (d.tab === 'timetable') {
        body.querySelectorAll('[data-rfield]').forEach((inp) => {
          inp.addEventListener('change', () => {
            d.rows[Number(inp.dataset.ridx)][inp.dataset.rfield] = inp.value;
            AppStore.save();
          });
        });
        body.querySelectorAll('[data-rdel]').forEach((btn) => {
          btn.addEventListener('click', () => {
            d.rows.splice(Number(btn.dataset.rdel), 1);
            AppStore.save();
            draw();
          });
        });
        body.querySelector('.btn-add-row').addEventListener('click', () => {
          d.rows.push({ period: `${d.rows.length + 1}교시`, time: '14:00~14:40', subject: '자율', note: '' });
          AppStore.save();
          draw();
        });
      } else {
        body.querySelectorAll('[data-tchk]').forEach((chk) => {
          chk.addEventListener('change', () => {
            d.todos[Number(chk.dataset.tchk)].done = chk.checked;
            ClassroomAudio.click();
            AppStore.save();
            draw();
          });
        });
        body.querySelectorAll('[data-ttxt]').forEach((inp) => {
          inp.addEventListener('change', () => {
            d.todos[Number(inp.dataset.ttxt)].text = inp.value;
            AppStore.save();
          });
        });
        body.querySelectorAll('[data-tdel]').forEach((btn) => {
          btn.addEventListener('click', () => {
            d.todos.splice(Number(btn.dataset.tdel), 1);
            AppStore.save();
            draw();
          });
        });
        const newInput = body.querySelector('.input-new-todo');
        const addTodo = () => {
          const val = newInput.value.trim();
          if (!val) return;
          d.todos.push({ text: val, done: false });
          AppStore.save();
          draw();
        };
        body.querySelector('.btn-add-todo').addEventListener('click', addTodo);
        newInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') addTodo();
        });
      }
    }

    draw();
  }

  /* ==================== 5. 캘린더 위젯 ==================== */
  function mountCalendar(body, widget) {
    const d = widget.data;
    const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

    function draw() {
      const year = d.year;
      const month = d.month;
      const firstDay = new Date(year, month, 1).getDay();
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const today = new Date();
      const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const selectedEvents = (d.events && d.events[d.selectedDate]) || [];

      body.innerHTML = `
        <div class="flex flex-col h-full gap-2">
          <div class="flex items-center justify-between">
            <button class="btn-cal-prev px-2.5 py-1 rounded-lg hover:bg-current/10 font-bold">◀</button>
            <div class="font-extrabold text-base sm:text-lg">${year}년 ${month + 1}월</div>
            <div class="flex items-center gap-1">
              <button class="btn-cal-today px-2 py-1 rounded-lg text-xs font-bold bg-current/10 hover:bg-current/20">오늘</button>
              <button class="btn-cal-next px-2.5 py-1 rounded-lg hover:bg-current/10 font-bold">▶</button>
            </div>
          </div>

          <div class="grid grid-cols-7 text-center text-xs font-extrabold opacity-70">
            ${WEEKDAYS.map((w, i) => `<div class="${i === 0 ? 'text-rose-500' : i === 6 ? 'text-sky-500' : ''}">${w}</div>`).join('')}
          </div>

          <div class="grid grid-cols-7 gap-1 text-center">
            ${Array.from({ length: firstDay }).map(() => '<div></div>').join('')}
            ${Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const isToday = dateKey === todayKey;
              const isSelected = dateKey === d.selectedDate;
              const hasEvent = d.events && d.events[dateKey] && d.events[dateKey].length > 0;
              return `
                <button data-cal-date="${dateKey}" class="relative py-1.5 rounded-lg text-xs sm:text-sm font-bold transition ${
                  isSelected ? 'bg-rose-500 text-white shadow' : isToday ? 'ring-2 ring-rose-500 font-extrabold' : 'hover:bg-current/10'
                }">
                  ${day}
                  ${hasEvent ? `<span class="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full ${isSelected ? 'bg-white' : 'bg-rose-500'}"></span>` : ''}
                </button>
              `;
            }).join('')}
          </div>

          <div class="mt-auto pt-2 border-t border-current/15 flex flex-col gap-1.5">
            <div class="text-xs font-extrabold opacity-75">${d.selectedDate} 일정</div>
            <div class="max-h-16 overflow-y-auto space-y-1">
              ${selectedEvents.length
                ? selectedEvents.map((ev, idx) => `
                  <div class="flex items-center justify-between text-xs font-semibold bg-current/5 px-2 py-1 rounded-lg">
                    <span class="truncate">${escapeHtml(ev)}</span>
                    <button data-ev-del="${idx}" class="text-rose-500 ml-2">✕</button>
                  </div>
                `).join('')
                : '<div class="text-xs opacity-50">등록된 일정이 없습니다.</div>'}
            </div>
            <div class="flex gap-1">
              <input type="text" class="input-cal-ev flex-1 rounded-lg px-2.5 py-1 text-xs border border-current/20 bg-transparent focus:outline-none" placeholder="일정 메모 추가..." />
              <button class="btn-cal-add px-2.5 py-1 rounded-lg bg-rose-500 text-white text-xs font-bold">추가</button>
            </div>
          </div>
        </div>
      `;

      body.querySelector('.btn-cal-prev').addEventListener('click', () => {
        if (d.month === 0) { d.month = 11; d.year--; } else d.month--;
        AppStore.save();
        draw();
      });
      body.querySelector('.btn-cal-next').addEventListener('click', () => {
        if (d.month === 11) { d.month = 0; d.year++; } else d.month++;
        AppStore.save();
        draw();
      });
      body.querySelector('.btn-cal-today').addEventListener('click', () => {
        const t = new Date();
        d.year = t.getFullYear();
        d.month = t.getMonth();
        d.selectedDate = todayKey;
        AppStore.save();
        draw();
      });
      body.querySelectorAll('[data-cal-date]').forEach((btn) => {
        btn.addEventListener('click', () => {
          d.selectedDate = btn.dataset.calDate;
          AppStore.save();
          draw();
        });
      });
      body.querySelectorAll('[data-ev-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          d.events[d.selectedDate].splice(Number(btn.dataset.evDel), 1);
          AppStore.save();
          draw();
        });
      });

      const evInput = body.querySelector('.input-cal-ev');
      const addEv = () => {
        const val = evInput.value.trim();
        if (!val) return;
        if (!d.events) d.events = {};
        if (!d.events[d.selectedDate]) d.events[d.selectedDate] = [];
        d.events[d.selectedDate].push(val);
        AppStore.save();
        draw();
      };
      body.querySelector('.btn-cal-add').addEventListener('click', addEv);
      evInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') addEv();
      });
    }

    draw();
  }

  /* ==================== 6. 메모 · 드로잉 위젯 ==================== */
  function mountMemo(body, widget) {
    const d = widget.data;
    let penColor = '#6366f1';
    let penSize = 4;
    let erasing = false;

    function draw() {
      body.innerHTML = `
        <div class="flex flex-col h-full gap-2">
          <div class="flex items-center justify-between gap-2 shrink-0">
            <div class="flex items-center gap-1 bg-current/5 p-1 rounded-xl text-xs font-bold">
              <button data-mmode="text" class="px-3 py-1 rounded-lg transition ${d.mode === 'text' ? 'bg-purple-600 text-white shadow' : 'opacity-70'}">텍스트 메모</button>
              <button data-mmode="draw" class="px-3 py-1 rounded-lg transition ${d.mode === 'draw' ? 'bg-purple-600 text-white shadow' : 'opacity-70'}">드로잉</button>
            </div>
            ${d.mode === 'text' ? `
              <div class="flex items-center gap-1 text-xs font-bold">
                <button class="btn-font-down px-2 py-1 rounded bg-current/10 hover:bg-current/20">가-</button>
                <button class="btn-font-up px-2 py-1 rounded bg-current/10 hover:bg-current/20">가+</button>
              </div>
            ` : `
              <div class="flex items-center gap-1">
                ${['#6366f1', '#ef4444', '#10b981', '#f59e0b', '#0f172a'].map((c) => `
                  <button data-pen-color="${c}" class="w-4 h-4 rounded-full border border-white/60 ${penColor === c && !erasing ? 'ring-2 ring-purple-500 scale-110' : ''}" style="background:${c}"></button>
                `).join('')}
                <button class="btn-eraser px-2 py-0.5 rounded text-xs font-bold ${erasing ? 'bg-purple-600 text-white' : 'bg-current/10'}">지우개</button>
                <button class="btn-clear-canvas px-2 py-0.5 rounded text-xs font-bold text-rose-500 bg-rose-500/10">비우기</button>
              </div>
            `}
          </div>

          ${d.mode === 'text' ? `
            <textarea class="memo-textarea flex-1 w-full rounded-xl p-3 bg-current/5 border border-current/10 focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none font-bold leading-relaxed" style="font-size:${d.fontSize || 24}px">${escapeHtml(d.text)}</textarea>
          ` : `
            <div class="draw-wrap flex-1 relative rounded-xl border border-current/15 bg-white overflow-hidden">
              <canvas class="draw-canvas w-full h-full touch-none cursor-crosshair block"></canvas>
            </div>
          `}
        </div>
      `;

      body.querySelectorAll('[data-mmode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          d.mode = btn.dataset.mmode;
          AppStore.save();
          draw();
        });
      });

      if (d.mode === 'text') {
        const ta = body.querySelector('.memo-textarea');
        ta.addEventListener('input', () => {
          d.text = ta.value;
          AppStore.save();
        });
        body.querySelector('.btn-font-up').addEventListener('click', () => {
          d.fontSize = Math.min(48, (d.fontSize || 24) + 2);
          ta.style.fontSize = d.fontSize + 'px';
          AppStore.save();
        });
        body.querySelector('.btn-font-down').addEventListener('click', () => {
          d.fontSize = Math.max(14, (d.fontSize || 24) - 2);
          ta.style.fontSize = d.fontSize + 'px';
          AppStore.save();
        });
      } else {
        const wrap = body.querySelector('.draw-wrap');
        const canvas = body.querySelector('.draw-canvas');
        const ctx = canvas.getContext('2d');

        requestAnimationFrame(() => {
          canvas.width = wrap.clientWidth || 320;
          canvas.height = wrap.clientHeight || 240;
          if (d.drawingDataUrl) {
            const img = new Image();
            img.onload = () => ctx.drawImage(img, 0, 0);
            img.src = d.drawingDataUrl;
          }
        });

        let drawing = false;
        let lastX = 0;
        let lastY = 0;

        function getPos(e) {
          const rect = canvas.getBoundingClientRect();
          return { x: e.clientX - rect.left, y: e.clientY - rect.top };
        }

        canvas.addEventListener('pointerdown', (e) => {
          drawing = true;
          canvas.setPointerCapture(e.pointerId);
          const pos = getPos(e);
          lastX = pos.x;
          lastY = pos.y;
        });

        canvas.addEventListener('pointermove', (e) => {
          if (!drawing) return;
          const pos = getPos(e);
          ctx.beginPath();
          ctx.moveTo(lastX, lastY);
          ctx.lineTo(pos.x, pos.y);
          ctx.strokeStyle = erasing ? '#ffffff' : penColor;
          ctx.lineWidth = erasing ? 18 : penSize;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
          lastX = pos.x;
          lastY = pos.y;
        });

        function finishStroke() {
          if (!drawing) return;
          drawing = false;
          d.drawingDataUrl = canvas.toDataURL('image/png');
          AppStore.save();
        }

        canvas.addEventListener('pointerup', finishStroke);
        canvas.addEventListener('pointercancel', finishStroke);

        body.querySelectorAll('[data-pen-color]').forEach((btn) => {
          btn.addEventListener('click', () => {
            penColor = btn.dataset.penColor;
            erasing = false;
            draw();
          });
        });

        body.querySelector('.btn-eraser').addEventListener('click', () => {
          erasing = !erasing;
          draw();
        });

        body.querySelector('.btn-clear-canvas').addEventListener('click', () => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          d.drawingDataUrl = '';
          AppStore.save();
        });
      }
    }

    draw();
  }

  function removeWidgetById(widgetId) {
    if (activeTimers.has(widgetId)) {
      clearInterval(activeTimers.get(widgetId));
      activeTimers.delete(widgetId);
    }
    AppStore.removeWidget(widgetId);
    const card = document.querySelector(`.widget-card[data-widget-id="${widgetId}"]`);
    if (card) card.remove();
    notifyChange();
  }

  function toggleCollapseById(widgetId) {
    const preset = AppStore.getActivePreset();
    const widget = preset.widgets.find((w) => w.id === widgetId);
    if (!widget) return;
    widget.collapsed = !widget.collapsed;
    const card = document.querySelector(`.widget-card[data-widget-id="${widgetId}"]`);
    if (card) {
      card.classList.toggle('is-collapsed', widget.collapsed);
      const btn = card.querySelector('.btn-collapse');
      if (btn) {
        btn.textContent = widget.collapsed ? '▢' : '—';
        btn.title = widget.collapsed ? '펼치기' : '접기';
      }
    }
    AppStore.save();
    notifyChange();
  }

  function collapseAll(collapsed) {
    const preset = AppStore.getActivePreset();
    preset.widgets.forEach((widget) => {
      widget.collapsed = collapsed;
      const card = document.querySelector(`.widget-card[data-widget-id="${widget.id}"]`);
      if (card) {
        card.classList.toggle('is-collapsed', collapsed);
        const btn = card.querySelector('.btn-collapse');
        if (btn) {
          btn.textContent = collapsed ? '▢' : '—';
          btn.title = collapsed ? '펼치기' : '접기';
        }
      }
    });
    AppStore.save();
    notifyChange();
  }

  function clearAllWidgets() {
    clearAllTimers();
    const preset = AppStore.getActivePreset();
    preset.widgets = [];
    document.getElementById('canvas').innerHTML = '';
    AppStore.save();
    notifyChange();
  }

  function focusWidget(widgetId) {
    const preset = AppStore.getActivePreset();
    const widget = preset.widgets.find((w) => w.id === widgetId);
    const card = document.querySelector(`.widget-card[data-widget-id="${widgetId}"]`);
    if (!widget || !card) return;

    if (widget.collapsed) {
      toggleCollapseById(widgetId);
    }
    // 화면 밖으로 벗어난 경우 안쪽으로 보정
    widget.x = Math.max(16, Math.min(window.innerWidth - Math.min(widget.w, 260), widget.x));
    widget.y = Math.max(68, Math.min(window.innerHeight - 120, widget.y));
    card.style.left = widget.x + 'px';
    card.style.top = widget.y + 'px';

    bringToFront(card, widget);
    card.classList.add('is-highlighted');
    setTimeout(() => card.classList.remove('is-highlighted'), 1200);
  }

  function tileAllWidgets() {
    const preset = AppStore.getActivePreset();
    const widgets = preset.widgets;
    if (!widgets.length) return;

    const padX = 24;
    const topOffset = AppStore.getState().presentationMode ? 24 : 74;
    const bottomOffset = AppStore.getState().presentationMode ? 24 : 96;
    const gap = 16;

    const availW = Math.max(320, window.innerWidth - padX * 2);
    const availH = Math.max(260, window.innerHeight - topOffset - bottomOffset);

    const n = widgets.length;
    const cols = n === 1 ? 1 : n <= 2 ? 2 : n <= 6 ? 3 : 4;
    const rows = Math.ceil(n / cols);

    const cellW = Math.max(MIN_W, Math.floor((availW - gap * (cols - 1)) / cols));
    const cellH = Math.max(MIN_H, Math.floor((availH - gap * (rows - 1)) / rows));

    widgets.forEach((widget, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      widget.collapsed = false;
      widget.x = padX + col * (cellW + gap);
      widget.y = topOffset + row * (cellH + gap);
      widget.w = cellW;
      widget.h = cellH;

      const card = document.querySelector(`.widget-card[data-widget-id="${widget.id}"]`);
      if (card) {
        card.classList.remove('is-collapsed');
        card.style.left = widget.x + 'px';
        card.style.top = widget.y + 'px';
        card.style.width = widget.w + 'px';
        card.style.height = widget.h + 'px';
        const btn = card.querySelector('.btn-collapse');
        if (btn) {
          btn.textContent = '—';
          btn.title = '접기';
        }
        if (widget.type === 'memo' && widget.data.mode === 'draw') {
          renderWidgetBody(card, widget);
        }
      }
    });

    ClassroomAudio.click();
    AppStore.save();
    notifyChange();
  }

  return {
    renderAll,
    addAndRenderWidget,
    tileAllWidgets,
    collapseAll,
    clearAllWidgets,
    focusWidget,
    removeWidgetById,
    toggleCollapseById
  };
})();
