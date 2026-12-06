// Cozy Clicks keeps every captured image in memory on this device.
const landingScreen = document.querySelector("#landing-screen");
const pickScreen = document.querySelector("#pick-screen");
const boothScreen = document.querySelector("#booth-screen");
const developingScreen = document.querySelector("#developing-screen");
const reviewScreen = document.querySelector("#review-screen");
const startButton = document.querySelector("#start-button");
const pickPreview = document.querySelector("#pick-strip-preview");
const pickPreviewArea = document.querySelector("#pick-preview-area");
const designDots = document.querySelector("#design-dots");
const previousDesignButton = document.querySelector("#previous-design");
const nextDesignButton = document.querySelector("#next-design");
const selectStripButton = document.querySelector("#select-strip-button");
const takePhotosButton = document.querySelector("#take-photos-button");
const retakeButton = document.querySelector("#retake-button");
const changeStripButton = document.querySelector("#change-strip-button");
const saveStripButton = document.querySelector("#save-strip-button");
const video = document.querySelector("#camera-video");
const canvas = document.querySelector("#capture-canvas");
const countdown = document.querySelector("#countdown");
const flash = document.querySelector("#flash");
const cameraMessage = document.querySelector("#camera-message");
const shotStatus = document.querySelector("#shot-status");
const photoStrip = document.querySelector("#photo-strip");
const developingStrip = document.querySelector("#develop-strip");
const developCountdown = document.querySelector("#develop-countdown");
const photoSlots = document.querySelectorAll(".progress-slot");
const filterToggles = document.querySelectorAll(".lever-switch");

let cameraStream = null;
let photos = [];
let isCapturing = false;
let stripRenderId = 0;
let isBlackAndWhite = false;
let selectedDesign = stripDesigns[0];
let previewDesignIndex = 0;
let pointerStartX = null;
const stripDrawVersions = new WeakMap();

// Switch between the screens and keep the hidden screen out of view.
function showScreen(screen) {
  [landingScreen, pickScreen, boothScreen, developingScreen, reviewScreen].forEach((item) => {
    item.hidden = item !== screen;
  });
}

function openDesignPicker() {
  previewDesignIndex = stripDesigns.indexOf(selectedDesign);
  renderDesignPicker(0);
  showScreen(pickScreen);
}

function renderDesignPicker(direction) {
  const design = stripDesigns[previewDesignIndex];
  pickPreview.classList.remove("slide-left", "slide-right");
  if (direction) {
    void pickPreview.offsetWidth;
    pickPreview.classList.add(direction > 0 ? "slide-left" : "slide-right");
  }
  drawStrip(pickPreview, design, [], isBlackAndWhite ? "bw" : "color");

  designDots.replaceChildren();
  stripDesigns.forEach((item, index) => {
    const dot = document.createElement("span");
    dot.className = index === previewDesignIndex ? "design-dot active" : "design-dot";
    dot.setAttribute("aria-hidden", "true");
    designDots.append(dot);
  });
}

