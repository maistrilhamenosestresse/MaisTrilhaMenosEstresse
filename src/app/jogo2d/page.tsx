import TrailGame from '@/components/site/TrailGame'

export const metadata = { title: 'A Floresta Corrompida | Mais Trilha', description: 'Uma aventura interativa do Mais Trilha Menos Estresse.' }

export default function JogoPage() {
  return <main className="forest-game-page">
    <header><p>MAIS TRILHA · UMA JORNADA INTERATIVA</p><h1>A Floresta Corrompida</h1></header>
    <TrailGame />
  </main>
}
