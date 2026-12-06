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

let cameraStream = null;
let photos = [];
let isCapturing = false;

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
  flash.classList.remove("active");
  // Restart the flash animation when each frame is captured.
  void flash.offsetWidth;
  flash.classList.add("active");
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

function renderReview() {
  photoStrip.replaceChildren();
  photos.forEach((photo, index) => {
    const image = document.createElement("img");
    image.src = photo;
    image.alt = `Photo ${index + 1} of 4`;
    photoStrip.append(image);
  });
}

startButton.addEventListener("click", async () => {
  if (startButton.disabled) return;
  startButton.disabled = true;
  landingScreen.classList.add("landing--entering");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  await wait(reducedMotion ? 0 : 800);
  showScreen(boothScreen);
  await startCamera();
});

takePhotosButton.addEventListener("click", takeFourPhotos);

retakeButton.addEventListener("click", async () => {
  photos = [];
  photoStrip.replaceChildren();
  shotStatus.textContent = "Ready when you are · 4 photos";
  showScreen(boothScreen);
  await startCamera();
});
