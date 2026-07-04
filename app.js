const videoElement = document.getElementById("inputVideo");
const canvasElement = document.getElementById("overlayCanvas");
const canvasCtx = canvasElement.getContext("2d");
const gestureName = document.getElementById("gestureName");
const confidenceText = document.getElementById("confidenceText");
const confidenceFill = document.getElementById("confidenceFill");
const memeCard = document.getElementById("memeCard");
const historyElement = document.getElementById("history");
const cameraStatus = document.getElementById("cameraStatus");
const randomButton = document.getElementById("randomButton");
const gestureStrip = document.getElementById("gestureStrip");
const coordTooltip = document.getElementById("coordTooltip");

const gestureLabels = {
  peace: { name: "Peace", icon: "✌️" },
  thumbsup: { name: "Thumbs Up", icon: "👍" },
  pointing: { name: "Pointing", icon: "👆" },
  callme: { name: "Call Me", icon: "🤙" },
  fist: { name: "Fist", icon: "✊" }
};

const memes = [
  { id: 1, name: "Hide the Pain Harold", gesture: "peace", url: "https://i.imgflip.com/gk5el.jpg" },
  { id: 2, name: "Leonardo Dicaprio Cheers", gesture: "thumbsup", url: "https://i.imgflip.com/39t1o.jpg" },
  { id: 3, name: "X, X Everywhere", gesture: "pointing", url: "https://i.imgflip.com/1ihzfe.jpg" },
  { id: 4, name: "Drake Hotline Bling", gesture: "callme", url: "https://i.imgflip.com/30b1gx.jpg" },
  { id: 5, name: "Success Kid", gesture: "fist", url: "https://i.imgflip.com/1bhk.jpg" }
];

const fingerTips = [4, 8, 12, 16, 20];
let activeGesture = null;
let stableGesture = null;
let stableFrames = 0;
let currentConfidence = 0;
let lastLandmarks = [];
let gestureHistory = [];
let audioContext = null;

gestureStrip.innerHTML = Object.entries(gestureLabels).map(([key, value]) => `
  <div class="gesture-tile" data-gesture="${key}">
    <span class="gesture-icon">${value.icon}</span>
    <span class="gesture-title">${value.name}</span>
  </div>
`).join("");

randomButton.addEventListener("click", () => {
  const meme = memes[Math.floor(Math.random() * memes.length)];
  showMeme(meme, true);
  updateHistory(meme.gesture);
  playChangeSound();
});

canvasElement.addEventListener("mousemove", (event) => {
  if (!lastLandmarks.length) {
    coordTooltip.style.display = "none";
    return;
  }

  const rect = canvasElement.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const nearest = fingerTips
    .map((index) => {
      const point = lastLandmarks[index];
      const px = (1 - point.x) * rect.width;
      const py = point.y * rect.height;
      return { index, point, distance: Math.hypot(px - x, py - y), px, py };
    })
    .sort((a, b) => a.distance - b.distance)[0];

  if (nearest && nearest.distance < 42) {
    coordTooltip.style.display = "block";
    coordTooltip.style.left = `${nearest.px + 12}px`;
    coordTooltip.style.top = `${nearest.py + 12}px`;
    coordTooltip.innerHTML = `Tip ${nearest.index}<br>x: ${nearest.point.x.toFixed(3)}<br>y: ${nearest.point.y.toFixed(3)}`;
  } else {
    coordTooltip.style.display = "none";
  }
});

canvasElement.addEventListener("mouseleave", () => {
  coordTooltip.style.display = "none";
});

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
}

function isFingerUp(landmarks, tip, pip) {
  return landmarks[tip].y < landmarks[pip].y - 0.025;
}

function isFingerCurled(landmarks, tip, pip, palm) {
  return landmarks[tip].y > landmarks[pip].y - 0.01 || distance(landmarks[tip], palm) < 0.23;
}

function thumbExtended(landmarks) {
  const wrist = landmarks[0];
  const indexBase = landmarks[5];
  const pinkyBase = landmarks[17];
  const palmWidth = Math.max(distance(indexBase, pinkyBase), 0.001);
  return distance(landmarks[4], wrist) > palmWidth * 1.05 && distance(landmarks[4], landmarks[9]) > palmWidth * 0.78;
}

function thumbUp(landmarks) {
  return thumbExtended(landmarks) && landmarks[4].y < landmarks[3].y && landmarks[4].y < landmarks[2].y;
}

function nearPalm(landmarks, tip) {
  const palm = landmarks[0];
  const palmScale = Math.max(distance(landmarks[0], landmarks[9]), 0.001);
  return distance(landmarks[tip], palm) < palmScale * 1.12;
}

