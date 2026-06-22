from __future__ import annotations

from collections import deque
from pathlib import Path

from PIL import Image


MAX_WORKING_SIDE = 760
MIN_COMPONENT_AREA = 90


def detect_pigs(image_path: Path) -> dict:
    """Return pig-like image regions.

    This project is wired so a trained YOLO model can replace this function.
    The current detector is a zero-install demo that finds pinkish, pig-colored
    connected regions. It proves the upload, coordinate, and visualization flow.
    """
    image = Image.open(image_path).convert("RGB")
    original_width, original_height = image.size
    working = _resize_for_detection(image)
    width, height = working.size
    pixels = working.load()

    mask = bytearray(width * height)
    for y in range(height):
        for x in range(width):
            r, g, b = pixels[x, y]
            if _looks_pig_colored(r, g, b):
                mask[y * width + x] = 1

    components = _connected_components(mask, width, height)
    scale_x = original_width / width
    scale_y = original_height / height

    detections = []
    for idx, component in enumerate(components, start=1):
        x1, y1, x2, y2, area = component
        box_width = x2 - x1 + 1
        box_height = y2 - y1 + 1
        if area < MIN_COMPONENT_AREA or box_width < 12 or box_height < 12:
            continue

        confidence = min(0.88, 0.42 + area / (width * height) * 9)
        detections.append(
            {
                "id": idx,
                "label": "pig_candidate",
                "confidence": round(confidence, 3),
                "bbox": {
                    "x": round(x1 * scale_x),
                    "y": round(y1 * scale_y),
                    "width": round(box_width * scale_x),
                    "height": round(box_height * scale_y),
                },
                "center": {
                    "x": round((x1 + box_width / 2) * scale_x),
                    "y": round((y1 + box_height / 2) * scale_y),
                },
            }
        )

    detections.sort(key=lambda item: item["confidence"], reverse=True)
    return {
        "image": {"width": original_width, "height": original_height},
        "count": len(detections),
        "detections": detections,
        "mode": "demo_color_detector",
        "message": (
            "当前使用演示检测器：它会定位粉色/肉色疑似区域。"
            "接入训练好的 YOLO 猪只检测模型后，可返回真实猪只位置。"
        ),
    }


def _resize_for_detection(image: Image.Image) -> Image.Image:
    width, height = image.size
    longest = max(width, height)
    if longest <= MAX_WORKING_SIDE:
        return image
    ratio = MAX_WORKING_SIDE / longest
    next_size = (round(width * ratio), round(height * ratio))
    return image.resize(next_size)


def _looks_pig_colored(r: int, g: int, b: int) -> bool:
    brightness = (r + g + b) / 3
    red_bias = r - max(g, b)
    warm_balance = r > 105 and g > 45 and b > 45 and r > g * 1.08 and r > b * 1.04
    pale_skin = r > 145 and g > 90 and b > 80 and abs(g - b) < 70 and r - b > 18
    return brightness > 75 and red_bias > 10 and (warm_balance or pale_skin)


def _connected_components(mask: bytearray, width: int, height: int) -> list[tuple[int, int, int, int, int]]:
    visited = bytearray(width * height)
    components: list[tuple[int, int, int, int, int]] = []
    neighbors = ((1, 0), (-1, 0), (0, 1), (0, -1))

    for start_y in range(height):
        for start_x in range(width):
            start = start_y * width + start_x
            if not mask[start] or visited[start]:
                continue

            queue = deque([(start_x, start_y)])
            visited[start] = 1
            min_x = max_x = start_x
            min_y = max_y = start_y
            area = 0

            while queue:
                x, y = queue.popleft()
                area += 1
                min_x = min(min_x, x)
                max_x = max(max_x, x)
                min_y = min(min_y, y)
                max_y = max(max_y, y)

                for dx, dy in neighbors:
                    nx = x + dx
                    ny = y + dy
                    if nx < 0 or ny < 0 or nx >= width or ny >= height:
                        continue
                    index = ny * width + nx
                    if mask[index] and not visited[index]:
                        visited[index] = 1
                        queue.append((nx, ny))

            components.append((min_x, min_y, max_x, max_y, area))

    return components
