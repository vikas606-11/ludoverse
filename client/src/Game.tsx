import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { aiAction } from '../../shared/ai';
import { CONFIG, COLOR_HEX, FINISH, POWERS, TOKEN_ICON } from '../../shared/config';
import { checkPower, finishedCount, legalTokens, progress, score, validTokens } from '../../shared/engine';
import type { GameState, LogEntry, Player, PowerId } from '../../shared/types';
import { Board } from './Board';
import type { Controller } from './hooks';
import { sfx, sfxState } from './sfx';

const FACES = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

function Dice({ value, rolling }: { value: number | null; rolling: boolean }) {
  const [face, setFace] = useState(value ?? 1);
  useEffect(() => {
    if (!rolling) { if (value) setFace(value); return; }
    const t = setInterval(() => setFace(1 + Math.floor(Math.random() * 6)), 70); // purely visual
    return () => clearInterval(t);
  }, [rolling, value]);
  return <div className={`dice ${rolling ? 'tumble' : ''}`}>{value || rolling ? FACES[face] : '🎲'}</div>;
}

/** Animation controller: turns one engine state change into timed frames (dice tumble, then token steps). */
const DICE_MS = 600, STEP_MS = 150;
interface Frame { s: GameState; ms: number; rolling?: boolean }
function plan(from: GameState, to: GameState): Frame[] {
  const frames: Frame[] = [];
  if (to.rolls > from.rolls) frames.push({ s: from, ms: DICE_MS, rolling: true });
  const movers: { pi: number; ti: number; a: number; b: number }[] = [];
  to.players.forEach((pl, pi) => pl.tokens.forEach((b, ti) => {
    const a = from.players[pi]?.tokens[ti];
    if (a !== undefined && ((a >= 0 && b > a && b - a <= 20) || (a === -1 && b === 0))) movers.push({ pi, ti, a, b });
  }));
  const n = Math.max(0, ...movers.map((m) => m.b - m.a));
  for (let k = 1; k < n; k++) {
    frames.push({ ms: STEP_MS, s: { ...from, dice: to.dice, choices: to.choices, rolls: to.rolls,
      players: from.players.map((pl, pi) => ({ ...pl, tokens: pl.tokens.map((t, ti) => { const m = movers.find((x) => x.pi === pi && x.ti === ti); return m ? Math.min(m.a + k, m.b) : t; }) })) } });
  }
  frames.push({ s: to, ms: 0 });
  return frames;
}
const wait = (ms: number) => new Promise<void>((res) => {
  if (document.hidden) return res(); // never stall in background tabs
  const t0 = performance.now();
  const tick = (t: number) => (t - t0 >= ms ? res() : requestAnimationFrame(tick));
  requestAnimationFrame(tick);
});

const PlayerCard = memo(function PlayerCard({ p, active, you, offline, rank }: { p: Player; active: boolean; you: boolean; offline?: boolean; rank: number }) {
  const pct = (p.energy / CONFIG.maxEnergy) * 100;
  return (
    <div className={`pcard ${active ? 'active' : ''}`} style={{ ['--c' as string]: COLOR_HEX[p.color] }}>
      <div className="avatar">{TOKEN_ICON[p.color]}</div>
      <div className="pinfo">
        <div className="pname"><span className="rank">#{rank}</span> {p.name} {p.isAI && <small>🤖</small>} {you && <small>(you)</small>} {offline && <small>⚠ offline</small>}</div>
        <div className="bar"><div style={{ width: `${pct}%` }} /></div>
        <div className="pmeta">
          <span>⚡ {p.energy}/{CONFIG.maxEnergy}</span><span>🏠 {finishedCount(p)}/{CONFIG.tokensPerPlayer}</span><span>⚔️ {p.captures}</span>
          {p.shields.some(Boolean) && <span className="chip">🛡️</span>}{p.pendingExtra && <span className="chip">⏩</span>}
        </div>
        <div className="dots">{p.tokens.map((t, i) => <i key={i} className={t === FINISH ? 'done' : t < 0 ? 'yard' : 'out'} style={{ ['--c' as string]: COLOR_HEX[p.color] }} />)}</div>
        <div className="prog" style={{ ['--c' as string]: COLOR_HEX[p.color] }}><div style={{ width: `${(progress(p) / (CONFIG.tokensPerPlayer * FINISH)) * 100}%` }} /></div>
      </div>
    </div>
  );
});

