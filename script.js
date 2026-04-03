// ===== 게임 상태 =====
const game = {
  round: 1,
  maxRound: Infinity,
  score: 0,
  chain: 0,
  isPlaying: false,
  canInput: false,
  isCountingDown: false,
  countdownSpeed: 250,
  npcStrategy: null,
  playerHistory: [],
  npcHistory: [],
  resultHistory: [],
};

// 손 이모지 매핑
const HANDS = {
  scissor: { name: '가위', emoji: '✌️' },
  rock:    { name: '바위', emoji: '✊' },
  paper:   { name: '보',   emoji: '🖐️' },
};

// 이기는 손 (상대가 X를 내면 → 이걸 내야 이긴다)
const WINNING = { scissor: 'rock', rock: 'paper', paper: 'scissor' };

// ===== NPC 전술 시스템 =====

// 랜덤 첫 손
function randomHand() {
  const choices = ['scissor', 'rock', 'paper'];
  return choices[Math.floor(Math.random() * 3)];
}

// 확률 목록 (애매모호한 수치들)
const PROBABILITIES = [0.6, 0.5, 0.4, 0.2];

// 전술 생성: nn% 확률로 X만 낸다
function pickStrategy() {
  const biasedHand = randomHand();
  const prob = PROBABILITIES[Math.floor(Math.random() * PROBABILITIES.length)];
  const pct = Math.round(prob * 100);
  const others = ['scissor', 'rock', 'paper'].filter(h => h !== biasedHand);

  return {
    name: 'biased',
    npc: { avatar: '🎲', name: '도박사' },
    describe: () => `나는 ${pct}% 확률로 ${HANDS[biasedHand].emoji}만 낼 거야!`,
    getChoice: () => {
      return Math.random() < prob ? biasedHand : others[Math.random() < 0.5 ? 0 : 1];
    },
  };
}

// ===== 점수 계산 =====
// 기본 100점 + 연승 보너스 (2% 복리)
function calcScore(chain) {
  return Math.round(100 * Math.pow(1.02, chain));
}

// ===== 화면 요소 가져오기 =====
const startScreen = document.getElementById('startScreen');
const gameContainer = document.getElementById('gameContainer');
const btnStart = document.getElementById('btnStart');
const roundEl = document.getElementById('round');
const scoreEl = document.getElementById('score');
const chainEl = document.getElementById('chain');
const bonusEl = document.getElementById('bonus');
const npcHandEl = document.getElementById('npcHand');
const speechBubble = document.getElementById('speechBubble');
const btnScissor = document.getElementById('btnScissor');
const btnRock = document.getElementById('btnRock');
const btnPaper = document.getElementById('btnPaper');
const countdownEl = document.getElementById('countdown');
const countdownText = document.getElementById('countdownText');
const timerBarEl = document.getElementById('timerBar');

// ===== 효과음 (Web Audio API) =====
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playBeep(frequency, duration) {
  const oscillator = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  oscillator.connect(gain);
  gain.connect(audioCtx.destination);
  oscillator.frequency.value = frequency;
  oscillator.type = 'square';
  gain.gain.value = 0.25;
  oscillator.start();
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  oscillator.stop(audioCtx.currentTime + duration);
}

function playGoBeep() {
  const osc1 = audioCtx.createOscillator();
  const osc2 = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc1.connect(gain);
  osc2.connect(gain);
  gain.connect(audioCtx.destination);
  osc1.frequency.value = 880;
  osc2.frequency.value = 1100;
  osc1.type = 'square';
  osc2.type = 'sine';
  gain.gain.value = 0.3;
  osc1.start();
  osc2.start();
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.2);
  osc1.stop(audioCtx.currentTime + 0.2);
  osc2.stop(audioCtx.currentTime + 0.2);
}

