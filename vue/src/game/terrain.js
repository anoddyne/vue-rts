// Местность карты: тайловая сетка, у каждой клетки свой тип (трава или вода).
// Юниты (без флага canSwim) и здания не могут находиться на воде.
// Типы хранятся числами (0 — трава, 1 — вода): строка кодов компактнее в localStorage,
// а проверка типа — прямое сравнение кода клетки.

// Размер стороны клетки мира для новых карт (карта NxN секций этой стороны)
export const GRID_SIZE = 40

export const TERRAIN_TYPES = {
  GRASS: 'grass',
  WATER: 'water',
}

export const TERRAIN_CODES = {
  [TERRAIN_TYPES.GRASS]: 0,
  [TERRAIN_TYPES.WATER]: 1,
}

// Пустая сетка cols × rows, вся трава
export const createTerrain = (cols, rows) => ({
  cols,
  rows,
  cells: new Array(cols * rows).fill(TERRAIN_CODES[TERRAIN_TYPES.GRASS]),
})

// Клетка, в которую попадает мировая точка; за краем карты клетки нет
export const worldToCell = (map, x, y) => ({
  col: Math.floor((x + map.width / 2) / map.gridSize),
  row: Math.floor((y + map.height / 2) / map.gridSize),
})

// Центр клетки в мировых координатах
export const cellToWorld = (map, col, row) => ({
  x: -map.width / 2 + (col + 0.5) * map.gridSize,
  y: -map.height / 2 + (row + 0.5) * map.gridSize,
})

const isWaterCell = (map, x, y) => {
  const { col, row } = worldToCell(map, x, y)
  const { terrain } = map
  if (col < 0 || row < 0 || col >= terrain.cols || row >= terrain.rows) return false
  return terrain.cells[row * terrain.cols + col] === TERRAIN_CODES[TERRAIN_TYPES.WATER]
}

// Вода ли в мировой точке. inflation — запас от кромки (радиус проверки): точка задевает воду,
// если её клетка или любая клетка под углами квадратной рамки с запасом — водная.
export const isWater = (map, x, y, inflation = 0) => {
  if (!map?.terrain) return false
  if (isWaterCell(map, x, y)) return true
  if (inflation <= 0) return false
  const corners = [
    [x - inflation, y - inflation],
    [x + inflation, y - inflation],
    [x - inflation, y + inflation],
    [x + inflation, y + inflation],
  ]
  return corners.some(([cornerX, cornerY]) => isWaterCell(map, cornerX, cornerY))
}

// Местность стандартных сценариев: озеро в центре карты (прежнее правило —
// квадрат от -200 до 200 по обеим осям), остальное трава
const isDefaultLake = (x, y) => x > -200 && x < 200 && y > -200 && y < 200

export const createDefaultTerrain = (width, height, gridSize = GRID_SIZE) => {
  const cols = Math.round(width / gridSize)
  const rows = Math.round(height / gridSize)
  const terrain = createTerrain(cols, rows)
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = -width / 2 + (col + 0.5) * gridSize
      const y = -height / 2 + (row + 0.5) * gridSize
      if (isDefaultLake(x, y)) terrain.cells[row * cols + col] = TERRAIN_CODES[TERRAIN_TYPES.WATER]
    }
  }
  return terrain
}

// Упаковка клеток одной строкой кодов («00110…») — для localStorage сценариев и сохранений
export const encodeTerrain = (terrain) => terrain.cells.join('')

export const decodeTerrain = (codes, cols, rows) => ({
  cols,
  rows,
  cells: codes.split('').map((code) => Number(code)),
})
