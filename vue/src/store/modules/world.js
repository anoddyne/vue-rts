// Мир и действия игрока: состояние, геттеры и мутации выбора, найма, стройки и дипломатии.
import {
  initializeFog,
  updateFog,
  canSeeObject,
  canRenderObject,
  isExplored,
  rememberedBuildings,
} from '@/game/fogOfWar.js'
import { clampToMap, worldToScreen, screenToWorld } from '@/game/map.js'
import {
  BUILDING_TYPES,
  UNIT_TYPES,
  isUnit,
  isBuilding,
  isResource,
  isOccupied,
  getDepth,
  createUnit,
  createBuilding,
  findSpawnPoint,
} from '@/game/objects.js'
import { EVENT_TYPES, issueOrders } from '@/game/events.js'
import { createScenarioState } from '@/game/scenarios.js'
import { isWater } from '@/game/terrain.js'
import { PLAYER_NATION_ID, relationKey, DEFAULT_RELATION } from '@/game/nations.js'
import { createStatistics } from '@/game/statistics.js'
import { canAfford, spendResources } from './economy.js'

const FORMATION_SPACING = 24

export const createState = () => {
  const state = initializeFog(createScenarioState('sandbox'))
  state.statistics = createStatistics(state.nations)
  return state
}

export const getters = {
  getMap: (state) => state.map,
  getFog: (state) => state.fog,
  getElements: (state) => state.elements,
  getEvents: (state) => state.events,
  getUnits: (state) => state.elements.filter(isUnit),
  getBuildings: (state) => state.elements.filter(isBuilding),
  // Порядок отрисовки для изометрии: дальние объекты раньше, ближние поверх.
  // Месторождения в разведанном тумане показываются «воспоминанием» без взаимодействия.
  getDrawOrder: (state) =>
    [
      ...state.elements
        .filter((object) => canRenderObject(state, object))
        .map((object) =>
          isResource(object) && !canSeeObject(state, object) ? { ...object, remembered: true } : object,
        ),
      ...rememberedBuildings(state),
    ].sort((a, b) => getDepth(a) - getDepth(b)),
  getSelected: (state) => state.elements.filter((element) => state.selectedIds.includes(element.id)),
  isSelected: (state) => (id) => state.selectedIds.includes(id),
  // Точки цепочки юнита в порядке выполнения. Для атаки точка — текущая позиция цели,
  // path — обход зданий на подходе к цели, attack — признак атаки для отрисовки
  getWaypoints: (state) => (elementId) =>
    state.events
      .filter((event) => event.elementId === elementId)
      .sort((a, b) => a.order - b.order)
      .map((event) => {
        if (event.type === EVENT_TYPES.MOVE) return event
        if (event.type === EVENT_TYPES.GATHER) {
          const destination = state.elements.find((element) => element.id === (event.warehouseId ?? event.targetId))
          if (!destination) return null
          const point = event.path?.at(-1) ?? destination
          return { id: event.id, x: point.x, y: point.y, path: event.path }
        }
        const target = state.elements.find((element) => element.id === event.targetId)
        if (!target) return null
        return {
          id: event.id,
          x: target.x,
          y: target.y,
          path: event.path?.length ? [...event.path, target] : null,
          attack: true,
        }
      })
      .filter(Boolean),
  isPaused: (state) => state.paused,
  // Нации сценария и отношения между ними (по умолчанию все пары — «враги»)
  getNations: (state) => state.nations,
  getNation: (state) => (id) => state.nations.find((nation) => nation.id === id),
  getRelation: (state) => (a, b) => (a === b ? 'ally' : (state.relations[relationKey(a, b)] ?? DEFAULT_RELATION)),
  // Военная сила нации: сумма силы её юнитов
  getNationStrength: (state) => (group) =>
    state.elements
      .filter((element) => element.kind === 'unit' && element.group === group)
      .reduce((sum, unit) => sum + (unit.type.strength ?? 0), 0),
  getGameOver: (state) => state.gameOver,
  // Статистика текущего игрового сеанса
  getStatistics: (state) => state.statistics,
  getScenarioId: (state) => state.scenarioId,
  // Начальные (и текущие) ресурсы групп: { [group]: { wood, stone, ore, gold } }
  getResources: (state) => state.resources,
  getScenarioName: (state) => state.scenarioName,
  // Куда встаёт камера при запуске сценария
  getHomeView: (state) => state.homeView,
}