function playStartBeep() {
  [880, 1100, 1320].forEach((freq, i) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.frequency.value = freq;
    osc.type = 'sine';
    gain.gain.value = 0.2;
    osc.start(audioCtx.currentTime + i * 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.4);
    osc.stop(audioCtx.currentTime + 0.4);
  });
}

// ===== 버튼 활성화/비활성화 =====
function setButtonsEnabled(enabled) {
  btnScissor.disabled = !enabled;
  btnRock.disabled = !enabled;
  btnPaper.disabled = !enabled;

  if (enabled) {
    document.querySelector('.buttons').classList.add('buttons-active');
  } else {
    document.querySelector('.buttons').classList.remove('buttons-active');
  }
}

// ===== 타이머 바 =====
function startTimerBar(duration) {
  timerBarEl.style.transition = 'none';
  timerBarEl.style.width = '100%';
  timerBarEl.style.background = '#2ecc71';
  timerBarEl.offsetWidth;
  timerBarEl.style.transition = `width ${duration}ms linear, background ${duration}ms linear`;
  timerBarEl.style.width = '0%';
  timerBarEl.style.background = '#e74c3c';
}

function resetTimerBar() {
  timerBarEl.style.transition = 'none';
  timerBarEl.style.width = '0%';
}

// ===== NPC 선택 (전술 기반) =====
function getNpcChoice() {
  return game.npcStrategy.getChoice();
}

// ===== 승패 판정 =====
function judge(player, npc) {
  if (player === npc) return 'draw';
  if (
    (player === 'scissor' && npc === 'paper') ||
    (player === 'rock' && npc === 'scissor') ||
    (player === 'paper' && npc === 'rock')
  ) return 'win';
  return 'lose';
}

// ===== 화면 업데이트 =====
function updateDisplay() {
  roundEl.textContent = game.round;
  scoreEl.textContent = game.score;
  chainEl.textContent = game.chain;
  bonusEl.textContent = game.chain > 0 ? `+${Math.round((Math.pow(1.02, game.chain) - 1) * 100)}%` : '';
}

// ===== 속도 계산 =====
function getCountdownSpeed() {
  return game.countdownSpeed;
}

function getInputWindow() {
  return 1200;
}

// ===== 결과 메시지 표시 =====
function showResult(result, playerChoice, npcChoice) {
  const playerName = HANDS[playerChoice].name;
  const npcName = HANDS[npcChoice].name;

  npcHandEl.textContent = HANDS[npcChoice].emoji;

  if (result === 'win') {
    const earned = calcScore(game.chain);
    speechBubble.textContent = `${npcName} vs ${playerName}... 졌다! (+${earned}점)`;
    speechBubble.style.background = '#d4edda';
    speechBubble.style.color = '#155724';
    playBeep(880, 0.15);
  } else if (result === 'draw') {
    speechBubble.textContent = `${npcName} vs ${playerName}... 비겼다! (0점, 연승 초기화)`;
    speechBubble.style.background = '#fff3cd';
    speechBubble.style.color = '#856404';
    playBeep(440, 0.3);
  } else {
    speechBubble.textContent = `${npcName} vs ${playerName}... 이겼다! 게임 오버!`;
    speechBubble.style.background = '#f8d7da';
    speechBubble.style.color = '#721c24';
    playBeep(150, 0.5);
  }
}

// ===== 결과 화면 요소 =====
const resultScreen = document.getElementById('resultScreen');
const resultIcon = document.getElementById('resultIcon');
const resultTitle = document.getElementById('resultTitle');
const resultScore = document.getElementById('resultScore');
const resultDetail = document.getElementById('resultDetail');
const confettiCanvas = document.getElementById('confettiCanvas');
const btnRetry = document.getElementById('btnRetry');