function cycleDesign(direction) {
  previewDesignIndex = (previewDesignIndex + direction + stripDesigns.length) % stripDesigns.length;
  renderDesignPicker(direction);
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

// Let the paper develop for five seconds before showing the finished strip.
async function runDevelopingScreen() {
  await drawStrip(developingStrip, selectedDesign, photos, isBlackAndWhite ? "bw" : "color");
  showScreen(developingScreen);
  for (let seconds = 5; seconds >= 1; seconds -= 1) {
    developCountdown.textContent = `ready in ${seconds}`;
    await wait(1000);
  }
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

function applyProgressDesign() {
  photoSlots.forEach((slot) => {
    slot.style.backgroundColor = selectedDesign.background;
    slot.style.borderColor = selectedDesign.border;
    slot.style.borderStyle = selectedDesign.slotBorderStyle;
  });
}

async function takeFourPhotos() {
  if (isCapturing || !cameraStream) return;
  isCapturing = true;
  photos = [];
  shotStatus.hidden = true;
  takePhotosButton.disabled = true;

  for (let index = 0; index < 4; index += 1) {
    shotStatus.textContent = `Photo ${index + 1} of 4 · get cozy!`;
    await runCountdown();
    capturePhoto();
    if (index < 3) await wait(1000);
  }

  isCapturing = false;
  await runDevelopingScreen();
  await renderReview();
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

// Draw the tape into the strip so the preview and download stay identical.
function drawWashiTape(context, centerX, centerY) {
  context.save();
  context.translate(centerX, centerY);
  context.rotate(-0.035);
  context.fillStyle = "rgba(242, 217, 160, 0.82)";
  context.fillRect(-70, -13, 140, 26);
  context.beginPath();
  context.rect(-70, -13, 140, 26);
  context.clip();
  context.strokeStyle = "rgba(255, 255, 255, 0.3)";
  context.lineWidth = 3;
  for (let x = -84; x < 84; x += 14) {
    context.beginPath();
    context.moveTo(x, -16);
    context.lineTo(x + 20, 16);
    context.stroke();
  }
  context.restore();
}

// Draw small margin decorations without entering the photo area.
function drawMarginDecoration(context, type, x, y, color) {
  context.save();
  context.translate(x, y);
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = 2.5;
  context.lineCap = "round";
  context.lineJoin = "round";

  if (type === "hearts") {
    context.beginPath();
    context.moveTo(0, 7);
    context.bezierCurveTo(-16, -2, -8, -13, 0, -5);
    context.bezierCurveTo(8, -13, 16, -2, 0, 7);
    context.fill();
  } else if (type === "stars" || type === "sparkles") {
    context.beginPath();
    context.moveTo(0, -9);
    context.lineTo(2.5, -2.5);
    context.lineTo(9, 0);
    context.lineTo(2.5, 2.5);
    context.lineTo(0, 9);
    context.lineTo(-2.5, 2.5);
    context.lineTo(-9, 0);
    context.lineTo(-2.5, -2.5);
    context.closePath();
    if (type === "stars") context.fill();
    else context.stroke();
  } else if (type === "leaves") {
    context.beginPath();
    context.moveTo(-7, 7);
    context.quadraticCurveTo(0, 0, 7, -7);
    context.stroke();
    context.beginPath();
    context.ellipse(-4, 1, 3, 6, -0.7, 0, Math.PI * 2);
    context.ellipse(4, -5, 3, 6, 0.7, 0, Math.PI * 2);
    context.fill();
  } else if (type === "dots") {
    context.beginPath();
    context.arc(0, 0, 3, 0, Math.PI * 2);
    context.fill();
  }

  context.restore();
}

function drawStripDecorations(context, design, width) {
  const type = design.decoration;
  if (type === "none") return;
  const colorByType = {
    hearts: "#D69D9D",
    leaves: "#829276",
    stars: "#C8A75F",
    sparkles: "#FBF6EE"
  };
  const color = colorByType[type] || design.border;
  const marks = [250, 620, 990, 1360, 1730];
  marks.forEach((y, index) => {
    drawMarginDecoration(context, type, 22, y, color);
    drawMarginDecoration(context, type, width - 22, y + (index % 2 ? 32 : -24), color);
  });
}

// One renderer keeps picker previews, review strips, and downloads consistent.
async function drawStrip(targetCanvas, design, photoSources, filter) {
  const drawVersion = (stripDrawVersions.get(targetCanvas) || 0) + 1;
  stripDrawVersions.set(targetCanvas, drawVersion);
  const sources = Array.from({ length: 4 }, (_, index) => photoSources[index] || null);
  const loadedPhotos = await Promise.all(sources.map((source) => source ? loadPhoto(source) : null));
  if (stripDrawVersions.get(targetCanvas) !== drawVersion) return;

  const width = 600;
  const padding = 48;
  const photoWidth = width - padding * 2;
  const photoHeight = photoWidth * 0.75;
  const gap = 60;
  const top = 72;
  const bottomPadding = 156;
  const height = top + loadedPhotos.length * photoHeight + (loadedPhotos.length - 1) * gap + bottomPadding;
  const context = targetCanvas.getContext("2d");
  targetCanvas.width = width;
  targetCanvas.height = height;

  context.fillStyle = design.background;
  context.fillRect(0, 0, width, height);
  drawWashiTape(context, width / 2, 27);
  drawStripDecorations(context, design, width);

  loadedPhotos.forEach((image, index) => {
    const y = top + index * (photoHeight + gap);
    if (image) {
      context.save();
      context.filter = filter === "bw" ? "grayscale(1) contrast(1.12)" : "sepia(0.13) saturate(0.92)";
      drawPhotoCover(context, image, padding, y, photoWidth, photoHeight);
      context.restore();
    } else {
      context.fillStyle = "#FBF6EE";
      context.fillRect(padding, y, photoWidth, photoHeight);
    }
    context.strokeStyle = design.border;
    context.lineWidth = Math.max(1, design.borderWidth);
    if (design.slotBorderStyle === "dashed") context.setLineDash([10, 8]);
    else if (design.slotBorderStyle === "dotted") context.setLineDash([2, 7]);
    else context.setLineDash([]);
    context.strokeRect(padding, y, photoWidth, photoHeight);
  });

  context.setLineDash([]);
  context.strokeStyle = design.border;
  context.lineWidth = design.borderWidth;
  context.strokeRect(1, 1, width - 2, height - 2);
}

// Draw the selected design with the current photos and filter.
async function renderReview() {
  const thisRender = ++stripRenderId;
  saveStripButton.disabled = true;
  await drawStrip(photoStrip, selectedDesign, photos, isBlackAndWhite ? "bw" : "color");
  if (thisRender !== stripRenderId) return;
  photos.forEach((photo, index) => showPhotoProgress(index, photo));
  saveStripButton.disabled = false;
}

// Keep the booth preview and both toggles in sync with the current filter.
function setPhotoFilter(blackAndWhite) {
  isBlackAndWhite = blackAndWhite;
  filterToggles.forEach((toggle) => {
    toggle.setAttribute("aria-checked", String(!isBlackAndWhite));
    toggle.setAttribute("aria-label", isBlackAndWhite ? "Black and white photo mode" : "Color photo mode");
    toggle.closest(".filter-control").dataset.mode = isBlackAndWhite ? "bw" : "color";
  });
  video.classList.toggle("video-bw", isBlackAndWhite);
  if (!reviewScreen.hidden && photos.length) renderReview();
}

function clearReview() {
  stripRenderId += 1;
  saveStripButton.disabled = true;
  photoStrip.getContext("2d").clearRect(0, 0, photoStrip.width, photoStrip.height);
  photoSlots.forEach((slot) => {
    slot.classList.remove("filled");
    slot.style.backgroundImage = "none";
  });
  applyProgressDesign();
}

startButton.addEventListener("click", async () => {
  openDesignPicker();
});

previousDesignButton.addEventListener("click", () => cycleDesign(-1));
nextDesignButton.addEventListener("click", () => cycleDesign(1));

selectStripButton.addEventListener("click", async () => {
  selectedDesign = stripDesigns[previewDesignIndex];
  applyProgressDesign();
  if (photos.length === 4) {
    await renderReview();
    showScreen(reviewScreen);
  } else {
    showScreen(boothScreen);
    await startCamera();
  }
});

changeStripButton.addEventListener("click", openDesignPicker);

window.addEventListener("keydown", (event) => {
  if (pickScreen.hidden) return;
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    cycleDesign(-1);
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    cycleDesign(1);
  }
});

pickPreviewArea.addEventListener("pointerdown", (event) => {
  pointerStartX = event.clientX;
  event.currentTarget.setPointerCapture(event.pointerId);
});

pickPreviewArea.addEventListener("pointerup", (event) => {
  if (pointerStartX === null) return;
  const swipeDistance = event.clientX - pointerStartX;
  pointerStartX = null;
  if (Math.abs(swipeDistance) > 40) cycleDesign(swipeDistance < 0 ? 1 : -1);
});

pickPreviewArea.addEventListener("pointercancel", () => {
  pointerStartX = null;
});

takePhotosButton.addEventListener("click", takeFourPhotos);

retakeButton.addEventListener("click", async () => {
  photos = [];
  clearReview();
  shotStatus.hidden = false;
  shotStatus.textContent = "Ready when you are · 4 photos";
  showScreen(boothScreen);
  await startCamera();
});

filterToggles.forEach((toggle) => {
  toggle.addEventListener("click", () => setPhotoFilter(!isBlackAndWhite));
});

saveStripButton.addEventListener("click", () => {
  const downloadLink = document.createElement("a");
  downloadLink.href = photoStrip.toDataURL("image/png");
  downloadLink.download = "cozy-clicks-strip.png";
  downloadLink.click();
});
