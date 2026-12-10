import { array, envelope, object, text } from '../../components/workspace/document.ts';
import { MAX_ROWS, type ProductionRow } from './model.ts';
export interface CfgDocument { format: 'fdla-editor.workspace'; version: 1; kind: 'cfg'; rows: ProductionRow[] }
export function decodeCfg(value: unknown): CfgDocument {
  const d = envelope(value, 'cfg');
  const rows = array(d.rows, MAX_ROWS).map((raw, i) => {
    const row = object(raw);
    return { id: i + 1, lhs: text(row.lhs, 2), rhs: text(row.rhs, 512) };
  });
  return { format: 'fdla-editor.workspace', version: 1, kind: 'cfg', rows };
}
