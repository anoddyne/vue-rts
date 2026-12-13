// Кастомные сценарии из редактора карт: список в localStorage.
// Сценарий — данные карты (NxN секций, тайлы местности), объекты строками
// [kind, TYPE_KEY, x, y, group], начальные ресурсы групп и политика наций:
// nations [{id, name}], victory {mode, goal?}, relations {«a:b»: 'enemy'|'ally'}.
const STORAGE_KEY = 'rts:custom-scenarios'

const readAll = () => {
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return Array.isArray(list) ? list : []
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

export const getCustomScenario = (id) => readAll().find(scenario => scenario.id === id) ?? null

// Сохраняет сценарий (новый или перезапись существующего по id). Возвращает id или null при ошибке.
export const saveCustomScenario = (scenario) => {
  const list = readAll()
  const id = scenario.id ?? `custom-${Date.now().toString(36)}`
  const stored = { ...scenario, id, custom: true }
  const index = list.findIndex(item => item.id === id)
  if (index >= 0) list[index] = stored
  else list.push(stored)
  return writeAll(list) ? id : null
}

export const deleteCustomScenario = (id) => writeAll(readAll().filter(scenario => scenario.id !== id))
