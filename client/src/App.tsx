import { useState } from 'react';
import { CONFIG, COLORS, COLOR_HEX, POWERS, TOKEN_ICON } from '../../shared/config';
import type { ColorId, PlayerSetup } from '../../shared/types';
import { GameView } from './Game';
import { useLocalGame, SESSION_KEY } from './hooks';
import { Online } from './Online';

type Screen = { name: 'landing' | 'howto' | 'rules' | 'setup' | 'online' } | { name: 'game'; setups: PlayerSetup[]; run: number };

function LocalGame({ setups, run, go }: { setups: PlayerSetup[]; run: number; go: (s: Screen) => void }) {
  const ctl = useLocalGame(setups);
  return <GameView ctl={ctl} onHome={() => go({ name: 'landing' })} onNew={() => go({ name: 'setup' })} onRestart={() => go({ name: 'game', setups, run: run + 1 })} />;
}

function Landing({ go }: { go: (s: Screen) => void }) {
  return (
    <div className="screen center-screen landing">
      <div className="logo">LudoVerse</div>
      <div className="tagline">The Power Board</div>
      <p className="sub">Strategic Ludo with energy, shields, lightning and online battles.</p>
      <div className="menu">
        <button className="glow big" onClick={() => go({ name: 'setup' })}>▶ Play now</button>
        <button className="ghost big" onClick={() => go({ name: 'howto' })}>How to play</button>
        <button className="ghost big" onClick={() => go({ name: 'rules' })}>Game rules</button>
      </div>
      <div className="floaties">{COLORS.map((c) => <span key={c} style={{ background: COLOR_HEX[c] }}>{TOKEN_ICON[c]}</span>)}</div>
    </div>
  );
}

function Info({ kind, go }: { kind: 'howto' | 'rules'; go: (s: Screen) => void }) {
  return (
    <div className="screen center-screen">
      <div className="card">
        {kind === 'howto' ? (
          <>
            <h2>How to play</h2>
            <ol>
              <li>Roll the dice. You need a <b>{CONFIG.enterRoll}</b> to bring a token out of your yard onto your start square.</li>
              <li>Move tokens clockwise around the board, then up your coloured home column. Land exactly on the centre to bring a token home.</li>
              <li>Land on an opponent to <b>capture</b> them back to their yard (+{CONFIG.gain.capture} energy). Squares marked ★ and start squares are safe.</li>
              <li>A 6, a capture or a token reaching home gives an extra turn. Three 6s in a row forfeits the turn.</li>
              <li>Spend ⚡ energy on powers (max {CONFIG.maxPowersPerTurn} per turn). End your turn for +{CONFIG.gain.turn} energy.</li>
              <li>First player to bring all {CONFIG.tokensPerPlayer} tokens home wins!</li>
            </ol>
            <h3>Special squares</h3>
            <ul><li>★ Safe square</li><li>🔋 Energy: +{CONFIG.gain.energyTile}</li><li>🎁 Power: free Shield</li></ul>
          </>
        ) : (
          <>
            <h2>Game rules</h2>
            <p>Start energy {CONFIG.startEnergy} (max {CONFIG.maxEnergy}). Turn +{CONFIG.gain.turn} · Capture +{CONFIG.gain.capture} · Energy tile +{CONFIG.gain.energyTile}.</p>
            <table><thead><tr><th>Power</th><th>Cost</th><th>Effect</th></tr></thead>
              <tbody>{Object.values(POWERS).map((p) => <tr key={p.name}><td>{p.icon} {p.name}</td><td>{p.cost || 'free'}</td><td>{p.desc}</td></tr>)}</tbody></table>
            <p><small>All values are defined in <code>shared/config.ts</code>.</small></p>
          </>
        )}
        <button className="glow" onClick={() => go({ name: 'landing' })}>← Back</button>
      </div>
    </div>
  );
}

type Mode = 'local' | 'ai';
function Setup({ go }: { go: (s: Screen) => void }) {
  const [mode, setMode] = useState<Mode>('local');
  const [count, setCount] = useState(2);
  const [names, setNames] = useState(['Player 1', 'Player 2', 'Player 3', 'Player 4']);
  const [colors, setColors] = useState<ColorId[]>([...COLORS]);
  const setColor = (i: number, c: ColorId) => setColors((cs) => { const n = [...cs]; const j = n.indexOf(c); if (j >= 0) n[j] = n[i]; n[i] = c; return n; });
  const start = () => go({ name: 'game', run: 0, setups: Array.from({ length: count }, (_, i) => ({
    id: 'p' + i, color: colors[i], isAI: mode === 'ai' && i > 0,
    name: (mode === 'ai' && i > 0 ? `CPU ${i}` : names[i].trim()) || `Player ${i + 1}` })) });
  return (
    <div className="screen center-screen">
      <div className="card">
        <h2>Game setup</h2>
        <div className="seg">
          <button className={mode === 'local' ? 'on' : ''} onClick={() => setMode('local')}>👥 Local multiplayer</button>
          <button className={mode === 'ai' ? 'on' : ''} onClick={() => setMode('ai')}>🤖 Player vs Computer</button>
          <button onClick={() => go({ name: 'online' })}>🌐 Online</button>
        </div>
        <div className="seg">{[2, 3, 4].map((n) => <button key={n} className={count === n ? 'on' : ''} onClick={() => setCount(n)}>{n} players</button>)}</div>
        {Array.from({ length: count }, (_, i) => (
          <div className="prow" key={i}>
            <span className="swatch" style={{ background: COLOR_HEX[colors[i]] }}>{TOKEN_ICON[colors[i]]}</span>
            {mode === 'ai' && i > 0 ? <span className="cpu">CPU {i}</span>
              : <input value={names[i]} maxLength={16} onChange={(e) => setNames((ns) => ns.map((n, j) => (j === i ? e.target.value : n)))} />}
            <div className="colors">{COLORS.map((c) => <button key={c} className={colors[i] === c ? 'sel' : ''} style={{ background: COLOR_HEX[c] }} onClick={() => setColor(i, c)} aria-label={c} />)}</div>
          </div>
        ))}
        <div className="row"><button className="ghost" onClick={() => go({ name: 'landing' })}>← Back</button><button className="glow" onClick={start}>Start game ▶</button></div>
      </div>
    </div>
  );
}

export function App() {
  const [screen, go] = useState<Screen>(() => ({ name: sessionStorage.getItem(SESSION_KEY) ? 'online' : 'landing' }));
  switch (screen.name) {
    case 'landing': return <Landing go={go} />;
    case 'howto': case 'rules': return <Info kind={screen.name} go={go} />;
    case 'setup': return <Setup go={go} />;
    case 'online': return <Online onHome={() => go({ name: 'landing' })} />;
    case 'game': return <LocalGame key={screen.run} setups={screen.setups} run={screen.run} go={go} />;
  }
}
