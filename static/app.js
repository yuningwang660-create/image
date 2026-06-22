const fileInput = document.querySelector("#fileInput");
const uploadForm = document.querySelector("#uploadForm");
const detectButton = document.querySelector("#detectButton");
const dropZone = document.querySelector("#dropZone");
const statusText = document.querySelector("#statusText");
const countValue = document.querySelector("#countValue");
const modeValue = document.querySelector("#modeValue");
const detectionList = document.querySelector("#detectionList");
const resultCanvas = document.querySelector("#resultCanvas");
const emptyState = document.querySelector("#emptyState");
const sampleButton = document.querySelector("#sampleButton");
const ctx = resultCanvas.getContext("2d");

let currentImage = null;
let currentFile = null;

fileInput.addEventListener("change", () => {
  const file = fileInput.files[0];
  if (file) {
    setImageFile(file);
  }
});

["dragenter", "dragover"].forEach((eventName) => {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.add("is-dragging");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.remove("is-dragging");
  });
});

dropZone.addEventListener("drop", (event) => {
  const file = event.dataTransfer.files[0];
  if (file) {
    setImageFile(file);
  }
});

uploadForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!currentFile || !currentImage) {
    return;
  }

  detectButton.disabled = true;
  detectButton.textContent = "Detecting...";
  statusText.textContent = "Analyzing the uploaded image in your browser.";

  window.setTimeout(() => {
    try {
      const payload = detectPigRegions(currentImage);
      renderDetections(payload);
    } catch (error) {
      statusText.textContent = error.message;
    } finally {
      detectButton.disabled = false;
      detectButton.textContent = "Detect pigs";
    }
  }, 40);
});

sampleButton.addEventListener("click", () => {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 560;
  const sample = canvas.getContext("2d");

  sample.fillStyle = "#dfe7dc";
  sample.fillRect(0, 0, canvas.width, canvas.height);
  sample.fillStyle = "#b9a37d";
  for (let y = 38; y < canvas.height; y += 72) {
    sample.fillRect(0, y, canvas.width, 18);
  }
  drawPig(sample, 250, 210, 220, 110);
  drawPig(sample, 650, 330, 260, 120);

  canvas.toBlob((blob) => {
    const file = new File([blob], "sample-pigs.png", { type: "image/png" });
    setImageFile(file);
  }, "image/png");
});

