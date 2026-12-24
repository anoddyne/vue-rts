<template>
  <aside class="editor-toolbar">
    <section class="editor-toolbar__section">
      <label class="editor-toolbar__label" for="editor-name">Название сценария</label>
      <input id="editor-name" type="text" :value="name" @input="emit('update:name', $event.target.value)" />
    </section>

    <section class="editor-toolbar__section">
      <label class="editor-toolbar__label" for="editor-size">Размер карты (секций на сторону)</label>
      <div class="editor-toolbar__row">
        <input
          id="editor-size"
          type="number"
          :min="minSections"
          :max="maxSections"
          :value="size"
          @input="emit('update:size', Number($event.target.value))"
        />
        <button type="button" @click="emit('apply-size')">Перестроить</button>
      </div>
      <p class="editor-toolbar__note">
        Карта N×N секций по {{ gridSize }} единиц: сейчас {{ size }}×{{ size }}. Перестройка стирает местность и убирает
        объекты вне границ.
      </p>
    </section>

    <TerrainTools :tool="tool" @update:tool="onToolChange" />
    <ObjectTools
      :tool="tool"
      :grid-size="gridSize"
      :resource-stock="resourceStock"
      @update:tool="onToolChange"
      @update:resourceStock="onResourceStockChange"
    />
    <ResourceEditor :groups="groups" :resources="resources" @resource-change="onResourceChange" />
    <PoliticsEditor
      :groups="groups"
      :nation-names="nationNames"
      :victory="victory"
      :relations="relations"
      @nation-name="onNationName"
      @victory-mode="onVictoryMode"
      @victory-goal="onVictoryGoal"
      @relation-change="onRelationChange"
    />
    <EditorActions @save="emit('save')" @run="emit('run')" @clear="emit('clear')" />
  </aside>
</template>

<script setup>
import TerrainTools from '@/components/editor/TerrainTools.vue'
import ObjectTools from '@/components/editor/ObjectTools.vue'
import ResourceEditor from '@/components/editor/ResourceEditor.vue'
import PoliticsEditor from '@/components/editor/PoliticsEditor.vue'
import EditorActions from '@/components/editor/EditorActions.vue'

defineProps({
  name: { type: String, required: true },
  size: { type: Number, required: true },
  minSections: { type: Number, default: 10 },
  maxSections: { type: Number, default: 150 },
  gridSize: { type: Number, required: true },
  tool: { type: Object, required: true },
  resourceStock: { type: Number, default: null },
  groups: { type: Array, required: true },
  resources: { type: Object, required: true },
  nationNames: { type: Object, required: true },
  victory: { type: Object, required: true },
  relations: { type: Object, required: true },
})
const emit = defineEmits([
  'update:name',
  'update:size',
  'update:tool',
  'update:resourceStock',
  'resource-change',
  'nation-name',
  'victory-mode',
  'victory-goal',
  'relation-change',
  'apply-size',
  'save',
  'run',
  'clear',
])

// События секций пересылаются наружу без изменения формата
const onToolChange = (tool) => emit('update:tool', tool)
const onResourceStockChange = (value) => emit('update:resourceStock', value)
const onResourceChange = (payload) => emit('resource-change', payload)
const onNationName = (payload) => emit('nation-name', payload)
const onVictoryMode = (mode) => emit('victory-mode', mode)
const onVictoryGoal = (value) => emit('victory-goal', value)
const onRelationChange = (payload) => emit('relation-change', payload)
</script>

<style scoped lang="scss">
@use './editorControls.scss' as *;

.editor-toolbar {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex-shrink: 0;
  width: 320px;
  box-sizing: border-box;
  height: 100%;
  padding: 12px;
  border-right: 1px solid #66805b;
  background: #1b2719;
  color: #f0f4e7;
  overflow-y: auto;
}
</style>