// ===== 빵빠레 (Confetti) 이펙트 =====
function launchConfetti() {
  const ctx = confettiCanvas.getContext('2d');
  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;

  const colors = ['#ffd700', '#ff6b6b', '#3498db', '#2ecc71', '#e67e22', '#9b59b6', '#ff69b4', '#00d2ff'];
  const particles = [];

  for (let i = 0; i < 150; i++) {
    particles.push({
      x: Math.random() * confettiCanvas.width,
      y: Math.random() * confettiCanvas.height - confettiCanvas.height,
      w: Math.random() * 10 + 5,
      h: Math.random() * 6 + 3,
      color: colors[Math.floor(Math.random() * colors.length)],
      speedY: Math.random() * 3 + 2,
      speedX: Math.random() * 2 - 1,
      rotation: Math.random() * 360,
      rotationSpeed: Math.random() * 10 - 5,
      opacity: 1,
    });
  }

  let frame;
  function animate() {
    ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);

    let alive = false;
    for (const p of particles) {
      p.y += p.speedY;
      p.x += p.speedX;
      p.rotation += p.rotationSpeed;

      if (p.y > confettiCanvas.height * 0.8) {
        p.opacity -= 0.02;
      }
      if (p.opacity <= 0) continue;

      alive = true;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rotation * Math.PI) / 180);
      ctx.globalAlpha = p.opacity;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }

    if (alive) {
      frame = requestAnimationFrame(animate);
    } else {
      ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    }
  }

  animate();
  setTimeout(() => {
    for (let i = 0; i < 100; i++) {
      particles.push({
        x: Math.random() * confettiCanvas.width,
        y: -Math.random() * 200,
        w: Math.random() * 10 + 5,
        h: Math.random() * 6 + 3,
        color: colors[Math.floor(Math.random() * colors.length)],
        speedY: Math.random() * 3 + 2,
        speedX: Math.random() * 4 - 2,
        rotation: Math.random() * 360,
        rotationSpeed: Math.random() * 10 - 5,
        opacity: 1,
      });
    }
  }, 800);

  return () => cancelAnimationFrame(frame);
}

// 점수 올라가는 애니메이션
function animateScore(target) {
  const duration = 1200;
  const start = performance.now();

  function tick(now) {
    const elapsed = now - start;
    const progress = Math.min(elapsed / duration, 1);
    const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
    resultScore.textContent = Math.floor(target * eased).toLocaleString();

    if (progress < 1) {
      requestAnimationFrame(tick);
    }
  }
  requestAnimationFrame(tick);
}

// 팡파르 효과음
function playFanfare() {
  const notes = [523, 659, 784, 1047];
  notes.forEach((freq, i) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.frequency.value = freq;
    osc.type = 'sine';
    gain.gain.value = 0.2;
    osc.start(audioCtx.currentTime + i * 0.15);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + i * 0.15 + 0.5);
    osc.stop(audioCtx.currentTime + i * 0.15 + 0.5);
  });
}

// 실패 효과음
function playFailSound() {
  [300, 250, 200].forEach((freq, i) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.frequency.value = freq;
    osc.type = 'sawtooth';
    gain.gain.value = 0.15;
    osc.start(audioCtx.currentTime + i * 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + i * 0.2 + 0.3);
    osc.stop(audioCtx.currentTime + i * 0.2 + 0.3);
  });
}

// ===== 결과 화면 표시 =====
function showResultScreen(type) {
  gameContainer.style.display = 'none';
  resultScreen.style.display = 'flex';

  const survived = game.round;

  if (type === 'timeout') {
    resultIcon.textContent = '⏰';
    resultTitle.textContent = '시간 초과!';
    resultTitle.className = 'result-title over';
    resultDetail.textContent = `${survived}라운드에서 탈락`;
    playFailSound();
  } else {
    resultIcon.textContent = '💀';
    resultTitle.textContent = '패배!';
    resultTitle.className = 'result-title over';
    resultDetail.textContent = `${survived}라운드에서 탈락`;
    playFailSound();
  }

  // 닉네임 입력 초기화
  nicknameInput.value = '';
  nicknameInput.disabled = false;
  btnSaveScore.textContent = '점수 등록';
  btnSaveScore.disabled = false;

  // 점수 카운트업 애니메이션
  resultScore.textContent = '0';
  setTimeout(() => animateScore(game.score), 400);

  launchConfetti();
}

