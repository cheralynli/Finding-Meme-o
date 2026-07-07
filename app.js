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
  chinpoint: { name: "Chin Point", icon: "🤔" },
  callme: { name: "Call Me", icon: "🤙" },
  fist: { name: "Fist", icon: "✊" },
  openpalm: { name: "Open Palm", icon: "🖐️" },
  rock: { name: "Rock", icon: "🤘" },
  three: { name: "Three", icon: "3" },
  four: { name: "Four", icon: "4" },
  pinch: { name: "Pinch", icon: "👌" },
  heart: { name: "Heart", icon: "♡" },
  lshape: { name: "L Shape", icon: "L" },
  nosescrunch: { name: "Nose Scrunch", icon: "😤" },
  handshead: { name: "Hands on Head", icon: "🙆" }
};

const memes = [
  { id: 1, name: "Monkey Puppet", gesture: "peace", url: "https://i.imgflip.com/2gnnjh.jpg" },
  { id: 2, name: "Success Kid", gesture: "thumbsup", url: "https://i.imgflip.com/1bhk.jpg" },
  { id: 3, name: "Pointing Up Monkey", gesture: "pointing", url: "assets/pointing-up-monkey.gif" },
  { id: 4, name: "Thinking Monkey", gesture: "chinpoint", url: "assets/thinking-monkey.jpeg" },
  { id: 5, name: "Drake Hotline Bling", gesture: "callme", url: "https://i.imgflip.com/30b1gx.jpg" },
  { id: 6, name: "Success Kid", gesture: "fist", url: "https://i.imgflip.com/1bhk.jpg" },
  { id: 7, name: "Bernie Asking", gesture: "openpalm", url: "https://i.imgflip.com/3oevdk.jpg" },
  { id: 8, name: "Two Buttons", gesture: "rock", url: "https://i.imgflip.com/1g8my4.jpg" },
  { id: 9, name: "Is This A Pigeon", gesture: "three", url: "https://i.imgflip.com/1o00in.jpg" },
  { id: 10, name: "Oprah You Get A", gesture: "four", url: "https://i.imgflip.com/gtj5t.jpg" },
  { id: 11, name: "Roll Safe Think About It", gesture: "pinch", url: "https://i.imgflip.com/1h7in3.jpg" },
  { id: 12, name: "Look At Me", gesture: "lshape", url: "https://i.imgflip.com/hmt3v.jpg" },
  { id: 13, name: "Nose Scrunch Face", gesture: "nosescrunch", url: "assets/scrunch-face.jpg" },
  { id: 14, name: "Finger Heart Panda", gesture: "heart", url: "assets/finger-heart-panda.jpg" },
  { id: 15, name: "Hands on Head Panda", gesture: "handshead", url: "assets/hands-on-head-panda.jpeg" }
];

const fingerTips = [4, 8, 12, 16, 20];
let activeGesture = null;
let stableGesture = null;
let stableFrames = 0;
let currentConfidence = 0;
let lastLandmarks = [];
let latestExpression = { gesture: null, score: 0 };
let latestFaceLandmarks = null;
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

function thumbNearIndex(landmarks) {
  return distance(landmarks[4], landmarks[8]) < Math.max(distance(landmarks[5], landmarks[17]), 0.001) * 0.72;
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
  const thumbIsNearIndex = thumbNearIndex(landmarks);
  const palmWidth = Math.max(distance(landmarks[5], landmarks[17]), 0.001);
  const thumbIndexDistance = distance(landmarks[4], landmarks[8]);
  const indexExtension = distance(landmarks[8], landmarks[6]);
  const thumbIndexTouching = thumbIndexDistance < palmWidth * 0.52;
  const indexBentForHeart = !indexUp || indexExtension < palmWidth * 0.58;
  const supportingFingersCurled = [middleCurled, ringCurled, pinkyCurled].filter(Boolean).length;
  const allNearPalm = fingerTips.every((tip) => nearPalm(landmarks, tip));
  const heartScore = score([thumbIndexTouching, indexBentForHeart, supportingFingersCurled >= 2, thumbIndexDistance < 0.12, !middleUp || middleCurled, !ringUp || ringCurled]);
  const candidates = [];

  if (heartScore >= 0.84) {
    return { gesture: "heart", score: heartScore };
  }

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
    score: score([indexUp, indexExtension > palmWidth * 0.48, middleCurled, ringCurled, pinkyCurled, thumbIndexDistance > palmWidth * 0.68, distance(landmarks[8], landmarks[0]) > distance(landmarks[6], landmarks[0])])
  });
  candidates.push({
    gesture: "callme",
    score: score([thumbIsExtended, pinkyUp || distance(landmarks[20], landmarks[0]) > distance(landmarks[18], landmarks[0]), indexCurled, middleCurled, ringCurled])
  });
  candidates.push({
    gesture: "fist",
    score: score([allNearPalm, indexCurled, middleCurled, ringCurled, pinkyCurled, !thumbIsExtended || nearPalm(landmarks, 4)])
  });
  candidates.push({
    gesture: "openpalm",
    score: score([indexUp, middleUp, ringUp, pinkyUp, thumbIsExtended])
  });
  candidates.push({
    gesture: "rock",
    score: score([indexUp, !middleUp || middleCurled, !ringUp || ringCurled, pinkyUp, distance(landmarks[8], landmarks[20]) > 0.12])
  });
  candidates.push({
    gesture: "three",
    score: score([indexUp, middleUp, ringUp, !pinkyUp || pinkyCurled, !thumbIsExtended || thumbIsNearIndex])
  });
  candidates.push({
    gesture: "four",
    score: score([indexUp, middleUp, ringUp, pinkyUp, !thumbIsExtended || thumbIsNearIndex])
  });
  candidates.push({
    gesture: "pinch",
    score: score([thumbIsNearIndex, middleUp, ringUp, pinkyUp, distance(landmarks[4], landmarks[8]) < 0.08])
  });
  candidates.push({
    gesture: "heart",
    score: heartScore >= 0.84 ? heartScore : 0
  });
  candidates.push({
    gesture: "lshape",
    score: score([thumbIsExtended, indexUp, middleCurled, ringCurled, pinkyCurled, distance(landmarks[4], landmarks[8]) > 0.18])
  });

  const best = candidates.sort((a, b) => b.score - a.score)[0];
  return best.score >= 0.66 ? best : { gesture: null, score: best.score };
}

