import { worldToCell, cellToWorld } from './terrain.js'
import { worldToScreen } from './map.js'
import { BUILDING_TYPES, getTypeKey, isBuilding, isUnit, isResource } from './objects.js'
import { PLAYER_NATION_ID } from './nations.js'

// Радиус видимости по умолчанию
const DEFAULT_SIGHT = 5

const visibilityBuffers = new WeakMap()
// Получаем временный массив видимости
const getVisibilityBuffer = (fog) => {
  let buffer = visibilityBuffers.get(fog)

  if (!buffer || buffer.length !== fog.visible.length) {
    buffer = new Array(fog.visible.length).fill(false)
    visibilityBuffers.set(fog, buffer)
  } else {
    buffer.fill(false)
  }

  return buffer
}

const own = (object) => object.group === PLAYER_NATION_ID

const cellIndex = (map, col, row) => {
  if (col >= 0 && row >= 0 && col < map.terrain.cols && row < map.terrain.rows) {
    return row * map.terrain.cols + col
  }

  return -1
}

// Сохраняем разведанные клетки и память зданий
export const serializeFog = (fog) => {
  const buildings = Object.fromEntries(Object.entries(fog.buildings).map(([id, record]) => [id, { ...record }]))

  return {
    explored: [...fog.explored],
    buildings,
  }
}

// Восстанавливаем туман из сохранения
export const deserializeFog = (map, saved) => {
  const cellCount = map.terrain.cells.length
  let explored

  if (Array.isArray(saved?.explored) && saved.explored.length === cellCount) {
    explored = saved.explored.map(Boolean)
  } else {
    explored = new Array(cellCount).fill(false)
  }

  const buildings = {}

  // Проверяем сохраненные данные зданий
  for (const [id, record] of Object.entries(saved?.buildings ?? {})) {
    if (
      record &&
      Number.isSafeInteger(record.id) &&
      String(record.id) === id &&
      Number.isFinite(record.x) &&
      Number.isFinite(record.y) &&
      Object.hasOwn(BUILDING_TYPES, record.typeKey)
    ) {
      buildings[id] = { ...record }
    }
  }

  return {
    explored,
    visible: new Array(cellCount).fill(false),
    buildings,
    version: 0,
  }
}

// Поддержка существующих вызовов createFog
export const createFog = deserializeFog

const forEachFootprintCell = (map, object, callback) => {
  const half = isBuilding(object) ? object.type.size / 2 : 0
  const first = worldToCell(map, object.x - half, object.y - half)
  const last = worldToCell(map, object.x + half, object.y + half)

  for (let row = first.row; row <= last.row; row++) {
    for (let col = first.col; col <= last.col; col++) {
      const index = cellIndex(map, col, row)
      if (index !== -1 && callback(index)) {
        return true
      }
    }
  }

  return false
}

// Здание обнаружено, если видна хотя бы одна клетка его основания
export const isVisible = (map, fog, object) => {
  return forEachFootprintCell(map, object, (index) => fog.visible[index])
}

export const canSeeObject = (state, object) => {
  return own(object) || isVisible(state.map, state.fog, object)
}

// Месторождения видны и на ранее разведанной территории
export const canRenderObject = (state, object) => {
  return canSeeObject(state, object) || (isResource(object) && isExplored(state.map, state.fog, object))
}

// Здание находится в разведанной области, если открыта хотя бы одна клетка основания
export const isExplored = (map, fog, object) => {
  return forEachFootprintCell(map, object, (index) => fog.explored[index])
}

const memoryCache = new WeakMap()

// Повторно используем объект запомненного здания
const restoreMemory = (record) => {
  let object = memoryCache.get(record)

  if (!object) {
    object = {
      ...record,
      kind: 'building',
      type: BUILDING_TYPES[record.typeKey],
      remembered: true,
    }

    memoryCache.set(record, object)
  }

  return object
}

