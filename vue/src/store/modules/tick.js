// Игровой кадр: движение событий, добыча, туман и проверка конца игры.
import { isResource, isUnit } from '@/game/objects.js'
import { EVENT_TYPES, nextFrame } from '@/game/events.js'
import { updateFog, canSeeObject } from '@/game/fogOfWar.js'
import { addGold, detectGameOver, goldInWarehouses } from './economy.js'

const isDepleted = (element) => (isResource(element) ? element.stock <= 0 : element.health <= 0)

export const mutations = {
  TICK: (state, delta) => {
    state.elements.forEach((element) => {
      if (isUnit(element)) {
        element.attackCooldown = Math.max(0, element.attackCooldown - delta)
      }
    })

    const hasGathering = state.events.some((event) => event.type === EVENT_TYPES.GATHER)
    const goldBefore = hasGathering ? goldInWarehouses(state.elements) : null

    state.events = nextFrame(state.elements, state.events, delta, state.map, state.statistics)

    if (goldBefore) {
      for (const [nationId, total] of goldInWarehouses(state.elements)) {
        const amount = total - (goldBefore.get(nationId) ?? 0)

        if (amount > 0) {
          addGold(state, { nationId, amount })
        }
      }
    }

    if (state.elements.some(isDepleted)) {
      state.elements = state.elements.filter((element) => !isDepleted(element))
    }

    updateFog(state)

    // Убираем из выделения удалённые и невидимые объекты
    const selected = state.selectedIds.filter((id) =>
      state.elements.some((element) => element.id === id && canSeeObject(state, element)),
    )

    if (selected.length !== state.selectedIds.length) {
      state.selectedIds = selected
    }

    state.gameOver = detectGameOver(state) ?? state.gameOver
  },
}

export const actions = {
  // Пауза и конец игры останавливают мир; камера при этом продолжает работать
  tick: (store, delta) => {
    if (store.state.paused || store.state.gameOver) return
    store.commit('TICK', delta)
  },
}
