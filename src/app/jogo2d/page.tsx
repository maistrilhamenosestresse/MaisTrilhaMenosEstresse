import TrailGame from '@/components/site/TrailGame';

export const metadata={title:'Nívea em Busca do Elixir | Mais Trilha',description:'Ajude Nívea a encontrar a Cerveja Sagrada em uma aventura 2.5D.'};

export default function JogoPage(){
 return <main className="forest-game-page elixir-maintenance">
  <header>
   <p>MAIS TRILHA · EXPERIÊNCIA INTERATIVA</p>
   <h1>Estamos preparando uma nova experiência.</h1>
   <span>Enquanto isso, ajude Nívea a encontrar a Cerveja Sagrada.</span>
  </header>
  <TrailGame />
  <footer><b>NÍVEA EM BUSCA DO ELIXIR</b><span>Uma aventura original Mais Trilha Menos Estresse.</span></footer>
 </main>;
}