function detectGesture(landmarks) {
  const palm = landmarks[0];
  const indexUp = isFingerUp(landmarks, 8, 6);
  const middleUp = isFingerUp(landmarks, 12, 10);
  const ringUp = isFingerUp(landmarks, 16, 14);
  const pinkyUp = isFingerUp(landmarks, 20, 18);
  const indexCurled = isFingerCurled(landmarks, 8, 6, palm);
  const middleCurled = isFingerCurled(landmarks, 12, 10, palm);
  const ringCurled = isFingerCurled(landmarks, 16, 14, palm);
  const pinkyCurled = isFingerCurled(landmarks, 20, 18, palm);
  const thumbIsExtended = thumbExtended(landmarks);
  const thumbIsUp = thumbUp(landmarks);
  const allNearPalm = fingerTips.every((tip) => nearPalm(landmarks, tip));
  const candidates = [];

  candidates.push({
    gesture: "peace",
    score: score([indexUp, middleUp, !ringUp || ringCurled, !pinkyUp || pinkyCurled, distance(landmarks[8], landmarks[12]) > 0.055])
  });
  candidates.push({
    gesture: "thumbsup",
    score: score([thumbIsUp, indexCurled, middleCurled, ringCurled, pinkyCurled])
  });
  candidates.push({
    gesture: "pointing",
    score: score([indexUp, !middleUp || middleCurled, !ringUp || ringCurled, !pinkyUp || pinkyCurled, !thumbIsExtended || distance(landmarks[4], landmarks[8]) < 0.24])
  });
  candidates.push({
    gesture: "callme",
    score: score([thumbIsExtended, pinkyUp || distance(landmarks[20], landmarks[0]) > distance(landmarks[18], landmarks[0]), indexCurled, middleCurled, ringCurled])
  });
  candidates.push({
    gesture: "fist",
    score: score([allNearPalm, indexCurled, middleCurled, ringCurled, pinkyCurled, !thumbIsExtended || nearPalm(landmarks, 4)])
  });

  const best = candidates.sort((a, b) => b.score - a.score)[0];
  return best.score >= 0.66 ? best : { gesture: null, score: best.score };
}

function score(checks) {
  return checks.filter(Boolean).length / checks.length;
}

function showMeme(meme, forced = false) {
  const label = gestureLabels[meme.gesture];
  const image = new Image();
  image.src = meme.url;
  image.alt = `${meme.name} meme for ${label.name}`;
  image.referrerPolicy = "no-referrer";
  image.onerror = () => {
    memeCard.innerHTML = `
      <div class="empty-state">Could not load ${meme.name} from the image host. Try refreshing or pick another meme.</div>
      <div class="meme-meta">
        <span>${label.icon} ${meme.name}</span>
        <span>Image blocked</span>
      </div>
    `;
  };

  memeCard.innerHTML = `
    <div class="meme-meta">
      <span>${label.icon} ${meme.name}</span>
      <span>${forced ? "Random pick" : label.name}</span>
    </div>
  `;
  memeCard.prepend(image);
}

function setActiveGesture(gesture, confidence) {
  const label = gesture ? gestureLabels[gesture] : null;
  currentConfidence = Math.round(confidence * 100);
  confidenceText.textContent = `${currentConfidence}%`;
  confidenceFill.style.width = `${currentConfidence}%`;

  document.querySelectorAll(".gesture-tile").forEach((tile) => {
    tile.classList.toggle("active", tile.dataset.gesture === gesture);
  });

  if (!label) {
    gestureName.textContent = "Show a hand";
    return;
  }

  gestureName.textContent = `${label.icon} ${label.name}`;

  if (gesture !== activeGesture) {
    activeGesture = gesture;
    const meme = memes.find((item) => item.gesture === gesture);
    if (meme) showMeme(meme);
    updateHistory(gesture);
    playChangeSound();
  }
}

function updateHistory(gesture) {
  gestureHistory = [gesture, ...gestureHistory.filter((item) => item !== gesture)].slice(0, 3);
  historyElement.innerHTML = gestureHistory.map((item) => {
    const label = gestureLabels[item];
    return `<span class="chip">${label.icon} ${label.name}</span>`;
  }).join("");
}

function playChangeSound() {
  try {
    audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(520, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(880, audioContext.currentTime + 0.08);
    gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.045, audioContext.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.12);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.13);
  } catch (error) {
    console.warn("Audio effect unavailable", error);
  }
}

function onResults(results) {
  const width = canvasElement.clientWidth;
  const height = canvasElement.clientHeight;
  if (canvasElement.width !== width || canvasElement.height !== height) {
    canvasElement.width = width;
    canvasElement.height = height;
  }

  canvasCtx.save();
  canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
  canvasCtx.scale(-1, 1);
  canvasCtx.translate(-canvasElement.width, 0);

  if (results.multiHandLandmarks && results.multiHandLandmarks.length) {
    const landmarks = results.multiHandLandmarks[0];
    lastLandmarks = landmarks;
    drawConnectors(canvasCtx, landmarks, HAND_CONNECTIONS, { color: "#28f7ff", lineWidth: 4 });
    drawLandmarks(canvasCtx, landmarks, { color: "#ff4fd8", lineWidth: 2, radius: 4 });
    const detected = detectGesture(landmarks);

    if (detected.gesture === stableGesture) {
      stableFrames += 1;
    } else {
      stableGesture = detected.gesture;
      stableFrames = 1;
    }

    setActiveGesture(stableFrames >= 3 ? detected.gesture : activeGesture, detected.score);
    cameraStatus.textContent = "Tracking live";
  } else {
    lastLandmarks = [];
    stableGesture = null;
    stableFrames = 0;
    setActiveGesture(null, 0);
    cameraStatus.textContent = "Searching hand";
  }

  canvasCtx.restore();
}

async function start() {
  try {
    const hands = new Hands({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
    });

    hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 1,
      minDetectionConfidence: 0.62,
      minTrackingConfidence: 0.55
    });

    hands.onResults(onResults);

    const camera = new Camera(videoElement, {
      onFrame: async () => {
        await hands.send({ image: videoElement });
      },
      width: 960,
      height: 720
    });

    await camera.start();
    cameraStatus.textContent = "Camera ready";
  } catch (error) {
    console.error(error);
    cameraStatus.textContent = "Camera blocked";
    gestureName.textContent = "Camera unavailable";
    memeCard.innerHTML = `<div class="empty-state">Allow webcam access and open this page from localhost or HTTPS so MediaPipe can track your hand.</div>`;
  }
}

start();
