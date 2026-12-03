"use client";
import Image from 'next/image';
import { useCartStore } from '@/store/cartStore';
import { currency } from './site-data';

export default function OrderSummary({installments=0,cardTotal=0}:{installments?:number;cardTotal?:number} = {}) {
  const items = useCartStore((state) => state.items);
  return <aside className="site-order-summary" aria-label="Resumo do pedido">
    <p className="site-eyebrow">Resumo da sua experiência</p>
    {items.map((item) => <div className="site-order-item" key={item.agendaId}>{item.imageUrl && <Image src={item.imageUrl} alt="" width={360} height={210} className="site-order-image" />}<h3>{item.title}</h3><p>{item.date} · {item.quantity} {item.quantity === 1 ? 'vaga' : 'vagas'}</p></div>)}
    <div className="site-order-total"><p>Total das aventuras</p><strong>{currency(items.reduce((total,item) => total+item.quantity*item.price,0))}</strong></div>
    {installments > 1 && <p className="site-order-note"><strong>ou até {installments}x de {currency(cardTotal/installments)} sem juros no cartão</strong></p>}
    <p className="site-order-note">Condições de Pix e cartão apresentadas na etapa de pagamento. O valor é conferido novamente antes da cobrança.</p>
    <div className="site-checkout-compass" aria-hidden="true"><div><span>N</span><span>L</span><span>S</span><span>O</span><i /></div></div>
  </aside>;
}
