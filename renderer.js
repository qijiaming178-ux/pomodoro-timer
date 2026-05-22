const { ipcRenderer } = require('electron');

const MODES = {
  work:  { label: '专注时间', defaultMin: 25 },
  short: { label: '短休时间', defaultMin: 5 },
  long:  { label: '长休时间', defaultMin: 15 },
};

const RING_CIRCUMFERENCE = 2 * Math.PI * 108;

const state = {
  mode: 'work',
  running: false,
  remaining: 25 * 60,
  totalForPhase: 25 * 60,
  intervalId: null,
  completedRound: 0,
  todayCount: 0,
  todayDate: todayStr(),
  settings: {
    work: 25,
    short: 5,
    long: 15,
    longEvery: 4,
  },
};

// ---------- helpers ----------
function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function fmt(sec) {
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function loadStorage() {
  const saved = localStorage.getItem('pomodoro');
  if (!saved) return;
  try {
    const data = JSON.parse(saved);
    if (data.settings) Object.assign(state.settings, data.settings);
    if (data.todayDate === todayStr()) {
      state.todayCount = data.todayCount || 0;
      state.completedRound = data.completedRound || 0;
    }
  } catch {}
}

function saveStorage() {
  localStorage.setItem('pomodoro', JSON.stringify({
    settings: state.settings,
    todayCount: state.todayCount,
    todayDate: state.todayDate,
    completedRound: state.completedRound,
  }));
}

// ---------- audio (generate beep with Web Audio) ----------
function playBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const beep = (freq, start, dur) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = freq;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0, ctx.currentTime + start);
      gain.gain.linearRampToValueAtTime(0.3, ctx.currentTime + start + 0.02);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + start + dur);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + dur);
    };
    beep(880, 0, 0.2);
    beep(880, 0.3, 0.2);
    beep(1100, 0.6, 0.4);
  } catch (e) {
    console.warn('Audio failed:', e);
  }
}

// ---------- UI ----------
const $time = document.getElementById('time');
const $phaseLabel = document.getElementById('phase-label');
const $toggle = document.getElementById('toggle');
const $reset = document.getElementById('reset');
const $skip = document.getElementById('skip');
const $todayCount = document.getElementById('today-count');
const $roundCount = document.getElementById('round-count');
const $ringFg = document.querySelector('.ring-fg');
const $tabs = document.querySelectorAll('.tab');
const $settingsBtn = document.getElementById('settings-btn');
const $settingsPanel = document.getElementById('settings-panel');
const $settingsSave = document.getElementById('settings-save');
const $settingsClose = document.getElementById('settings-close');
const $workMin = document.getElementById('work-min');
const $shortMin = document.getElementById('short-min');
const $longMin = document.getElementById('long-min');
const $longEvery = document.getElementById('long-every');

$ringFg.style.strokeDasharray = RING_CIRCUMFERENCE;

function render() {
  $time.textContent = fmt(state.remaining);
  $phaseLabel.textContent = MODES[state.mode].label;
  $toggle.textContent = state.running ? '暂停' : '开始';
  $todayCount.textContent = state.todayCount;
  $roundCount.textContent = `${state.completedRound} / ${state.settings.longEvery}`;

  const progress = state.remaining / state.totalForPhase;
  $ringFg.style.strokeDashoffset = RING_CIRCUMFERENCE * (1 - progress);

  document.body.className = `mode-${state.mode}`;
  $tabs.forEach(t => t.classList.toggle('active', t.dataset.mode === state.mode));

  document.title = `${fmt(state.remaining)} · ${MODES[state.mode].label}`;
}

function setMode(mode, autoStart = false) {
  state.mode = mode;
  state.totalForPhase = state.settings[mode] * 60;
  state.remaining = state.totalForPhase;
  pauseTimer();
  render();
  if (autoStart) startTimer();
}

function startTimer() {
  if (state.running) return;
  state.running = true;
  state.intervalId = setInterval(tick, 1000);
  render();
}

function pauseTimer() {
  state.running = false;
  if (state.intervalId) {
    clearInterval(state.intervalId);
    state.intervalId = null;
  }
  render();
}

function tick() {
  state.remaining--;
  if (state.remaining <= 0) {
    onPhaseEnd();
  }
  render();
}

function onPhaseEnd() {
  pauseTimer();
  playBeep();

  let nextMode;
  let notifTitle, notifBody;

  if (state.mode === 'work') {
    state.todayCount++;
    state.completedRound++;
    if (state.completedRound >= state.settings.longEvery) {
      state.completedRound = 0;
      nextMode = 'long';
      notifTitle = '专注完成！';
      notifBody = `今日已完成 ${state.todayCount} 个番茄。开始长休息～`;
    } else {
      nextMode = 'short';
      notifTitle = '专注完成！';
      notifBody = `今日已完成 ${state.todayCount} 个番茄。该短休一下啦～`;
    }
  } else {
    nextMode = 'work';
    notifTitle = '休息结束';
    notifBody = '回到专注模式，加油！';
  }

  saveStorage();
  ipcRenderer.send('notify', { title: notifTitle, body: notifBody });
  setMode(nextMode, false);
}

// ---------- events ----------
$toggle.addEventListener('click', () => {
  state.running ? pauseTimer() : startTimer();
});

$reset.addEventListener('click', () => {
  pauseTimer();
  state.remaining = state.totalForPhase;
  render();
});

$skip.addEventListener('click', () => {
  if (confirm('跳过当前阶段？')) {
    state.remaining = 0;
    onPhaseEnd();
  }
});

$tabs.forEach(tab => {
  tab.addEventListener('click', () => setMode(tab.dataset.mode));
});

$settingsBtn.addEventListener('click', () => {
  $workMin.value = state.settings.work;
  $shortMin.value = state.settings.short;
  $longMin.value = state.settings.long;
  $longEvery.value = state.settings.longEvery;
  $settingsPanel.classList.remove('hidden');
});

$settingsClose.addEventListener('click', () => {
  $settingsPanel.classList.add('hidden');
});

$settingsSave.addEventListener('click', () => {
  state.settings.work = Math.max(1, parseInt($workMin.value) || 25);
  state.settings.short = Math.max(1, parseInt($shortMin.value) || 5);
  state.settings.long = Math.max(1, parseInt($longMin.value) || 15);
  state.settings.longEvery = Math.max(2, parseInt($longEvery.value) || 4);
  saveStorage();
  setMode(state.mode);
  $settingsPanel.classList.add('hidden');
});

// midnight rollover check
setInterval(() => {
  const now = todayStr();
  if (now !== state.todayDate) {
    state.todayDate = now;
    state.todayCount = 0;
    state.completedRound = 0;
    saveStorage();
    render();
  }
}, 60 * 1000);

// init
loadStorage();
setMode('work');