// ===== 게임 오버 =====
function gameOver(reason) {
  game.isPlaying = false;
  game.canInput = false;
  setButtonsEnabled(false);
  resetTimerBar();
  stopRolling('❌');
  countdownEl.style.display = 'none';

  setTimeout(() => showResultScreen(reason), 600);
}

// ===== 게임 클리어 =====
function gameClear() {
  game.isPlaying = false;
  game.canInput = false;
  setButtonsEnabled(false);
  resetTimerBar();

  setTimeout(() => showResultScreen('clear'), 600);
}

// ===== NPC 손 롤링 =====
let rollingInterval = null;
const ROLLING_HANDS = ['✌️', '✊', '🖐️'];
let rollingIndex = 0;

function startRolling() {
  rollingIndex = 0;
  npcHandEl.textContent = ROLLING_HANDS[0];
  rollingInterval = setInterval(() => {
    rollingIndex = (rollingIndex + 1) % 3;
    npcHandEl.textContent = ROLLING_HANDS[rollingIndex];
  }, 60);
}

function stopRolling(finalEmoji) {
  clearInterval(rollingInterval);
  rollingInterval = null;
  npcHandEl.textContent = finalEmoji;
}

// ===== "가위, 바위, 보!" 카운트다운 =====
let inputTimer = null;

function startCountdown() {
  if (!game.isPlaying || game.isCountingDown) return;

  game.isCountingDown = true;
  game.canInput = false;
  setButtonsEnabled(false);
  resetTimerBar();

  const speed = getCountdownSpeed();

  countdownEl.style.display = 'flex';
  startRolling();

  countdownText.textContent = '가위!';
  countdownText.style.color = '#3498db';
  playBeep(523, 0.1);

  setTimeout(() => {
    if (!game.isPlaying) return;
    countdownText.textContent = '바위!';
    countdownText.style.color = '#e67e22';
    playBeep(659, 0.1);
  }, speed);

  setTimeout(() => {
    if (!game.isPlaying) return;
    countdownText.textContent = '보!';
    countdownText.style.color = '#2ecc71';
    playGoBeep();

    countdownEl.style.display = 'none';
    game.canInput = true;
    game.isCountingDown = false;
    setButtonsEnabled(true);

    const inputTime = getInputWindow();
    startTimerBar(inputTime);

    inputTimer = setTimeout(() => {
      if (game.canInput) {
        game.canInput = false;
        setButtonsEnabled(false);
        gameOver('timeout');
      }
    }, inputTime);
  }, speed * 2);
}

// ===== 한 라운드 진행 =====
function playRound(playerChoice) {
  if (!game.isPlaying || !game.canInput) return;

  game.canInput = false;
  clearTimeout(inputTimer);
  setButtonsEnabled(false);
  resetTimerBar();

  const npcChoice = getNpcChoice();

  stopRolling(HANDS[npcChoice].emoji);

  game.playerHistory.push(playerChoice);
  game.npcHistory.push(npcChoice);

  const result = judge(playerChoice, npcChoice);
  game.resultHistory.push(result);

  if (result === 'win') {
    game.chain++;
    game.score += calcScore(game.chain);
  } else if (result === 'draw') {
    // 비기면 연승 초기화, 점수 없음
    game.chain = 0;
  } else {
    // 패배 = 게임 오버
    game.chain = 0;
  }

  showResult(result, playerChoice, npcChoice);
  updateDisplay();

  if (result === 'lose') {
    gameOver('lose');
    return;
  }

  game.round++;
  updateDisplay();

  setTimeout(() => startCountdown(), 800);
}

// ===== 전술 공개 + 카운트다운 화면 =====
const strategyScreen = document.getElementById('strategyScreen');
const strategyBubble = document.getElementById('strategyBubble');
const strategyCountdownEl = document.getElementById('strategyCountdown');

