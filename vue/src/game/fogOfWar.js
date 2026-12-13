import { worldToCell, cellToWorld } from './terrain.js'
import { worldToScreen } from './map.js'
import { BUILDING_TYPES, getTypeKey, isBuilding, isUnit, isResource } from './objects.js'
import { PLAYER_NATION_ID } from './nations.js'

// Радиус видимости в клетках сетки задаётся типом объекта (sight в objects.js)
const DEFAULT_SIGHT = 5
const own = object => object.group === PLAYER_NATION_ID
const cellIndex = (map, col, row) => col >= 0 && row >= 0 && col < map.terrain.cols && row < map.terrain.rows
  ? row * map.terrain.cols + col : -1

export const createFog = (map, saved) => ({
  explored: saved?.explored?.length === map.terrain.cells.length
    ? [...saved.explored] : new Array(map.terrain.cells.length).fill(false),
  visible: new Array(map.terrain.cells.length).fill(false),
  buildings: { ...saved?.buildings },
})

// Обход клеток основания объекта: здание занимает квадрат, остальные — точку.
// callback(index) возвращает true, если клетка подошла (обход прекращается).
const forEachFootprintCell = (map, object, callback) => {
  const half = isBuilding(object) ? object.type.size / 2 : 0
  const first = worldToCell(map, object.x - half, object.y - half)
  const last = worldToCell(map, object.x + half, object.y + half)
  for (let row = first.row; row <= last.row; row++) {
    for (let col = first.col; col <= last.col; col++) {
      if (callback(cellIndex(map, col, row))) return true
    }
  }
  return false
}

// Здание обнаружено, если видна хотя бы одна клетка его основания.
export const isVisible = (map, fog, object) => forEachFootprintCell(map, object, index => fog.visible[index])

export const canSeeObject = (state, object) => own(object) || isVisible(state.map, state.fog, object)

// Месторождения остаются видны и на разведанной, но не видимой сейчас территории:
// запас в них не меняется, пока к ним нельзя подойти. Юниты и здания так не «запоминаются».
export const canRenderObject = (state, object) => canSeeObject(state, object)
  || (isResource(object) && isExplored(state.map, state.fog, object))

// Здание попадает в разведанную область, если открыта хотя бы одна клетка его основания.
export const isExplored = (map, fog, object) => forEachFootprintCell(map, object, index => fog.explored[index])

const restoreMemory = record => ({ ...record, kind: 'building', type: BUILDING_TYPES[record.typeKey], remembered: true })
export const rememberedBuildings = state => Object.values(state.fog.buildings)
  .filter(record => BUILDING_TYPES[record.typeKey])
  .map(restoreMemory)
  .filter(object => !isVisible(state.map, state.fog, object))

export const updateFog = state => {
  const { map, fog, elements } = state
  const visible = new Array(fog.visible.length).fill(false)
  elements.filter(object => own(object) && (isUnit(object) || isBuilding(object))).forEach(object => {
    const radius = (object.type.sight ?? DEFAULT_SIGHT) * map.gridSize
    const first = worldToCell(map, object.x - radius, object.y - radius)
    const last = worldToCell(map, object.x + radius, object.y + radius)
    for (let row = Math.max(0, first.row); row <= Math.min(last.row, map.terrain.rows - 1); row++) {
      for (let col = Math.max(0, first.col); col <= Math.min(last.col, map.terrain.cols - 1); col++) {
        const point = cellToWorld(map, col, row)
        if (Math.hypot(point.x - object.x, point.y - object.y) <= radius) visible[cellIndex(map, col, row)] = true
      }
    }
  })
  // Не обновляем реактивные массивы, если область видимости не изменилась.
  if (visible.some((value, index) => value !== fog.visible[index])) {
    fog.visible = visible
    fog.explored = fog.explored.map((value, index) => value || visible[index])
  }
  const seen = elements.filter(object => isBuilding(object) && !own(object) && canSeeObject(state, object))
  const seenIds = new Set(seen.map(object => object.id))
  Object.values(fog.buildings).forEach(record => {
    if (!seenIds.has(record.id) && BUILDING_TYPES[record.typeKey] && isVisible(map, fog, restoreMemory(record))) delete fog.buildings[record.id]
  })
  seen.forEach(({ id, x, y, group, health, ...rest }) => {
    const record = { id, x, y, group, health, typeKey: getTypeKey(rest) }
    const previous = fog.buildings[id]
    if (!previous || Object.keys(record).some(key => record[key] !== previous[key])) fog.buildings[id] = record
  })
  const selected = state.selectedIds.filter(id => elements.some(object => object.id === id && canSeeObject(state, object)))
  if (selected.length !== state.selectedIds.length) state.selectedIds = selected
}

export const initializeFog = (state, saved) => {
  state.fog = createFog(state.map, saved)
  updateFog(state)
  return state
}

// Объединяем соседние клетки строки в один ромбовидный участок SVG.
export const getFogPaths = (map, fog) => {
  const paths = { unknown: '', explored: '' }
  const { cols, rows } = map.terrain
  const status = index => fog.visible[index] ? null : fog.explored[index] ? 'explored' : 'unknown'
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols;) {
      const kind = status(row * cols + col)
      const start = col++
      if (!kind) continue
      while (col < cols && status(row * cols + col) === kind) col++
      const point = (c, r) => worldToScreen(c * map.gridSize - map.width / 2, r * map.gridSize - map.height / 2, map.gridSize)
      const corners = [point(start, row), point(col, row), point(col, row + 1), point(start, row + 1)]
      paths[kind] += `M${corners.map(({ x, y }) => `${x},${y}`).join('L')}Z`
    }
  }
  return paths
}
