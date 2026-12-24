// Мир плоский, в мировых координатах: (0, 0) — центр карты, X — вправо-вниз, Y — влево-вниз на экране.
// На экран мир выводится изометрически: квадратная клетка мира становится ромбом TILE_WIDTH × TILE_HEIGHT.
import { TERRAIN_CODES, TERRAIN_TYPES, createDefaultTerrain } from './terrain.js'

export const TILE_WIDTH = 64
export const TILE_HEIGHT = 32

// Данные карты: размер в мировых единицах, шаг сетки и местность.
// Без явной местности берётся стандартная — трава с озером в центре.
export const createMap = (width, height, gridSize, terrain = createDefaultTerrain(width, height, gridSize)) => ({
  width,
  height,
  gridSize,
  terrain,
})

export const worldToScreen = (x, y, gridSize) => ({
  x: (((x - y) / gridSize) * TILE_WIDTH) / 2,
  y: (((x + y) / gridSize) * TILE_HEIGHT) / 2,
})

// Точки экрана → строка для SVG-атрибута points
export const toPoints = (points) => points.map((point) => `${point.x},${point.y}`).join(' ')

export const screenToWorld = (x, y, gridSize) => ({
  x: (x / TILE_WIDTH + y / TILE_HEIGHT) * gridSize,
  y: (y / TILE_HEIGHT - x / TILE_WIDTH) * gridSize,
})

export const clampToMap = (point, map) => ({
  x: Math.max(-map.width / 2, Math.min(map.width / 2, point.x)),
  y: Math.max(-map.height / 2, Math.min(map.height / 2, point.y)),
})

// Размер ромба карты на экране
export const getProjectedSize = (map) => ({
  width: (((map.width + map.height) / map.gridSize) * TILE_WIDTH) / 2,
  height: (((map.width + map.height) / map.gridSize) * TILE_HEIGHT) / 2,
})

// Углы прямоугольника мира → точки ромба для <polygon points>
export const toPolygonPoints = (corners, gridSize) =>
  toPoints(corners.map((corner) => worldToScreen(corner.x, corner.y, gridSize)))

export const getMapOutline = (map) =>
  toPolygonPoints(
    [
      { x: -map.width / 2, y: -map.height / 2 },
      { x: map.width / 2, y: -map.height / 2 },
      { x: map.width / 2, y: map.height / 2 },
      { x: -map.width / 2, y: map.height / 2 },
    ],
    map.gridSize,
  )

// Все водные клетки одним SVG-путём: ромб каждой клетки как подпроход «M … L … Z».
// Один узел DOM вместо полигона на клетку — карта любого размера рисуется одинаково.
export const getWaterPath = (map) => {
  const { terrain, gridSize, width, height } = map
  let path = ''
  for (let row = 0; row < terrain.rows; row++) {
    for (let col = 0; col < terrain.cols; col++) {
      if (terrain.cells[row * terrain.cols + col] !== TERRAIN_CODES[TERRAIN_TYPES.WATER]) continue
      const corners = [
        { x: col * gridSize - width / 2, y: row * gridSize - height / 2 },
        { x: (col + 1) * gridSize - width / 2, y: row * gridSize - height / 2 },
        { x: (col + 1) * gridSize - width / 2, y: (row + 1) * gridSize - height / 2 },
        { x: col * gridSize - width / 2, y: (row + 1) * gridSize - height / 2 },
      ].map((corner) => worldToScreen(corner.x, corner.y, gridSize))
      path += `M${corners[0].x},${corners[0].y}`
      path += corners
        .slice(1)
        .map((point) => `L${point.x},${point.y}`)
        .join('')
      path += 'Z'
    }
  }
  return path
}

export const getGridLines = (map) => {
  const lines = []
  const halfWidth = map.width / 2
  const halfHeight = map.height / 2
  for (let x = -halfWidth + map.gridSize; x < halfWidth; x += map.gridSize) {
    lines.push({
      start: worldToScreen(x, -halfHeight, map.gridSize),
      end: worldToScreen(x, halfHeight, map.gridSize),
      isAxis: x === 0,
    })
  }
  for (let y = -halfHeight + map.gridSize; y < halfHeight; y += map.gridSize) {
    lines.push({
      start: worldToScreen(-halfWidth, y, map.gridSize),
      end: worldToScreen(halfWidth, y, map.gridSize),
      isAxis: y === 0,
    })
  }
  return lines
}
