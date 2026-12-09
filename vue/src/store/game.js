import { getMarketTrade } from '@/game/market.js'
import { initializeFog, updateFog, canSeeObject, isExplored, rememberedBuildings } from '@/game/fogOfWar.js'
import { clampToMap, worldToScreen, screenToWorld } from '@/game/map.js'
import {
  UNIT_TYPES,
  BUILDING_TYPES,
  isUnit,
  isBuilding,
  isResource,
  isOccupied,
  getDepth,
  createUnit,
  createBuilding,
  findSpawnPoint,
  getNationWarehouses,
} from '@/game/objects.js'
import { EVENT_TYPES, issueOrders, nextFrame } from '@/game/events.js'
import { createScenarioState, getScenario } from '@/game/scenarios.js'
import { saveGame, loadGameSnapshot, deserializeGame } from '@/game/saves.js'
import { isWater } from '@/game/terrain.js'
import { PLAYER_NATION_ID, relationKey, DEFAULT_RELATION } from '@/game/nations.js'
import { createStatistics } from '@/game/statistics.js'

const MUTATIONS = {
  SET_SELECTED: 'SET_SELECTED',
  SET_EVENTS: 'SET_EVENTS',
  ADD_ELEMENT: 'ADD_ELEMENT',
  CREATE_PAID_ELEMENT: 'CREATE_PAID_ELEMENT',
  SET_PAUSED: 'SET_PAUSED',
  SET_GAME_OVER: 'SET_GAME_OVER',
  SET_RELATION: 'SET_RELATION',
  ADD_GOLD: 'ADD_GOLD',
  TRADE_RESOURCES: 'TRADE_RESOURCES',
  START: 'START',
  RESTORE: 'RESTORE',
  TICK: 'TICK',
}

const goldInWarehouses = (elements) => {
  const totals = new Map()
  for (const element of elements) {
    if (!element.type.storesResources) continue
    totals.set(element.group, (totals.get(element.group) ?? 0) + element.storedResources.gold)
  }
  return totals
}

// Подсчёт всех доступных ресурсов на складах нации
const getNationResources = (elements, nationId) => {
  const resources = {
    wood: 0,
    stone: 0,
    ore: 0,
    gold: 0,
  }

  const warehouses = getNationWarehouses(elements, nationId)

  for (const warehouse of warehouses) {
    for (const key of Object.keys(resources)) {
      resources[key] += warehouse.storedResources[key] ?? 0
    }
  }

  return resources
}

// Проверка достаточности ресурсов
const canAfford = (elements, nationId, cost) => {
  if (!cost) return false

  const resources = getNationResources(elements, nationId)

  return Object.entries(cost).every(
    ([key, amount]) => (resources[key] ?? 0) >= amount
  )
}

