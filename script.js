(() => {
  const video = document.getElementById("sourceVideo");
  const canvas = document.getElementById("ledCanvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  const stage = document.getElementById("stage");

  // Offscreen sampling canvas (downscaled to grid size for high FPS)
  const sampleCanvas = document.createElement("canvas");
  const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });

  // UI elements
  const playPauseBtn = document.getElementById("playPauseBtn");
  const playIcon = document.getElementById("playIcon");
  const pauseIcon = document.getElementById("pauseIcon");
  const replayBtn = document.getElementById("replayBtn");
  const settingsBtn = document.getElementById("settingsBtn");
  const settingsPanel = document.getElementById("settingsPanel");
  const fullscreenBtn = document.getElementById("fullscreenBtn");
  const statusOverlay = document.getElementById("statusOverlay");
  const statusText = document.getElementById("statusText");
  const videoUpload = document.getElementById("videoUpload");
  const videoUploadInline = document.getElementById("videoUploadInline");

  // Sliders
  const brightnessInput = document.getElementById("brightness");
  const dotSizeInput = document.getElementById("dotSize");
  const dotSpacingInput = document.getElementById("dotSpacing");
  const speedInput = document.getElementById("speed");

  const brightnessVal = document.getElementById("brightnessVal");
  const dotSizeVal = document.getElementById("dotSizeVal");
  const dotSpacingVal = document.getElementById("dotSpacingVal");
  const speedVal = document.getElementById("speedVal");

  // Adjustable settings
  const state = {
    brightness: parseFloat(brightnessInput.value),
    dotSize: parseFloat(dotSizeInput.value),
    spacing: parseInt(dotSpacingInput.value, 10),
    speed: parseFloat(speedInput.value),
    cols: 0,
    rows: 0,
    displayWidth: 0,
    displayHeight: 0,
    rafId: null,
  };

  /**
   * Resize display canvas while preserving exact video aspect ratio
   * and matching devicePixelRatio for crisp circular LED dots.
   */
  function resizeCanvas() {
    if (!video.videoWidth || !video.videoHeight) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const maxW = window.innerWidth;
    const maxH = window.innerHeight;
    const videoRatio = video.videoWidth / video.videoHeight;

    let drawW = maxW;
    let drawH = drawW / videoRatio;

    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * videoRatio;
    }

    state.displayWidth = Math.floor(drawW);
    state.displayHeight = Math.floor(drawH);

    canvas.style.width = `${state.displayWidth}px`;
    canvas.style.height = `${state.displayHeight}px`;
    canvas.width = Math.floor(state.displayWidth * dpr);
    canvas.height = Math.floor(state.displayHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Compute LED grid dimensions
    const spacing = state.spacing;
    state.cols = Math.max(1, Math.floor(state.displayWidth / spacing));
    state.rows = Math.max(1, Math.floor(state.displayHeight / spacing));

    sampleCanvas.width = state.cols;
    sampleCanvas.height = state.rows;
  }

  /**
   * Render a single video frame as a glowing LED dot matrix.
   */
  function renderFrame() {
    if (video.readyState >= 2 && state.cols > 0 && state.rows > 0) {
      // 1. Clear to pure black
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, state.displayWidth, state.displayHeight);

      // 2. Downsample current video frame into the LED grid
      sampleCtx.drawImage(video, 0, 0, state.cols, state.rows);
      const pixels = sampleCtx.getImageData(0, 0, state.cols, state.rows).data;

      const spacing = state.spacing;
      const offsetX = (state.displayWidth - state.cols * spacing) * 0.5 + spacing * 0.5;
      const offsetY = (state.displayHeight - state.rows * spacing) * 0.5 + spacing * 0.5;
      const maxRadius = (spacing * 0.48) * state.dotSize;
      const brightness = state.brightness;
      const TWO_PI = Math.PI * 2;

      // 3. Draw dots row by row
      for (let y = 0; y < state.rows; y++) {
        const cy = offsetY + y * spacing;
        const rowOffset = y * state.cols;

        for (let x = 0; x < state.cols; x++) {
          const i = (rowOffset + x) * 4;
          // Perceptual luminance (0.0 -> 1.0)
          const lum = (0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]) / 255;

          // Apply contrast curve + brightness boost to preserve eyes, nose & lips
          const adjusted = Math.min(1, Math.pow(lum, 1.35) * brightness);

          // Skip near-black dots for performance and deep black contrast
          if (adjusted < 0.06) continue;

          const cx = offsetX + x * spacing;
          const radius = maxRadius * (0.3 + 0.7 * adjusted);

          // Soft LED halo on bright highlights (eyes/skin speculars) without slow shadowBlur
          if (adjusted > 0.65) {
            ctx.fillStyle = `rgba(255, 255, 255, ${(adjusted - 0.55) * 0.28})`;
            ctx.beginPath();
            ctx.arc(cx, cy, radius * 1.65, 0, TWO_PI);
            ctx.fill();
          }

          // Crisp white LED core dot
          ctx.fillStyle = `rgba(255, 255, 255, ${adjusted.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, TWO_PI);
          ctx.fill();
        }
      }
    }

    state.rafId = requestAnimationFrame(renderFrame);
  }

  function updatePlayButton() {
    if (video.paused) {
      playIcon.classList.remove("hidden");
      pauseIcon.classList.add("hidden");
    } else {
      playIcon.classList.add("hidden");
      pauseIcon.classList.remove("hidden");
    }
  }

  async function tryPlay() {
    try {
      await video.play();
      statusOverlay.classList.add("hidden");
    } catch {
      // Mobile browsers may require a user tap before playback
      updatePlayButton();
    }
  }

  function loadCustomVideo(file) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    video.src = url;
    video.playbackRate = state.speed;
    video.load();
    statusOverlay.classList.add("hidden");
    tryPlay();
  }

  // Video Events
  video.addEventListener("loadedmetadata", () => {
    resizeCanvas();
    video.playbackRate = state.speed;
    tryPlay();
  });

  video.addEventListener("play", updatePlayButton);
  video.addEventListener("pause", updatePlayButton);

  video.addEventListener("error", () => {
    statusText.textContent = "Could not load assets/my-video.mp4. Make sure the file exists or choose a video below.";
    statusOverlay.classList.remove("hidden");
  });

  // Control Listeners
  playPauseBtn.addEventListener("click", () => {
    if (video.paused) {
      tryPlay();
    } else {
      video.pause();
    }
  });

  replayBtn.addEventListener("click", () => {
    video.currentTime = 0;
    tryPlay();
  });

  settingsBtn.addEventListener("click", () => {
    settingsPanel.classList.toggle("hidden");
  });

  fullscreenBtn.addEventListener("click", () => {
    if (!document.fullscreenElement) {
      stage.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  brightnessInput.addEventListener("input", (e) => {
    state.brightness = parseFloat(e.target.value);
    brightnessVal.textContent = state.brightness.toFixed(2);
  });

  dotSizeInput.addEventListener("input", (e) => {
    state.dotSize = parseFloat(e.target.value);
    dotSizeVal.textContent = state.dotSize.toFixed(2);
  });

  dotSpacingInput.addEventListener("input", (e) => {
    state.spacing = parseInt(e.target.value, 10);
    dotSpacingVal.textContent = `${state.spacing}px`;
    resizeCanvas();
  });

  speedInput.addEventListener("input", (e) => {
    state.speed = parseFloat(e.target.value);
    speedVal.textContent = `${state.speed.toFixed(2).replace(/\.00$/, ".0")}x`;
    video.playbackRate = state.speed;
  });

  videoUpload.addEventListener("change", (e) => loadCustomVideo(e.target.files[0]));
  videoUploadInline.addEventListener("change", (e) => loadCustomVideo(e.target.files[0]));

  window.addEventListener("resize", resizeCanvas);

  // Start rendering loop
  if (video.readyState >= 1) resizeCanvas();
  state.rafId = requestAnimationFrame(renderFrame);
})();
