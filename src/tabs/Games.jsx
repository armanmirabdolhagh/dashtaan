// Games/Relax tab — thin wrapper, same shape as the other tabs (props in, GamesHub does the work).
import { GamesHub } from '../games/GamesHub.jsx';

function Games({ games, onUpdate, homeSignal, profileName }) {
  return (
    <section className="card games-tab">
      <GamesHub games={games} onUpdate={onUpdate} homeSignal={homeSignal} profileName={profileName} />
    </section>
  );
}

export { Games };
