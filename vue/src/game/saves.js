// Сохранения игры в нескольких слотах localStorage
// Снимок хранит карту, объекты, события, маршруты, выбор,
// состояние игры и ресурсы групп

import {
  TYPE_TABLES,
  createUnit,
  createBuilding,
  createResource,
  createResourceAmounts,
  getGroupColor,
  getTypeKey,
  setNextElementId,
} from './objects.js'
import { setNextEventIds } from './events.js'
import { decodeTerrain } from './terrain.js'
import { createStatistics } from './statistics.js'
import { serializeFog, deserializeFog } from './fogOfWar.js'

export const SLOT_COUNT = 5

// Во второй версии добавлены нации, дипломатия, режим победы и золото
// В третьей версии добавлены склады, запасы, груз юнитов, туман и статистика
const SAVE_VERSION = 3

// Недостающие поля старых сохранений заполняются при чтении
const MIN_SAVE_VERSION = 1
const STORAGE_PREFIX = 'rts:save:'

const slotKey = (slot) => STORAGE_PREFIX + slot

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

// Проверяем размеры карты и данные местности
const isValidMap = (map) => {
  return (
    isObject(map) &&
    Number.isFinite(map.width) &&
    map.width > 0 &&
    Number.isFinite(map.height) &&
    map.height > 0 &&
    Number.isFinite(map.gridSize) &&
    map.gridSize > 0 &&
    isObject(map.terrain) &&
    Number.isInteger(map.terrain.cols) &&
    map.terrain.cols > 0 &&
    Number.isInteger(map.terrain.rows) &&
    map.terrain.rows > 0 &&
    typeof map.terrain.codes === 'string' &&
    map.terrain.codes.length === map.terrain.cols * map.terrain.rows &&
    /^[01]+$/.test(map.terrain.codes)
  )
}

// Проверяем обязательные поля сохранения
const isValidSnapshot = (snapshot) => {
  return (
    isObject(snapshot) &&
    Number.isInteger(snapshot.version) &&
    snapshot.version >= MIN_SAVE_VERSION &&
    isValidMap(snapshot.map) &&
    Array.isArray(snapshot.elements)
  )
}

// Дополняем данные старых сохранений
const normalizeSnapshot = (snapshot) => {
  const elements = snapshot.elements.filter(isObject)
  let nations

  if (Array.isArray(snapshot.nations) && snapshot.nations.length) {
    nations = snapshot.nations
  } else {
    const groups = elements.map((row) => row.group).filter(Boolean)

    nations = [...new Set(groups)].map((id) => ({
      id,
      name: `Нация ${id}`,
      color: getGroupColor(id),
    }))
  }

  return {
    ...snapshot,
    version: SAVE_VERSION,
    scenarioName: snapshot.scenarioName ?? 'Сохранённая игра',
    startedGroups: snapshot.startedGroups ?? nations.length,
    homeView: isObject(snapshot.homeView) ? snapshot.homeView : { x: 0, y: 0 },
    resources: isObject(snapshot.resources) ? snapshot.resources : {},
    fog: isObject(snapshot.fog) ? snapshot.fog : null,
    selectedIds: Array.isArray(snapshot.selectedIds) ? snapshot.selectedIds : [],
    paused: Boolean(snapshot.paused),
    gameOver: snapshot.gameOver ?? null,
    nations,
    relations: isObject(snapshot.relations) ? snapshot.relations : {},
    victory: isObject(snapshot.victory) ? snapshot.victory : { mode: 'destruction' },
    gold: isObject(snapshot.gold) ? snapshot.gold : {},
    statistics: isObject(snapshot.statistics) ? snapshot.statistics : null,
    events: (Array.isArray(snapshot.events) ? snapshot.events : []).filter(isObject),
    elements,
  }
}

