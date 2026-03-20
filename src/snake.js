import { createInitialState, queueDirection, stepGame } from './gameLogic.js';

const CELL_SIZE = 20;
const TICK_MS = 130;

const canvas = document.getElementById('game-board');
const context = canvas.getContext('2d');
const scoreEl = document.getElementById('score-value');
const highScoreEl = document.getElementById('high-score-value');
const stateEl = document.getElementById('game-state');
const restartButton = document.getElementById('restart-button');
const pauseButton = document.getElementById('pause-button');
const controlButtons = document.querySelectorAll('[data-direction]');

let gameState = createInitialState(20);
let tickHandle = null;
const HIGH_SCORE_KEY = 'classic-snake-high-score';

function readHighScore() {
  try {
    const value = Number(localStorage.getItem(HIGH_SCORE_KEY) || '0');
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

function writeHighScore(value) {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(value));
  } catch {
    // Ignore storage failures.
  }
}

function drawGrid() {
  // Dark background fill
  context.fillStyle = '#0a1a2a';
  context.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle grid dots
  context.fillStyle = 'rgba(0, 180, 255, 0.12)';
  for (let i = 0; i <= gameState.gridSize; i += 1) {
    for (let j = 0; j <= gameState.gridSize; j += 1) {
      context.beginPath();
      context.arc(i * CELL_SIZE, j * CELL_SIZE, 1, 0, Math.PI * 2);
      context.fill();
    }
  }
}

function drawObstacle(x, y) {
  const cx = x * CELL_SIZE + CELL_SIZE / 2;
  const cy = y * CELL_SIZE + CELL_SIZE / 2;
  const r = CELL_SIZE * 0.14;

  context.fillStyle = '#2a4a5a';
  context.beginPath();
  context.arc(cx - 4, cy + 1, r * 1.2, 0, Math.PI * 2);
  context.arc(cx + 1, cy - 3, r * 1.4, 0, Math.PI * 2);
  context.arc(cx + 4, cy + 2, r, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = '#1a3a4a';
  context.beginPath();
  context.arc(cx - 3, cy, r, 0, Math.PI * 2);
  context.arc(cx + 2, cy - 2, r * 1.1, 0, Math.PI * 2);
  context.fill();
}

function drawApple(x, y) {
  const cx = x * CELL_SIZE + CELL_SIZE / 2;
  const cy = y * CELL_SIZE + CELL_SIZE / 2 + 1;
  const r = CELL_SIZE * 0.35;

  // Glow effect
  context.shadowColor = '#ffaa00';
  context.shadowBlur = 10;

  // Golden cherry - two spheres
  const grad = context.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, r * 1.3);
  grad.addColorStop(0, '#ffe066');
  grad.addColorStop(0.6, '#ffaa00');
  grad.addColorStop(1, '#cc7700');
  context.fillStyle = grad;
  context.beginPath();
  context.arc(cx - r * 0.35, cy, r, 0, Math.PI * 2);
  context.arc(cx + r * 0.35, cy, r, 0, Math.PI * 2);
  context.fill();

  context.shadowBlur = 0;

  // Stem
  context.strokeStyle = '#88cc44';
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(cx, cy - r * 0.8);
  context.quadraticCurveTo(cx + 3, cy - r * 1.8, cx + 6, cy - r * 1.6);
  context.stroke();

  // Sparkle highlight
  context.fillStyle = 'rgba(255, 255, 255, 0.7)';
  context.beginPath();
  context.arc(cx - r * 0.3, cy - r * 0.3, r * 0.2, 0, Math.PI * 2);
  context.fill();
}

function drawSnakeBody(segment, index, length) {
  const cx = segment.x * CELL_SIZE + CELL_SIZE / 2;
  const cy = segment.y * CELL_SIZE + CELL_SIZE / 2;
  const taper = index / Math.max(1, length - 1);
  const radius = CELL_SIZE * (0.38 - taper * 0.13);

  // Cyan-to-blue gradient along body
  const t = index / Math.max(1, length - 1);
  const r = Math.round(0 + t * 40);
  const g = Math.round(220 - t * 80);
  const b = Math.round(255 - t * 30);

  // Glow
  context.shadowColor = `rgb(${r}, ${g}, ${b})`;
  context.shadowBlur = 8;

  context.fillStyle = `rgb(${r}, ${g}, ${b})`;
  context.beginPath();
  context.arc(cx, cy, radius, 0, Math.PI * 2);
  context.fill();

  context.shadowBlur = 0;

  // Bright inner highlight
  context.fillStyle = `rgba(180, 255, 255, 0.3)`;
  context.beginPath();
  context.arc(cx - radius * 0.2, cy - radius * 0.25, radius * 0.35, 0, Math.PI * 2);
  context.fill();
}