function ratioDistance(landmarks, a, b, scale) {
  return distance(landmarks[a], landmarks[b]) / Math.max(scale, 0.001);
}

function detectFaceExpression(faceLandmarks) {
  if (!faceLandmarks || !faceLandmarks.length) {
    return { gesture: null, score: 0 };
  }

  const faceWidth = distance(faceLandmarks[234], faceLandmarks[454]);
  const leftEyeOpen = ratioDistance(faceLandmarks, 159, 145, faceWidth);
  const rightEyeOpen = ratioDistance(faceLandmarks, 386, 374, faceWidth);
  const eyeSquint = (leftEyeOpen + rightEyeOpen) / 2;
  const mouthOpen = ratioDistance(faceLandmarks, 13, 14, faceWidth);
  const mouthWidth = ratioDistance(faceLandmarks, 61, 291, faceWidth);
  const noseWrinkle = ratioDistance(faceLandmarks, 6, 168, faceWidth);
  const lipsPuckered = mouthWidth < 0.32 && mouthOpen < 0.026;

  const scrunchScore = score([
    eyeSquint < 0.023,
    lipsPuckered,
    mouthWidth < 0.32,
    noseWrinkle < 0.085,
    faceLandmarks[1].y > faceLandmarks[6].y
  ]);

  return scrunchScore >= 1
    ? { gesture: "nosescrunch", score: Math.min(0.98, scrunchScore) }
    : { gesture: null, score: scrunchScore };
}

function detectHandsOnHead(handSets) {
  if (!latestFaceLandmarks || !handSets || handSets.length < 2) {
    return { gesture: null, score: 0 };
  }

  const faceWidth = distance(latestFaceLandmarks[234], latestFaceLandmarks[454]);
  const faceHeight = distance(latestFaceLandmarks[10], latestFaceLandmarks[152]);
  const upperFaceY = latestFaceLandmarks[168].y;
  const headTargets = [10, 21, 54, 67, 103, 251, 284, 297, 332, 127, 356];

  const handNearHead = (handLandmarks) => {
    const handPoints = [0, 4, 8, 12, 16, 20];
    const closest = Math.min(...handPoints.flatMap((handIndex) =>
      headTargets.map((faceIndex) => distance(handLandmarks[handIndex], latestFaceLandmarks[faceIndex]))
    ));
    const highestPoint = Math.min(...handPoints.map((handIndex) => handLandmarks[handIndex].y));

    return score([
      closest < faceWidth * 0.58,
      highestPoint < upperFaceY + faceHeight * 0.18,
      handLandmarks[0].y < latestFaceLandmarks[152].y
    ]);
  };

  const sortedHands = handSets
    .map((handLandmarks) => handNearHead(handLandmarks))
    .sort((a, b) => b - a);
  const handsHeadScore = (sortedHands[0] + sortedHands[1]) / 2;

  return handsHeadScore >= 0.72
    ? { gesture: "handshead", score: Math.min(0.98, handsHeadScore) }
    : { gesture: null, score: handsHeadScore };
}

