import { computed, defineComponent, h, ref, type PropType } from 'vue';
import { GRID, WIDTH, HEIGHT, RADIUS, type Point, type State, type Automaton } from './model.ts';
import { routeEdges } from './routing.ts';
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
    const routes = computed(() => routeEdges(props.machine));
    let drag: { id: number; pointer: number; origin: Point; state: Point; moved: boolean } | null = null;
    let suppressClick = false;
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
      if (event.button !== 0 || props.tool !== 'select') return;
      event.stopPropagation();
      suppressClick = false;
      props.onState(state.id);
      drag = { id: state.id, pointer: event.pointerId, origin: point(event), state: { x: state.x, y: state.y }, moved: false };
      svg.value?.setPointerCapture(event.pointerId);
    }
    function move(event: PointerEvent): void {
      if (!drag || drag.pointer !== event.pointerId) return;
      const p = point(event);
      const dx = p.x - drag.origin.x, dy = p.y - drag.origin.y;
      if (Math.hypot(dx, dy) > 4) drag.moved = true;
      if (drag.moved) props.onMove(drag.id, { x: drag.state.x + dx, y: drag.state.y + dy });
    }
    function finish(event: PointerEvent): void {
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
    return () => h('div', { class: 'fa-canvas-scroll' }, [
      h('svg', {
        ref: svg, class: ['fa-canvas', 'fa-tool-' + props.tool], width: WIDTH, height: HEIGHT,
        viewBox: '0 0 ' + WIDTH + ' ' + HEIGHT,
        'aria-label': 'Finite automaton graph. Select states with Tab and Enter; move with arrow keys.',
        onPointerdown: () => { suppressClick = false; },
        onPointermove: move, onPointerup: finish, onPointercancel: finish,
        onClick: (event: MouseEvent) => {
          if (suppressClick) { suppressClick = false; return; }
          props.onBackground(point(event));
        }
      }, [
        h('defs', [
          h('pattern', { id: 'fa-grid', width: GRID, height: GRID, patternUnits: 'userSpaceOnUse' }, [
            h('circle', { cx: 0, cy: 0, r: 1.2, class: 'fa-grid-dot' })
          ]),
          ...['normal', 'selected'].map(kind => h('marker', {
            id: 'fa-arrow-' + kind, markerWidth: 8, markerHeight: 8, refX: 7, refY: 4, orient: 'auto', markerUnits: 'userSpaceOnUse'
          }, [h('path', { d: 'M 0 0 L 8 4 L 0 8 Z', class: 'fa-arrow-' + kind })]))
        ]),
        h('rect', { width: WIDTH, height: HEIGHT, fill: 'url(#fa-grid)' }),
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
    ]);
  }
});