function setImageFile(file) {
  currentFile = file;
  const reader = new FileReader();
  reader.onload = () => {
    const image = new Image();
    image.onload = () => {
      currentImage = image;
      drawImageOnly();
      detectButton.disabled = false;
      statusText.textContent = `Selected: ${file.name}`;
      countValue.textContent = "0";
      modeValue.textContent = "Browser detector";
      detectionList.innerHTML = "";
    };
    image.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function drawImageOnly() {
  resultCanvas.width = currentImage.naturalWidth;
  resultCanvas.height = currentImage.naturalHeight;
  ctx.clearRect(0, 0, resultCanvas.width, resultCanvas.height);
  ctx.drawImage(currentImage, 0, 0);
  emptyState.style.display = "none";
  resultCanvas.style.display = "block";
}

function renderDetections(payload) {
  drawImageOnly();
  const detections = payload.detections || [];
  countValue.textContent = String(payload.count || 0);
  modeValue.textContent = payload.mode || "browser";
  statusText.textContent = payload.message || "Detection complete.";
  detectionList.innerHTML = "";

  ctx.lineWidth = Math.max(4, Math.round(resultCanvas.width / 240));
  ctx.font = `${Math.max(18, Math.round(resultCanvas.width / 42))}px Segoe UI, sans-serif`;

  detections.forEach((detection, index) => {
    const { x, y, width, height } = detection.bbox;
    const color = index % 2 === 0 ? "#d9553f" : "#067c7b";
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.strokeRect(x, y, width, height);

    const label = `#${index + 1} ${Math.round(detection.confidence * 100)}%`;
    const labelWidth = ctx.measureText(label).width + 16;
    const labelHeight = Math.max(26, Math.round(resultCanvas.width / 34));
    ctx.fillRect(x, Math.max(0, y - labelHeight), labelWidth, labelHeight);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, x + 8, Math.max(18, y - 8));

    const row = document.createElement("div");
    row.className = "detection-row";
    row.innerHTML = `
      <div>
        <strong>Pig candidate #${index + 1}</strong>
        <span>Center: (${detection.center.x}, ${detection.center.y}) / Box: ${width} x ${height}</span>
      </div>
      <strong>${Math.round(detection.confidence * 100)}%</strong>
    `;
    detectionList.appendChild(row);
  });

  if (detections.length === 0) {
    detectionList.innerHTML =
      '<div class="detection-row"><div><strong>No clear target found</strong><span>Try a brighter image where the pigs are larger in frame.</span></div></div>';
  }
}

function detectPigRegions(sourceImage) {
  const workingCanvas = document.createElement("canvas");
  const maxSide = 760;
  const scale = Math.min(1, maxSide / Math.max(sourceImage.naturalWidth, sourceImage.naturalHeight));
  const width = Math.max(1, Math.round(sourceImage.naturalWidth * scale));
  const height = Math.max(1, Math.round(sourceImage.naturalHeight * scale));
  workingCanvas.width = width;
  workingCanvas.height = height;

  const workingContext = workingCanvas.getContext("2d", { willReadFrequently: true });
  workingContext.drawImage(sourceImage, 0, 0, width, height);
  const imageData = workingContext.getImageData(0, 0, width, height);
  const { data } = imageData;
  const mask = new Uint8Array(width * height);

  for (let i = 0; i < width * height; i += 1) {
    const offset = i * 4;
    const r = data[offset];
    const g = data[offset + 1];
    const b = data[offset + 2];
    if (looksPigColored(r, g, b)) {
      mask[i] = 1;
    }
  }

  const components = connectedComponents(mask, width, height);
  const scaleX = sourceImage.naturalWidth / width;
  const scaleY = sourceImage.naturalHeight / height;
  const detections = [];

  components.forEach((component, index) => {
    const boxWidth = component.maxX - component.minX + 1;
    const boxHeight = component.maxY - component.minY + 1;
    if (component.area < 90 || boxWidth < 12 || boxHeight < 12) {
      return;
    }

    const confidence = Math.min(0.88, 0.42 + (component.area / (width * height)) * 9);
    detections.push({
      id: index + 1,
      label: "pig_candidate",
      confidence: Number(confidence.toFixed(3)),
      bbox: {
        x: Math.round(component.minX * scaleX),
        y: Math.round(component.minY * scaleY),
        width: Math.round(boxWidth * scaleX),
        height: Math.round(boxHeight * scaleY),
      },
      center: {
        x: Math.round((component.minX + boxWidth / 2) * scaleX),
        y: Math.round((component.minY + boxHeight / 2) * scaleY),
      },
    });
  });

  detections.sort((a, b) => b.confidence - a.confidence);
  return {
    image: {
      width: sourceImage.naturalWidth,
      height: sourceImage.naturalHeight,
    },
    count: detections.length,
    detections,
    mode: "browser_color_detector",
    message:
      "This version runs fully in the browser, so it does not need localhost or a server process. It highlights pig-colored candidate regions as a demo.",
  };
}

function looksPigColored(r, g, b) {
  const brightness = (r + g + b) / 3;
  const redBias = r - Math.max(g, b);
  const warmBalance = r > 105 && g > 45 && b > 45 && r > g * 1.08 && r > b * 1.04;
  const paleSkin = r > 145 && g > 90 && b > 80 && Math.abs(g - b) < 70 && r - b > 18;
  return brightness > 75 && redBias > 10 && (warmBalance || paleSkin);
}

function connectedComponents(mask, width, height) {
  const visited = new Uint8Array(width * height);
  const components = [];
  const queueX = [];
  const queueY = [];
  const neighborOffsets = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  for (let startY = 0; startY < height; startY += 1) {
    for (let startX = 0; startX < width; startX += 1) {
      const startIndex = startY * width + startX;
      if (!mask[startIndex] || visited[startIndex]) {
        continue;
      }

      let minX = startX;
      let maxX = startX;
      let minY = startY;
      let maxY = startY;
      let area = 0;
      let head = 0;

      queueX.length = 0;
      queueY.length = 0;
      queueX.push(startX);
      queueY.push(startY);
      visited[startIndex] = 1;

      while (head < queueX.length) {
        const x = queueX[head];
        const y = queueY[head];
        head += 1;
        area += 1;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);

        neighborOffsets.forEach(([dx, dy]) => {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
            return;
          }

          const neighborIndex = ny * width + nx;
          if (!mask[neighborIndex] || visited[neighborIndex]) {
            return;
          }

          visited[neighborIndex] = 1;
          queueX.push(nx);
          queueY.push(ny);
        });
      }

      components.push({ minX, minY, maxX, maxY, area });
    }
  }

  return components;
}

function drawPig(context, cx, cy, width, height) {
  context.fillStyle = "#eaa19a";
  context.beginPath();
  context.ellipse(cx, cy, width / 2, height / 2, 0, 0, Math.PI * 2);
  context.fill();

  context.beginPath();
  context.ellipse(cx + width * 0.42, cy - height * 0.08, width * 0.18, height * 0.24, 0, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#c57772";
  context.beginPath();
  context.ellipse(cx + width * 0.53, cy - height * 0.05, width * 0.08, height * 0.07, 0, 0, Math.PI * 2);
  context.fill();
}