function drawSnakeHead(segment, direction) {
  const cx = segment.x * CELL_SIZE + CELL_SIZE / 2;
  const cy = segment.y * CELL_SIZE + CELL_SIZE / 2;
  const eyeOffset = CELL_SIZE * 0.18;
  const eyeRadius = 2.2;
  const noseOffset = CELL_SIZE * 0.28;
  const headRadius = CELL_SIZE * 0.45;

  // Head glow
  context.shadowColor = '#00ddff';
  context.shadowBlur = 12;

  // Head gradient
  const headGrad = context.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, headRadius);
  headGrad.addColorStop(0, '#66ffff');
  headGrad.addColorStop(0.5, '#00ccee');
  headGrad.addColorStop(1, '#0088aa');
  context.fillStyle = headGrad;
  context.beginPath();
  context.arc(cx, cy, headRadius, 0, Math.PI * 2);
  context.fill();

  context.shadowBlur = 0;

  let eyes = [];
  if (direction === 'UP') {
    eyes = [
      { x: cx - eyeOffset, y: cy - eyeOffset },
      { x: cx + eyeOffset, y: cy - eyeOffset }
    ];
  } else if (direction === 'DOWN') {
    eyes = [
      { x: cx - eyeOffset, y: cy + eyeOffset },
      { x: cx + eyeOffset, y: cy + eyeOffset }
    ];
  } else if (direction === 'LEFT') {
    eyes = [
      { x: cx - eyeOffset, y: cy - eyeOffset },
      { x: cx - eyeOffset, y: cy + eyeOffset }
    ];
  } else {
    eyes = [
      { x: cx + eyeOffset, y: cy - eyeOffset },
      { x: cx + eyeOffset, y: cy + eyeOffset }
    ];
  }

  // Glowing white eyes
  context.shadowColor = '#ffffff';
  context.shadowBlur = 4;
  context.fillStyle = '#ffffff';
  eyes.forEach((eye) => {
    context.beginPath();
    context.arc(eye.x, eye.y, eyeRadius, 0, Math.PI * 2);
    context.fill();
  });
  context.shadowBlur = 0;

  // Dark pupils
  context.fillStyle = '#0a1a2a';
  eyes.forEach((eye) => {
    context.beginPath();
    context.arc(eye.x, eye.y, eyeRadius * 0.45, 0, Math.PI * 2);
    context.fill();
  });

  // Forked tongue (red-orange)
  context.strokeStyle = '#ff4444';
  context.lineWidth = 1.4;
  context.beginPath();
  if (direction === 'UP') {
    context.moveTo(cx, cy - noseOffset);
    context.lineTo(cx - 3, cy - noseOffset - 4);
    context.moveTo(cx, cy - noseOffset);
    context.lineTo(cx + 3, cy - noseOffset - 4);
  } else if (direction === 'DOWN') {
    context.moveTo(cx, cy + noseOffset);
    context.lineTo(cx - 3, cy + noseOffset + 4);
    context.moveTo(cx, cy + noseOffset);
    context.lineTo(cx + 3, cy + noseOffset + 4);
  } else if (direction === 'LEFT') {
    context.moveTo(cx - noseOffset, cy);
    context.lineTo(cx - noseOffset - 4, cy - 3);
    context.moveTo(cx - noseOffset, cy);
    context.lineTo(cx - noseOffset - 4, cy + 3);
  } else {
    context.moveTo(cx + noseOffset, cy);
    context.lineTo(cx + noseOffset + 4, cy - 3);
    context.moveTo(cx + noseOffset, cy);
    context.lineTo(cx + noseOffset + 4, cy + 3);
  }
  context.stroke();
}

function render() {
  context.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  gameState.obstacles.forEach((obstacle) => {
    drawObstacle(obstacle.x, obstacle.y);
  });

  if (gameState.food) {
    drawApple(gameState.food.x, gameState.food.y);
  }

  gameState.snake.forEach((segment, index) => {
    if (index === 0) {
      drawSnakeHead(segment, gameState.direction);
    } else {
      drawSnakeBody(segment, index, gameState.snake.length);
    }
  });

  scoreEl.textContent = String(gameState.score);
  const storedHighScore = readHighScore();
  const highScore = Math.max(storedHighScore, gameState.score);
  if (highScore > storedHighScore) {
    writeHighScore(highScore);
  }
  highScoreEl.textContent = String(highScore);

  if (gameState.gameOver) {
    stateEl.textContent = 'Game over';
  } else if (gameState.paused) {
    stateEl.textContent = 'Paused';
  } else {
    stateEl.textContent = 'Running';
  }

  pauseButton.textContent = gameState.paused ? 'Resume' : 'Pause';
}

function setDirection(direction) {
  gameState = {
    ...gameState,
    pendingDirection: queueDirection(gameState, direction)
  };
}

function tick() {
  gameState = stepGame(gameState);

  if (gameState.food === null && !gameState.gameOver) {
    gameState = {
      ...gameState,
      gameOver: true
    };
    stateEl.textContent = 'You win';
  }

  render();
}

function startLoop() {
  if (tickHandle) {
    clearInterval(tickHandle);
  }

  tickHandle = setInterval(() => {
    if (!gameState.gameOver && !gameState.paused) {
      tick();
    }
  }, TICK_MS);
}

function restart() {
  gameState = createInitialState(20);
  render();
}

const keyToDirection = {
  ArrowUp: 'UP',
  ArrowDown: 'DOWN',
  ArrowLeft: 'LEFT',
  ArrowRight: 'RIGHT',
  w: 'UP',
  a: 'LEFT',
  s: 'DOWN',
  d: 'RIGHT',
  W: 'UP',
  A: 'LEFT',
  S: 'DOWN',
  D: 'RIGHT'
};

window.addEventListener('keydown', (event) => {
  const direction = keyToDirection[event.key];
  if (!direction) {
    return;
  }

  event.preventDefault();

  if (gameState.gameOver) {
    restart();
  }

  setDirection(direction);
});

restartButton.addEventListener('click', restart);

pauseButton.addEventListener('click', () => {
  if (gameState.gameOver) {
    return;
  }

  gameState = {
    ...gameState,
    paused: !gameState.paused
  };
  render();
});

controlButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const direction = button.dataset.direction;
    if (direction) {
      if (gameState.gameOver) {
        restart();
      }
      setDirection(direction);
    }
  });
});

render();
startLoop();
