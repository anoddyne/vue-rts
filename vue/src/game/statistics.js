import { createResourceAmounts } from './objects.js'

// Создание пустой статистики одной нации
export const createNationStatistics = () => ({
  gatheredResources: createResourceAmounts(),
  destroyedUnits: 0,
  destroyedBuildings: 0,
})

// Создание статистики всех наций игрового сеанса
export const createStatistics = (nations) => {
  const statistics = {}

  for (const nation of nations) {
    statistics[nation.id] = createNationStatistics()
  }

  return statistics
}

// Учёт ресурсов, доставленных на склад
export const recordGatheredResource = (
  statistics,
  nationId,
  resourceType,
  amount
) => {
  const nation = statistics?.[nationId]

  if (!nation || amount <= 0) return

  if (!(resourceType in nation.gatheredResources)) return

  nation.gatheredResources[resourceType] += amount
}

// Учёт уничтоженных игровых объектов
export const recordDestroyedObject = (
  statistics,
  nationId,
  target
) => {
  const nation = statistics?.[nationId]

  if (!nation || !target || target.group === nationId) return

  if (target.kind === 'unit') {
    nation.destroyedUnits++
  } else if (target.kind === 'building') {
    nation.destroyedBuildings++
  }
}
