export interface Mask { data: Uint8Array; touchesEdge: boolean }

/** 시작점과 비슷한 색으로 이어진 영역을 찾는다. */
export function floodMask(rgba: Uint8ClampedArray, width: number, height: number, x: number, y: number, tolerance = 40): Mask {
  const data = new Uint8Array(width * height);
  const start = (y * width + x) * 4;
  const target = [rgba[start], rgba[start + 1], rgba[start + 2], rgba[start + 3]];
  const matches = (i: number) => {
    const k = i * 4;
    // 투명한 곳끼리는 숨은 RGB 값이 달라도 같은 색으로 본다.
    if (Math.abs(rgba[k + 3] - target[3]) > tolerance) return false;
    if (target[3] < 10) return true;
    return Math.abs(rgba[k] - target[0]) <= tolerance && Math.abs(rgba[k + 1] - target[1]) <= tolerance && Math.abs(rgba[k + 2] - target[2]) <= tolerance;
  };
  let touchesEdge = false;
  const stack = [y * width + x];
  data[stack[0]] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    const cx = i % width, cy = (i - cx) / width;
    if (cx === 0 || cy === 0 || cx === width - 1 || cy === height - 1) touchesEdge = true;
    for (const n of [cx > 0 ? i - 1 : -1, cx < width - 1 ? i + 1 : -1, cy > 0 ? i - width : -1, cy < height - 1 ? i + width : -1]) {
      if (n >= 0 && !data[n] && matches(n)) { data[n] = 1; stack.push(n); }
    }
  }
  return { data, touchesEdge };
}

/** 선의 안티앨리어싱 틈이 보이지 않게 면을 넓힌다. */
export function dilate(mask: Uint8Array, width: number, height: number, radius: number): Uint8Array {
  let current = mask;
  for (let r = 0; r < radius; r++) {
    const next = current.slice();
    for (let i = 0; i < current.length; i++) {
      if (current[i]) continue;
      const x = i % width;
      if ((x > 0 && current[i - 1]) || (x < width - 1 && current[i + 1]) || (i >= width && current[i - width]) || (i < width * (height - 1) && current[i + width])) next[i] = 1;
    }
    current = next;
  }
  return current;
}
