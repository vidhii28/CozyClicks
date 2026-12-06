// Cozy Clicks keeps every captured image in memory on this device.
const landingScreen = document.querySelector("#landing-screen");
const pickScreen = document.querySelector("#pick-screen");
const boothScreen = document.querySelector("#booth-screen");
const developingScreen = document.querySelector("#developing-screen");
const reviewScreen = document.querySelector("#review-screen");
const screenNames = new Map([
  [landingScreen, "landing"],
  [pickScreen, "pick"],
  [boothScreen, "booth"],
  [developingScreen, "developing"],
  [reviewScreen, "review"]
]);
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
let activeScreenName = "landing";
let captureRunId = 0;
let cameraRequestId = 0;
let activeWaitTimer = null;
let activeWaitResolver = null;
let isBlackAndWhite = false;
let selectedDesign = stripDesigns[0];
let previewDesignIndex = 0;
let pointerStartX = null;
const stripDrawVersions = new WeakMap();

// Show one screen, update the address, and manage the camera at screen boundaries.
function showScreen(screen, historyMode = "push") {
  const nextScreenName = screenNames.get(screen) || "landing";
  const wasInBooth = activeScreenName === "booth";
  if (wasInBooth && nextScreenName !== "booth") stopCamera();

  [landingScreen, pickScreen, boothScreen, developingScreen, reviewScreen].forEach((item) => {
    item.hidden = item !== screen;
  });

  activeScreenName = nextScreenName;
  if (historyMode === "push") {
    history.pushState({ screen: nextScreenName }, "", `#${nextScreenName}`);
  } else if (historyMode === "replace") {
    history.replaceState({ screen: nextScreenName }, "", `#${nextScreenName}`);
  }

  if (nextScreenName === "booth" && !wasInBooth) startCamera();
}

function openDesignPicker() {
  previewDesignIndex = stripDesigns.indexOf(selectedDesign);
  showScreen(pickScreen);
  renderDesignPicker(0);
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
  const requestId = ++cameraRequestId;
  cameraMessage.hidden = true;
  takePhotosButton.disabled = true;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    cameraMessage.textContent = "This browser can't access a camera here. Open Cozy Clicks on localhost or a secure (https) connection and try again.";
    cameraMessage.hidden = false;
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: "user" }
    });
    if (requestId !== cameraRequestId || activeScreenName !== "booth") {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    cameraStream = stream;
    video.srcObject = cameraStream;
    await video.play();
    takePhotosButton.disabled = false;
  } catch (error) {
    if (requestId !== cameraRequestId || activeScreenName !== "booth") return;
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
  cameraRequestId += 1;
  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
  }
  video.srcObject = null;
}

function wait(milliseconds) {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      if (activeWaitTimer === timer) {
        activeWaitTimer = null;
        activeWaitResolver = null;
      }
      resolve();
    }, milliseconds);
    activeWaitTimer = timer;
    activeWaitResolver = resolve;
  });
}

function cancelActiveWait() {
  if (activeWaitTimer === null) return;
  window.clearTimeout(activeWaitTimer);
  const resolveWait = activeWaitResolver;
  activeWaitTimer = null;
  activeWaitResolver = null;
  if (resolveWait) resolveWait();
}

async function runCountdown(runId) {
  countdown.hidden = false;
  for (const number of [3, 2, 1]) {
    if (runId !== captureRunId) return false;
    countdown.textContent = number;
    await wait(1000);
    if (runId !== captureRunId) return false;
  }
  countdown.hidden = true;
  return true;
}

