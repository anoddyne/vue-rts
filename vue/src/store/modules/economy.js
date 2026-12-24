// Экономика: ресурсы складов, цены, золото за сессию, рынок и условие победы.
import { getMarketTrade } from '@/game/market.js'
import { createResourceAmounts, getNationWarehouses } from '@/game/objects.js'
import { PLAYER_NATION_ID, relationKey, DEFAULT_RELATION } from '@/game/nations.js'

export const goldInWarehouses = (elements) => {
  const totals = new Map()
  for (const element of elements) {
    if (!element.type.storesResources) continue
    totals.set(element.group, (totals.get(element.group) ?? 0) + element.storedResources.gold)
  }
  return totals
}

// Подсчёт всех доступных ресурсов на складах нации
const getNationResources = (elements, nationId) => {
  const resources = createResourceAmounts()
  const warehouses = getNationWarehouses(elements, nationId)

  for (const warehouse of warehouses) {
    for (const key of Object.keys(resources)) {
      resources[key] += warehouse.storedResources[key] ?? 0
    }
  }

  return resources
}

// Проверка достаточности ресурсов
export const canAfford = (elements, nationId, cost) => {
  if (!cost) return false
  const resources = getNationResources(elements, nationId)
  return Object.entries(cost).every(([key, amount]) => (resources[key] ?? 0) >= amount)
}

// Списание ресурсов со складов нации
export const spendResources = (elements, nationId, cost) => {
  if (!canAfford(elements, nationId, cost)) return false
  const warehouses = getNationWarehouses(elements, nationId)

  for (const [key, amount] of Object.entries(cost)) {
    let remaining = amount

    for (const warehouse of warehouses) {
      if (remaining <= 0) break
      const available = warehouse.storedResources[key] ?? 0
      const spent = Math.min(available, remaining)
      warehouse.storedResources[key] = available - spent
      remaining -= spent
    }
  }

  return true
}

export const addGold = (state, { nationId, amount }) => {
  state.gold[nationId] = (state.gold[nationId] ?? 0) + amount
}

// Число юнитов нации
const nationUnitCount = (state, group) =>
  state.elements.filter((element) => element.kind === 'unit' && element.group === group).length

// Финал игры по режиму победы сценария (state.victory):
// - destruction (по умолчанию): осталась одна нация — все вражеские персонажи и здания уничтожены
// - extermination: у всех вражеских наций не осталось персонажей; поражение — у нации игрока
//   не осталось юнитов (побеждает враг с наибольшим отрядом)
// - economy: первая нация, добывшая за сессию goal золота; поражение — то же, что в уничтожении
export const detectGameOver = (state) => {
  if (state.gameOver) return null
  const mode = state.victory?.mode ?? 'destruction'

  const nationIds = state.nations.map((nation) => nation.id)
  const hasUnits = (group) => nationUnitCount(state, group) > 0
  const hasAnything = (group) => state.elements.some((element) => element.group === group)
  const enemies = nationIds.filter(
    (id) =>
      id !== PLAYER_NATION_ID && (state.relations[relationKey(PLAYER_NATION_ID, id)] ?? DEFAULT_RELATION) === 'enemy',
  )
  // Поражение: у нации игрока не осталось юнитов — побеждает враг с наибольшим отрядом
  const defeat = () => {
    const survivors = enemies.filter(hasUnits)
    return { winner: survivors.sort((a, b) => nationUnitCount(state, b) - nationUnitCount(state, a))[0] ?? null }
  }

  // Экономика: побеждает первая нация, добравшаяся до цели; у игрока не осталось
  // юнитов — поражение, иначе игра не завершилась бы никогда
  if (mode === 'economy') {
    const goal = state.victory?.goal ?? Infinity
    const winner = nationIds.find((id) => (state.gold[id] ?? 0) >= goal)
    if (winner) return { winner }
    if (state.startedGroups >= 2 && !hasUnits(PLAYER_NATION_ID)) return defeat()
    return null
  }

  if (state.startedGroups < 2) return null

  // Разрушение: осталась одна нация — она и победила
  const alive = nationIds.filter(hasAnything)
  if (mode === 'destruction') {
    if (alive.length <= 1) return { winner: alive[0] ?? null }
    return null
  }

  // Уничтожение: у всех вражеских наций не осталось персонажей
  if (enemies.length && enemies.every((id) => !hasUnits(id))) return { winner: PLAYER_NATION_ID }
  if (!hasUnits(PLAYER_NATION_ID)) return defeat()
  return null
}

export const getters = {
  // Доступные ресурсы на складах конкретной нации
  getNationResources: (state) => (nationId) => getNationResources(state.elements, nationId),
  // Проверка возможности обмена ресурсов
  canTrade: (state) => (request) => Boolean(getMarketTrade(state, request)),
  // Проверка возможности создания объекта за ресурсы
  canAfford: (state) => (nationId, cost) => canAfford(state.elements, nationId, cost),
}

export const mutations = {
  TRADE_RESOURCES: (state, request) => {
    const trade = getMarketTrade(state, request)
    if (!trade) return
    const { nationId, from, to, amount, received, warehouseId } = trade
    if (!spendResources(state.elements, nationId, { [from]: amount })) return
    const warehouse = state.elements.find((element) => element.id === warehouseId)
    warehouse.storedResources[to] += received
    // Экономическая победа считает золото, полученное за сессию: траты его не уменьшают
    if (to === 'gold') addGold(state, { nationId, amount: received })
  },
}

export const actions = {
  tradeResources: (store, request) => {
    if (!getMarketTrade(store.state, request)) return false
    store.commit('TRADE_RESOURCES', request)
    return true
  },
}
