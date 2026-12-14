import { useState } from 'react';
import { GameView } from './Game';
import { useOnlineGame } from './hooks';

export function Online({ onHome }: { onHome: () => void }) {
  const o = useOnlineGame();
  const [name, setName] = useState(() => localStorage.getItem('ludoverse-name') ?? '');
  const [code, setCode] = useState('');
  const remember = () => localStorage.setItem('ludoverse-name', name);

  if (o.game && o.seat) {
    const offline = Object.fromEntries((o.room?.seats ?? []).map((s) => [s.id, !s.connected]));
    return <GameView ctl={{ state: o.game, seat: o.seat, dispatch: o.dispatch, error: o.error, offline, roomCode: o.room?.code }}
      onHome={() => { o.leave(); onHome(); }} />;
  }
  return (
    <div className="screen center-screen">
      <div className="card narrow">
        <h2>🌐 Online multiplayer</h2>
        <p className={o.connected ? 'ok' : 'err'}>{o.connected ? '● Connected to server' : '● Connecting… (is the server running on port 3001?)'}</p>
        {o.error && <p className="err">{o.error}</p>}
        {!o.room ? (
          <>
            <label>Your name<input value={name} maxLength={16} onChange={(e) => setName(e.target.value)} placeholder="Player" /></label>
            <button className="glow" disabled={!o.connected} onClick={() => { remember(); o.create(name); }}>Create room</button>
            <div className="or">or join a friend</div>
            <div className="row">
              <input value={code} maxLength={5} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ROOM CODE" style={{ textTransform: 'uppercase' }} />
              <button className="ghost" disabled={!o.connected || code.length < 5} onClick={() => { remember(); o.join(code, name); }}>Join</button>
            </div>
          </>
        ) : (
          <>
            <div className="roomcode">Room code <b>{o.room.code}</b></div>
            <ul className="lobby">{o.room.seats.map((s) => <li key={s.id}>{s.name} {s.host && '👑'} {s.id === o.seat && '(you)'} <span className={s.connected ? 'ok' : 'err'}>●</span></li>)}</ul>
            {o.seat === 'p0'
              ? <button className="glow" disabled={o.room.seats.length < 2} onClick={o.start}>Start game ({o.room.seats.length}/4)</button>
              : <p>Waiting for the host to start…</p>}
            <button className="ghost" onClick={o.leave}>Leave room</button>
          </>
        )}
        <button className="ghost" onClick={() => { o.leave(); onHome(); }}>← Back</button>
      </div>
    </div>
  );
}
