'use client';
import {useEffect,useRef,useState} from 'react';
import '../../game/game.css';

export default function TrailGame(){
 const host=useRef<HTMLDivElement>(null);const [error,setError]=useState('');
 useEffect(()=>{
  let disposed=false;let destroy:(()=>void)|undefined;
  import('../../game/main')
   .then(({mountGame})=>{if(!disposed&&host.current)destroy=mountGame(host.current)})
   .catch(()=>{if(!disposed)setError('Não foi possível carregar o jogo. Recarregue a página.')});
  return()=>{disposed=true;destroy?.()};
 },[]);
 return <section aria-label="Jogo Mais Trilha"><div ref={host}/>{error&&<p role="alert">{error}</p>}</section>;
}
