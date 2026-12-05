import { RESOURCE_LABELS, isBuilding } from './objects.js'
import { PLAYER_NATION_ID } from './nations.js'

export const MARKET_COMMISSION = 10
export const MARKET_RESOURCES = Object.keys(RESOURCE_LABELS)

export const getExchangeQuote = (from, to, amount) => {
  if (!MARKET_RESOURCES.includes(from) || !MARKET_RESOURCES.includes(to)
    || from === to || !Number.isSafeInteger(amount) || amount <= 0) return 0
  // Округление вниз: дробные единицы ресурсов не начисляются.
  return amount - Math.ceil(amount / (100 / MARKET_COMMISSION))
}

export const getMarketTrade = (state, { buildingId, from, to, amount }) => {
  if (state.gameOver) return null
  const market = state.elements.find(element => element.id === buildingId)
  if (!market || !isBuilding(market) || !market.type.tradesResources
    || market.group !== PLAYER_NATION_ID || market.health <= 0) return null
  const received = getExchangeQuote(from, to, amount)
  const balance = state.resources[market.group]
  if (!received || !balance || !Number.isSafeInteger(balance[from])
    || balance[from] < amount || !Number.isSafeInteger(balance[to])
    || balance[to] < 0 || !Number.isSafeInteger(balance[to] + received)) return null
  return { group: market.group, from, to, amount, received }
}
