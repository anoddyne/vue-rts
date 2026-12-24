<template>
  <div class="save-menu">
    <div class="save-menu__card">
      <h2>Сохранения</h2>
      <p class="save-menu__hint">
        Слот хранит весь мир: карту и туман войны, объекты, ресурсы складов, нации и дипломатию, статистику и активные
        приказы юнитов.
      </p>
      <div class="save-menu__slots">
        <div v-for="item in slots" :key="item.slot" class="save-menu__slot">
          <template v-if="item.empty">
            <span class="save-menu__empty">Слот {{ item.slot + 1 }} — пустой</span>
          </template>
          <template v-else-if="item.corrupt">
            <span class="save-menu__empty">
              Слот {{ item.slot + 1 }} —
              {{ item.status === 'unsupported' ? `сохранение новее игры (v${item.version})` : 'сохранение повреждено' }}
            </span>
            <button type="button" class="save-menu__danger" @click="remove(item)">Удалить</button>
          </template>
          <template v-else>
            <span class="save-menu__meta">
              <b>
                Слот {{ item.slot + 1 }}: {{ item.name }}
                <span v-if="item.legacy" class="save-menu__legacy">старая версия v{{ item.version }}</span>
              </b>
              {{ mapLabel(item) }} · групп: {{ item.groups }} · {{ formatSaveDate(item.savedAt) }}
            </span>
            <button type="button" @click="load(item)">Загрузить</button>
            <button type="button" class="save-menu__danger" @click="remove(item)">Удалить</button>
          </template>
          <button type="button" @click="save(item)">Сохранить</button>
        </div>
      </div>
      <div class="save-menu__actions">
        <button type="button" @click="emit('close')">Закрыть</button>
        <RouterLink :to="{ name: ROUTES.INDEX }">В меню</RouterLink>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { ROUTES } from '@/router/index.js'
import { useStore } from 'vuex'
import { listSaves, deleteSave, formatSaveDate } from '@/game/saves.js'

const emit = defineEmits(['close'])
const store = useStore()

const slots = ref(listSaves())

const refresh = () => {
  slots.value = listSaves()
}

const mapLabel = (item) => (item.mapLabel ? `карта ${item.mapLabel}` : '')

const save = (item) => {
  if (!item.empty && !confirm(`Перезаписать сохранение в слоте ${item.slot + 1}?`)) return
  store.dispatch('game/save', item.slot)
  refresh()
}

const load = async (item) => {
  const loaded = await store.dispatch('game/load', item.slot)
  if (loaded) emit('close')
}

const remove = (item) => {
  const label = item.name ?? 'без названия'
  if (!confirm(`Удалить сохранение «${label}» из слота ${item.slot + 1}?`)) return
  deleteSave(item.slot)
  refresh()
}
</script>

<style scoped lang="scss">
.save-menu {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 22, 14, 0.72);
}

.save-menu__card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 480px;
  max-width: 90vw;
  padding: 24px 32px;
  border: 1px solid #66805b;
  background: #1b2719;
  color: #f0f4e7;

  h2 {
    margin: 0;
  }
}

.save-menu__hint {
  margin: 0;
  color: #b9cba5;
}

.save-menu__slots {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.save-menu__slot {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px 10px;
  border: 1px solid #66805b;
  background: #243421;

  span {
    flex: 1;
    min-width: 0;
  }

  button {
    padding: 4px 12px;
    border: 1px solid #66805b;
    background: #354c2e;
    color: #f0f4e7;
    cursor: pointer;

    &:hover {
      background: #45603a;
    }
  }
}

.save-menu__empty {
  color: #b9cba5;
}

.save-menu__meta {
  font-size: 13px;

  b {
    display: block;
  }
}

.save-menu__legacy {
  margin-left: 6px;
  color: #ffe08a;
  font-weight: normal;
}

.save-menu__danger {
  border-color: #d6453a !important;
  color: #ff9a8f !important;
}

.save-menu__actions {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: flex-end;

  button {
    padding: 4px 12px;
    border: 1px solid #66805b;
    background: #243421;
    color: #f0f4e7;
    cursor: pointer;

    &:hover {
      background: #354c2e;
    }
  }

  a {
    color: #ffe08a;
  }
}
</style>
