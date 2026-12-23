import type { AsciiMask } from "./gradient-ascii/GradientASCII"

const glsl = `
uniform float uRem;
uniform float uTop;
uniform vec2 uLayer;
uniform vec2 uReader;
uniform vec4 uPatches;
uniform vec3 uPointer;
uniform float uRevealTop;
float ramp(float from, float to, float x) {
  return clamp((x - from) / (to - from), 0.0, 1.0);
}
float ellipse(vec2 offset, vec2 radius, float solid) {
  return 1.0 - ramp(solid, 1.0, length(offset / radius));
}
float over(float a, float b) {
  return a + b - a * b;
}
float mask(vec2 point) {
  float seam = min(ramp(0.0, 9.0, point.y / uRem), ramp(0.0, 9.0, (uSize.y - point.y) / uRem));
  point.y += uTop;
  float shown = 0.2 * ramp(0.0, 12.0, point.y / uRem);
  vec2 patchRadius = uLayer * vec2(0.65, 0.12);
  shown = over(0.53 * ellipse(point - uPatches.xy * uLayer, patchRadius, 0.0), shown);
  shown = over(0.53 * ellipse(point - uPatches.zw * uLayer, patchRadius, 0.0), shown);
  shown = over(0.4 * ellipse(point - vec2(0.5 * uLayer.x, uReader.x), vec2(0.75 * uLayer.x, uReader.y), 0.45), shown);
  if (uPointer.z > 0.0) {
    float below = (point.y - uRevealTop) / uRem;
    float allowed = 0.13 * ramp(0.0, 2.0, below) + 0.87 * ramp(2.0, 10.0, below);
    shown = over(allowed * ellipse(point - uPointer.xy, vec2(uPointer.z), 0.2), shown);
  }
  float rise = (uLayer.y - point.y) / uRem;
  float foot = 0.07 * ramp(1.0, 3.0, rise) + 0.26 * ramp(3.0, 6.0, rise) + 0.4 * ramp(6.0, 10.0, rise)
    + 0.2 * ramp(10.0, 13.0, rise) + 0.07 * ramp(13.0, 16.0, rise);
  return seam * shown * foot;
}`

export function createHomeMask() {
  const left = Math.random() < 0.5
  const state = {
    rem: 16,
    layer: [1, 1],
    reader: [0, 220],
    patches: [left ? 0.08 : 0.92, 0.24 + Math.random() * 0.1, left ? 0.92 : 0.08, 0.68 + Math.random() * 0.1],
    pointer: [0, 0],
    radius: 0,
    revealTop: 0,
  }
  const redraws = new Set<() => void>()
  return {
    state,
    redraw: () => redraws.forEach((redraw) => redraw()),
    tile: (top: number): AsciiMask => ({
      glsl,
      bind: (gl, uniforms) => {
        gl.uniform1f(uniforms.uRem, state.rem)
        gl.uniform1f(uniforms.uTop, top)
        gl.uniform2fv(uniforms.uLayer, state.layer)
        gl.uniform2fv(uniforms.uReader, state.reader)
        gl.uniform4fv(uniforms.uPatches, state.patches)
        gl.uniform3f(uniforms.uPointer, state.pointer[0], state.pointer[1], state.radius)
        gl.uniform1f(uniforms.uRevealTop, state.revealTop)
      },
      subscribe: (redraw) => {
        redraws.add(redraw)
        return () => redraws.delete(redraw)
      },
    }),
  }
}
