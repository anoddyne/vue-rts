// Подготовленные и пользовательские сценарии. Объект задается строкой
// [kind, TYPE_KEY, x, y, group] (у месторождений вместо группы — начальный запас).
// Запуск сценария пересоздаёт состояние модуля game.
import { createMap, worldToScreen } from './map.js'
import { GRID_SIZE, createTerrain, decodeTerrain } from './terrain.js'
import { UNIT_TYPES, BUILDING_TYPES, RESOURCE_TYPES, createUnit, createBuilding, createResource, createResourceAmounts } from './objects.js'
import { createNation, createRelations } from './nations.js'
import { getCustomScenario } from './customScenarios.js'

export const SCENARIOS = [
  {
    id: 'sandbox',
    name: 'Песочница',
    description: 'Своя база и две вражеские нации рядом.',
    nations: [
      { id: 1, name: 'Империя' },
      { id: 2, name: 'Орда' },
      { id: 3, name: 'Клан' },
    ],
    victory: { mode: 'destruction' },
    objects: [
      ['building', 'TOWN_CENTER', -600, -400, 1],
      ['building', 'HOUSE', -800, -200, 1],
      ['building', 'BARRACKS', -500, -100, 1],
      ['unit', 'VILLAGER', -450, -300, 1],
      ['unit', 'VILLAGER', -400, -350, 1],
      ['unit', 'VILLAGER', -350, -400, 1],
      ['unit', 'MILITIA', -500, -200, 1],
      ['unit', 'ARCHER', -450, -10, 1],
      ['unit', 'SCOUT', -500, -600, 1],
      // Группа 2 — справа
      ['building', 'TOWN_CENTER', 700, -300, 2],
      ['building', 'BARRACKS', 760, 0, 2],
      ['unit', 'VILLAGER', 520, -320, 2],
      ['unit', 'VILLAGER', 520, -260, 2],
      ['unit', 'MILITIA', 560, -80, 2],
      ['unit', 'MILITIA', 560, -20, 2],
      ['unit', 'ARCHER', 600, 40, 2],
      // Группа 3 — снизу
      ['building', 'TOWN_CENTER', 400, 600, 3],
      ['building', 'HOUSE', -200, 600, 3],
      ['building', 'BARRACKS', 80, 640, 3],
      ['unit', 'VILLAGER', 350, 400, 3],
      ['unit', 'MILITIA', -60, 480, 3],
      ['unit', 'ARCHER', 0, 480, 3],
      ['unit', 'SCOUT', 60, 480, 3],
      ['unit', 'SCOUT', 120, 480, 3],

    ],
  },
  {
    id: 'duel',
    name: 'Дуэль',
    description: 'Две нации в противоположных углах карты.',
    nations: [
      { id: 1, name: 'Империя' },
      { id: 2, name: 'Орда' },
    ],
    victory: { mode: 'extermination' },
    objects: [
      // Группа 1 — верхний угол
      ['building', 'TOWN_CENTER', -1150, -950, 1],
      ['building', 'BARRACKS', -1350, -770, 1],
      ['building', 'HOUSE', -970, -1130, 1],
      ['unit', 'VILLAGER', -950, -850, 1],
      ['unit', 'MILITIA', -890, -810, 1],
      ['unit', 'ARCHER', -1000, -800, 1],
      ['unit', 'SCOUT', -830, -900, 1],
      // Группа 2 — нижний угол
      ['building', 'TOWN_CENTER', 1150, 950, 2],
      ['building', 'BARRACKS', 1350, 770, 2],
      ['building', 'HOUSE', 970, 1130, 2],
      ['unit', 'VILLAGER', 950, 850, 2],
      ['unit', 'MILITIA', 890, 810, 2],
      ['unit', 'ARCHER', 1000, 800, 2],
      ['unit', 'SCOUT', 830, 900, 2],
    ],
  },
  {
    id: 'threeway',
    name: 'Три нации',
    description: 'Три нации у трёх углов ромба карты.',
    nations: [
      { id: 1, name: 'Империя' },
      { id: 2, name: 'Королевство' },
      { id: 3, name: 'Клан' },
    ],
    victory: { mode: 'extermination' },
    objects: [
      // Группа 1 — верхний угол
      ['building', 'TOWN_CENTER', -1150, -950, 1],
      ['building', 'HOUSE', -1330, -790, 1],
      ['unit', 'VILLAGER', -900, -930, 1],
      ['unit', 'MILITIA', -960, -870, 1],
      ['unit', 'ARCHER', -920, -830, 1],
      ['unit', 'SCOUT', -840, -1010, 1],
      // Группа 2 — левый угол
      ['building', 'TOWN_CENTER', -1150, 950, 2],
      ['building', 'HOUSE', -1330, 790, 2],
      ['unit', 'VILLAGER', -900, 930, 2],
      ['unit', 'MILITIA', -960, 870, 2],
      ['unit', 'ARCHER', -920, 830, 2],
      ['unit', 'SCOUT', -840, 1010, 2],
      // Группа 3 — нижний угол
      ['building', 'TOWN_CENTER', 1150, 950, 3],
      ['building', 'HOUSE', 1330, 790, 3],
      ['unit', 'VILLAGER', 900, 930, 3],
      ['unit', 'MILITIA', 960, 870, 3],
      ['unit', 'ARCHER', 920, 830, 3],
      ['unit', 'SCOUT', 840, 1010, 3],
    ],
  },
]

