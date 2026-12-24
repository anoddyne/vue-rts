<template>
  <main>
    <h1>Прототип RTS</h1>
    <p>Изометрическая карта, камера, выбор и перемещение юнитов по очереди точек, здания.</p>

    <section>
      <h2>Редактор карт</h2>
      <p class="hint">Своя карта: местность, юниты и здания по группам, объекты ресурсов и начальные ресурсы.</p>
      <div class="row">
        <RouterLink :to="{ name: ROUTES.EDITOR }" class="primary">Открыть редактор</RouterLink>
        <span class="hint">Карта квадратная, размер — число секций на сторону (N×N)</span>
      </div>
      <ul v-if="customScenarios.length" class="scenario-list">
        <li v-for="scenario in customScenarios" :key="scenario.id">
          <RouterLink :to="{ name: ROUTES.GAME, query: { scenario: scenario.id } }">{{ scenario.name }}</RouterLink>
          <span>{{ scenario.description }}</span>
          <RouterLink :to="{ name: ROUTES.EDITOR, query: { id: scenario.id } }" class="edit">Править</RouterLink>
          <button type="button" class="danger" @click="removeScenario(scenario)">Удалить</button>
        </li>
      </ul>
      <p v-else class="hint">Сохранённых сценариев пока нет.</p>
    </section>

    <section>
      <h2>Сценарии</h2>
      <ul class="scenario-list">
        <li v-for="scenario in scenarios" :key="scenario.id">
          <RouterLink :to="{ name: ROUTES.GAME, query: { scenario: scenario.id } }">{{ scenario.name }}</RouterLink>
          <span>{{ scenario.description }}</span>
        </li>
      </ul>
    </section>

    <section>
      <h2>Сохранённые игры</h2>
      <ul v-if="saves.some((item) => !item.empty && !item.corrupt)" class="scenario-list">
        <li v-for="item in saves" v-show="!item.empty && !item.corrupt" :key="item.slot">
          <RouterLink :to="{ name: ROUTES.GAME, query: { load: item.slot } }">
            Слот {{ item.slot + 1 }}: {{ item.name }}
          </RouterLink>
          <span>{{ item.mapLabel }} · групп: {{ item.groups }} · {{ formatSaveDate(item.savedAt) }}</span>
        </li>
      </ul>
      <p v-else class="hint">Сохранений пока нет — в игре кнопка «Сохранить».</p>
    </section>
  </main>
</template>

<script setup>
import { ref } from 'vue'
import { ROUTES } from '@/router/index.js'
import { SCENARIOS } from '@/game/scenarios.js'
import { listCustomScenarios, deleteCustomScenario } from '@/game/customScenarios.js'
import { listSaves, formatSaveDate } from '@/game/saves.js'

const scenarios = SCENARIOS

// Списки обновляются при возврате на страницу (сохранения и сценарии живут в localStorage)
const customScenarios = ref(listCustomScenarios())
const saves = ref(listSaves())

const removeScenario = (scenario) => {
  if (!confirm(`Удалить сценарий «${scenario.name}»?`)) return
  deleteCustomScenario(scenario.id)
  customScenarios.value = listCustomScenarios()
}
</script>

<style scoped lang="scss">
main {
  max-width: 760px;
  margin: 0 auto;
  padding: 16px;
}

h2 {
  margin-bottom: 6px;
}

section {
  margin-bottom: 20px;
}

.row {
  display: flex;
  gap: 12px;
  align-items: baseline;
  margin-bottom: 10px;
}

.hint {
  color: #66805b;
}

.primary {
  font-weight: bold;
}

.scenario-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    gap: 12px;
    align-items: baseline;
  }

  span {
    color: #66805b;
  }

  .edit {
    font-size: 13px;
  }

  .danger {
    padding: 2px 10px;
    border: 1px solid #d6453a;
    background: transparent;
    color: #d6453a;
    cursor: pointer;

    &:hover {
      background: rgba(214, 69, 58, 0.12);
    }
  }
}
</style>
