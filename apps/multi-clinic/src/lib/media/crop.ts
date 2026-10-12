export function cropRectangle(
  width: number,
  height: number,
  zoom: number,
  xPercent: number,
  yPercent: number,
) {
  if (
    ![width, height, zoom, xPercent, yPercent].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    zoom < 1 ||
    zoom > 3 ||
    xPercent < 0 ||
    xPercent > 100 ||
    yPercent < 0 ||
    yPercent > 100
  )
    throw new Error("Invalid crop");
  const size = Math.min(width, height) / zoom;
  return {
    x: ((width - size) * xPercent) / 100,
    y: ((height - size) * yPercent) / 100,
    size,
  };
}
