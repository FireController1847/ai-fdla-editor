import { computed, defineComponent, h, nextTick, onMounted, onBeforeUnmount, ref, Teleport, useId, watch, type PropType } from 'vue';
import { GRID, WIDTH, HEIGHT, RADIUS, displayLabel, type Point, type State, type GraphMachine, type GraphDiagnostic, type GraphTarget } from './model.ts';
import { routeEdges } from './routing.ts';
import { NODE_DIMENSIONS, type NodeShape, type ShapeResolver } from './node-shape.ts';
import { fitGraph } from './camera.ts';
import { useDialog } from '../use-dialog.ts';
const MIN_ZOOM = 25;
const MAX_ZOOM = 300;
const ZOOM_STEP = 25;

export type Tool = 'select' | 'state' | 'final' | 'connect';
export type Selection = GraphTarget | null;
export type ContextAction =
  | { kind: 'delete'; target: NonNullable<Selection> }
  | { kind: 'start' | 'toggle-final'; id: number }
  | { kind: 'remove-symbol'; from: number; to: number; symbol: string }
  | { kind: 'add'; point: Point; final: boolean };

interface MenuItem { label: string; run: () => void; danger?: boolean; disabled?: boolean; separatorBefore?: boolean }
interface GraphMenu { x: number; y: number; heading: string; items: MenuItem[] }

