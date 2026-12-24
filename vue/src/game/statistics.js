import { createResourceAmounts, OBJECT_KINDS, RESOURCE_TYPES } from './objects.js'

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

// Строки таблицы статистики: добытые ресурсы и уничтоженные объекты
export const getStatisticsRows = () => [
  ...Object.entries(RESOURCE_TYPES).map(([resource, type]) => ({
    label: `Добыто: ${type.material.toLowerCase()}`,
    resource,
  })),
  { label: 'Уничтожено персонажей', key: 'destroyedUnits' },
  { label: 'Уничтожено зданий', key: 'destroyedBuildings' },
]

// Значение показателя одной нации для строки таблицы
export const getStatisticValue = (statistics, nationId, row) => {
  const nation = statistics?.[nationId]
  if (!nation) return 0
  if (row.resource) return nation.gatheredResources?.[row.resource] ?? 0
  return nation[row.key] ?? 0
}

// Учёт ресурсов, доставленных на склад
export const recordGatheredResource = (statistics, nationId, resourceType, amount) => {
  const nation = statistics?.[nationId]

  if (!nation || amount <= 0) return

  if (!(resourceType in nation.gatheredResources)) return

  nation.gatheredResources[resourceType] += amount
}

// Учёт уничтоженных игровых объектов
export const recordDestroyedObject = (statistics, nationId, target) => {
  const nation = statistics?.[nationId]

  if (!nation || !target || target.group === nationId) return

  if (target.kind === OBJECT_KINDS.UNIT) {
    nation.destroyedUnits++
  } else if (target.kind === OBJECT_KINDS.BUILDING) {
    nation.destroyedBuildings++
  }
}
