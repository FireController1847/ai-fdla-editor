import { computed, defineComponent, h, nextTick, onMounted, onBeforeUnmount, ref, Teleport, watch, type PropType } from 'vue';
import { GRID, WIDTH, HEIGHT, RADIUS, type Point, type State, type Automaton } from './model.ts';
import { routeEdges } from './routing.ts';
const MIN_ZOOM = 25;
const MAX_ZOOM = 300;
const ZOOM_STEP = 25;

export type Tool = 'select' | 'state' | 'final' | 'connect';
export type Selection = { kind: 'state'; id: number } | { kind: 'edge'; from: number; to: number } | null;
export const GraphCanvas = defineComponent({
  name: 'FaGraphCanvas',
  props: {
    machine: { type: Object as PropType<Automaton>, required: true },
    tool: { type: String as PropType<Tool>, required: true },
    selection: { type: Object as PropType<Selection>, default: null },
    connectFrom: { type: Number as PropType<number | null>, default: null },
    traceState: { type: Number as PropType<number | null>, default: null },
    onState: { type: Function as PropType<(id: number) => void>, required: true },
    onEdge: { type: Function as PropType<(from: number, to: number) => void>, required: true },
    onBackground: { type: Function as PropType<(point: Point) => void>, required: true },
    onMove: { type: Function as PropType<(id: number, point: Point) => void>, required: true }
  },
  setup(props) {
    const svg = ref<SVGSVGElement | null>(null);
    const viewport = ref<HTMLDivElement | null>(null);
    const zoom = ref(100);
    const frame = ref<HTMLDivElement | null>(null);
    const dialog = ref<HTMLDialogElement | null>(null);
    const maximizeButton = ref<HTMLButtonElement | null>(null);
    const maximized = ref(false);
    const placeholderHeight = ref(0);

    async function toggleMaximized(): Promise<void> {
      if (maximized.value) {
        dialog.value?.close();
        return;
      }
      const target = dialog.value;
      if (!target || !frame.value) return;
      placeholderHeight.value = frame.value.getBoundingClientRect().height;
      maximized.value = true;
      await nextTick();
      try {
        target.showModal();
        maximizeButton.value?.focus({ preventScroll: true });
      } catch {
        restoreInline();
      }
    }

    function restoreInline(): void {
      maximized.value = false;
      void nextTick(() => maximizeButton.value?.focus({ preventScroll: true }));
    }

    function backdropClick(event: MouseEvent): void {
      const target = dialog.value;
      if (!target || event.target !== target) return;
      const bounds = target.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) target.close();
    }
    const size = ref({ width: 1, height: 1 });
    const center = ref(graphCenter());
    const panning = ref(false);
    const view = computed(() => {
      const width = size.value.width / (zoom.value / 100);
      const height = size.value.height / (zoom.value / 100);
      return { x: center.value.x - width / 2, y: center.value.y - height / 2, width, height };
    });
    let observer: ResizeObserver | undefined;

    function graphCenter(): Point {
      const states = props.machine.states;
      if (!states.length) return { x: WIDTH / 2, y: HEIGHT / 2 };
      return {
        x: (Math.min(...states.map(s => s.x)) + Math.max(...states.map(s => s.x))) / 2,
        y: (Math.min(...states.map(s => s.y)) + Math.max(...states.map(s => s.y))) / 2
      };
    }

    function recenter(): void { center.value = graphCenter(); }
    watch(() => props.machine, recenter);
    onMounted(() => {
      const element = viewport.value;
      if (!element) return;
      observer = new ResizeObserver(entries => {
        const rect = entries[0]?.contentRect;
        // All tabs remain mounted, including hidden panels. Keep the last
        // useful dimensions until this canvas becomes visible again.
        if (rect && rect.width > 0 && rect.height > 0) {
          size.value = { width: rect.width, height: rect.height };
        }
      });
      observer.observe(element);
    });
    onBeforeUnmount(() => observer?.disconnect());

    function setZoom(value: number): void {
      zoom.value = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(value / ZOOM_STEP) * ZOOM_STEP));
    }

    function zoomButton(label: string, description: string, value: number, disabled = false) {
      return h('button', {
        type: 'button', class: 'fa-button fa-zoom-button', title: description,
        'aria-label': description, disabled, onClick: () => setZoom(value)
      }, label);
    }
    const routes = computed(() => routeEdges(props.machine));
    let drag: { id: number; pointer: number; origin: Point; state: Point; moved: boolean } | null = null;
    let pan: { pointer: number; client: Point; center: Point; moved: boolean } | null = null;
    let suppressClick = false;

    function isBackground(target: EventTarget | null): boolean {
      return !(target instanceof Element && target.closest('.fa-state, .fa-edge'));
    }

    function wheelZoom(event: WheelEvent): void {
      if (event.ctrlKey || event.metaKey) return;
      // Consume ordinary wheel input throughout the canvas, including states,
      // edges, horizontal scroll, and the zoom limits.
      event.preventDefault();
      if (!event.deltaY || drag || pan) return;
      const previous = zoom.value;
      const bounds = svg.value?.getBoundingClientRect();
      setZoom(previous + (event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP));
      if (zoom.value === previous || !bounds || !bounds.width || !bounds.height) return;
      // Anchor the zoom to the pointer using the current logical camera.
      // Use normalized screen coordinates rather than the SVG's potentially
      // not-yet-rendered transform when wheel events arrive in quick succession.
      const offsetX = (event.clientX - bounds.left) / bounds.width - .5;
      const offsetY = (event.clientY - bounds.top) / bounds.height - .5;
      const delta = 100 / previous - 100 / zoom.value;
      center.value = {
        x: center.value.x + offsetX * size.value.width * delta,
        y: center.value.y + offsetY * size.value.height * delta
      };
    }

    function beginBackground(event: PointerEvent): void {
      if (event.button !== 0 || !event.isPrimary || drag || pan) return;
      suppressClick = false;
      if (!isBackground(event.target)) return;
      pan = { pointer: event.pointerId, client: { x: event.clientX, y: event.clientY },
        center: { ...center.value }, moved: false };
      panning.value = true;
      svg.value?.setPointerCapture(event.pointerId);
    }
    function point(event: PointerEvent | MouseEvent): Point {
      const element = svg.value;
      const matrix = element?.getScreenCTM();
      if (!element || !matrix) return { x: 0, y: 0 };
      const p = element.createSVGPoint();
      p.x = event.clientX; p.y = event.clientY;
      const local = p.matrixTransform(matrix.inverse());
      return { x: local.x, y: local.y };
    }
    function begin(event: PointerEvent, state: State): void {
      if (event.button !== 0 || !event.isPrimary || drag || pan || props.tool !== 'select') return;
      event.stopPropagation();
      suppressClick = false;
      props.onState(state.id);
      drag = { id: state.id, pointer: event.pointerId, origin: point(event), state: { x: state.x, y: state.y }, moved: false };
      svg.value?.setPointerCapture(event.pointerId);
    }
    function move(event: PointerEvent): void {
      if (pan?.pointer === event.pointerId) {
        const dx = event.clientX - pan.client.x;
        const dy = event.clientY - pan.client.y;
        if (Math.hypot(dx, dy) > 4) pan.moved = true;
        if (pan.moved) {
          const scale = zoom.value / 100;
          center.value = { x: pan.center.x - dx / scale, y: pan.center.y - dy / scale };
        }
        return;
      }
      if (!drag || drag.pointer !== event.pointerId) return;
      const p = point(event);
      const dx = p.x - drag.origin.x, dy = p.y - drag.origin.y;
      if (Math.hypot(dx, dy) > 4) drag.moved = true;
      if (drag.moved) props.onMove(drag.id, { x: drag.state.x + dx, y: drag.state.y + dy });
    }
    function finish(event: PointerEvent): void {
      if (pan?.pointer === event.pointerId) {
        const interaction = pan;
        pan = null;
        panning.value = false;
        if (svg.value?.hasPointerCapture(event.pointerId)) svg.value.releasePointerCapture(event.pointerId);
        if (event.type === 'pointerup' && !interaction.moved &&
            Math.hypot(event.clientX - interaction.client.x, event.clientY - interaction.client.y) <= 4) {
          const p = point(event);
          const inside = p.x >= 0 && p.x <= WIDTH && p.y >= 0 && p.y <= HEIGHT;
          if (inside || (props.tool !== 'state' && props.tool !== 'final')) props.onBackground(p);
        }
        return;
      }
      if (!drag || drag.pointer !== event.pointerId) return;
      suppressClick = true;
      drag = null;
      if (svg.value?.hasPointerCapture(event.pointerId)) svg.value.releasePointerCapture(event.pointerId);
    }
    function keyState(event: KeyboardEvent, state: State): void {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); props.onState(state.id); return; }
      if (props.tool !== 'select') return;
      const offsets: Record<string, Point> = { ArrowLeft: { x: -GRID, y: 0 }, ArrowRight: { x: GRID, y: 0 },
        ArrowUp: { x: 0, y: -GRID }, ArrowDown: { x: 0, y: GRID } };
      const offset = offsets[event.key];
      if (!offset) return;
      event.preventDefault();
      props.onState(state.id);
      props.onMove(state.id, { x: state.x + offset.x, y: state.y + offset.y });
    }
    const renderCanvas = () => h('div', { class: 'fa-canvas-view' }, [
      h('div', { class: 'fa-zoom-toolbar', role: 'group', 'aria-label': 'Graph zoom' }, [
        h('span', { class: 'fa-muted' }, 'Zoom'),
        zoomButton('−', 'Zoom out', zoom.value - ZOOM_STEP, zoom.value <= MIN_ZOOM),
        h('input', {
          class: 'fa-zoom-slider', type: 'range', min: MIN_ZOOM, max: MAX_ZOOM,
          step: ZOOM_STEP, value: zoom.value, 'aria-label': 'Graph zoom',
          'aria-valuetext': zoom.value + '%',
          onInput: (event: Event) => setZoom(Number((event.target as HTMLInputElement).value))
        }),
        zoomButton('+', 'Zoom in', zoom.value + ZOOM_STEP, zoom.value >= MAX_ZOOM),
        h('output', { class: 'fa-zoom-value', 'aria-live': 'polite' }, zoom.value + '%'),
        zoomButton('Reset', 'Reset graph zoom to 100%', 100, zoom.value === 100),
        h('button', { type: 'button', class: 'fa-button fa-zoom-button', onClick: recenter,
          title: 'Center the viewport on the automaton' }, 'Center graph'),
        h('button', {
          ref: maximizeButton, type: 'button', class: 'fa-button fa-zoom-button fa-maximize-button',
          title: maximized.value ? 'Restore graph (Esc)' : 'Maximize graph',
          'aria-label': maximized.value ? 'Restore graph' : 'Maximize graph',
          'aria-expanded': maximized.value, 'aria-haspopup': 'dialog',
          onClick: () => { void toggleMaximized(); }
        }, [h('svg', { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none',
          stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round',
          'stroke-linejoin': 'round', 'aria-hidden': 'true' }, [
          h('path', { d: maximized.value
            ? 'M4 4l7 7m-6 0h6V5M20 20l-7-7m6 0h-6v6'
            : 'M14 10l7-7m-6 0h6v6M10 14l-7 7m0-6v6h6' })
        ])])
      ]),
      h('div', { ref: viewport, class: 'fa-canvas-scroll' }, [
      h('svg', {
        ref: svg, class: ['fa-canvas', 'fa-tool-' + props.tool, panning.value && 'fa-panning'],
        width: '100%', height: '100%',
        viewBox: [view.value.x, view.value.y, view.value.width, view.value.height].join(' '),
        preserveAspectRatio: 'none',
        'aria-label': 'Finite automaton graph. Drag the background to pan; scroll anywhere on the graph to zoom. Select states with Tab and Enter; move with arrow keys.',
        onWheel: wheelZoom,
        onPointerdown: beginBackground,
        onPointermove: move, onPointerup: finish, onPointercancel: finish, onLostpointercapture: finish
      }, [
        h('defs', [
          h('pattern', { id: 'fa-grid', width: GRID, height: GRID, patternUnits: 'userSpaceOnUse' }, [
            h('circle', { cx: 0, cy: 0, r: 1.2, class: 'fa-grid-dot' })
          ]),
          ...['normal', 'selected'].map(kind => h('marker', {
            id: 'fa-arrow-' + kind, markerWidth: 8, markerHeight: 8, refX: 7, refY: 4, orient: 'auto', markerUnits: 'userSpaceOnUse'
          }, [h('path', { d: 'M 0 0 L 8 4 L 0 8 Z', class: 'fa-arrow-' + kind })]))
        ]),
        h('rect', { width: WIDTH, height: HEIGHT, fill: 'url(#fa-grid)', class: 'fa-grid-background' }),
        ...routes.value.map(edge => {
          const selected = props.selection?.kind === 'edge' && props.selection.from === edge.from && props.selection.to === edge.to;
          const label = edge.symbols.join(', ');
          const width = Math.max(25, Array.from(label).length * 8 + 12);
          const choose = (event: MouseEvent | KeyboardEvent) => {
            event.stopPropagation(); props.onEdge(edge.from, edge.to);
          };
          return h('g', { key: edge.from + ':' + edge.to, class: ['fa-edge', selected && 'fa-selected'],
            role: 'button', tabindex: 0,
            'aria-label': 'Transition ' + label + ' from ' +
              props.machine.states.find(s => s.id === edge.from)?.name + ' to ' + props.machine.states.find(s => s.id === edge.to)?.name,
            onClick: choose,
            onKeydown: (event: KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(event); } }
          }, [
            h('path', { d: edge.path, class: 'fa-edge-hit' }),
            h('path', { d: edge.path, class: 'fa-edge-line', 'marker-end': 'url(#fa-arrow-' + (selected ? 'selected' : 'normal') + ')' }),
            h('rect', { x: edge.label.x - width / 2, y: edge.label.y - 11, width, height: 22, rx: 4, class: 'fa-edge-label-bg' }),
            h('text', { x: edge.label.x, y: edge.label.y, class: 'fa-edge-label', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, label)
          ]);
        }),
        ...props.machine.states.map(state => {
          const selected = props.selection?.kind === 'state' && props.selection.id === state.id;
          const start = props.machine.start === state.id;
          return h('g', { key: state.id, transform: 'translate(' + state.x + ' ' + state.y + ')',
            class: ['fa-state', selected && 'fa-selected', props.connectFrom === state.id && 'fa-connecting', props.traceState === state.id && 'fa-trace-active'],
            role: 'button', tabindex: 0, 'aria-label': state.name + (start ? ', start' : '') + (state.final ? ', accepting' : ''),
            onPointerdown: (event: PointerEvent) => begin(event, state),
            onClick: (event: MouseEvent) => { event.stopPropagation(); if (suppressClick) { suppressClick = false; return; } props.onState(state.id); },
            onKeydown: (event: KeyboardEvent) => keyState(event, state)
          }, [
            start ? h('path', { d: 'M -77 0 H -37', class: 'fa-start-arrow', 'marker-end': 'url(#fa-arrow-normal)' }) : null,
            h('circle', { r: RADIUS, class: 'fa-state-circle' }),
            state.final ? h('circle', { r: RADIUS - 5, class: 'fa-final-ring' }) : null,
            h('text', { y: 0, class: 'fa-state-name', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, state.name),
            start || state.final ? h('text', { y: 19, class: 'fa-state-sign', 'text-anchor': 'middle' }, (start ? '−' : '') + (state.final ? '+' : '')) : null
          ]);
        })
      ])
      ])
    ]);

    // Move the existing canvas DOM into the browser's modal top layer.
    // Keeping one canvas preserves camera, pointer handlers and ResizeObserver.
    return () => h('div', {
      ref: frame, class: 'fa-canvas-frame',
      style: maximized.value ? { minHeight: placeholderHeight.value + 'px' } : undefined
    }, [
      h('dialog', {
        ref: dialog, id: 'fa-maximized-dialog', class: 'fa-maximized-dialog',
        'aria-label': 'Maximized finite automata graph',
        onClose: restoreInline, onClick: backdropClick
      }),
      // The dialog is rendered inside the same mounting tree. Resolve its
      // target only after that tree is attached to the document; otherwise
      // a disabled Teleport can retain a null target until first expansion.
      h(Teleport, { to: '#fa-maximized-dialog', defer: true, disabled: !maximized.value }, [renderCanvas()])
    ]);
  }
});
