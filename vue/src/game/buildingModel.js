// Общие примитивы изометрической модели зданий: одинаковые стены, крыши, зубцы и
// детали рисуются и на игровой карте (GameBuilding), и в панели редактора (BuildingPreview).
import { toPoints } from './map.js'

// Точка на отрезке a→b с долей t
export const along = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

// Боковые стены ромба основания: левая (запад-юг) и правая (юг-восток).
// up(point, height) поднимает точку над землёй.
export const wallFaces = (west, south, east, up) => ({
  left: toPoints([west, south, up(south), up(west)]),
  right: toPoints([south, east, up(east), up(south)]),
})

// Четырёхугольник на стене: отрезок a→b, поднятый на base и растянутый на height
export const quadPoints = (a, b, base, height, up) => {
  const first = up(a, base)
  const second = up(b, base)
  return toPoints([first, second, up(second, height), up(first, height)])
}

// Зубцы стены на отрезке from→to: три мерлона одинаковой ширины
export const merlonQuads = (from, to, height, up) =>
  [0.18, 0.5, 0.82].map((t) => {
    const a = along(from, to, t)
    const b = along(from, to, t + 0.12)
    return toPoints([a, b, up(b, height), up(a, height)])
  })

// Четыре ската шатра над ромбом крыши
export const pyramidFaces = (upN, upE, upS, upW, apex) => ({
  roofFrontLeft: toPoints([upW, upS, apex]),
  roofFrontRight: toPoints([upS, upE, apex]),
  roofBackRight: toPoints([upE, upN, apex]),
  roofBackLeft: toPoints([upN, upW, apex]),
})