export const GraphCanvas = defineComponent({
  name: 'GraphCanvas',
  props: {
    machine: { type: Object as PropType<GraphMachine>, required: true },
    multipleStarts: { type: Boolean, default: false },
    instructionNodes: { type: Boolean, default: false },
    stateShape: { type: Function as PropType<ShapeResolver> },
    stateLabel: { type: Function as PropType<(state: State) => string> },
    stateSubtitle: { type: Function as PropType<(state: State) => string> },
    edgeLabel: { type: Function as PropType<(label: string) => string> },
    graphName: { type: String, required: true },
    diagnostics: { type: Array as PropType<readonly GraphDiagnostic[]>, required: true },
    focusRequest: { type: Object as PropType<Point | null>, default: null },
    tool: { type: String as PropType<Tool>, required: true },
    selection: { type: Object as PropType<Selection>, default: null },
    connectFrom: { type: Number as PropType<number | null>, default: null },
    traceState: { type: Number as PropType<number | null>, default: null },
    onState: { type: Function as PropType<(id: number) => void>, required: true },
    onEdge: { type: Function as PropType<(from: number, to: number) => void>, required: true },
    onBackground: { type: Function as PropType<(point: Point) => void>, required: true },
    onMove: { type: Function as PropType<(id: number, point: Point) => void>, required: true },
    onCheck: { type: Function as PropType<() => void>, required: true },
    onProperties: { type: Function as PropType<(target: NonNullable<Selection>, origin?: Element | null) => void>, required: true },
    onContextAction: { type: Function as PropType<(action: ContextAction) => void>, required: true }
  },
  setup(props) {
    const id = useId();
    const gridId = id + '-grid';
    const arrowId = (kind: string) => id + '-arrow-' + kind;
    const dialogId = id + '-maximize';
    const svg = ref<SVGSVGElement | null>(null);
    const viewport = ref<HTMLDivElement | null>(null);
    const zoom = ref(100);
    const stateErrors = computed(() => {
      const map = new Map<number, string[]>();
      for (const issue of props.diagnostics) if (issue.target?.kind === 'state') {
        const id = issue.target.id; map.set(id, [...(map.get(id) ?? []), issue.message]);
      }
      return map;
    });
    const edgeErrors = computed(() => {
      const map = new Map<string, string[]>();
      for (const issue of props.diagnostics) if (issue.target?.kind === 'edge') {
        const key = issue.target.from + ':' + issue.target.to; map.set(key, [...(map.get(key) ?? []), issue.message]);
      }
      return map;
    });
    const frame = ref<HTMLDivElement | null>(null);
    const { dialog, open: openDialog } = useDialog({ autoOpen: false });
    const maximizeButton = ref<HTMLButtonElement | null>(null);
    const maximized = ref(false);
    const placeholderHeight = ref(0);
    const menu = ref<GraphMenu | null>(null);
    const menuElement = ref<HTMLDivElement | null>(null);
    let menuOrigin: Element | null = null;

    function closeMenu(restoreFocus = false): void {
      if (!menu.value) return;
      const origin = menuOrigin;
      menu.value = null;
      menuOrigin = null;
      if (restoreFocus) void nextTick(() => {
        if (origin instanceof SVGElement && origin.isConnected) origin.focus({ preventScroll: true });
        else maximizeButton.value?.focus({ preventScroll: true });
      });
    }

    function outsideMenu(event: PointerEvent): void {
      if (menu.value && event.target instanceof Node && !menuElement.value?.contains(event.target)) closeMenu();
    }

    function menuKey(event: KeyboardEvent): void {
      const buttons = Array.from(menuElement.value?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
      let next = -1;
      if (event.key === 'Escape' || event.key === 'Tab') {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
        return;
      }
      if (!buttons.length) return;
      if (event.key === 'ArrowDown') next = (current + 1) % buttons.length;
      else if (event.key === 'ArrowUp') next = (current <= 0 ? buttons.length : current) - 1;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = buttons.length - 1;
      if (next >= 0) {
        event.preventDefault();
        event.stopPropagation();
        buttons[next]?.focus();
      }
    }

    function openMenu(event: MouseEvent | KeyboardEvent, target: Selection = null): void {
      event.preventDefault();
      event.stopPropagation();
      if (drag || pan) return;
      const container = viewport.value;
      if (!container) return;
      const bounds = container.getBoundingClientRect();
      const origin = event.currentTarget instanceof Element ? event.currentTarget : null;
      const keyboard = event instanceof KeyboardEvent;
      const originBounds = origin?.getBoundingClientRect();
      const clientX = keyboard ? (originBounds ? originBounds.left + originBounds.width / 2 : bounds.left + bounds.width / 2) : event.clientX;
      const clientY = keyboard ? (originBounds ? originBounds.top + originBounds.height / 2 : bounds.top + bounds.height / 2) : event.clientY;
      const scaleX = bounds.width / (container.offsetWidth || 1) || 1;
      const scaleY = bounds.height / (container.offsetHeight || 1) || 1;
      const x = (clientX - bounds.left) / scaleX - container.clientLeft;
      const y = (clientY - bounds.top) / scaleY - container.clientTop;
      const action = (value: ContextAction) => () => props.onContextAction(value);
      let heading = 'Graph';
      let items: MenuItem[] = [];
      if (target?.kind === 'state') {
        const state = props.machine.states.find(s => s.id === target.id);
        if (!state) return;
        heading = props.stateLabel?.(state) ?? state.name;
        items = [
          { label: 'Properties', run: () => { props.onProperties(target, origin); } },
          ...(!props.instructionNodes ? [{ separatorBefore: true, label: props.multipleStarts && props.machine.starts.includes(state.id) ? 'Remove start designation' : 'Set as start state (−)', disabled: props.machine.starts.includes(state.id) && (!props.multipleStarts || props.machine.starts.length === 1), run: action({ kind: 'start', id: state.id }) },
          { label: state.final ? 'Remove final designation' : 'Set as final state (+)', run: action({ kind: 'toggle-final', id: state.id }) }] : []),
          { separatorBefore: true, label: 'Delete state', danger: true, run: action({ kind: 'delete', target }) }
        ];
      } else if (target?.kind === 'edge') {
        const name = (id: number) => { const state = props.machine.states.find(s => s.id === id); return state ? props.stateLabel?.(state) ?? state.name : '—'; };
        heading = name(target.from) + ' → ' + name(target.to);
        const symbols = [...new Set(props.machine.transitions.filter(t => t.from === target.from && t.to === target.to).map(t => t.symbol))];
        items = [
          { label: 'Properties', run: () => { props.onProperties(target, origin); } },
          ...symbols.map((symbol, index) => ({ separatorBefore: index === 0, label: 'Remove label ' + (props.edgeLabel?.(symbol) || displayLabel(symbol)), run: action({ kind: 'remove-symbol', from: target.from, to: target.to, symbol }) })),
          { separatorBefore: true, label: 'Delete connection', danger: true, run: action({ kind: 'delete', target }) }
        ];
      } else {
        const p = keyboard ? { ...center.value } : point(event);
        const outside = p.x < 0 || p.x > WIDTH || p.y < 0 || p.y > HEIGHT;
        items = [
          { label: 'Add state', disabled: outside, run: action({ kind: 'add', point: p, final: false }) },
          ...(!props.instructionNodes ? [{ label: 'Add final state', disabled: outside, run: action({ kind: 'add', point: p, final: true }) }] : []),
          { separatorBefore: true, label: 'Center graph', run: recenter },
          { label: 'Reset zoom', disabled: zoom.value === 100, run: () => setZoom(100) }
        ];
      }
      menuOrigin = origin;
      menu.value = { x: Math.max(4, x), y: Math.max(4, y), heading, items };
      const opened = menu.value;
      void nextTick(() => {
        const element = menuElement.value;
        if (!element || menu.value !== opened) return;
        opened.x = Math.max(4, Math.min(opened.x, container.clientWidth - element.offsetWidth - 4));
        opened.y = Math.max(4, Math.min(opened.y, container.clientHeight - element.offsetHeight - 4));
        element.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
      });
    }

    function contextKey(event: KeyboardEvent, target: Selection): boolean {
      if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return false;
      openMenu(event, target);
      return true;
    }

    function renderMenu() {
      const current = menu.value;
      if (!current) return null;
      return h('div', {
        ref: menuElement, class: 'graph-context-menu', role: 'menu', 'aria-label': current.heading + ' actions',
        style: { left: current.x + 'px', top: current.y + 'px' },
        onKeydown: menuKey,
        onContextmenu: (event: MouseEvent) => event.preventDefault()
      }, [
        h('div', { class: 'graph-context-heading', role: 'presentation' }, current.heading),
        ...current.items.flatMap(item => [
          ...(item.separatorBefore ? [h('hr', { class: 'graph-context-divider', role: 'separator', key: item.label + '-divider' })] : []),
          h('button', {
            key: item.label, type: 'button', role: 'menuitem', disabled: item.disabled,
            class: ['graph-context-item', item.danger && 'graph-context-danger'],
            onClick: () => { closeMenu(item.label !== 'Properties'); item.run(); }
          }, item.label)
        ])
      ]);
    }

    async function toggleMaximized(): Promise<void> {
      closeMenu();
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
        openDialog();
        maximizeButton.value?.focus({ preventScroll: true });
      } catch {
        restoreInline();
      }
    }

    function restoreInline(): void {
      closeMenu();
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
    const routes = computed(() => routeEdges(props.machine, props.stateShape));
    const center = ref({ x: WIDTH / 2, y: HEIGHT / 2 });
    let autoFit = true;
    const panning = ref(false);
    const view = computed(() => {
      const width = size.value.width / (zoom.value / 100);
      const height = size.value.height / (zoom.value / 100);
      return { x: center.value.x - width / 2, y: center.value.y - height / 2, width, height };
    });
    let observer: ResizeObserver | undefined;

    function recenter(): void {
      autoFit = true;
      const fit = fitGraph(props.machine, routes.value, size.value, props.stateShape, props.edgeLabel);
      center.value = fit.center;
      if (size.value.width > 1 && size.value.height > 1) zoom.value = fit.zoom;
    }
    watch(() => props.machine, () => { closeMenu(); recenter(); });
    watch(() => props.focusRequest, request => { if (request) { autoFit = false; center.value = { ...request }; } });
    onMounted(() => {
      document.addEventListener('pointerdown', outsideMenu, true);
      const element = viewport.value;
      if (!element) return;
      observer = new ResizeObserver(entries => {
        const rect = entries[0]?.contentRect;
        // All tabs remain mounted, including hidden panels. Keep the last
        // useful dimensions until this canvas becomes visible again.
        if (rect && rect.width > 0 && rect.height > 0) {
          size.value = { width: rect.width, height: rect.height };
          if (autoFit) recenter();
        }
      });
      observer.observe(element);
    });
    onBeforeUnmount(() => {
      observer?.disconnect();
      document.removeEventListener('pointerdown', outsideMenu, true);
    });

    function setZoom(value: number): void {
      autoFit = false;
      zoom.value = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(value / ZOOM_STEP) * ZOOM_STEP));
    }

    function zoomButton(label: string, description: string, value: number, disabled = false) {
      return h('button', {
        type: 'button', class: 'graph-button graph-zoom-button', title: description,
        'aria-label': description, disabled, onClick: () => setZoom(value)
      }, label);
    }
    let drag: { id: number; pointer: number; origin: Point; state: Point; moved: boolean; capture: Element } | null = null;
    let pan: { pointer: number; client: Point; center: Point; moved: boolean } | null = null;
    let suppressClick = false;

    function isBackground(target: EventTarget | null): boolean {
      return !(target instanceof Element && target.closest('.graph-state, .graph-edge'));
    }

    function wheelZoom(event: WheelEvent): void {
      if (event.ctrlKey || event.metaKey) return;
      // Consume ordinary wheel input throughout the canvas, including states,
      // edges, horizontal scroll, and the zoom limits.
      event.preventDefault();
      if (!event.deltaY || drag || pan) return;
      closeMenu();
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
      const capture = event.currentTarget instanceof Element ? event.currentTarget : svg.value;
      if (!capture) return;
      drag = { id: state.id, pointer: event.pointerId, origin: point(event), state: { x: state.x, y: state.y }, moved: false, capture };
      capture.setPointerCapture(event.pointerId);
    }
    function move(event: PointerEvent): void {
      if (pan?.pointer === event.pointerId) {
        const dx = event.clientX - pan.client.x;
        const dy = event.clientY - pan.client.y;
        if (Math.hypot(dx, dy) > 4) pan.moved = true;
        if (pan.moved) {
          const scale = zoom.value / 100;
          autoFit = false;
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
      const interaction = drag;
      suppressClick = interaction.moved;
      drag = null;
      if (interaction.capture.hasPointerCapture(event.pointerId)) interaction.capture.releasePointerCapture(event.pointerId);
    }
    function keyState(event: KeyboardEvent, state: State): void {
      if (contextKey(event, { kind: 'state', id: state.id })) return;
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
    function outline(shape: NodeShape, className: string, inset = 0) {
      const x = NODE_DIMENSIONS[shape].x - inset, y = NODE_DIMENSIONS[shape].y - inset;
      if (shape === 'rectangle') return h('rect', { x: -x, y: -y, width: x * 2, height: y * 2, class: className });
      if (shape === 'diamond') return h('polygon', { points: '0,' + -y + ' ' + x + ',0 0,' + y + ' ' + -x + ',0', class: className });
      if (shape === 'oval') return h('ellipse', { rx: x, ry: y, class: className });
      return h('circle', { r: x, class: className });
    }

    const renderCanvas = () => h('div', { class: 'graph-canvas-view' }, [
      h('div', { class: 'graph-zoom-toolbar', role: 'group', 'aria-label': 'Graph zoom' }, [
        h('span', { class: 'graph-muted' }, 'Zoom'),
        zoomButton('−', 'Zoom out', zoom.value - ZOOM_STEP, zoom.value <= MIN_ZOOM),
        h('input', {
          class: 'graph-zoom-slider', type: 'range', min: MIN_ZOOM, max: MAX_ZOOM,
          step: ZOOM_STEP, value: zoom.value, 'aria-label': 'Graph zoom',
          'aria-valuetext': zoom.value + '%',
          onInput: (event: Event) => setZoom(Number((event.target as HTMLInputElement).value))
        }),
        zoomButton('+', 'Zoom in', zoom.value + ZOOM_STEP, zoom.value >= MAX_ZOOM),
        h('output', { class: 'graph-zoom-value', 'aria-live': 'polite' }, zoom.value + '%'),
        zoomButton('Reset', 'Reset graph zoom to 100%', 100, zoom.value === 100),
        h('button', { type: 'button', class: 'graph-button graph-zoom-button', onClick: recenter,
          title: 'Fit and center the entire graph' }, 'Center graph'),
        maximized.value ? h('button', {
          type: 'button', class: ['graph-button', 'graph-validation-button', props.diagnostics.length ? 'graph-warning' : 'graph-valid'],
          onClick: props.onCheck, title: 'Show graph validation'
        }, props.diagnostics.length ? '⚠ Check graph' : '✓ Valid') : null,
        h('button', {
          ref: maximizeButton, type: 'button', class: 'graph-button graph-zoom-button graph-maximize-button',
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
      h('div', { ref: viewport, class: 'graph-canvas-scroll' }, [
      h('svg', {
        ref: svg, class: ['graph-canvas', 'graph-tool-' + props.tool, panning.value && 'graph-panning'],
        width: '100%', height: '100%',
        viewBox: [view.value.x, view.value.y, view.value.width, view.value.height].join(' '),
        preserveAspectRatio: 'none',
        'aria-label': props.graphName + ' graph. Drag the background to pan; scroll anywhere on the graph to zoom. Select states with Tab and Enter; move with arrow keys.',
        onWheel: wheelZoom,
        onContextmenu: (event: MouseEvent) => openMenu(event),
        onPointerdown: beginBackground,
        onPointermove: move, onPointerup: finish, onPointercancel: finish, onLostpointercapture: finish
      }, [
        h('defs', [
          h('pattern', { id: gridId, width: GRID, height: GRID, patternUnits: 'userSpaceOnUse' }, [
            h('circle', { cx: 0, cy: 0, r: 1.2, class: 'graph-grid-dot' })
          ]),
          ...['normal', 'selected', 'invalid'].map(kind => h('marker', {
            id: arrowId(kind), markerWidth: 8, markerHeight: 8, refX: 7, refY: 4, orient: 'auto', markerUnits: 'userSpaceOnUse'
          }, [h('path', { d: 'M 0 0 L 8 4 L 0 8 Z', class: 'graph-arrow-' + kind })]))
        ]),
        h('rect', { width: WIDTH, height: HEIGHT, fill: 'url(#' + gridId + ')', class: 'graph-grid-background' }),
        ...routes.value.map(edge => {
          const selected = props.selection?.kind === 'edge' && props.selection.from === edge.from && props.selection.to === edge.to;
          const errors = edgeErrors.value.get(edge.from + ':' + edge.to) ?? [];
          const invalid = errors.length > 0;
          const label = edge.symbols.map(symbol => props.edgeLabel ? props.edgeLabel(symbol) : displayLabel(symbol)).filter(Boolean).join(', ');
          const width = Math.max(25, Array.from(label).length * 8 + 12);
          const choose = (event: MouseEvent | KeyboardEvent) => {
            event.stopPropagation(); props.onEdge(edge.from, edge.to);
          };
          return h('g', { key: edge.from + ':' + edge.to, class: ['graph-edge', selected && 'graph-selected', invalid && 'graph-invalid'],
            role: 'button', tabindex: 0,
            'aria-label': 'Transition ' + label + ' from ' +
              props.machine.states.find(s => s.id === edge.from)?.name + ' to ' + props.machine.states.find(s => s.id === edge.to)?.name + (invalid ? '. ' + errors.join(' ') : ''),
            onClick: choose,
            onDblclick: (event: MouseEvent) => { event.stopPropagation(); if (props.tool === 'select') props.onProperties({ kind: 'edge', from: edge.from, to: edge.to }, event.currentTarget as Element); },
            onContextmenu: (event: MouseEvent) => openMenu(event, { kind: 'edge', from: edge.from, to: edge.to }),
            onKeydown: (event: KeyboardEvent) => {
              if (contextKey(event, { kind: 'edge', from: edge.from, to: edge.to })) return;
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(event); }
            }
          }, [
            invalid ? h('title', errors.join(' ')) : null,
            h('path', { d: edge.path, class: 'graph-edge-hit' }),
            h('path', { d: edge.path, class: 'graph-edge-line', 'marker-end': 'url(#' + arrowId(invalid ? 'invalid' : selected ? 'selected' : 'normal') + ')' }),
            label ? h('rect', { x: edge.label.x - width / 2, y: edge.label.y - 11, width, height: 22, rx: 4, class: 'graph-edge-label-bg' }) : null,
            label ? h('text', { x: edge.label.x, y: edge.label.y, class: 'graph-edge-label', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, label) : null
          ]);
        }),
        ...props.machine.states.map(state => {
          const selected = props.selection?.kind === 'state' && props.selection.id === state.id;
          const start = props.machine.starts.includes(state.id);
          const shape = props.stateShape?.(state) ?? 'circle';
          const title = props.stateLabel?.(state) ?? state.name;
          const subtitle = props.stateSubtitle?.(state) ?? ((start ? '−' : '') + (state.final ? '+' : ''));
          const errors = stateErrors.value.get(state.id) ?? [];
          const invalid = errors.length > 0;
          return h('g', { key: state.id, transform: 'translate(' + state.x + ' ' + state.y + ')',
            class: ['graph-state', selected && 'graph-selected', props.connectFrom === state.id && 'graph-connecting', props.traceState === state.id && 'graph-trace-active', invalid && 'graph-invalid'],
            role: 'button', tabindex: 0, 'aria-label': title + (subtitle ? ', ' + subtitle : '') + (start ? ', start' : '') + (state.final ? ', accepting' : '') + (invalid ? '. ' + errors.join(' ') : ''),
            onContextmenu: (event: MouseEvent) => openMenu(event, { kind: 'state', id: state.id }),
            onDblclick: (event: MouseEvent) => { event.stopPropagation(); if (props.tool === 'select') props.onProperties({ kind: 'state', id: state.id }, event.currentTarget as Element); },
            onPointerdown: (event: PointerEvent) => begin(event, state),
            onClick: (event: MouseEvent) => { event.stopPropagation(); if (suppressClick) { suppressClick = false; return; } props.onState(state.id); },
            onKeydown: (event: KeyboardEvent) => keyState(event, state)
          }, [
            start ? h('path', { d: 'M ' + (-NODE_DIMENSIONS[shape].x - 45) + ' 0 H ' + (-NODE_DIMENSIONS[shape].x - 5), class: 'graph-start-arrow', 'marker-end': 'url(#' + arrowId('normal') + ')' }) : null,
            invalid ? h('title', errors.join(' ')) : null,
            invalid ? outline(shape, 'graph-invalid-ring', -5) : null,
            outline(shape, 'graph-state-circle'),
            state.final && !props.instructionNodes ? outline(shape, 'graph-final-ring', 5) : null,
            h('text', { y: props.instructionNodes && subtitle ? -8 : 0, class: 'graph-state-name', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, title),
            subtitle ? h('text', { y: props.instructionNodes ? 12 : 19, class: ['graph-state-sign', props.instructionNodes && 'graph-instruction-subtitle'], 'text-anchor': 'middle' }, subtitle) : null,
            invalid ? h('g', { class: 'graph-invalid-badge', transform: 'translate(29 -29)' }, [h('circle', { r: 10 }), h('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }, '!')]) : null
          ]);
        })
      ]),
      renderMenu()
      ])
    ]);

    // Move the existing canvas DOM into the browser's modal top layer.
    // Keeping one canvas preserves camera, pointer handlers and ResizeObserver.
    return () => h('div', {
      ref: frame, class: 'graph-canvas-frame',
      style: maximized.value ? { minHeight: placeholderHeight.value + 'px' } : undefined
    }, [
      h('dialog', {
        ref: dialog, id: dialogId, class: 'graph-maximized-dialog',
        'aria-label': 'Maximized ' + props.graphName,
        onCancel: (event: Event) => { if (menu.value) { event.preventDefault(); closeMenu(true); } },
        onClose: restoreInline, onClick: backdropClick
      }),
      // The dialog is rendered inside the same mounting tree. Resolve its
      // target only after that tree is attached to the document; otherwise
      // a disabled Teleport can retain a null target until first expansion.
      h(Teleport, { to: '#' + dialogId, defer: true, disabled: !maximized.value }, [renderCanvas()])
    ]);
  }
});