// Шесть групп по кругу: у каждой городской центр, казармы и отряд из шести юнитов
const createCircleOfGroups = (count, radius) => Array.from({ length: count }, (_, index) => {
  const group = index + 1
  const angle = (index / count) * 2 * Math.PI
  const x = Math.round(Math.cos(angle) * radius)
  const y = Math.round(Math.sin(angle) * radius)
  const toCenter = { x: -Math.cos(angle), y: -Math.sin(angle) }
  const at = (distance, side) => [
    Math.round(x + toCenter.x * distance - toCenter.y * side),
    Math.round(y + toCenter.y * distance + toCenter.x * side),
  ]
  return [
    ['building', 'TOWN_CENTER', x, y, group],
    ['building', 'BARRACKS', ...at(0, 200), group],
    ['unit', 'VILLAGER', ...at(140, -40), group],
    ['unit', 'VILLAGER', ...at(140, 0), group],
    ['unit', 'MILITIA', ...at(140, 40), group],
    ['unit', 'MILITIA', ...at(180, -40), group],
    ['unit', 'ARCHER', ...at(180, 0), group],
    ['unit', 'SCOUT', ...at(180, 40), group],
  ]
}).flat()

SCENARIOS.push({
  id: 'sixway',
  name: 'Шесть наций',
  description: 'Шесть наций по кругу. Для победы накопите 200 золота на складах своей нации.',
  nations: Array.from({ length: 6 }, (_, index) => ({ id: index + 1, name: `Нация ${index + 1}` })),
  victory: { mode: 'economy', goal: 200 },
  goldDepositStock: 100,
  objects: createCircleOfGroups(6, 900),
})

// Сценарий ищется сначала среди подготовленных, затем среди кастомных из редактора
export const getScenario = (id) => SCENARIOS.find(scenario => scenario.id === id)
  ?? (typeof id === 'string' ? getCustomScenario(id) : null)

// Строка объекта сценария → объект мира. Неизвестный тип пропускается (сценарий мог быть
// сохранён другой версией игры). Пятый элемент строки: у юнитов и зданий — группа,
// у месторождений — начальный запас (по умолчанию — запас типа).
export const createScenarioElement = ([kind, typeKey, x, y, extra]) => {
  if (kind === 'unit' && UNIT_TYPES[typeKey]) return createUnit(UNIT_TYPES[typeKey], x, y, extra)
  if (kind === 'building' && BUILDING_TYPES[typeKey]) return createBuilding(BUILDING_TYPES[typeKey], x, y, extra)
  if (kind === 'resource' && RESOURCE_TYPES[typeKey]) return createResource(typeKey, x, y, extra)
  return null
}

export const createScenarioElements = (rows) => rows
  .map(createScenarioElement)
  .filter(Boolean)

// Начальные ресурсы групп: у каждой группы с объектами — свой набор; недостающие группы
// и ресурсы получают нули. Ключи берём из RESOURCE_TYPES: редактор и экономика должны
// говорить об одном и том же наборе ресурсов складов.
export const createScenarioResources = (config = {}, groups) => {
  const empty = createResourceAmounts()
  return Object.fromEntries(
    [...groups].map(group => [group, { ...empty, ...config[group] }]),
  )
}

// Экономическая обстановка встроенных сценариев: вокруг каждого городского центра —
// склад своей нации и четыре месторождения. В кастомных сценариях из редактора склады
// и месторождения автор расставляет сам.
const createEconomyElements = (elements, scenario) => elements
  .filter(element => element.type === BUILDING_TYPES.TOWN_CENTER)
  .flatMap(({ x, y, group }) => {
    const direction = x < 0 ? 1 : -1
    const side = y < 0 ? -1 : 1
    return [
      createBuilding(BUILDING_TYPES.WAREHOUSE, x + direction * 200, y + side * 165, group),
      createResource('wood', x + direction * 330, y + side * 130),
      createResource('stone', x + direction * 330, y + side * 200),
      createResource('ore', x + direction * 400, y + side * 130),
      createResource('gold', x + direction * 400, y + side * 200, scenario.goldDepositStock),
    ]
  })

