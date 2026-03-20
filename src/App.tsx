import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./Layout.tsx";
import { Leaderboard } from "./pages/Leaderboard.tsx";
import { PlayerDetail } from "./pages/PlayerDetail.tsx";
import { SquadHistory } from "./pages/SquadHistory.tsx";

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Leaderboard />} />
        <Route path="/squad-history" element={<SquadHistory />} />
        <Route path="/player/:id" element={<PlayerDetail />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