function History({ log }: { log: LogEntry[] }) {
  return (
    <div className="panel history">
      <h3>Turn history</h3>
      <ul>{[...log].reverse().map((e) => <li key={e.id} className={`k-${e.kind}`}><b>#{e.turn}</b> {e.text}</li>)}</ul>
    </div>
  );
}

interface Toast { id: number; text: string; kind: string }

export function GameView({ ctl, onHome, onRestart, onNew }: { ctl: Controller; onHome: () => void; onRestart?: () => void; onNew?: () => void }) {
  const { state: real, seat } = ctl;
  const [shown, setShown] = useState<GameState>(real);
  const [muted, setMuted] = useState(false);
  const [picking, setPicking] = useState<PowerId | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [fx, setFx] = useState<{ k: number; icon: string } | null>(null);
  const lastSeq = useRef(real.seq);

  // async animation controller: engine state is authoritative, visuals play frames from a queue
  const [rolling, setRolling] = useState(false);
  const target = useRef(real), queue = useRef<Frame[]>([]), running = useRef(false), alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  useEffect(() => {
    if (real === target.current) return;
    queue.current.push(...plan(target.current, real));
    target.current = real;
    if (running.current) return;
    running.current = true;
    (async () => {
      while (queue.current.length && alive.current) {
        const f = queue.current.shift()!;
        setShown(f.s); setRolling(!!f.rolling);
        if (f.rolling) sfx('roll'); else if (f.ms) sfx('move');
        if (f.ms) await wait(f.ms);
      }
      running.current = false;
    })();
  }, [real]);

  // notifications + sounds for new log entries
  useEffect(() => {
    const fresh = shown.log.filter((e) => e.id > lastSeq.current);
    if (!fresh.length) return;
    lastSeq.current = shown.seq;
    setToasts((t) => [...t, ...fresh.filter((e) => e.kind !== 'turn' || e.text.includes('extra')).map((e) => ({ id: e.id, text: e.text, kind: e.kind }))].slice(-4));
    fresh.forEach((e) => {
      sfx(e.kind === 'roll' ? 'move' : e.kind);
      if (e.power) setFx({ k: e.id, icon: POWERS[e.power].icon }); else if (e.kind === 'capture') setFx({ k: e.id, icon: '💥' });
    });
    const ids = fresh.map((e) => e.id);
    setTimeout(() => setToasts((t) => t.filter((x) => !ids.includes(x.id))), 3800);
  }, [shown]);
  useEffect(() => { if (fx) { const t = setTimeout(() => setFx(null), 1000); return () => clearTimeout(t); } }, [fx]);

  const g = shown, me = g.players[g.turn];
  const busy = shown !== real;
  const realMe = real.players[real.turn];
  useEffect(() => { // computer turns (local only) start the moment animations finish
    if (seat !== null || busy || real.phase === 'over' || !realMe.isAI) return;
    const t = setTimeout(() => ctl.dispatch(aiAction(real)), 250);
    return () => clearTimeout(t);
  }, [real, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  const canAct = !ctl.paused && !busy && g.phase !== 'over' && (seat === null ? !me.isAI : me.id === seat);
  const opps = g.players.filter((p) => p.id !== me.id);
  const tokenPick = picking && POWERS[picking].token ? validTokens(g, picking) : null;
  const movable = canAct ? (tokenPick ?? (g.phase === 'move' ? legalTokens(g) : [])) : [];
  const act = (a: Parameters<Controller['dispatch']>[0]) => { setPicking(null); ctl.dispatch(a); };
  const onToken = (i: number) => {
    if (!canAct) return;
    if (picking && tokenPick?.includes(i)) act({ type: 'power', power: picking, token: i });
    else if (g.phase === 'move' && legalTokens(g).includes(i)) act({ type: 'move', token: i });
  };
  const targets = (pw: PowerId) => opps.filter((o) => !checkPower(g, pw, o.id));
  const powerOk = (pw: PowerId) => (POWERS[pw].target ? targets(pw).length > 0 : POWERS[pw].token ? validTokens(g, pw).length > 0 : !checkPower(g, pw));
  const why = (pw: PowerId) => checkPower(g, pw, (targets(pw)[0] ?? opps[0])?.id, validTokens(g, pw)[0] ?? 0);
  const usePower = (pw: PowerId) => {
    const def = POWERS[pw];
    if (def.target) { const v = targets(pw); if (v.length === 1) return act({ type: 'power', power: pw, target: v[0].id }); return setPicking(picking === pw ? null : pw); }
    if (def.token) { const v = validTokens(g, pw); if (v.length === 1) return act({ type: 'power', power: pw, token: v[0] }); return setPicking(picking === pw ? null : pw); }
    act({ type: 'power', power: pw });
  };

  const rankOf = Object.fromEntries([...g.players].sort((a, b) => score(b) - score(a)).map((p, i) => [p.id, i + 1]));
  const winner = g.players.find((p) => p.id === g.winner);
  const ranked = [...g.players].sort((a, b) => score(b) - score(a));

  return (
    <div className="game">
      <header className="topbar">
        <div className="logo small">LudoVerse</div>
        <div className="turnind" style={{ ['--c' as string]: COLOR_HEX[me.color] }}>
          {g.phase === 'over' ? '🏆 Game over' : <>{TOKEN_ICON[me.color]} <b>{me.name}</b>'s turn{ctl.roomCode && <small> · room {ctl.roomCode}</small>}</>}
        </div>
        <div className="tools">
          <button className="ghost" onClick={() => { sfxState.muted = !muted; setMuted(!muted); }}>{muted ? '🔇' : '🔊'}</button>
          {onRestart && <button className="ghost" onClick={onRestart}>↻ Restart</button>}
          {onNew && <button className="ghost" onClick={onNew}>＋ New game</button>}
          <button className="ghost" onClick={onHome}>⌂ Home</button>
        </div>
      </header>

      <main className="layout">
        <aside className="col players">
          {g.players.map((p) => <PlayerCard key={p.id} p={p} rank={rankOf[p.id]} active={p.id === me.id && g.phase !== 'over'} you={p.id === seat} offline={ctl.offline?.[p.id]} />)}
        </aside>

        <section className="col center">
          <Board state={g} movable={movable} onToken={onToken} />
          <div className="controls">
            {g.phase === 'pick' && g.choices && !rolling
              ? <div className="dicepick">{g.choices.map((c, i) => <button key={i} disabled={!canAct} onClick={() => act({ type: 'pick', index: i })}>{FACES[c]}</button>)}</div>
              : <Dice value={g.dice} rolling={rolling} />}
            <div className="btns">
              <button className="glow big" disabled={!canAct || g.phase !== 'roll'} onClick={() => act({ type: 'roll' })}>🎲 Roll dice</button>
              <button className="ghost big" disabled={!canAct || g.phase !== 'act'} onClick={() => act({ type: 'end' })}>
                {g.extra ? 'Roll again ↻' : 'End turn ➜'}
              </button>
            </div>
            <div className="hint">
              {g.phase === 'over' ? '' : !canAct ? (me.isAI ? 'Computer is thinking…' : seat ? `Waiting for ${me.name}…` : '') :
                g.phase === 'roll' ? 'Use a power first, or roll the dice.' : g.phase === 'pick' ? 'Double Dice: choose the die to keep.' : g.phase === 'move' ? 'Pick a glowing token to move.' : 'Use powers now, or end your turn (+5 energy).'}
              {ctl.error && <span className="err"> {ctl.error}</span>}
            </div>
          </div>
        </section>

        <aside className="col side">
          <div className="panel">
            <h3>Powers <small>{me.powersUsed}/{CONFIG.maxPowersPerTurn} used this turn</small></h3>
            <div className="powers">
              {(Object.keys(POWERS) as PowerId[]).map((pw) => {
                const d = POWERS[pw], ok = canAct && powerOk(pw);
                return (
                  <button key={pw} className={`power ${ok ? 'ready' : ''}`} disabled={!ok} onClick={() => usePower(pw)} title={ok ? d.desc : `${d.desc} — ${why(pw)}`}>
                    <span className="pi">{d.icon}</span>
                    <span className="pt"><b>{d.name}</b><small>{d.desc}</small></span>
                    <span className="cost">{d.cost ? `${d.cost}⚡` : `${me.restoreUses}×`}</span>
                  </button>
                );
              })}
            </div>
            {picking && POWERS[picking].token && <div className="picker">Click one of your glowing tokens on the board.</div>}
            {picking && POWERS[picking].target && (
              <div className="picker">Target for {POWERS[picking].name}:
                {opps.map((o) => <button key={o.id} className="ghost" disabled={!!checkPower(g, picking, o.id)} onClick={() => act({ type: 'power', power: picking, target: o.id })}>{TOKEN_ICON[o.color]} {o.name}</button>)}
              </div>
            )}
          </div>
          <History log={g.log} />
        </aside>
      </main>

      <div className="toasts">{toasts.map((t) => <div key={t.id} className={`toast k-${t.kind}`}>{t.text}</div>)}</div>
      {fx && <div key={fx.k} className="fx">{fx.icon}</div>}

      {winner && !busy && (
        <div className="modal">{Array.from({ length: 24 }, (_, i) => <span key={i} className="conf" style={{ left: `${(i * 4.3) % 100}%`, animationDelay: `${(i % 8) * 0.25}s` }}>{['🎉', '✨', '🏆', '🎊'][i % 4]}</span>)}<div className="winner">
          <div className="crown">🏆</div>
          <h2 style={{ color: COLOR_HEX[winner.color] }}>{winner.name} wins!</h2>
          <table><thead><tr><th></th><th>Player</th><th>Home</th><th>Captures</th><th>Energy</th><th>Score</th></tr></thead>
            <tbody>{ranked.map((p, i) => <tr key={p.id}><td>{i + 1}</td><td>{TOKEN_ICON[p.color]} {p.name}</td><td>{finishedCount(p)}</td><td>{p.captures}</td><td>{p.energy}</td><td><b>{score(p)}</b></td></tr>)}</tbody></table>
          <div className="row">
            {onRestart && <button className="glow" onClick={onRestart}>Play again</button>}
            <button className="ghost" onClick={onHome}>Return home</button>
          </div>
        </div></div>
      )}
    </div>
  );
}
