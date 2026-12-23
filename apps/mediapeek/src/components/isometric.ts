const halfWidth = 190
const halfHeight = 110
const slope = halfHeight / halfWidth
const corner = 0.13
export const thickness = 36
const cx = halfWidth * corner
const cy = halfHeight * corner
const edge = halfWidth - cx / 2

export const face = [
  `M${-halfWidth + cx} ${-cy}`,
  `L${-cx} ${-halfHeight + cy}Q0 ${-halfHeight} ${cx} ${-halfHeight + cy}`,
  `L${halfWidth - cx} ${-cy}Q${halfWidth} 0 ${halfWidth - cx} ${cy}`,
  `L${cx} ${halfHeight - cy}Q0 ${halfHeight} ${-cx} ${halfHeight - cy}`,
  `L${-halfWidth + cx} ${cy}Q${-halfWidth} 0 ${-halfWidth + cx} ${-cy}Z`,
].join("")
export const skirt = [
  `M${-edge} 0V${thickness}`,
  `Q${-edge} ${thickness + cy / 2} ${-halfWidth + cx} ${thickness + cy}`,
  `L${-cx} ${thickness + halfHeight - cy}Q0 ${thickness + halfHeight} ${cx} ${thickness + halfHeight - cy}`,
  `L${halfWidth - cx} ${thickness + cy}Q${edge} ${thickness + cy / 2} ${edge} ${thickness}`,
  "V0",
].join("")

export const onTop = (scale: number) => `matrix(${scale} ${-scale * slope} ${scale} ${scale * slope} ${-24 * scale} 0)`

/** Size of the closed block next to the open plates. */
export const closedScale = 0.8
const half = (halfWidth * closedScale) / Math.SQRT2
const cosine = Math.sqrt(1 - slope ** 2)
const tall = (thickness * closedScale * 4) / cosine
const seams = [1, 2, 3].map((level) => tall / 2 - (tall * level) / 4)
const corners = [
  { x: half, z: half },
  { x: -half, z: half },
  { x: -half, z: -half },
  { x: half, z: -half },
]
const outline = corners.flatMap((point, index) => {
  const before = corners[(index + 3) % 4]
  const after = corners[(index + 1) % 4]
  return Array.from({ length: 7 }, (_, sample) => {
    const t = sample / 6
    const curve = (axis: "x" | "z") => {
      const start = point[axis] + (before[axis] - point[axis]) * corner
      const end = point[axis] + (after[axis] - point[axis]) * corner
      return (1 - t) ** 2 * start + 2 * t * (1 - t) * point[axis] + t ** 2 * end
    }
    return { x: curve("x"), z: curve("z") }
  })
})

interface Pose {
  /** Turn around the upright axis, in radians. */
  turn: number
  /** Tilt away from upright, in radians. Zero is the resting pose. */
  tilt: number
  scale: number
}
interface Flat {
  x: number
  y: number
  depth: number
}

function projector({ turn, tilt, scale }: Pose) {
  const yaw = turn + Math.PI / 4
  return (x: number, y: number, z: number): Flat => {
    const x1 = x * Math.cos(yaw) + z * Math.sin(yaw)
    const z1 = z * Math.cos(yaw) - x * Math.sin(yaw)
    const x2 = x1 * Math.cos(tilt) - y * Math.sin(tilt)
    const y2 = x1 * Math.sin(tilt) + y * Math.cos(tilt)
    const pitch = Math.asin(slope) + tilt * 0.7
    return {
      x: x2 * scale,
      y: (z1 * Math.sin(pitch) - y2 * Math.cos(pitch)) * scale,
      depth: y2 * Math.sin(pitch) + z1 * Math.cos(pitch),
    }
  }
}

const line = (points: Array<Flat>) => points.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")
const cross = (a: Flat, b: Flat, c: Flat) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
function chain(points: Array<Flat>) {
  const result: Array<Flat> = []
  for (const point of points) {
    for (;;) {
      const before = result.at(-2)
      const previous = result.at(-1)
      if (!before || !previous || cross(before, previous, point) > 0) break
      result.pop()
    }
    result.push(point)
  }
  return result.slice(0, -1)
}

/** The closed block in any pose: its silhouette, visible lid, seams and the matrix that lays a mark on top. */
export function solid(pose: Pose, markScale: number) {
  const project = projector(pose)
  const lid = outline.map(({ x, z }) => project(x, tall / 2, z))
  const base = outline.map(({ x, z }) => project(x, -tall / 2, z))
  const sorted = [...lid, ...base].toSorted((a, b) => a.x - b.x || a.y - b.y)
  const origin = project(0, 0, 0)
  const facing = (x: number, y: number, z: number) => project(x, y, z).depth > origin.depth
  const first = outline.findIndex(
    ({ x, z }, index) => facing(x, 0, z) && !facing(outline.at(index - 1)?.x ?? 0, 0, outline.at(index - 1)?.z ?? 0)
  )
  const visible = [...outline.slice(first), ...outline.slice(0, first)].filter(({ x, z }) => facing(x, 0, z))
  const seam = (height: number) => line(visible.map(({ x, z }) => project(x, height, z)))
  const lidFaces = facing(0, 1, 0)
  const unit = markScale * closedScale * Math.SQRT2
  const start = project(-12 * unit, tall / 2, -12 * unit)
  const across = project(12 * unit, tall / 2, -12 * unit)
  const down = project(-12 * unit, tall / 2, 12 * unit)
  const matrix = [across, down].flatMap((end) => [(end.x - start.x) / 24, (end.y - start.y) / 24])
  return {
    mark: lidFaces ? `matrix(${[...matrix, start.x, start.y].map((value) => value.toFixed(3)).join(" ")})` : "scale(0)",
    silhouette: `M${line([...chain(sorted), ...chain(sorted.toReversed())])}Z`,
    lid: `M${line(lidFaces ? lid : base)}Z`,
    seams: `M${seams.map(seam).join("M")}`,
  }
}
