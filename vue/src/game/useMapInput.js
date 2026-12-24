// Общий ввод изометрической карты для игры и редактора: камера, координаты SVG,
// перетаскивание камеры средней кнопкой, зум колесом и кадровый цикл.
// Компонент подключает свои действия через колбэки и получает mouse/toSvgPoint.
import { onMounted, onUnmounted, ref } from 'vue'
import { useCamera } from './useCamera.js'

// projectedSize — вычисляемое { width, height } ромба карты на экране.
// Колбэки: onMouseDown(event, local), onMouseMove(event, local), onMouseUp(event),
// onKeyDown(event) → true, если компонент обработал клавишу, onFrame(delta),
// edgeScroll() → можно ли прокручивать камеру курсором у края, onClear().
export const useMapInput = (projectedSize, svgRef, callbacks = {}) => {
  const camera = useCamera(projectedSize)
  const viewBox = camera.viewBox
  const mouse = ref(null)
  let dragLast = null

  // Клиентские координаты мыши → координаты внутри SVG (учитывает камеру и положение на странице)
  const toSvgPoint = (clientX, clientY) => {
    const matrix = svgRef.value?.getScreenCTM()
    return matrix ? new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse()) : null
  }

  // Координаты мыши относительно контейнера карты: { x, y, width, height }
  const getLocalPoint = (event) => {
    const rect = svgRef.value.parentElement.getBoundingClientRect()
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
    }
  }

  // Обновляет mouse по событию; возвращает локальную точку курсора (даже вне карты,
  // чтобы рамка выделения могла тянуться за край), mouse при этом null вне карты
  const observeMouse = (event) => {
    const local = getLocalPoint(event)
    const isInside = local.x >= 0 && local.y >= 0 && local.x <= local.width && local.y <= local.height
    mouse.value = isInside ? local : null
    return local
  }

  const onMouseDown = (event) => {
    if (event.button === 1) {
      event.preventDefault()
      dragLast = { x: event.clientX, y: event.clientY }
      return
    }
    const local = observeMouse(event)
    callbacks.onMouseDown?.(event, local)
  }

  const onMouseMove = (event) => {
    const local = observeMouse(event)
    if (dragLast) {
      camera.dragBy(event.clientX - dragLast.x, event.clientY - dragLast.y)
      dragLast = { x: event.clientX, y: event.clientY }
    }
    callbacks.onMouseMove?.(event, local)
  }

  const onMouseUp = (event) => {
    if (event.button === 1) dragLast = null
    callbacks.onMouseUp?.(event)
  }

  const onWheel = (event) => {
    if (event.deltaY === 0) return
    camera.zoomBy(event.deltaY < 0 ? 1.1 : 1 / 1.1)
  }

  // Клавиатура: камера (WASD/стрелки) и действия компонента (Esc, пробел)
  const onKeyDown = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]'))
      return
    if (callbacks.onKeyDown?.(event)) return
    camera.onKeyDown(event)
  }

  const onKeyUp = (event) => {
    camera.onKeyUp(event)
  }

  const clearInput = () => {
    camera.clearInput()
    dragLast = null
    mouse.value = null
    callbacks.onClear?.()
  }

  let animationFrame = 0
  let previousTime = 0

  const updateFrame = (time) => {
    // Ограничение delta после неактивной вкладки
    const delta = Math.max(0, Math.min((time - previousTime) / 1000, 0.05))
    previousTime = time
    camera.update(delta, mouse.value, !dragLast && (callbacks.edgeScroll?.() ?? true))
    callbacks.onFrame?.(delta)
    animationFrame = requestAnimationFrame(updateFrame)
  }

  onMounted(() => {
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', clearInput)
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
    previousTime = performance.now()
    animationFrame = requestAnimationFrame(updateFrame)
  })

  onUnmounted(() => {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', clearInput)
    window.removeEventListener('mousemove', onMouseMove)
    window.removeEventListener('mouseup', onMouseUp)
    cancelAnimationFrame(animationFrame)
    clearInput()
  })

  return { camera, viewBox, mouse, toSvgPoint, observeMouse, onMouseDown, onWheel }
}