// Читаем сохранение и определяем состояние слота
const readSlot = (slot) => {
  let raw

  try {
    raw = localStorage.getItem(slotKey(slot))
  } catch {
    return { status: 'corrupt', snapshot: null }
  }

  if (!raw) {
    return { status: 'empty', snapshot: null }
  }

  let snapshot

  try {
    snapshot = JSON.parse(raw)
  } catch {
    return { status: 'corrupt', snapshot: null }
  }

  if (!isObject(snapshot) || !Number.isInteger(snapshot.version) || snapshot.version < MIN_SAVE_VERSION) {
    return { status: 'corrupt', snapshot: null }
  }

  if (snapshot.version > SAVE_VERSION) {
    return {
      status: 'unsupported',
      snapshot: null,
      version: snapshot.version,
    }
  }

  if (!isValidSnapshot(snapshot)) {
    return { status: 'corrupt', snapshot: null }
  }

  return {
    status: snapshot.version < SAVE_VERSION ? 'legacy' : 'ok',
    snapshot: normalizeSnapshot(snapshot),
    version: snapshot.version,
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

// Формируем данные слотов для меню
export const listSaves = () => {
  return Array.from({ length: SLOT_COUNT }, (_, slot) => {
    const { status, snapshot, version } = readSlot(slot)

    if (status === 'empty') {
      return { slot, empty: true }
    }

    if (!snapshot) {
      return { slot, empty: false, corrupt: true, status, version }
    }

    const width = Math.round(snapshot.map.width / snapshot.map.gridSize)
    const height = Math.round(snapshot.map.height / snapshot.map.gridSize)

    return {
      slot,
      name: snapshot.scenarioName,
      savedAt: snapshot.savedAt,
      mapLabel: `${width}×${height} секций`,
      groups: snapshot.startedGroups,
      legacy: status === 'legacy',
      version,
    }
  })
}

export const loadGameSnapshot = (slot) => readSlot(slot).snapshot

// Дата сохранения для отображения в меню
export const formatSaveDate = (iso) => {
  const date = new Date(iso)

  if (Number.isNaN(date.getTime())) {
    return 'дата неизвестна'
  }

  return date.toLocaleString()
}

// Записываем текущее состояние игры в слот
export const saveGame = (slot, state) => {
  if (!Number.isInteger(slot) || slot < 0 || slot >= SLOT_COUNT) {
    return false
  }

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

// Ключ типа не зависит от названия объекта
// Объекты без ключа не записываются в сохранение
const serializeElement = (element) => {
  const typeKey = getTypeKey(element)

  if (!typeKey) {
    return null
  }

  return {
    id: element.id,
    kind: element.kind,
    typeKey,
    x: element.x,
    y: element.y,
    group: element.group ?? null,
    health: element.health,
    attackCooldown: element.attackCooldown ?? 0,
    // Направление взгляда и переносимый груз
    facing: element.facing ?? 1,
    cargo: element.cargo,
    cargoType: element.cargoType ?? null,
    // Содержимое склада и запас месторождения
    storedResources: element.storedResources,
    stock: element.stock,
  }
}

// Недостающие виды ресурсов заполняются нулями
const normalizeAmounts = (amounts = {}) => ({ ...createResourceAmounts(), ...amounts })

const restoreElement = (row) => {
  if (!isObject(row) || typeof row.typeKey !== 'string') {
    return null
  }

  const type = TYPE_TABLES[row.kind]?.[row.typeKey]

  if (!type) {
    return null
  }

  let element

  if (row.kind === 'unit') {
    element = createUnit(type, row.x, row.y, row.group)
  } else if (row.kind === 'building') {
    element = createBuilding(type, row.x, row.y, row.group)
  } else {
    element = createResource(row.typeKey, row.x, row.y, row.stock)
  }

  const restored = {
    ...element,
    id: row.id,
    health: row.health,
    attackCooldown: row.attackCooldown,
  }

  if (row.facing !== undefined) {
    restored.facing = row.facing
  }

  if (row.cargo !== undefined) {
    restored.cargo = row.cargo
    restored.cargoType = row.cargoType ?? null
  }

  if (row.storedResources) {
    restored.storedResources = normalizeAmounts(row.storedResources)
  }

  return restored
}

// Восстанавливаем ресурсы каждой группы
const normalizeResources = (resources = {}) => {
  return Object.fromEntries(Object.entries(resources).map(([group, amounts]) => [group, normalizeAmounts(amounts)]))
}

export const serializeGame = (state) => {
  return {
    version: SAVE_VERSION,
    savedAt: new Date().toISOString(),
    scenarioId: state.scenarioId,
    scenarioName: state.scenarioName,
    startedGroups: state.startedGroups,
    homeView: state.homeView,
    resources: state.resources,
    fog: serializeFog(state.fog),
    selectedIds: state.selectedIds,
    paused: state.paused,
    gameOver: state.gameOver,
    // Данные наций и состояние игрового сеанса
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
    elements: state.elements.map(serializeElement).filter(Boolean),
    // Сохраняем события вместе с маршрутами
    events: state.events.map((event) => ({ ...event })),
  }
}

export const deserializeGame = (snapshot) => {
  const elements = snapshot.elements.map(restoreElement).filter(Boolean)

  const events = snapshot.events.map((event) => ({
    ...event,
    path: event.path?.map((point) => ({ ...point })) ?? null,
  }))

  const map = {
    width: snapshot.map.width,
    height: snapshot.map.height,
    gridSize: snapshot.map.gridSize,
    terrain: decodeTerrain(snapshot.map.terrain.codes, snapshot.map.terrain.cols, snapshot.map.terrain.rows),
  }

  const fog = deserializeFog(map, snapshot.fog)

  // Учитываем ID объектов и запомненных зданий
  const savedElements = [...elements, ...Object.values(fog.buildings)]
  const maxElementId = savedElements.reduce((max, element) => Math.max(max, element.id), 0)

  setNextElementId(maxElementId + 1)

  // Продолжаем нумерацию сохраненных событий
  const maxEventId = events.reduce((max, event) => Math.max(max, event.id), 0)
  const maxLinkId = events.reduce((max, event) => Math.max(max, event.linkId), 0)

  setNextEventIds(maxEventId + 1, maxLinkId + 1)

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
    fog,
  }
}