const strategyNpc = document.getElementById('strategyNpc');
const strategyNpcName = document.getElementById('strategyNpcName');
const npcAvatar = document.getElementById('npcAvatar');
const npcNameEl = document.getElementById('npcName');

function showStrategyScreen() {
  game.npcStrategy = pickStrategy();
  const strategyText = game.npcStrategy.describe();
  const npcInfo = game.npcStrategy.npc;

  strategyBubble.textContent = strategyText;
  strategyNpc.textContent = npcInfo.avatar;
  strategyNpcName.textContent = npcInfo.name;

  speechBubble.textContent = strategyText;
  npcAvatar.textContent = npcInfo.avatar;
  npcNameEl.textContent = npcInfo.name;

  strategyScreen.style.display = 'flex';

  const steps = [
    { text: '5', freq: 330 },
    { text: '4', freq: 392 },
    { text: '3', freq: 440 },
    { text: '2', freq: 554 },
    { text: '1', freq: 659 },
    { text: 'START!', freq: null },
  ];

  let step = 0;

  strategyCountdownEl.textContent = steps[0].text;
  strategyCountdownEl.style.animation = 'none';
  strategyCountdownEl.offsetWidth;
  strategyCountdownEl.style.animation = 'countPop 1s ease';
  playBeep(steps[0].freq, 0.15);

  const interval = setInterval(() => {
    step++;

    if (step >= steps.length) {
      clearInterval(interval);

      strategyScreen.style.display = 'none';
      gameContainer.style.display = 'block';

      game.isPlaying = true;
      startCountdown();
      return;
    }

    strategyCountdownEl.textContent = steps[step].text;
    strategyCountdownEl.style.animation = 'none';
    strategyCountdownEl.offsetWidth;
    strategyCountdownEl.style.animation = 'countPop 1s ease';

    if (steps[step].freq) {
      playBeep(steps[step].freq, 0.15);
    } else {
      playStartBeep();
    }
  }, 1000);
}

// ===== Firebase REST API =====
const FIREBASE_DB_URL = 'https://rsp-game-af99b-default-rtdb.firebaseio.com';

// ===== 랭킹 시스템 =====
const rankingScreen = document.getElementById('rankingScreen');
const rankingList = document.getElementById('rankingList');
const btnShowRanking = document.getElementById('btnShowRanking');
const btnBackToStart = document.getElementById('btnBackToStart');
const btnResultRanking = document.getElementById('btnResultRanking');
const nicknameInput = document.getElementById('nicknameInput');
const btnSaveScore = document.getElementById('btnSaveScore');

const MAX_RANKING = 10;

