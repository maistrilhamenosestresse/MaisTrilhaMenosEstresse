import TrailGame from '@/components/site/TrailGame';
import {notFound} from 'next/navigation';

export const metadata={
 title:'Nívea em Busca do Elixir | Mais Trilha',
 description:'Ajude Nívea a encontrar a Cerveja Sagrada em uma aventura 2.5D.',
};

export default function JogoPage(){
 if(process.env.NODE_ENV==='production')notFound();
 return <main className="forest-game-page forest-game-page-fullscreen"><TrailGame /></main>;
}