export const mutations = {
  SET_SELECTED: (state, ids) => {
    state.selectedIds = ids
  },
  SET_EVENTS: (state, events) => {
    state.events = events
  },
  // Создание объекта с оплатой ресурсами
  CREATE_PAID_ELEMENT: (state, { element, cost }) => {
    if (spendResources(state.elements, element.group, cost)) {
      state.elements.push(element)
      updateFog(state)
    }
  },
  // Самоуничтожение юнита игрока: игровой цикл удалит объект с health <= 0
  DESTROY_ELEMENT: (state, id) => {
    const element = state.elements.find(
      (item) => item.id === id && item.kind === 'unit' && item.group === PLAYER_NATION_ID,
    )
    if (element) element.health = 0
  },
  SET_PAUSED: (state, paused) => {
    state.paused = paused
  },
  SET_RELATION: (state, { a, b, relation }) => {
    state.relations[relationKey(a, b)] = relation
  },
}

export const actions = {
  togglePause: (store) => {
    store.commit('SET_PAUSED', !store.state.paused)
  },
  // additive — Shift: клик по выбранному убирает его из выбора, по невыбранному — добавляет
  select: (store, { id, additive }) => {
    if (!store.state.elements.some((object) => object.id === id && canSeeObject(store.state, object))) return
    if (!additive) {
      store.commit('SET_SELECTED', [id])
      return
    }
    const selected = store.state.selectedIds
    store.commit(
      'SET_SELECTED',
      selected.includes(id) ? selected.filter((selectedId) => selectedId !== id) : [...selected, id],
    )
  },
  clearSelection: (store) => {
    store.commit('SET_SELECTED', [])
  },
  // Рамка приходит в экранных (изометрических) координатах SVG, рамкой выбираются только юниты.
  // additive — Shift: рамка добавляет юнитов к уже выбранным
  selectArea: (store, { left, top, right, bottom, additive }) => {
    const { gridSize } = store.state.map
    const ids = store.getters.getUnits
      .filter((unit) => {
        if (!canSeeObject(store.state, unit)) return false
        const point = worldToScreen(unit.x, unit.y, gridSize)
        return point.x >= left && point.x <= right && point.y >= top && point.y <= bottom
      })
      .map((unit) => unit.id)
    store.commit('SET_SELECTED', additive ? [...new Set([...store.state.selectedIds, ...ids])] : ids)
  },
  build: (store, { buildingType, x, y }) => {
    if (store.state.gameOver) return
    const { map } = store.state

    const type = BUILDING_TYPES[buildingType]
    if (!type) return
    // Строить можно на разведанной территории (не обязательно в текущей видимости)
    if (!isExplored(map, store.state.fog, { kind: 'building', type, x, y })) {
      console.warn('Нельзя строить в неоткрытой области!')
      return
    }

    // Проверка достаточности ресурсов для строительства
    if (!canAfford(store.state.elements, PLAYER_NATION_ID, type.cost)) {
      console.warn('Недостаточно ресурсов для строительства!')
      return
    }

    // Проверка на воду: здание не должно задевать водную клетку ни одним углом
    if (isWater(map, x, y, type.size / 2)) {
      console.warn('Нельзя строить на воде (задевает край)!')
      return
    }

    // Проверка коллизий (чтобы здание не налезло на других)
    // Для здания радиус примерно равен половине его размера
    const radius = type.size / 2
    if (isOccupied(x, y, radius, store.state.elements, null)) {
      console.warn('Место занято!')
      return
    }

    const newBuilding = createBuilding(type, x, y, PLAYER_NATION_ID)

    // Строительство здания со списанием ресурсов
    store.commit('CREATE_PAID_ELEMENT', {
      element: newBuilding,
      cost: type.cost,
    })
  },
  // Приказ выбранным юнитам по ПКМ. queue — дописать в цепочку (Shift), иначе заменить текущие события.
  // targetId — цель добычи или атаки. Атака доступна только против враждебной нации.
  commandSelected: (store, { x, y, queue = false, targetId = null }) => {
    if (store.state.gameOver) return
    const { map } = store.state
    const selected = store.getters.getSelected.filter(isUnit)
    if (!selected.length) return

    const target =
      targetId !== null &&
      store.state.elements.find((element) => element.id === targetId && canSeeObject(store.state, element))
    // Клик по месторождению: все носители добыют из него и доставят на ближайший склад
    if (target && isResource(target)) {
      const orders = selected
        .filter((unit) => unit.type.carryCapacity)
        .map((unit) => ({ type: EVENT_TYPES.GATHER, elementId: unit.id, targetId }))
      store.commit('SET_EVENTS', issueOrders(store.state.events, orders, queue))
      return
    }
    // Атакуют только юниты, чья нация враждебна нации цели (по умолчанию враждебны все)
    const attackers = target
      ? selected.filter((unit) => store.getters.getRelation(unit.group, target.group) === 'enemy')
      : []
    const units = selected.filter((unit) => !attackers.includes(unit))
    const attackOrders = attackers.map((unit) => ({ elementId: unit.id, targetId: target.id }))

    const destination = worldToScreen(x, y, map.gridSize)
    const columns = Math.ceil(Math.sqrt(units.length))
    const rows = Math.ceil(units.length / columns)

    const orders = units.map((unit, index) => {
      const row = Math.floor(index / columns)
      const countInRow = Math.min(columns, units.length - row * columns)
      const column = index % columns
      const formationPoint = screenToWorld(
        destination.x + (column - (countInRow - 1) / 2) * FORMATION_SPACING,
        destination.y + (row - (rows - 1) / 2) * FORMATION_SPACING,
        map.gridSize,
      )
      const point = clampToMap(formationPoint, map)

      // 1. Проверка на воду
      const canSwim = unit.canSwim || false
      if (isWater(map, point.x, point.y) && !canSwim) {
        return null
      }

      // 2. Проверка на наложение: точка занята другим объектом — сдвигаем по диагонали,
      // пока не освободится (и не попадёт в воду)
      let finalX = point.x
      let finalY = point.y
      let attempts = 0
      // Плавающий юнит может быть сдвинут в воду, сухопутному вода в натиске запрещена
      while (
        (isOccupied(finalX, finalY, unit.type.radius, store.state.elements, unit.id) ||
          (!unit.canSwim && isWater(map, finalX, finalY))) &&
        attempts < 10
      ) {
        finalX += 20
        finalY += 20
        attempts++
      }

      // Натиск не нашёл свободного сухого места — приказ в воду сухопутному юниту отбрасывается
      if (!unit.canSwim && isWater(map, finalX, finalY)) return null

      return { elementId: unit.id, x: finalX, y: finalY }
    })

    // Убираем null из массива заказов
    const validOrders = orders.filter((order) => order !== null)
    // И передаем именно validOrders
    store.commit('SET_EVENTS', issueOrders(store.state.events, [...attackOrders, ...validOrders], queue))
  },
  // Политика: предложить союз нации. Сильная нация отказывает слабому просителю,
  // если у неё нет врага сильнее неё (тогда союз спасает положение) — тогда союз заключается.
  proposeAlliance: (store, nationId) => {
    if (nationId === PLAYER_NATION_ID || store.state.gameOver) return false
    const player = PLAYER_NATION_ID
    const strengthOf = (group) => store.getters.getNationStrength(group)
    if (strengthOf(nationId) > strengthOf(player)) {
      const threatened = store.state.nations.some(
        (nation) =>
          nation.id !== nationId &&
          nation.id !== player &&
          store.getters.getRelation(nationId, nation.id) === 'enemy' &&
          store.getters.getNationStrength(nation.id) > strengthOf(nationId),
      )
      if (!threatened) return false
    }
    store.commit('SET_RELATION', { a: player, b: nationId, relation: 'ally' })
    return true
  },
  // Политика: объявить нацию врагом — без запроса, сразу
  declareEnemy: (store, nationId) => {
    if (nationId === PLAYER_NATION_ID || store.state.gameOver) return
    store.commit('SET_RELATION', { a: PLAYER_NATION_ID, b: nationId, relation: 'enemy' })
  },
  // Мгновенное создание юнита рядом со зданием. Юнит получает группу здания.
  // Тип юнита должен быть в списке spawns здания; если рядом нет свободного места, юнит не создаётся.
  spawn: (store, { buildingId, unitType }) => {
    if (store.state.gameOver) return
    const building = store.state.elements.find((element) => element.id === buildingId)
    if (!building || !isBuilding(building) || !building.type.spawns.includes(unitType)) return
    // Создавать юнитов можно только в своих зданиях
    if (building.group !== PLAYER_NATION_ID) return
    const type = UNIT_TYPES[unitType]
    if (!type) return
    // Проверка ресурсов нации, которой принадлежит здание
    if (!canAfford(store.state.elements, building.group, type.cost)) {
      console.warn('Недостаточно ресурсов для создания персонажа!')
      return
    }
    // Поиск свободного места для персонажа
    const point = findSpawnPoint(building, type, store.state.elements, store.state.map)
    if (!point) return
    // Создание персонажа
    const newUnit = createUnit(type, point.x, point.y, building.group)
    // Добавление персонажа со списанием ресурсов
    store.commit('CREATE_PAID_ELEMENT', {
      element: newUnit,
      cost: type.cost,
    })
  },
  // Самоуничтожение юнита: мутация обнуляет здоровье, игровой цикл удалит объект
  destroyObject: (store, id) => {
    if (store.state.paused || store.state.gameOver) return
    store.commit('DESTROY_ELEMENT', id)
  },
}
