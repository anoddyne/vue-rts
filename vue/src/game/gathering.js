import { getContact, isResource, MOVE_RESULT, stepToward } from './objects.js'
import { findPath, isPathClear, isPathClearAhead } from './pathfinding.js'
import { recordGatheredResource } from './statistics.js'

//const WORK_RANGE = 12
//const GATHER_INTERVAL = 1
const ROUTE_RETRY_INTERVAL = 0.5

const findRoute = (unit, target, buildings, map) => {
  const radius = isResource(target) ? target.type.radius : target.type.size / 2
  const offset = radius + unit.type.radius + unit.type.workRange / 2
  const points = [
    { x: target.x - offset, y: target.y },
    { x: target.x + offset, y: target.y },
    { x: target.x, y: target.y - offset },
    { x: target.x, y: target.y + offset },
  ]
  const distance = point => Math.hypot(point.x - unit.x, point.y - unit.y)
  for (const point of points.sort((a, b) => distance(a) - distance(b))) {
    if (Math.abs(point.x) > map.width / 2 || Math.abs(point.y) > map.height / 2) continue
    const path = [...findPath(unit, point, buildings, map), { x: point.x, y: point.y }]
    if (isPathClearAhead(unit, path[0], unit, buildings, map)
      && path.slice(1).every((waypoint, index) => isPathClear(path[index], waypoint, unit, buildings, map))) return path
  }
  return null
}

const approach = (unit, target, event, time, buildings, map) => {
  if (getContact(unit, target).gap <= unit.type.workRange) {
    event.path = null
    event.retryIn = 0
    return time
  }

  if (event.destinationId !== target.id) {
    event.destinationId = target.id
    event.path = null
    event.retryIn = 0
  }
  if (event.retryIn > 0) {
    event.retryIn = Math.max(0, event.retryIn - time)
    if (event.retryIn > 0) return 0
  }
  if (!event.path?.length) {
    event.path = findRoute(unit, target, buildings, map)
    if (!event.path) {
      event.retryIn = ROUTE_RETRY_INTERVAL
      return 0
    }
  }

  while (event.path.length && time > 0) {
    const result = stepToward(unit, event.path[0], time, buildings)
    if (result.status === MOVE_RESULT.BLOCKED) {
      event.path = findRoute(unit, target, buildings, map)
      if (!event.path) event.retryIn = ROUTE_RETRY_INTERVAL
      return 0
    }
    if (result.status === MOVE_RESULT.MOVING) return 0
    event.path.shift()
    time = result.remaining
  }
  return time
}

// null завершает приказ, число — остаток времени после завершения или 0 до следующего кадра.
export const gatherFrame = (unit, source, event, time, buildings, map, statistics) => {
  const {
    canGather,
    carryCapacity: capacity,
    gatherInterval,
    gatherAmount,
    gatherResources
  } = unit.type

  if (!canGather || !capacity) return null

  if (source && !gatherResources.includes(source.resourceType)) {
    return null
  }

  while (time > 0) {
    const cargoTypeChanged = unit.cargo > 0 && unit.cargoType !== source?.resourceType
    if (unit.cargo >= capacity || !source?.stock || event.warehouseId || cargoTypeChanged) {
      if (!unit.cargo) return time
      const warehouses = buildings.filter(building =>
        building.type.storesResources && building.group === unit.group && building.health > 0)
      const warehouse = warehouses.find(building => building.id === event.warehouseId)
        ?? warehouses.sort((a, b) => Math.hypot(a.x - unit.x, a.y - unit.y)
          - Math.hypot(b.x - unit.x, b.y - unit.y))[0]
      if (!warehouse) return 0
      event.warehouseId = warehouse.id
      time = approach(unit, warehouse, event, time, buildings, map)
      if (time === 0) return 0
      warehouse.storedResources[unit.cargoType] += unit.cargo
      // Учитываем доставленные ресурсы в статистике нации
      recordGatheredResource(
        statistics,
        unit.group,
        unit.cargoType,
        unit.cargo
      )
      unit.cargo = 0
      unit.cargoType = null
      event.warehouseId = null
      event.gatherTime = 0
      continue
    }

    time = approach(unit, source, event, time, buildings, map)
    if (time === 0) return 0

    const spent = Math.min(time, gatherInterval - event.gatherTime)
    time -= spent
    event.gatherTime += spent

    if (event.gatherTime >= gatherInterval - 1e-9) {
      // Учитываем остаток ресурса и свободное место в грузе
      const amount = Math.min(
        gatherAmount,
        source.stock,
        capacity - unit.cargo
      )

      source.stock -= amount
      unit.cargoType = source.resourceType
      unit.cargo += amount
      event.gatherTime = 0
    }

    return 0
  }
}
