import TrailGame from '@/components/site/TrailGame'

export const metadata = { title: 'A Floresta Corrompida | Mais Trilha', description: 'Uma aventura interativa do Mais Trilha Menos Estresse.' }

export default function JogoPage() {
  return <main className="trail-game-page">
    <div className="trail-game-intro"><p className="trail-game-kicker">MAIS TRILHA · EXPERIÊNCIA INTERATIVA</p><h1>A Floresta<br /><em>Corrompida.</em></h1><p>Uma aventura 2.5D entre ruínas, névoa e caminhos esquecidos. Caminhe, supere os obstáculos e descubra a próxima cena.</p></div>
    <TrailGame />
    <p className="trail-game-footer">Uma experiência experimental do Mais Trilha Menos Estresse.</p>
  </main>
}