// Списание ресурсов со складов нации
const spendResources = (elements, nationId, cost) => {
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

const FORMATION_SPACING = 24
const isDepleted = element => isResource(element) ? element.stock <= 0 : element.health <= 0

const addGold = (state, { nationId, amount }) => {
  state.gold[nationId] = (state.gold[nationId] ?? 0) + amount
}

// Число юнитов нации
const nationUnitCount = (state, group) => state.elements
  .filter(element => element.kind === 'unit' && element.group === group).length

// Финал игры по режиму победы сценария (state.victory):
// - destruction (по умолчанию): осталась одна нация — все вражеские персонажи и здания уничтожены
// - extermination: у всех вражеских наций не осталось персонажей; поражение — у нации игрока
//   не осталось юнитов (побеждает враг с наибольшим отрядом)
// - economy: первая нация, накопившая goal золота; поражение — то же, что в уничтожении
const detectGameOver = (state) => {
  if (state.gameOver) return null
  const mode = state.victory?.mode ?? 'destruction'

  const nationIds = state.nations.map(nation => nation.id)
  const hasUnits = (group) => nationUnitCount(state, group) > 0
  const hasAnything = (group) => state.elements.some(element => element.group === group)
  const enemies = nationIds.filter(id => id !== PLAYER_NATION_ID
    && (state.relations[relationKey(PLAYER_NATION_ID, id)] ?? DEFAULT_RELATION) === 'enemy')
  // Поражение: у нации игрока не осталось юнитов — побеждает враг с наибольшим отрядом
  const defeat = () => {
    const survivors = enemies.filter(hasUnits)
    return { winner: survivors.sort((a, b) => nationUnitCount(state, b) - nationUnitCount(state, a))[0] ?? null }
  }

  // Экономика: побеждает первая нация, добравшаяся до цели; у игрока не осталось
  // юнитов — поражение, иначе игра не завершилась бы никогда
  if (mode === 'economy') {
    const goal = state.victory?.goal ?? Infinity
    const winner = nationIds.find(id => (state.gold[id] ?? 0) >= goal)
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
  if (enemies.length && enemies.every(id => !hasUnits(id))) return { winner: PLAYER_NATION_ID }
  if (!hasUnits(PLAYER_NATION_ID)) return defeat()
  return null
}

export default {
  namespaced: true,
  state () {
    const state = initializeFog(createScenarioState('sandbox'))
    state.statistics = createStatistics(state.nations)
    return state
  },
  getters: {
    getMap: (state) => state.map,
    getFog: (state) => state.fog,
    getElements: (state) => state.elements,
    getEvents: (state) => state.events,
    getUnits: (state) => state.elements.filter(isUnit),
    getBuildings: (state) => state.elements.filter(isBuilding),
    // Порядок отрисовки для изометрии: дальние объекты раньше, ближние поверх
    getDrawOrder: (state) => [...state.elements.filter(object => canSeeObject(state, object)), ...rememberedBuildings(state)].sort((a, b) => getDepth(a) - getDepth(b)),
    getSelected: (state) => state.elements.filter(element => state.selectedIds.includes(element.id)),
    isSelected: (state) => (id) => state.selectedIds.includes(id),
    // Точки цепочки юнита в порядке выполнения. Для атаки точка — текущая позиция цели,
    // path — обход зданий на подходе к цели, attack — признак атаки для отрисовки
    getWaypoints: (state) => (elementId) => state.events
      .filter(event => event.elementId === elementId)
      .sort((a, b) => a.order - b.order)
      .map(event => {
        if (event.type === EVENT_TYPES.MOVE) return event
        if (event.type === EVENT_TYPES.GATHER) {
          const destination = state.elements.find(element => element.id === (event.warehouseId ?? event.targetId))
          if (!destination) return null
          const point = event.path?.at(-1) ?? destination
          return { id: event.id, x: point.x, y: point.y, path: event.path }
        }
        const target = state.elements.find(element => element.id === event.targetId)
        if (!target) return null
        return { id: event.id, x: target.x, y: target.y, path: event.path?.length ? [...event.path, target] : null, attack: true }
      })
      .filter(Boolean),
    isPaused: (state) => state.paused,
    // Нации сценария и отношения между ними (по умолчанию все пары — «враги»)
    getNations: (state) => state.nations,
    getNation: (state) => (id) => state.nations.find(nation => nation.id === id),
    getRelation: (state) => (a, b) => a === b
      ? 'ally'
      : (state.relations[relationKey(a, b)] ?? DEFAULT_RELATION),
    // Военная сила нации: сумма силы её юнитов
    getNationStrength: (state) => (group) => state.elements
      .filter(element => element.kind === 'unit' && element.group === group)
      .reduce((sum, unit) => sum + (unit.type.strength ?? 0), 0),
    getGameOver: (state) => state.gameOver,
    // Статистика текущего игрового сеанса
    getStatistics: (state) => state.statistics,
    getScenarioId: (state) => state.scenarioId,
    // Начальные (и текущие) ресурсы групп: { [group]: { gold, wood, food } }
    getResources: (state) => state.resources,
    // Доступные ресурсы на складах конкретной нации
    getNationResources: (state) => (nationId) =>
      getNationResources(state.elements, nationId),
    // Проверка возможности создания объекта за ресурсы
    canAfford: (state) => (nationId, cost) =>
      canAfford(state.elements, nationId, cost),
    getScenarioName: (state) => state.scenarioName,
    // Куда встаёт камера при запуске сценария
    getHomeView: (state) => state.homeView,
  },
  mutations: {
    [MUTATIONS.SET_SELECTED]: (state, ids) => {
      state.selectedIds = ids
    },
    [MUTATIONS.SET_EVENTS]: (state, events) => {
      state.events = events
    },
    [MUTATIONS.ADD_ELEMENT]: (state, element) => {
      state.elements.push(element)
      updateFog(state)
    },
    // Создание объекта с оплатой ресурсами
    [MUTATIONS.CREATE_PAID_ELEMENT]: (state, { element, cost }) => {
      if (spendResources(state.elements, element.group, cost)) {
        state.elements.push(element)
        updateFog(state)
      }
    },
    [MUTATIONS.SET_PAUSED]: (state, paused) => {
      state.paused = paused
    },
    [MUTATIONS.SET_GAME_OVER]: (state, gameOver) => {
      state.gameOver = gameOver
    },
    [MUTATIONS.START]: (state, fresh) => {
      Object.assign(state, initializeFog(fresh))
      // Новый игровой сеанс — новая статистика
      state.statistics = createStatistics(state.nations)
    },
    [MUTATIONS.SET_RELATION]: (state, { a, b, relation }) => {
      state.relations[relationKey(a, b)] = relation
    },
    [MUTATIONS.ADD_GOLD]: addGold,
    [MUTATIONS.TRADE_RESOURCES]: (state, request) => {
      const trade = getMarketTrade(state, request)
      if (!trade) return
      const { nationId, from, to, amount, received, warehouseId } = trade
      if (!spendResources(state.elements, nationId, { [from]: amount })) return
      const warehouse = state.elements.find(element => element.id === warehouseId)
      warehouse.storedResources[to] += received
      // Экономическая победа учитывает изменение запаса золота при обмене.
      const goldDelta = (to === 'gold' ? received : 0) - (from === 'gold' ? amount : 0)
      if (goldDelta) addGold(state, { nationId, amount: goldDelta })
    },
    // Полная замена состояния сохранённой игры
    [MUTATIONS.RESTORE]: (state, restored) => {
      Object.assign(state, initializeFog(restored, restored.fog))
    },
    [MUTATIONS.TICK]: (state, delta) => {
      state.elements.forEach(element => {
        if (isUnit(element)) element.attackCooldown = Math.max(0, element.attackCooldown - delta)
      })
      const hasGathering = state.events.some(event => event.type === EVENT_TYPES.GATHER)
      const goldBefore = hasGathering ? goldInWarehouses(state.elements) : null
      state.events = nextFrame(
        state.elements,
        state.events,
        delta,
        state.map,
        state.statistics
      )
      if (goldBefore) {
        for (const [nationId, total] of goldInWarehouses(state.elements)) {
          const amount = total - (goldBefore.get(nationId) ?? 0)
          if (amount > 0) addGold(state, { nationId, amount })
        }
      }
      if (state.elements.some(isDepleted)) {
        state.elements = state.elements.filter(element => !isDepleted(element))
        state.selectedIds = state.selectedIds.filter(id => state.elements.some(element => element.id === id))
      }
      updateFog(state)
      state.gameOver = detectGameOver(state) ?? state.gameOver
    },
  },
  actions: {
    tradeResources: (store, request) => {
      if (!getMarketTrade(store.state, request)) return false
      store.commit(MUTATIONS.TRADE_RESOURCES, request)
      return true
    },
    // Запуск подготовленного сценария: мир пересоздаётся, пауза и конец игры сбрасываются
    start: (store, id) => {
      if (!getScenario(id)) return
      store.commit(MUTATIONS.START, createScenarioState(id))
    },
    // Сохранение текущей игры в слот
    save: (store, slot) => saveGame(slot, store.state),
    // Загрузка сохранённой игры: мир заменяется снимком (вместе с активными событиями)
    load: (store, slot) => {
      const snapshot = loadGameSnapshot(slot)
      if (!snapshot) return false
      store.commit(MUTATIONS.RESTORE, deserializeGame(snapshot))
      return true
    },
    togglePause: (store) => {
      store.commit(MUTATIONS.SET_PAUSED, !store.state.paused)
    },
    // additive — Shift: клик по выбранному убирает его из выбора, по невыбранному — добавляет
    select: (store, { id, additive }) => {
      if (!store.state.elements.some(object => object.id === id && canSeeObject(store.state, object))) return
      if (!additive) {
        store.commit(MUTATIONS.SET_SELECTED, [id])
        return
      }
      const selected = store.state.selectedIds
      store.commit(MUTATIONS.SET_SELECTED, selected.includes(id)
        ? selected.filter(selectedId => selectedId !== id)
        : [...selected, id])
    },
    clearSelection: (store) => {
      store.commit(MUTATIONS.SET_SELECTED, [])
    },
    // Рамка приходит в экранных (изометрических) координатах SVG, рамкой выбираются только юниты.
    // additive — Shift: рамка добавляет юнитов к уже выбранным
    selectArea: (store, { left, top, right, bottom, additive }) => {
      const { gridSize } = store.state.map
      const ids = store.getters.getUnits
        .filter(unit => {
          if (!canSeeObject(store.state, unit)) return false
          const point = worldToScreen(unit.x, unit.y, gridSize)
          return point.x >= left && point.x <= right && point.y >= top && point.y <= bottom
        })
        .map(unit => unit.id)
      store.commit(MUTATIONS.SET_SELECTED, additive
        ? [...new Set([...store.state.selectedIds, ...ids])]
        : ids)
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

      // Проверка на воду
      const halfSize = type.size / 2
      const corners = [
        { x: x - halfSize, y: y - halfSize },
        { x: x + halfSize, y: y - halfSize },
        { x: x - halfSize, y: y + halfSize },
        { x: x + halfSize, y: y + halfSize }
      ]

      // Если хотя бы один угол попадает в воду, отменяем стройку
      if (corners.some(corner => isWater(map, corner.x, corner.y))) {
        console.warn("Нельзя строить на воде (задевает край)!")
        return
      }

      // Проверка коллизий (чтобы здание не налезло на других)
      // Для здания радиус примерно равен половине его размера
      const radius = type.size / 2
      if (isOccupied(x, y, radius, store.state.elements, null)) {
        console.warn("Место занято!")
        return
      }

      const newBuilding = createBuilding(type, x, y, PLAYER_NATION_ID)

      // Строительство здания со списанием ресурсов
      store.commit(MUTATIONS.CREATE_PAID_ELEMENT, {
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

      const target = targetId !== null && store.state.elements.find(element => element.id === targetId && canSeeObject(store.state, element))
      // Клик по месторождению: все носители добыют из него и доставят на ближайший склад
      if (target && isResource(target)) {
        const orders = selected.filter(unit => unit.type.carryCapacity)
          .map(unit => ({ type: EVENT_TYPES.GATHER, elementId: unit.id, targetId }))
        store.commit(MUTATIONS.SET_EVENTS, issueOrders(store.state.events, orders, queue))
        return
      }
      // Атакуют только юниты, чья нация враждебна нации цели (по умолчанию враждебны все)
      const attackers = target
        ? selected.filter(unit => store.getters.getRelation(unit.group, target.group) === 'enemy')
        : []
      const units = selected.filter(unit => !attackers.includes(unit))
      const attackOrders = attackers.map(unit => ({ elementId: unit.id, targetId: target.id }))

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
        while ((isOccupied(finalX, finalY, unit.type.radius, store.state.elements, unit.id) || (!unit.canSwim && isWater(map, finalX, finalY))) && attempts < 10) {
          finalX += 20
          finalY += 20
          attempts++
        }

        // Натиск не нашёл свободного сухого места — приказ в воду сухопутному юниту отбрасывается
        if (!unit.canSwim && isWater(map, finalX, finalY)) return null

        return { elementId: unit.id, x: finalX, y: finalY }
      })

      // Убираем null из массива заказов
      const validOrders = orders.filter(order => order !== null)
      // И передаем именно validOrders
      store.commit(MUTATIONS.SET_EVENTS, issueOrders(store.state.events, [...attackOrders, ...validOrders], queue))
    },
    // Мгновенное создание юнита рядом со зданием. Юнит получает группу здания.
    // Тип юнита должен быть в списке spawns здания; если рядом нет свободного места, юнит не создаётся.
    // Политика: предложить союз нации. Сильная нация отказывает слабому просителю,
    // если у неё нет врага сильнее неё (тогда союз спасает положение) — тогда союз заключается.
    proposeAlliance: (store, nationId) => {
      if (nationId === PLAYER_NATION_ID || store.state.gameOver) return false
      const player = PLAYER_NATION_ID
      const strengthOf = (group) => store.getters.getNationStrength(group)
      if (strengthOf(nationId) > strengthOf(player)) {
        const threatened = store.state.nations.some(nation => nation.id !== nationId && nation.id !== player
          && store.getters.getRelation(nationId, nation.id) === 'enemy'
          && store.getters.getNationStrength(nation.id) > strengthOf(nationId))
        if (!threatened) return false
      }
      store.commit(MUTATIONS.SET_RELATION, { a: player, b: nationId, relation: 'ally' })
      return true
    },
    // Политика: объявить нацию врагом — без запроса, сразу
    declareEnemy: (store, nationId) => {
      if (nationId === PLAYER_NATION_ID || store.state.gameOver) return
      store.commit(MUTATIONS.SET_RELATION, { a: PLAYER_NATION_ID, b: nationId, relation: 'enemy' })
    },

    spawn: (store, { buildingId, unitType }) => {
      if (store.state.gameOver) return
      const building = store.state.elements.find(element => element.id === buildingId)
      if (!building || !isBuilding(building) ||
        !building.type.spawns.includes(unitType))
        return
      const type = UNIT_TYPES[unitType]
      if (!type) return
      // Проверка ресурсов нации, которой принадлежит здание
      if (!canAfford(store.state.elements, building.group, type.cost)) {
        console.warn('Недостаточно ресурсов для создания персонажа!')
        return
      }
      // Поиск свободного места для персонажа
      const point = findSpawnPoint(
        building,
        type,
        store.state.elements,
        store.state.map
      )
      if (!point) return
      // Создание персонажа
      const newUnit = createUnit(
        type,
        point.x,
        point.y,
        building.group
      )
      // Добавление персонажа со списанием ресурсов
      store.commit(MUTATIONS.CREATE_PAID_ELEMENT, {
        element: newUnit,
        cost: type.cost,
      })
    },

    // Пауза и конец игры останавливают мир; камера при этом продолжает работать
    tick: (store, delta) => {
      if (store.state.paused || store.state.gameOver) return
      store.commit(MUTATIONS.TICK, delta)
    },
    // Экшен для самоуничтожения юнита.
    // Мы не удаляем объект из массива вручную, а просто обнуляем ему здоровье.
    // Игровой цикл (мутация TICK) сам увидит, что health <= 0, и безопасно удалит его.
    destroyObject: (store, id) => {
      if (store.state.paused || store.state.gameOver) return
      const element = store.state.elements.find(el => el.id === id && el.kind === 'unit')
      if (element) {
        element.health = 0
      }
    },
  },
}