export const rememberedBuildings = (state) => {
  return Object.values(state.fog.buildings)
    .filter((record) => BUILDING_TYPES[record.typeKey])
    .map(restoreMemory)
    .filter((object) => !isVisible(state.map, state.fog, object))
}

export const updateFog = (state) => {
  const { map, fog, elements } = state
  const visible = getVisibilityBuffer(fog)

  const observers = elements.filter((object) => own(object) && (isUnit(object) || isBuilding(object)))

  observers.forEach((object) => {
    const radius = (object.type.sight ?? DEFAULT_SIGHT) * map.gridSize
    const first = worldToCell(map, object.x - radius, object.y - radius)
    const last = worldToCell(map, object.x + radius, object.y + radius)

    const firstRow = Math.max(0, first.row)
    const lastRow = Math.min(last.row, map.terrain.rows - 1)
    const firstCol = Math.max(0, first.col)
    const lastCol = Math.min(last.col, map.terrain.cols - 1)

    for (let row = firstRow; row <= lastRow; row++) {
      for (let col = firstCol; col <= lastCol; col++) {
        const point = cellToWorld(map, col, row)
        const distance = Math.hypot(point.x - object.x, point.y - object.y)

        if (distance <= radius) {
          visible[cellIndex(map, col, row)] = true
        }
      }
    }
  })

  let visibilityChanged = false

  // Обновляем только изменившиеся клетки
  for (let index = 0; index < visible.length; index++) {
    if (fog.visible[index] !== visible[index]) {
      fog.visible[index] = visible[index]
      visibilityChanged = true
    }

    if (visible[index] && !fog.explored[index]) {
      fog.explored[index] = true
      visibilityChanged = true
    }
  }

  // Увеличиваем версию при изменении видимости
  if (visibilityChanged) {
    fog.version++
  }

  const seen = elements.filter((object) => isBuilding(object) && !own(object) && canSeeObject(state, object))

  const seenIds = new Set(seen.map((object) => object.id))

  // Удаляем недействительные записи и отсутствующие здания
  for (const [id, record] of Object.entries(fog.buildings)) {
    if (!Object.hasOwn(BUILDING_TYPES, record.typeKey)) {
      delete fog.buildings[id]
      continue
    }

    if (!seenIds.has(record.id) && isVisible(map, fog, restoreMemory(record))) {
      delete fog.buildings[id]
    }
  }

  // Обновляем память обнаруженных зданий
  seen.forEach(({ id, x, y, group, health, ...rest }) => {
    const record = {
      id,
      x,
      y,
      group,
      health,
      typeKey: getTypeKey(rest),
    }

    const previous = fog.buildings[id]

    if (!previous || Object.keys(record).some((key) => record[key] !== previous[key])) {
      fog.buildings[id] = record
    }
  })
}

export const initializeFog = (state, saved) => {
  state.fog = deserializeFog(state.map, saved)
  updateFog(state)

  state.selectedIds = state.selectedIds.filter((id) =>
    state.elements.some((object) => object.id === id && canSeeObject(state, object)),
  )

  return state
}

// Объединяем соседние клетки строки в один ромбовидный участок SVG
export const getFogPaths = (map, fog) => {
  const paths = { unknown: '', explored: '' }
  const { cols, rows } = map.terrain

  const status = (index) => {
    if (fog.visible[index]) {
      return null
    }

    if (fog.explored[index]) {
      return 'explored'
    }

    return 'unknown'
  }

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols;) {
      const kind = status(row * cols + col)
      const start = col++

      if (!kind) {
        continue
      }

      while (col < cols && status(row * cols + col) === kind) {
        col++
      }

      const point = (c, r) => {
        return worldToScreen(c * map.gridSize - map.width / 2, r * map.gridSize - map.height / 2, map.gridSize)
      }

      const corners = [point(start, row), point(col, row), point(col, row + 1), point(start, row + 1)]

      const coordinates = corners.map(({ x, y }) => `${x},${y}`)
      paths[kind] += `M${coordinates.join('L')}Z`
    }
  }

  return paths
}
