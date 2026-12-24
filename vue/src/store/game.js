// Модуль game: собирает части store из modules в один namespaced-модуль.
// Компоненты по-прежнему обращаются к 'game/...', поэтому публичный API не меняется.
import * as world from './modules/world.js'
import * as economy from './modules/economy.js'
import * as tick from './modules/tick.js'
import * as saves from './modules/saves.js'

export default {
  namespaced: true,
  state: world.createState,
  getters: { ...world.getters, ...economy.getters },
  mutations: { ...world.mutations, ...economy.mutations, ...tick.mutations, ...saves.mutations },
  actions: { ...world.actions, ...economy.actions, ...tick.actions, ...saves.actions },
}
