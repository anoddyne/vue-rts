// Сохранения игры: несколько слотов в localStorage. Снимок хранит всё состояние мира:
// карту с местностью, объекты, начавшиеся события (вместе с уже построенными путями
// обхода — игра продолжается ровно с того момента, где остановилась), выбор, паузу,
// конец игры и ресурсы групп.
import {
  TYPE_TABLES,
  createUnit,
  createBuilding,
  createResource,
  createResourceAmounts,
  getTypeKey,
  setNextElementId,
} from './objects.js'
import { setNextEventIds } from './events.js'
import { decodeTerrain } from './terrain.js'
import { createStatistics } from './statistics.js'

export const SLOT_COUNT = 5

// 2 — в снимок добавлены нации, дипломатия, режим победы и золото наций
// 3 — месторождения с запасом и складами, груз и направление взгляда юнитов,
//     туман войны и статистика игрового сеанса
const SAVE_VERSION = 3
const STORAGE_PREFIX = 'rts:save:'

const slotKey = (slot) => STORAGE_PREFIX + slot

const readSlot = (slot) => {
  try {
    const snapshot = JSON.parse(localStorage.getItem(slotKey(slot)))
    return snapshot?.version === SAVE_VERSION ? snapshot : null
  } catch {
    return null
  }
}

const writeSlot = (slot, snapshot) => {
  try {
    localStorage.setItem(slotKey(slot), JSON.stringify(snapshot))
    return true
  } catch {
    return false
  }
}

// Метаданные слотов для меню: сохранение читается целиком только при загрузке игры
export const listSaves = () => Array.from({ length: SLOT_COUNT }, (_, slot) => {
  const snapshot = readSlot(slot)
  if (!snapshot) return { slot, empty: true }
  return {
    slot,
    name: snapshot.scenarioName,
    savedAt: snapshot.savedAt,
    mapLabel: `${Math.round(snapshot.map.width / snapshot.map.gridSize)}×${Math.round(snapshot.map.height / snapshot.map.gridSize)} секций`,
    groups: snapshot.startedGroups,
  }
})

export const loadGameSnapshot = (slot) => readSlot(slot)

// Дата сохранения для списков слотов (главная страница и меню сохранений)
export const formatSaveDate = (iso) => new Date(iso).toLocaleString()

// Запись текущего состояния игры в слот
export const saveGame = (slot, state) => {
  if (!Number.isInteger(slot) || slot < 0 || slot >= SLOT_COUNT) return false
  return writeSlot(slot, serializeGame(state))
}

export const deleteSave = (slot) => {
  try {
    localStorage.removeItem(slotKey(slot))
    return true
  } catch {
    return false
  }
}

const serializeElement = (element) => ({
  id: element.id,
  kind: element.kind,
  typeKey: getTypeKey(element),
  x: element.x,
  y: element.y,
  group: element.group ?? null,
  health: element.health,
  attackCooldown: element.attackCooldown ?? 0,
  // Направление взгляда (объёмные юниты) и груз носильщиков
  facing: element.facing ?? 1,
  cargo: element.cargo,
  cargoType: element.cargoType ?? null,
  // Склад: накопленные ресурсы; месторождение: оставшийся запас
  storedResources: element.storedResources,
  stock: element.stock,
})

// Ресурсы склада из снимка: недостающие виды дозаполняются нулями, чтобы старые
// сохранения не теряли новые виды ресурсов (и не получали NaN при пополнении склада)
const normalizeAmounts = (amounts = {}) => ({ ...createResourceAmounts(), ...amounts })

const restoreElement = (row) => {
  const type = TYPE_TABLES[row.kind]?.[row.typeKey]
  if (!type) return null
  const element = row.kind === 'unit'
    ? createUnit(type, row.x, row.y, row.group)
    : row.kind === 'building'
      ? createBuilding(type, row.x, row.y, row.group)
      : createResource(row.typeKey, row.x, row.y, row.stock)
  return {
    ...element,
    id: row.id,
    health: row.health,
    attackCooldown: row.attackCooldown,
    ...(row.facing !== undefined && { facing: row.facing }),
    ...(row.cargo !== undefined && { cargo: row.cargo, cargoType: row.cargoType ?? null }),
    ...(row.storedResources && { storedResources: normalizeAmounts(row.storedResources) }),
  }
}

// Ресурсы групп из снимка: недостающие ключи дозаполняются нулями
const normalizeResources = (resources = {}) => Object.fromEntries(
  Object.entries(resources).map(([group, amounts]) => [group, normalizeAmounts(amounts)]),
)

export const serializeGame = (state) => ({
  version: SAVE_VERSION,
  savedAt: new Date().toISOString(),
  scenarioId: state.scenarioId,
  scenarioName: state.scenarioName,
  startedGroups: state.startedGroups,
  homeView: state.homeView,
  resources: state.resources,
  fog: { explored: state.fog.explored, buildings: state.fog.buildings },
  selectedIds: state.selectedIds,
  paused: state.paused,
  gameOver: state.gameOver,
  // Нации, дипломатия, режим победы и накопленное золото — часть состояния мира
  nations: state.nations,
  relations: state.relations,
  victory: state.victory,
  gold: state.gold,
  statistics: state.statistics,
  map: {
    width: state.map.width,
    height: state.map.height,
    gridSize: state.map.gridSize,
    terrain: {
      cols: state.map.terrain.cols,
      rows: state.map.terrain.rows,
      codes: state.map.terrain.cells.join(''),
    },
  },
  elements: state.elements.map(serializeElement),
  // События — простые объекты с координатами и путями обхода, сериализуются как есть
  events: state.events.map(event => ({ ...event })),
})

export const deserializeGame = (snapshot) => {
  const elements = snapshot.elements.map(restoreElement).filter(Boolean)
  const events = snapshot.events.map(event => ({ ...event, path: event.path?.map(point => ({ ...point })) ?? null }))
  const map = {
    width: snapshot.map.width,
    height: snapshot.map.height,
    gridSize: snapshot.map.gridSize,
    terrain: decodeTerrain(snapshot.map.terrain.codes, snapshot.map.terrain.cols, snapshot.map.terrain.rows),
  }
  // Счётчики id продолжаются с максимумов: новые объекты и события не переиспользуют старые id
  setNextElementId([...elements, ...Object.values(snapshot.fog?.buildings ?? {})].reduce((max, element) => Math.max(max, element.id), 0) + 1)
  setNextEventIds(
    events.reduce((max, event) => Math.max(max, event.id), 0) + 1,
    events.reduce((max, event) => Math.max(max, event.linkId), 0) + 1,
  )
  return {
    map,
    scenarioId: snapshot.scenarioId,
    scenarioName: snapshot.scenarioName,
    startedGroups: snapshot.startedGroups,
    homeView: snapshot.homeView,
    nations: snapshot.nations,
    relations: snapshot.relations,
    victory: snapshot.victory,
    gold: snapshot.gold,
    statistics: snapshot.statistics ?? createStatistics(snapshot.nations),
    elements,
    events,
    selectedIds: snapshot.selectedIds,
    paused: snapshot.paused,
    gameOver: snapshot.gameOver,
    resources: normalizeResources(snapshot.resources),
    fog: snapshot.fog,
  }
}
