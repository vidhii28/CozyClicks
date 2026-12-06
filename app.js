// Cozy Clicks keeps every captured image in memory on this device.
const landingScreen = document.querySelector("#landing-screen");
const boothScreen = document.querySelector("#booth-screen");
const reviewScreen = document.querySelector("#review-screen");
const startButton = document.querySelector("#start-button");
const takePhotosButton = document.querySelector("#take-photos-button");
const retakeButton = document.querySelector("#retake-button");
const video = document.querySelector("#camera-video");
const canvas = document.querySelector("#capture-canvas");
const countdown = document.querySelector("#countdown");
const flash = document.querySelector("#flash");
const cameraMessage = document.querySelector("#camera-message");
const shotStatus = document.querySelector("#shot-status");
const photoStrip = document.querySelector("#photo-strip");
const photoSlots = document.querySelectorAll(".progress-slot");

let cameraStream = null;
let photos = [];
let isCapturing = false;
let stripRenderId = 0;

// Switch between the three screens and keep the hidden screen out of view.
function showScreen(screen) {
  [landingScreen, boothScreen, reviewScreen].forEach((item) => {
    item.hidden = item !== screen;
  });
}

async function startCamera() {
  cameraMessage.hidden = true;
  takePhotosButton.disabled = true;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    cameraMessage.textContent = "This browser can't access a camera here. Open Cozy Clicks on localhost or a secure (https) connection and try again.";
    cameraMessage.hidden = false;
    return;
  }

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: "user" }
    });
    video.srcObject = cameraStream;
    await video.play();
    takePhotosButton.disabled = false;
  } catch (error) {
    cameraMessage.textContent = getCameraErrorMessage(error);
    cameraMessage.hidden = false;
  }
}

function getCameraErrorMessage(error) {
  if (error.name === "NotAllowedError" || error.name === "SecurityError") {
    return "Camera access was blocked. Allow camera permission in your browser settings, then tap Retake to try again.";
  }
  if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
    return "We couldn't find a camera on this device. Connect a camera and tap Retake to try again.";
  }
  return "We couldn't start your camera. Check that it's connected and not being used by another app, then tap Retake to try again.";
}

function stopCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
  }
  video.srcObject = null;
}

function wait(milliseconds) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

async function runCountdown() {
  countdown.hidden = false;
  for (const number of [3, 2, 1]) {
    countdown.textContent = number;
    await wait(1000);
  }
  countdown.hidden = true;
}

function capturePhoto() {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) return;

  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  // Mirror the canvas too, so the saved image matches the selfie preview.
  context.translate(width, 0);
  context.scale(-1, 1);
  context.drawImage(video, 0, 0, width, height);
  photos.push(canvas.toDataURL("image/jpeg", 0.92));
  showPhotoProgress(photos.length - 1, photos[photos.length - 1]);
  flash.classList.remove("active");
  // Restart the flash animation when each frame is captured.
  void flash.offsetWidth;
  flash.classList.add("active");
}

// Fill one small booth slot as each photo is taken.
function showPhotoProgress(index, photo) {
  const slot = photoSlots[index];
  if (!slot) return;
  slot.style.backgroundImage = `url("${photo}")`;
  slot.classList.add("filled");
}

async function takeFourPhotos() {
  if (isCapturing || !cameraStream) return;
  isCapturing = true;
  photos = [];
  takePhotosButton.disabled = true;

  for (let index = 0; index < 4; index += 1) {
    shotStatus.textContent = `Photo ${index + 1} of 4 · get cozy!`;
    await runCountdown();
    capturePhoto();
    if (index < 3) await wait(1000);
  }

  isCapturing = false;
  renderReview();
  stopCamera();
  showScreen(reviewScreen);
}

function loadPhoto(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = source;
  });
}

function drawPhotoCover(context, image, x, y, width, height) {
  const scale = Math.max(width / image.width, height / image.height);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  const cropX = (image.width - cropWidth) / 2;
  const cropY = (image.height - cropHeight) / 2;
  context.drawImage(image, cropX, cropY, cropWidth, cropHeight, x, y, width, height);
}

// Draw the printed scrapbook strip and fill its four photo progress slots.
async function renderReview() {
  const thisRender = ++stripRenderId;
  const loadedPhotos = await Promise.all(photos.map(loadPhoto));
  if (thisRender !== stripRenderId) return;

  const width = 420;
  const padding = 30;
  const photoWidth = width - padding * 2;
  const photoHeight = photoWidth * 0.75;
  const gap = 13;
  const footerHeight = 78;
  const top = 28;
  const height = top + loadedPhotos.length * photoHeight + Math.max(0, loadedPhotos.length - 1) * gap + footerHeight;
  const context = photoStrip.getContext("2d");
  photoStrip.width = width;
  photoStrip.height = height;

  context.fillStyle = "#FBF6EE";
  context.fillRect(0, 0, width, height);
  loadedPhotos.forEach((image, index) => {
    const y = top + index * (photoHeight + gap);
    context.save();
    context.filter = "sepia(0.13) saturate(0.92)";
    drawPhotoCover(context, image, padding, y, photoWidth, photoHeight);
    context.restore();
    context.strokeStyle = "rgba(74, 59, 50, 0.28)";
    context.lineWidth = 1;
    context.strokeRect(padding, y, photoWidth, photoHeight);

    showPhotoProgress(index, photos[index]);
  });

  context.strokeStyle = "#4A3B32";
  context.lineWidth = 2;
  context.strokeRect(1, 1, width - 2, height - 2);
  context.fillStyle = "#4A3B32";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = "32px Caveat, cursive";
  context.fillText("cozy clicks · vidhi.builds", width / 2, height - 39);
}

function clearReview() {
  stripRenderId += 1;
  photoStrip.getContext("2d").clearRect(0, 0, photoStrip.width, photoStrip.height);
  photoSlots.forEach((slot) => {
    slot.classList.remove("filled");
    slot.style.backgroundImage = "none";
  });
}

startButton.addEventListener("click", async () => {
  showScreen(boothScreen);
  await startCamera();
});

takePhotosButton.addEventListener("click", takeFourPhotos);

retakeButton.addEventListener("click", async () => {
  photos = [];
  clearReview();
  shotStatus.textContent = "Ready when you are · 4 photos";
  showScreen(boothScreen);
  await startCamera();
});
