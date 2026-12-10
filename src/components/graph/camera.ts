import { WIDTH, HEIGHT, displayLabel, type GraphMachine, type Point } from './model.ts';
import { NODE_DIMENSIONS, type ShapeResolver } from './node-shape.ts';
import type { RoutedEdge } from './routing.ts';

export function fitGraph(machine: GraphMachine, routes: readonly RoutedEdge[], viewport: {width:number;height:number},
  shapeOf: ShapeResolver = () => 'circle', labelOf: (label:string)=>string = displayLabel): { center: Point; zoom: number } {
  if (!machine.states.length) return { center:{x:WIDTH/2,y:HEIGHT/2},zoom:100 };
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  function include(x:number,y:number,rx=0,ry=rx) {
    left=Math.min(left,x-rx);right=Math.max(right,x+rx);
    top=Math.min(top,y-ry);bottom=Math.max(bottom,y+ry);
  }
  for(const state of machine.states) {
    const shape=NODE_DIMENSIONS[shapeOf(state)];
    include(state.x,state.y,shape.x+8,shape.y+8);
    if(machine.starts.includes(state.id)) include(state.x-shape.x-45,state.y,4);
  }
  for(const route of routes) {
    // The control polygon bounds each quadratic/cubic Bézier curve.
    const points=route.path.match(/-?\d+(?:\.\d+)?/g)?.map(Number)??[];
    for(let i=0;i+1<points.length;i+=2)include(points[i],points[i+1],6);
    const label=route.symbols.map(labelOf).filter(Boolean).join(', ');
    if(label)include(route.label.x,route.label.y,Math.max(25,Array.from(label).length*8+12)/2,12);
  }
  const padding=48;
  const ideal=100*Math.min(viewport.width/(right-left+padding*2),viewport.height/(bottom-top+padding*2));
  const zoom=Math.max(25,Math.min(100,Math.floor(ideal/25)*25));
  return { center:{x:(left+right)/2,y:(top+bottom)/2},zoom };
}