// Золото на складах наций — стартовый счётчик экономической победы. Ресурсы группы без
// склада в игре недоступны, поэтому и победе не помогают.
const warehouseGold = (elements) => {
  const gold = {}
  for (const element of elements) {
    if (!element.type?.storesResources) continue
    gold[element.group] = (gold[element.group] ?? 0) + (element.storedResources.gold ?? 0)
  }
  return gold
}

// Нации и дипломатия сценария: нации объявлены в нём либо выведены из групп на карте,
// отношения по умолчанию — каждая пара «враги» (сценарий может переопределить пары);
// плюс режим победы и золото наций
const createScenarioPolitics = (scenario, groups, elements) => {
  const nations = (scenario.nations?.length ? scenario.nations : [...groups].map(id => ({ id, name: `Нация ${id}` })))
    .map(nation => createNation(nation.id, nation.name))
  return {
    nations,
    relations: { ...createRelations(nations.map(nation => nation.id)), ...(scenario.relations ?? {}) },
    // Режим победы сценария (destruction/extermination/economy) и порог золота для economy
    victory: scenario.victory ?? { mode: 'destruction' },
    // Накопленное золото наций: стартовое золото со складов + доставленное (дозаполняется в TICK)
    gold: warehouseGold(elements),
  }
}

// Стартовые ресурсы сценария лежат в state.resources, а добыча, цены и рынок живут на складах:
// сеем все стартовые ресурсы группы на её первый склад, иначе редакторские ресурсы нельзя
// потратить. Без склада ресурсы остаются только в state.resources и в игре недоступны.
const seedWarehouseResources = (elements, resources) => {
  for (const [group, amounts] of Object.entries(resources ?? {})) {
    const warehouse = elements.find(element => element.group === Number(group) && element.type?.storesResources)
    if (!warehouse) continue
    for (const key of Object.keys(RESOURCE_TYPES)) {
      const amount = amounts?.[key] ?? 0
      if (amount) warehouse.storedResources[key] = (warehouse.storedResources[key] ?? 0) + amount
    }
  }
}

const createCustomState = (scenario) => {
  const map = {
    width: scenario.n * scenario.gridSize,
    height: scenario.n * scenario.gridSize,
    gridSize: scenario.gridSize,
    terrain: decodeTerrain(scenario.terrain.codes, scenario.terrain.cols, scenario.terrain.rows),
  }
  const elements = createScenarioElements(scenario.objects)
  seedWarehouseResources(elements, scenario.resources)
  const groups = new Set(elements.filter(element => element.group).map(element => element.group))
  return {
    map,
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    startedGroups: groups.size,
    ...createScenarioPolitics(scenario, groups, elements),
    // Точка экрана, на которую камера встаёт при запуске сценария — центр базы группы 1
    homeView: createHomeView(elements, map.gridSize),
    elements,
    events: [],
    selectedIds: [],
    paused: false,
    gameOver: null,
    resources: createScenarioResources(scenario.resources, groups),
  }
}

// Начальное состояние модуля game для сценария
export const createScenarioState = (id) => {
  const scenario = getScenario(id) ?? SCENARIOS[0]
  if (scenario.custom) return createCustomState(scenario)
  const elements = createScenarioElements(scenario.objects)
  const groups = new Set(elements.filter(element => element.group).map(element => element.group))
  const economy = createEconomyElements(elements, scenario)
  const allElements = [...elements, ...economy]
  seedWarehouseResources(allElements, scenario.resources)
  return {
    map: createMap(3200, 2400, GRID_SIZE),
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    // Сколько групп было на карте при запуске; конец игры проверяется только если их было несколько
    startedGroups: groups.size,
    ...createScenarioPolitics(scenario, groups, allElements),
    // Точка экрана, на которую камера встаёт при запуске сценария — центр базы группы 1
    homeView: createHomeView(elements, GRID_SIZE),
    elements: allElements,
    events: [],
    selectedIds: [],
    paused: false,
    gameOver: null,
    resources: createScenarioResources(scenario.resources, groups),
  }
}

// Центр масс объектов группы 1 в экранных (изометрических) координатах
const createHomeView = (elements, gridSize) => {
  const home = elements.filter(element => element.group === 1)
  const source = home.length ? home : elements
  if (!source.length) return { x: 0, y: 0 }
  const x = source.reduce((sum, element) => sum + element.x, 0) / source.length
  const y = source.reduce((sum, element) => sum + element.y, 0) / source.length
  return worldToScreen(x, y, gridSize)
}

// Местность сохранённого сценария: коды декодируются в сетку клеток
export const restoreScenarioTerrain = (scenario) => scenario.terrain
  ? decodeTerrain(scenario.terrain.codes, scenario.terrain.cols, scenario.terrain.rows)
  : createTerrain(scenario.n, scenario.n)
