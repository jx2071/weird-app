import { Navigate, Route, Routes, useLocation, useParams } from 'react-router';
import { GAMES, type GameId } from '@xiangqi/shared';
import { GameContext, text, useText } from './lib/i18n.ts';
import { GAME_PATH, ROOMS_PATH, SITE, roomPath } from './lib/paths.ts';
import { HomePage } from './pages/HomePage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { RoomPage } from './pages/RoomPage.tsx';
import { TablePage } from './pages/TablePage.tsx';
import { GemsPage } from './pages/GemsPage.tsx';
import { FlightPage } from './pages/FlightPage.tsx';
import { MahjongPage } from './pages/MahjongPage.tsx';
import { StatusPage } from './pages/StatusPage.tsx';

function RoomRoute({ game }: { game: GameId }) {
  const { code = '' } = useParams();
  return <RoomPage key={code} game={game} code={code} />;
}
function TableRoute() {
  const { code = '' } = useParams();
  return <TablePage key={code} code={code} />;
}
function GemsRoute() {
  const { code = '' } = useParams();
  return <GemsPage key={code} code={code} />;
}

function FlightRoute() {
  const { code = '' } = useParams();
  return <FlightPage key={code} code={code} />;
}

function MahjongRoute() {
  const { code = '' } = useParams();
  return <MahjongPage key={code} code={code} />;
}

export function App() {
  useText(); // redraw the tab title when the language changes
  const { pathname } = useLocation();
  const game = GAMES.find(g => pathname.startsWith(GAME_PATH[g]));
  const poker = pathname.startsWith(GAME_PATH.holdem);
  const gems = pathname.startsWith(GAME_PATH.gems);
  const mahjong = pathname.startsWith(GAME_PATH.mahjong);
  const flight = pathname.startsWith(GAME_PATH.flight);
  const list = pathname === ROOMS_PATH;
  return (
    <>
      <title>{game ? text(game).title : poker ? text().holdem : gems ? text().gems.name : mahjong ? text().mj.name : flight ? text().fly.name : list ? `${text().roomsTitle} · ${SITE}` : SITE}</title>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path={ROOMS_PATH} element={<StatusPage />} />
        {GAMES.map(g => [
          <Route key={g} path={GAME_PATH[g]} element={<GameContext value={g}><HomePage game={g} /></GameContext>} />,
          <Route key={`${g}-room`} path={roomPath(g, ':code')} element={<GameContext value={g}><RoomRoute game={g} /></GameContext>} />,
        ])}
        <Route path={GAME_PATH.holdem} element={<HomePage game="holdem" />} />
        <Route path={roomPath('holdem', ':code')} element={<TableRoute />} />
        <Route path={GAME_PATH.gems} element={<HomePage game="gems" />} />
        <Route path={roomPath('gems', ':code')} element={<GemsRoute />} />
        <Route path={GAME_PATH.mahjong} element={<HomePage game="mahjong" />} />
        <Route path={roomPath('mahjong', ':code')} element={<MahjongRoute />} />
        <Route path={GAME_PATH.flight} element={<HomePage game="flight" />} />
        <Route path={roomPath('flight', ':code')} element={<FlightRoute />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
