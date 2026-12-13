// Нации — участники игры. По умолчанию каждая нация враждебна всем остальным;
// отношения между парами могут переопределяться политикой (следующая задача).
import { getGroupColor } from './objects.js'

export const DEFAULT_RELATION = 'enemy'

// Нация игрока: первая нация сценария
export const PLAYER_NATION_ID = 1

// Ключ пары наций: порядок аргументов не важен
export const relationKey = (a, b) => [a, b].sort((x, y) => x - y).join(':')

// Все пары наций без повторов: { a, b, key } для таблицы дипломатии и отношений по умолчанию
export const relationPairs = (nationIds) => {
  const pairs = []
  for (let i = 0; i < nationIds.length; i++) {
    for (let j = i + 1; j < nationIds.length; j++) {
      pairs.push({ a: nationIds[i], b: nationIds[j], key: relationKey(nationIds[i], nationIds[j]) })
    }
  }
  return pairs
}

// Нация: идентификатор совпадает с полем group у юнитов и зданий
export const createNation = (id, name) => ({ id, name, color: getGroupColor(id) })

// Отношения по умолчанию: каждая пара — «враги» (храним явно, чтобы политику можно
// было менять точечно, не трогая остальное состояние)
export const createRelations = (nationIds) => Object.fromEntries(
  relationPairs(nationIds).map(({ key }) => [key, DEFAULT_RELATION]),
)
