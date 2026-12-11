/**
 * 교실 스마트 디스플레이 상태 관리 및 localStorage 영구 저장소
 */
const AppStore = (() => {
  const STORAGE_KEY = 'classboard_state_v1';

  const DEFAULT_ROSTER = [
    '김민준', '이서연', '박도윤', '최지우', '정하준', '강서윤',
    '조시우', '윤하은', '장주원', '임지민', '한예준', '오수아',
    '서건우', '신아린', '권현우', '황채원', '안우진', '송지아',
    '유준서', '홍다은', '전민재', '고은서', '문승현', '양서현'
  ];

  const BG_PRESETS = [
    {
      id: 'chalkboard',
      name: '칠판 그린',
      style: 'linear-gradient(135deg, #133b2c 0%, #0b241b 100%)',
      darkRecommended: true
    },
    {
      id: 'navy',
      name: '딥 네이비',
      style: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #172554 100%)',
      darkRecommended: true
    },
    {
      id: 'cream',
      name: '따뜻한 교실',
      style: 'linear-gradient(135deg, #fef9ef 0%, #f3ece0 100%)',
      darkRecommended: false
    },
    {
      id: 'sky',
      name: '맑은 하늘',
      style: 'linear-gradient(135deg, #e0f2fe 0%, #f0f9ff 50%, #ede9fe 100%)',
      darkRecommended: false
    },
    {
      id: 'mint',
      name: '소프트 민트',
      style: 'linear-gradient(135deg, #d1fae5 0%, #ecfeff 100%)',
      darkRecommended: false
    },
    {
      id: 'sunset',
      name: '노을 그라데이션',
      style: 'linear-gradient(135deg, #3b0764 0%, #831843 55%, #c2410c 100%)',
      darkRecommended: true
    },
    {
      id: 'slate',
      name: '모던 슬레이트',
      style: 'linear-gradient(135deg, #e2e8f0 0%, #cbd5e1 100%)',
      darkRecommended: false
    },
    {
      id: 'aurora',
      name: '오로라 다크',
      style: 'linear-gradient(135deg, #090d16 0%, #134e4a 50%, #1e1b4b 100%)',
      darkRecommended: true
    }
  ];

  function createDefaultSchedule() {
    return [
      { period: '1교시', time: '09:00~09:40', subject: '국어', note: '교과서 42쪽' },
      { period: '2교시', time: '09:50~10:30', subject: '수학', note: '익힘책 준비' },
      { period: '3교시', time: '10:40~11:20', subject: '사회', note: '모둠 토의' },
      { period: '4교시', time: '11:30~12:10', subject: '과학', note: '실험실 이동' },
      { period: '점심', time: '12:10~13:00', subject: '점심시간', note: '손 씻기' },
      { period: '5교시', time: '13:00~13:40', subject: '미술', note: '색연필 준비' }
    ];
  }

  function createDefaultWidgetsForPreset(type) {
    if (type === 'group') {
      return [
        {
          id: 'w_timer_g',
          type: 'timer',
          title: '모둠 활동 타이머',
          x: 40,
          y: 78,
          w: 360,
          h: 350,
          z: 1,
          data: { mode: 'countdown', durationSec: 600, remainingSec: 600, loopWorkSec: 300, loopBreakSec: 60, loopPhase: 'work', loopCount: 0 }
        },
        {
          id: 'w_rand_g',
          type: 'randomizer',
          title: '모둠 배정 & 뽑기',
          x: 425,
          y: 78,
          w: 470,
          h: 460,
          z: 2,
          data: { tab: 'groups', groupCount: 6 }
        },
        {
          id: 'w_memo_g',
          type: 'memo',
          title: '활동 안내 메모',
          x: 920,
          y: 78,
          w: 320,
          h: 350,
          z: 3,
          data: { mode: 'text', text: '1. 모둠장과 기록자 정하기\n2. 10분 동안 아이디어 5가지 적기\n3. 발표 준비하기', fontSize: 22 }
        }
      ];
    }

    // Default morning/class preset
    return [
      {
        id: 'w_timer_1',
        type: 'timer',
        title: '수업 타이머',
        x: 36,
        y: 76,
        w: 350,
        h: 340,
        z: 1,
        data: { mode: 'countdown', durationSec: 300, remainingSec: 300, loopWorkSec: 300, loopBreakSec: 60, loopPhase: 'work', loopCount: 0 }
      },
      {
        id: 'w_schedule_1',
        type: 'schedule',
        title: '오늘의 시간표',
        x: 410,
        y: 76,
        w: 420,
        h: 430,
        z: 2,
        data: {
          tab: 'timetable',
          rows: createDefaultSchedule(),
          todos: [
            { text: '알림장 확인하기', done: false },
            { text: '과제 제출함 확인', done: true },
            { text: '물 마시고 자리에 앉기', done: false }
          ]
        }
      },
      {
        id: 'w_poll_1',
        type: 'poll',
        title: '즉석 투표',
        x: 854,
        y: 76,
        w: 370,
        h: 340,
        z: 3,
        data: {
          question: '오늘 쉬는 시간 활동은?',
          blind: false,
          options: [
            { label: '보드게임', votes: 8 },
            { label: '독서하기', votes: 5 },
            { label: '그림 그리기', votes: 6 }
          ]
        }
      }
    ];
  }

  function createInitialState() {
    return {
      theme: 'light',
      soundEnabled: true,
      presentationMode: false,
      roster: [...DEFAULT_ROSTER],
      background: {
        presetId: 'sky',
        imageUrl: '',
        dim: 10,
        blur: 0
      },
      activePresetId: 'preset_default',
      presets: [
        {
          id: 'preset_default',
          name: '기본 수업 화면',
          widgets: createDefaultWidgetsForPreset('default')
        },
        {
          id: 'preset_group',
          name: '모둠 협력 수업',
          widgets: createDefaultWidgetsForPreset('group')
        }
      ]
    };
  }

  let state = loadState();
  let saveTimer = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      const base = createInitialState();
      return {
        ...base,
        ...parsed,
        background: { ...base.background, ...(parsed.background || {}) },
        roster: Array.isArray(parsed.roster) && parsed.roster.length ? parsed.roster : base.roster,
        presets: Array.isArray(parsed.presets) && parsed.presets.length ? parsed.presets : base.presets
      };
    } catch {
      return createInitialState();
    }
  }

  function persistNow() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn('저장 공간 부족 또는 저장 오류:', err);
    }
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistNow, 250);
  }

  function getActivePreset() {
    return state.presets.find((p) => p.id === state.activePresetId) || state.presets[0];
  }

  function getMaxZ() {
    const preset = getActivePreset();
    return preset.widgets.reduce((max, w) => Math.max(max, w.z || 1), 1);
  }

  return {
    BG_PRESETS,
    DEFAULT_ROSTER,
    getState: () => state,
    getActivePreset,
    save: scheduleSave,
    saveNow: persistNow,
    getMaxZ,
    setTheme(theme) {
      state.theme = theme;
      scheduleSave();
    },
    setSoundEnabled(enabled) {
      state.soundEnabled = enabled;
      scheduleSave();
    },
    setPresentationMode(enabled) {
      state.presentationMode = enabled;
      scheduleSave();
    },
    setRoster(list) {
      state.roster = list;
      scheduleSave();
    },
    updateBackground(patch) {
      state.background = { ...state.background, ...patch };
      scheduleSave();
    },
    setActivePreset(presetId) {
      if (state.presets.some((p) => p.id === presetId)) {
        state.activePresetId = presetId;
        scheduleSave();
      }
    },
    createPreset(name) {
      const id = 'preset_' + Date.now();
      state.presets.push({
        id,
        name: name.trim() || '새 화면',
        widgets: []
      });
      state.activePresetId = id;
      scheduleSave();
      return id;
    },
    deletePreset(presetId) {
      if (state.presets.length <= 1) return false;
      state.presets = state.presets.filter((p) => p.id !== presetId);
      if (state.activePresetId === presetId) {
        state.activePresetId = state.presets[0].id;
      }
      scheduleSave();
      return true;
    },
    resetActivePresetToDefault() {
      const preset = getActivePreset();
      preset.widgets = createDefaultWidgetsForPreset('default');
      scheduleSave();
    },
    addWidget(widget) {
      const preset = getActivePreset();
      widget.z = getMaxZ() + 1;
      preset.widgets.push(widget);
      scheduleSave();
      return widget;
    },
    removeWidget(widgetId) {
      const preset = getActivePreset();
      preset.widgets = preset.widgets.filter((w) => w.id !== widgetId);
      scheduleSave();
    },
    updateWidget(widgetId, patch) {
      const preset = getActivePreset();
      const target = preset.widgets.find((w) => w.id === widgetId);
      if (!target) return;
      Object.assign(target, patch);
      scheduleSave();
    },
    updateWidgetData(widgetId, dataPatch) {
      const preset = getActivePreset();
      const target = preset.widgets.find((w) => w.id === widgetId);
      if (!target) return;
      target.data = { ...(target.data || {}), ...dataPatch };
      scheduleSave();
    }
  };
})();
