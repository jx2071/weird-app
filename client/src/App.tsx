import { Navigate, Route, Routes, useLocation, useParams } from 'react-router';
import { GAMES, type GameId } from '@xiangqi/shared';
import { GameContext, text, useText } from './lib/i18n.ts';
import { GAME_PATH, SITE, roomPath } from './lib/paths.ts';
import { HomePage } from './pages/HomePage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { RoomPage } from './pages/RoomPage.tsx';
import { TablePage } from './pages/TablePage.tsx';

function RoomRoute({ game }: { game: GameId }) {
  const { code = '' } = useParams();
  return <RoomPage key={code} game={game} code={code} />;
}
function TableRoute() {
  const { code = '' } = useParams();
  return <TablePage key={code} code={code} />;
}

export function App() {
  useText(); // redraw the tab title when the language changes
  const { pathname } = useLocation();
  const game = GAMES.find(g => pathname.startsWith(GAME_PATH[g]));
  const poker = pathname.startsWith(GAME_PATH.holdem);
  return (
    <>
      <title>{game ? text(game).title : poker ? text().holdem : SITE}</title>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        {GAMES.map(g => [
          <Route key={g} path={GAME_PATH[g]} element={<GameContext value={g}><HomePage game={g} /></GameContext>} />,
          <Route key={`${g}-room`} path={roomPath(g, ':code')} element={<GameContext value={g}><RoomRoute game={g} /></GameContext>} />,
        ])}
        <Route path={GAME_PATH.holdem} element={<HomePage game="holdem" />} />
        <Route path={roomPath('holdem', ':code')} element={<TableRoute />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