// Let the paper develop for five seconds before showing the finished strip.
async function runDevelopingScreen(runId) {
  await drawStrip(developingStrip, selectedDesign, photos, isBlackAndWhite ? "bw" : "color");
  if (runId !== captureRunId) return false;
  showScreen(developingScreen, "replace");
  for (let seconds = 5; seconds >= 1; seconds -= 1) {
    if (runId !== captureRunId) return false;
    developCountdown.textContent = `ready in ${seconds}`;
    await wait(1000);
    if (runId !== captureRunId) return false;
  }
  return true;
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
  const runId = ++captureRunId;
  isCapturing = true;
  photos = [];
  shotStatus.hidden = true;
  takePhotosButton.disabled = true;

  for (let index = 0; index < 4; index += 1) {
    if (runId !== captureRunId) return;
    shotStatus.textContent = `Photo ${index + 1} of 4 · get cozy!`;
    const countdownFinished = await runCountdown(runId);
    if (!countdownFinished || runId !== captureRunId) return;
    capturePhoto();
    if (index < 3) await wait(1000);
  }

  isCapturing = false;
  const developingFinished = await runDevelopingScreen(runId);
  if (!developingFinished || runId !== captureRunId) return;
  showScreen(reviewScreen, "replace");
  await renderReview();
  if (runId !== captureRunId) return;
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
function drawWashiTape(context, centerX, centerY, scale) {
  context.save();
  context.translate(centerX, centerY);
  context.scale(scale, scale);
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
function drawMarginDecoration(context, type, x, y, color, scale) {
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = Math.max(1, Math.round(2.5 * scale)) / scale;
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

function drawStripDecorations(context, design, width, scale) {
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
  marks.forEach((baseY, index) => {
    const y = Math.round(baseY * scale);
    drawMarginDecoration(context, type, Math.round(22 * scale), y, color, scale);
    drawMarginDecoration(context, type, width - Math.round(22 * scale), y + Math.round((index % 2 ? 32 : -24) * scale), color, scale);
  });
}

// One renderer keeps picker previews, review strips, and downloads consistent.
async function drawStrip(targetCanvas, design, photoSources, filter) {
  const drawVersion = (stripDrawVersions.get(targetCanvas) || 0) + 1;
  stripDrawVersions.set(targetCanvas, drawVersion);
  const sources = Array.from({ length: 4 }, (_, index) => photoSources[index] || null);
  const loadedPhotos = await Promise.all(sources.map((source) => source ? loadPhoto(source) : null));
  if (stripDrawVersions.get(targetCanvas) !== drawVersion) return;

  // Use the rendered width as the CSS size, then draw at device resolution.
  const parent = targetCanvas.parentElement;
  const parentWidth = parseFloat(getComputedStyle(parent).width) || parent.getBoundingClientRect().width;
  const displayWidth = Math.max(1, Math.round(parentWidth));
  const displayHeight = Math.round(displayWidth * 3.2);
  const pixelRatio = Math.max(1, window.devicePixelRatio || 1);
  const width = Math.max(1, Math.round(displayWidth * pixelRatio));
  const height = Math.max(1, Math.round(displayHeight * pixelRatio));
  const scale = width / 600;
  const paddingPixels = Math.round(48 * scale);
  const photoWidthPixels = width - paddingPixels * 2;
  const photoHeightPixels = Math.round(photoWidthPixels * 0.75);
  const gapPixels = Math.round(60 * scale);
  const topPixels = Math.round(72 * scale);
  const padding = paddingPixels;
  const photoWidth = photoWidthPixels;
  const photoHeight = photoHeightPixels;
  const gap = gapPixels;
  const top = topPixels;
  const context = targetCanvas.getContext("2d");
  targetCanvas.style.width = `${displayWidth}px`;
  targetCanvas.style.height = `${displayHeight}px`;
  targetCanvas.width = width;
  targetCanvas.height = height;

  context.fillStyle = design.background;
  context.fillRect(0, 0, width, height);
  drawWashiTape(context, width / 2, Math.round(27 * scale), scale);
  drawStripDecorations(context, design, width, scale);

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
    const borderPixels = Math.max(1, Math.round(design.borderWidth * scale));
    context.lineWidth = borderPixels;
    if (design.slotBorderStyle === "dashed") context.setLineDash([Math.max(1, Math.round(10 * scale)), Math.max(1, Math.round(8 * scale))]);
    else if (design.slotBorderStyle === "dotted") context.setLineDash([Math.max(1, Math.round(2 * scale)), Math.max(1, Math.round(7 * scale))]);
    else context.setLineDash([]);
    const slotOffset = borderPixels % 2 ? 0.5 : 0;
    context.strokeRect(padding + slotOffset, y + slotOffset, photoWidth - borderPixels, photoHeight - borderPixels);
  });

  context.setLineDash([]);
  context.strokeStyle = design.border;
  const outerBorderPixels = Math.max(1, Math.round(design.borderWidth * scale));
  context.lineWidth = outerBorderPixels;
  const outerOffset = outerBorderPixels % 2 ? 0.5 : 0;
  context.strokeRect(outerOffset, outerOffset, width - outerBorderPixels, height - outerBorderPixels);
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

function cancelCapture(discardPhotos) {
  captureRunId += 1;
  cancelActiveWait();
  isCapturing = false;
  countdown.hidden = true;
  takePhotosButton.disabled = false;

  if (discardPhotos) {
    photos = [];
    clearReview();
    shotStatus.hidden = false;
    shotStatus.textContent = "Ready when you are · 4 photos";
  }
}

startButton.addEventListener("click", () => {
  openDesignPicker();
});

previousDesignButton.addEventListener("click", () => cycleDesign(-1));
nextDesignButton.addEventListener("click", () => cycleDesign(1));

selectStripButton.addEventListener("click", async () => {
  selectedDesign = stripDesigns[previewDesignIndex];
  applyProgressDesign();
  if (photos.length === 4) {
    showScreen(reviewScreen);
    await renderReview();
  } else {
    showScreen(boothScreen);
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
  showScreen(pickScreen, "replace");
  showScreen(boothScreen);
});

filterToggles.forEach((toggle) => {
  toggle.addEventListener("click", () => setPhotoFilter(!isBlackAndWhite));
});

window.addEventListener("resize", () => {
  requestAnimationFrame(() => {
    if (!pickScreen.hidden) renderDesignPicker(0);
    if (!reviewScreen.hidden && photos.length === 4) renderReview();
  });
});

window.addEventListener("popstate", async (event) => {
  let nextScreenName = event.state && screenNamesHasName(event.state.screen)
    ? event.state.screen
    : "landing";

  // Developing replaces the booth entry, so a forward action must not revive an old wait.
  if (nextScreenName === "developing") {
    cancelCapture(false);
    nextScreenName = "pick";
    history.replaceState({ screen: "pick" }, "", "#pick");
  }

  if (activeScreenName === "booth" && nextScreenName !== "booth") {
    cancelCapture(photos.length !== 4);
  } else if (activeScreenName === "developing" && nextScreenName !== "developing") {
    cancelCapture(false);
  }

  if (nextScreenName === "review" && photos.length !== 4) {
    nextScreenName = "landing";
    history.replaceState({ screen: "landing" }, "", "#landing");
  } else if (!event.state || !screenNamesHasName(event.state.screen)) {
    history.replaceState({ screen: nextScreenName }, "", `#${nextScreenName}`);
  }

  const nextScreen = [...screenNames.entries()].find(([, name]) => name === nextScreenName)[0];
  showScreen(nextScreen, "none");
  if (nextScreenName === "pick") {
    previewDesignIndex = stripDesigns.indexOf(selectedDesign);
    renderDesignPicker(0);
  } else if (nextScreenName === "review") {
    await renderReview();
  }
});

function screenNamesHasName(name) {
  return [...screenNames.values()].includes(name);
}

// Ignore any direct screen hash until the page has created its in-memory state.
history.replaceState({ screen: "landing" }, "", "#landing");

saveStripButton.addEventListener("click", () => {
  const downloadLink = document.createElement("a");
  downloadLink.href = photoStrip.toDataURL("image/png");
  downloadLink.download = "cozy-clicks-strip.png";
  downloadLink.click();
});
