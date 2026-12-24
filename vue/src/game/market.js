import { RESOURCE_TYPES, getNationWarehouses, isBuilding } from './objects.js'
import { PLAYER_NATION_ID } from './nations.js'

export const MARKET_COMMISSION = 10
// Торгуются ресурсы, которые хранятся на складах нации
export const MARKET_RESOURCES = Object.keys(RESOURCE_TYPES)

export const getExchangeQuote = (from, to, amount) => {
  // Обмен кратен 10 (шаг ввода и ёмкость носильщика): тогда комиссия ровно 10%,
  // без округления, искажающего мелкие суммы.
  if (
    !MARKET_RESOURCES.includes(from) ||
    !MARKET_RESOURCES.includes(to) ||
    from === to ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount % 10 !== 0
  )
    return 0
  return amount - Math.ceil(amount / (100 / MARKET_COMMISSION))
}

export const getMarketTrade = (state, { buildingId, from, to, amount }) => {
  if (state.gameOver) return null
  const market = state.elements.find((element) => element.id === buildingId)
  if (
    !market ||
    !isBuilding(market) ||
    !market.type.tradesResources ||
    market.group !== PLAYER_NATION_ID ||
    market.health <= 0
  )
    return null
  const received = getExchangeQuote(from, to, amount)
  if (!received) return null
  // Ресурсы нации лежат на её складах: отдаваемое списывается с них,
  // полученное привозится на склад, ближайший к рынку
  const warehouses = getNationWarehouses(state.elements, market.group)
  const stock = warehouses.reduce((sum, warehouse) => sum + (warehouse.storedResources[from] ?? 0), 0)
  if (!warehouses.length || stock < amount) return null
  const [warehouse] = [...warehouses].sort(
    (a, b) => Math.hypot(a.x - market.x, a.y - market.y) - Math.hypot(b.x - market.x, b.y - market.y),
  )
  return { nationId: market.group, from, to, amount, received, warehouseId: warehouse.id }
}