function detectChinPoint(handSets) {
  if (!latestFaceLandmarks || !handSets || !handSets.length) {
    return { gesture: null, score: 0 };
  }

  const faceWidth = distance(latestFaceLandmarks[234], latestFaceLandmarks[454]);
  const faceBottom = latestFaceLandmarks[152].y;
  const faceCenter = latestFaceLandmarks[1].y;
  const chinTargets = [13, 14, 17, 18, 152, 200];

  const handScore = (handLandmarks) => {
    const palm = handLandmarks[0];
    const indexNearChin = Math.min(...chinTargets.map((faceIndex) =>
      distance(handLandmarks[8], latestFaceLandmarks[faceIndex])
    ));
    const middleCurled = isFingerCurled(handLandmarks, 12, 10, palm);
    const ringCurled = isFingerCurled(handLandmarks, 16, 14, palm);
    const pinkyCurled = isFingerCurled(handLandmarks, 20, 18, palm);

    return score([
      indexNearChin < faceWidth * 0.38,
      handLandmarks[8].y > faceCenter,
      handLandmarks[8].y < faceBottom + faceWidth * 0.28,
      middleCurled,
      ringCurled,
      pinkyCurled
    ]);
  };

  const chinPointScore = Math.max(...handSets.map((handLandmarks) => handScore(handLandmarks)));

  return chinPointScore >= 0.75
    ? { gesture: "chinpoint", score: Math.min(0.98, chinPointScore) }
    : { gesture: null, score: chinPointScore };
}

function onFaceResults(results) {
  latestFaceLandmarks = results.multiFaceLandmarks && results.multiFaceLandmarks.length
    ? results.multiFaceLandmarks[0]
    : null;
  latestExpression = latestFaceLandmarks
    ? detectFaceExpression(latestFaceLandmarks)
    : { gesture: null, score: 0 };
}

function score(checks) {
  return checks.filter(Boolean).length / checks.length;
}

function showMeme(meme) {
  const label = gestureLabels[meme.gesture];
  const image = new Image();
  image.src = meme.url;
  image.alt = `${meme.name} meme for ${label.name}`;
  image.referrerPolicy = "no-referrer";
  image.onerror = () => {
    memeCard.innerHTML = `
      <div class="empty-state">Could not load ${meme.name} from the image host. Try refreshing or pick another meme.</div>
    `;
  };

  memeCard.replaceChildren(image);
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

  if (results.multiHandLandmarks && results.multiHandLandmarks.length) {
    const landmarks = results.multiHandLandmarks[0];
    lastLandmarks = landmarks;
    results.multiHandLandmarks.forEach((handLandmarks) => {
      drawConnectors(canvasCtx, handLandmarks, HAND_CONNECTIONS, { color: "#28f7ff", lineWidth: 4 });
      drawLandmarks(canvasCtx, handLandmarks, { color: "#ff4fd8", lineWidth: 2, radius: 4 });
    });
    const handsHeadDetected = detectHandsOnHead(results.multiHandLandmarks);
    const chinPointDetected = detectChinPoint(results.multiHandLandmarks);
    const handDetected = detectGesture(landmarks);
    const detected = handsHeadDetected.gesture && handsHeadDetected.score >= 0.72
      ? handsHeadDetected
      : chinPointDetected.gesture && chinPointDetected.score >= 0.75
      ? chinPointDetected
      : latestExpression.gesture && latestExpression.score >= 0.98
      ? latestExpression
      : handDetected;

    if (detected.gesture === stableGesture) {
      stableFrames += 1;
    } else {
      stableGesture = detected.gesture;
      stableFrames = 1;
    }

    setActiveGesture(stableFrames >= 3 ? detected.gesture : activeGesture, detected.score);
    cameraStatus.textContent = handsHeadDetected.gesture || chinPointDetected.gesture ? "Tracking hands + face" : latestExpression.gesture && latestExpression.score >= 0.98 ? "Tracking face" : "Tracking live";
  } else {
    lastLandmarks = [];
    if (latestExpression.gesture && latestExpression.score >= 0.98) {
      if (latestExpression.gesture === stableGesture) {
        stableFrames += 1;
      } else {
        stableGesture = latestExpression.gesture;
        stableFrames = 1;
      }
      setActiveGesture(stableFrames >= 6 ? latestExpression.gesture : activeGesture, latestExpression.score);
      cameraStatus.textContent = "Tracking face";
    } else {
      stableGesture = null;
      stableFrames = 0;
      setActiveGesture(null, 0);
      cameraStatus.textContent = "Searching hand";
    }
  }

  canvasCtx.restore();
}

async function start() {
  try {
    const hands = new Hands({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
    });
    const faceMesh = new FaceMesh({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
    });

    hands.setOptions({
      maxNumHands: 2,
      modelComplexity: 1,
      minDetectionConfidence: 0.62,
      minTrackingConfidence: 0.55
    });

    hands.onResults(onResults);
    faceMesh.setOptions({
      maxNumFaces: 1,
      refineLandmarks: true,
      minDetectionConfidence: 0.55,
      minTrackingConfidence: 0.5
    });
    faceMesh.onResults(onFaceResults);

    const camera = new Camera(videoElement, {
      onFrame: async () => {
        await faceMesh.send({ image: videoElement });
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
