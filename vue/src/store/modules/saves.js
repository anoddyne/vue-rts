// Запуск сценария и сохранения: полная замена состояния мира.
import { initializeFog } from '@/game/fogOfWar.js'
import { createStatistics } from '@/game/statistics.js'
import { createScenarioState, getScenario } from '@/game/scenarios.js'
import { saveGame, loadGameSnapshot, deserializeGame } from '@/game/saves.js'

export const mutations = {
  START: (state, fresh) => {
    Object.assign(state, initializeFog(fresh))
    // Новый игровой сеанс — новая статистика
    state.statistics = createStatistics(state.nations)
  },
  // Полная замена состояния сохранённой игры
  RESTORE: (state, restored) => {
    Object.assign(state, initializeFog(restored, restored.fog))
  },
}

export const actions = {
  // Запуск подготовленного сценария: мир пересоздаётся, пауза и конец игры сбрасываются
  start: (store, id) => {
    if (!getScenario(id)) return
    store.commit('START', createScenarioState(id))
  },
  // Сохранение текущей игры в слот
  save: (store, slot) => saveGame(slot, store.state),
  // Загрузка сохранённой игры: мир заменяется снимком (вместе с активными событиями)
  load: (store, slot) => {
    const snapshot = loadGameSnapshot(slot)
    if (!snapshot) return false
    store.commit('RESTORE', deserializeGame(snapshot))
    return true
  },
}
