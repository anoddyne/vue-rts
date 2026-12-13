<template>
  <form class="market-panel" @submit.prevent="trade">
    <label>Отдать <select v-model="from"><option v-for="key in MARKET_RESOURCES" :key="key" :value="key">{{ RESOURCE_TYPES[key].material }}</option></select></label>
    <label>Получить <select v-model="to"><option v-for="key in MARKET_RESOURCES" :key="key" :value="key">{{ RESOURCE_TYPES[key].material }}</option></select></label>
    <label>Количество <input v-model.number="amount" type="number" min="10" step="10" required /></label>
    <button type="submit" :disabled="!allowed">Обменять</button>
    <div>Комиссия: {{ MARKET_COMMISSION }}% · Доступно: {{ balance[from] ?? 0 }} · Получишь: {{ received }}</div>
    <div v-if="message" role="status">{{ message }}</div>
  </form>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useStore } from 'vuex'
import { RESOURCE_TYPES } from '@/game/objects.js'
import { PLAYER_NATION_ID } from '@/game/nations.js'
import { MARKET_COMMISSION, MARKET_RESOURCES, getExchangeQuote, getMarketTrade } from '@/game/market.js'

const props = defineProps({ buildingId: { type: Number, required: true } })
const store = useStore()
const from = ref('wood')
const to = ref('gold')
const amount = ref(10)
const message = ref('')
// Доступно — сколько ресурса сейчас на складах нации
const balance = computed(() => store.getters['game/getNationResources'](PLAYER_NATION_ID))
const request = computed(() => ({ buildingId: props.buildingId, from: from.value, to: to.value, amount: amount.value }))
const received = computed(() => getExchangeQuote(from.value, to.value, amount.value))
const allowed = computed(() => Boolean(getMarketTrade(store.state.game, request.value)))
watch([from, to, amount], () => { message.value = '' })
const trade = async () => {
  if (!allowed.value) return
  const success = await store.dispatch('game/tradeResources', request.value)
  message.value = success ? 'Обмен выполнен' : 'Обмен недоступен'
}
</script>

<style scoped>
.market-panel { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 6px; }
.market-panel input { width: 75px; }
.market-panel select, .market-panel input, .market-panel button { background: #243421; color: #f0f4e7; border: 1px solid #66805b; padding: 3px; }
.market-panel button:disabled { opacity: .5; }
.market-panel div { flex-basis: 100%; }
</style>