function addScore(name, score, round) {
  return fetch(`${FIREBASE_DB_URL}/ranking_prob.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      score,
      round,
      date: new Date().toLocaleDateString('ko-KR'),
      timestamp: Date.now(),
    }),
  }).then(res => {
    if (!res.ok) throw new Error('등록 실패: ' + res.status);
    return res.json();
  });
}

function renderRanking() {
  rankingList.innerHTML = '<div class="ranking-empty">불러오는 중...</div>';

  fetch(`${FIREBASE_DB_URL}/ranking_prob.json`)
    .then(res => {
      if (!res.ok) throw new Error('불러오기 실패: ' + res.status);
      return res.json();
    })
    .then(data => {
      if (!data) {
        rankingList.innerHTML = '<div class="ranking-empty">아직 기록이 없습니다.<br>첫 번째 도전자가 되어보세요!</div>';
        return;
      }

      const ranking = Object.values(data)
        .filter(entry => entry && typeof entry.name === 'string' && typeof entry.score === 'number')
        .sort((a, b) => b.score - a.score);

      const top = ranking.slice(0, MAX_RANKING);

      if (top.length === 0) {
        rankingList.innerHTML = '<div class="ranking-empty">아직 기록이 없습니다.<br>첫 번째 도전자가 되어보세요!</div>';
        return;
      }

      const medals = ['🥇', '🥈', '🥉'];
      rankingList.innerHTML = top.map((entry, i) => {
        const topClass = i < 3 ? ` top${i + 1}` : '';
        const rank = i < 3
          ? `<span class="ranking-medal">${medals[i]}</span>`
          : `<span class="ranking-num">${i + 1}</span>`;

        return `
          <div class="ranking-row${topClass}">
            ${rank}
            <span class="ranking-name">${escapeHtml(entry.name)}</span>
            <span class="ranking-score">${entry.score.toLocaleString()}</span>
            <span class="ranking-round">${entry.round}R</span>
          </div>
        `;
      }).join('');
    })
    .catch((err) => {
      console.error('랭킹 불러오기 실패:', err);
      rankingList.innerHTML = '<div class="ranking-empty">랭킹을 불러올 수 없습니다.<br>인터넷 연결을 확인해주세요.</div>';
    });
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// 모든 화면 숨기기
function hideAllScreens() {
  startScreen.style.display = 'none';
  strategyScreen.style.display = 'none';
  gameContainer.style.display = 'none';
  resultScreen.style.display = 'none';
  rankingScreen.style.display = 'none';
}

// 게임 초기화 공통
function resetGame() {
  game.round = 1;
  game.score = 0;
  game.chain = 0;
  game.isPlaying = false;
  game.canInput = false;
  game.playerHistory = [];
  game.npcHistory = [];
  game.resultHistory = [];
  speechBubble.style.background = '#fff';
  speechBubble.style.color = '#333';
  npcHandEl.textContent = '✊';
  setButtonsEnabled(false);
  updateDisplay();
}

// ===== 시작하기 버튼 =====
btnStart.addEventListener('click', () => {
  audioCtx.resume();
  hideAllScreens();
  resetGame();
  showStrategyScreen();
});

// ===== 다시 도전하기 버튼 =====
btnRetry.addEventListener('click', () => {
  hideAllScreens();
  resetGame();
  showStrategyScreen();
});

// ===== 점수 등록 버튼 =====
btnSaveScore.addEventListener('click', () => {
  const name = nicknameInput.value.trim();
  if (!name) {
    nicknameInput.focus();
    nicknameInput.style.borderColor = '#e74c3c';
    setTimeout(() => { nicknameInput.style.borderColor = ''; }, 1000);
    return;
  }

  btnSaveScore.textContent = '등록 중...';
  btnSaveScore.disabled = true;
  nicknameInput.disabled = true;

  const survived = game.round;
  addScore(name, game.score, survived)
    .then(() => {
      btnSaveScore.textContent = '등록 완료!';
      playBeep(880, 0.15);
    })
    .catch((err) => {
      console.error('점수 등록 실패:', err);
      btnSaveScore.textContent = '등록 실패 (재시도)';
      btnSaveScore.disabled = false;
      nicknameInput.disabled = false;
    });
});

// ===== 랭킹 보기 (시작 화면에서) =====
btnShowRanking.addEventListener('click', () => {
  hideAllScreens();
  rankingScreen.style.display = 'flex';
  renderRanking();
});

// ===== 랭킹 보기 (결과 화면에서) =====
btnResultRanking.addEventListener('click', () => {
  hideAllScreens();
  rankingScreen.style.display = 'flex';
  renderRanking();
});

// ===== 돌아가기 =====
btnBackToStart.addEventListener('click', () => {
  hideAllScreens();
  startScreen.style.display = 'flex';
});

// ===== 버튼 이벤트 =====
btnScissor.addEventListener('click', () => playRound('scissor'));
btnRock.addEventListener('click', () => playRound('rock'));
btnPaper.addEventListener('click', () => playRound('paper'));

console.log('확률 가위바위보 게임 로딩 완료!');
