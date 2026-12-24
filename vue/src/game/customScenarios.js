// Кастомные сценарии из редактора карт: список в localStorage.
// Сценарий — данные карты (NxN секций, тайлы местности), объекты строками
// [kind, TYPE_KEY, x, y, group], начальные ресурсы групп и политика наций:
// nations [{id, name}], victory {mode, goal?}, relations {«a:b»: 'enemy'|'ally'}.
import { GRID_SIZE } from './terrain.js'

const STORAGE_KEY = 'rts:custom-scenarios'
const SCENARIO_VERSION = 1
const OBJECT_KINDS = new Set(['unit', 'building', 'resource'])

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

const normalizeObjectRow = (row) => {
  if (
    !Array.isArray(row) ||
    row.length < 4 ||
    !OBJECT_KINDS.has(row[0]) ||
    typeof row[1] !== 'string' ||
    !Number.isFinite(row[2]) ||
    !Number.isFinite(row[3])
  )
    return null
  const extra = Number(row[4])
  return [
    row[0],
    row[1],
    Math.round(row[2]),
    Math.round(row[3]),
    Number.isFinite(extra) ? extra : row[0] === 'resource' ? undefined : 1,
  ]
}

// Сценарий из localStorage считаем недоверенным: проверяем карту и выкидываем битые записи
export const normalizeScenario = (raw) => {
  if (!isObject(raw) || typeof raw.id !== 'string' || !raw.id) return null
  const n = Math.floor(Number(raw.n))
  if (!Number.isFinite(n) || n <= 0) return null
  const terrain = isObject(raw.terrain) ? raw.terrain : {}
  const cols = Math.floor(Number(terrain.cols)) || n
  const rows = Math.floor(Number(terrain.rows)) || n
  const codes = typeof terrain.codes === 'string' ? terrain.codes : ''
  if (cols <= 0 || rows <= 0 || codes.length !== cols * rows || !/^[01]+$/.test(codes)) return null
  return {
    ...raw,
    version: SCENARIO_VERSION,
    custom: true,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'Сценарий без имени',
    description: typeof raw.description === 'string' ? raw.description : '',
    gridSize: Math.floor(Number(raw.gridSize)) || GRID_SIZE,
    n,
    terrain: { cols, rows, codes },
    objects: (Array.isArray(raw.objects) ? raw.objects : []).map(normalizeObjectRow).filter(Boolean),
    resources: isObject(raw.resources) ? raw.resources : {},
    nations: (Array.isArray(raw.nations) ? raw.nations : []).filter(
      (nation) => isObject(nation) && Number.isFinite(nation.id),
    ),
    victory: isObject(raw.victory) ? raw.victory : { mode: 'destruction' },
    relations: isObject(raw.relations) ? raw.relations : {},
  }
}

const readAll = () => {
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (!Array.isArray(list)) return []
    return list.map(normalizeScenario).filter(Boolean)
  } catch {
    return []
  }
}

const writeAll = (list) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
    return true
  } catch {
    return false
  }
}

export const listCustomScenarios = () => readAll()

export const getCustomScenario = (id) => readAll().find((scenario) => scenario.id === id) ?? null

// Сохраняет сценарий (новый или перезапись существующего по id). Возвращает id или null при ошибке.
export const saveCustomScenario = (scenario) => {
  const list = readAll()
  const id = scenario.id ?? `custom-${Date.now().toString(36)}`
  const stored = normalizeScenario({ ...scenario, id })
  if (!stored) return null
  const index = list.findIndex((item) => item.id === id)
  if (index >= 0) list[index] = stored
  else list.push(stored)
  return writeAll(list) ? id : null
}

export const deleteCustomScenario = (id) => writeAll(readAll().filter((scenario) => scenario.id !== id))
