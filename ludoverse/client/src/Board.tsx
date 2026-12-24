import { memo, useCallback, useRef } from 'react';
import { CONFIG, COLOR_HEX, TOKEN_ICON, START } from '../../shared/config';
import { HOME, QUADRANT, TRACK, TILE_ICON, TILE_LABEL, tileAt, tokenXY } from '../../shared/board';
import type { ColorId, GameState } from '../../shared/types';

const U = 100 / 15;
const COLS = Object.keys(START) as ColorId[];
const box = (x: number, y: number, w = 1, h = 1) => ({ left: `${x * U}%`, top: `${y * U}%`, width: `${w * U}%`, height: `${h * U}%` });

interface TokenProps { x: number; y: number; color: ColorId; label: string; mine: boolean; can: boolean; shield: boolean; idx: number; onPick: (i: number) => void }
const Token = memo(function Token({ x, y, color, label, mine, can, shield, idx, onPick }: TokenProps) {
  return (
    <button className={`token ${can ? 'movable' : ''} ${mine ? 'mine' : ''}`}
      style={{ left: `${x * U}%`, top: `${y * U}%`, background: COLOR_HEX[color], zIndex: can ? 9 : mine ? 6 : 4 }}
      disabled={!can} onClick={() => onPick(idx)} title={label} aria-label={label}>
      {TOKEN_ICON[color]}{shield && <i className="ring" />}
    </button>
  );
});

/** Static board geometry: rendered once. */
const Grid = memo(function Grid() {
  return (
    <>
      {COLS.map((c) => {
        const [qx, qy] = QUADRANT[c];
        return (
          <div key={c} className="yardbox" style={{ ...box(qx, qy, 6, 6), background: COLOR_HEX[c] }}>
            <div className="yardin" />
            {[0, 1, 2, 3].map((i) => { const s = tokenXY(c, -1, i); return <span key={i} className="spot" style={{ left: `${((s.x - qx - 0.45) / 6) * 100}%`, top: `${((s.y - qy - 0.45) / 6) * 100}%`, width: `${(0.9 / 6) * 100}%`, height: `${(0.9 / 6) * 100}%` }} />; })}
          </div>
        );
      })}
      {TRACK.map(([x, y], abs) => {
        const startOf = COLS.find((c) => START[c] === abs);
        const t = tileAt(abs), safe = CONFIG.safe.includes(abs);
        return (
          <div key={abs} className="sq" style={{ ...box(x, y), background: startOf ? COLOR_HEX[startOf] : undefined }} title={t ? TILE_LABEL[t] : safe ? 'Safe square' : undefined}>
            {t ? TILE_ICON[t] : safe ? '★' : ''}
          </div>
        );
      })}
      {COLS.flatMap((c) => HOME[c].map(([x, y], i) => <div key={c + i} className="sq home" style={{ ...box(x, y), background: COLOR_HEX[c] }} />))}
      <div className="hub" style={box(6, 6, 3, 3)} />
    </>
  );
});

interface Props { state: GameState; movable: number[]; onToken: (i: number) => void }

export function Board({ state, movable, onToken }: Props) {
  const cur = state.players[state.turn];
  const ref = useRef(onToken); ref.current = onToken;
  const pick = useCallback((i: number) => ref.current(i), []);
  const groups: Record<string, number> = {}, seen: Record<string, number> = {};
  const pos = state.players.flatMap((p) => p.tokens.map((s, i) => {
    const { x, y } = tokenXY(p.color, s, i), key = `${x.toFixed(2)},${y.toFixed(2)}`;
    groups[key] = (groups[key] ?? 0) + 1;
    return { p, i, x, y, key };
  }));
  return (
    <div className="board-wrap">
      <div className="board">
        <Grid />
        {pos.map(({ p, i, x, y, key }) => {
          const n = groups[key], k = (seen[key] = (seen[key] ?? -1) + 1);
          const off = n > 1 ? (k - (n - 1) / 2) * 0.28 : 0;
          const isMine = p.id === cur.id && state.phase !== 'over';
          return <Token key={p.id + i} x={x + off} y={y - off} color={p.color} idx={i} label={`${p.name} · token ${i + 1}`}
            mine={isMine} can={isMine && movable.includes(i)} shield={p.shields[i]} onPick={pick} />;
        })}
      </div>
    </div>
  );
}
