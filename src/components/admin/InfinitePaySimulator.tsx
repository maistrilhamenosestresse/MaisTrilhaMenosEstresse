"use client";
import { useState } from "react";
import type { SaleOptions } from "@/lib/infinitepay-sale-options";
const rates = { d1:[4.2,6.09,7.01,7.91,8.8,9.67,12.59,13.42,14.25,15.06,15.87,16.66], now:[5.49,10.89,11.99,12.59,13.29,13.99,14.99,15.59,16.19,16.89,17.89,18.29], nitro:[5.99,11.39,12.49,13.09,13.79,14.49,15.49,16.09,16.69,17.39,18.39,18.79] };
const money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function InfinitePaySimulator({price,options}:{price:number;options:SaleOptions}) {
 const [plan,setPlan]=useState<keyof typeof rates>("d1");
 const base=Number.isFinite(price)?Math.max(0,price):0;
 const discount=(v:number)=>Math.min(99,Math.max(0,Number.isFinite(v)?v:0));
 const pix=Math.round(base*(1-discount(options.pix_discount)/100)*100)/100;
 const card=Math.round(base*(1-discount(options.card_discount)/100)*100)/100;
 const rows=rates[plan].map((rate,i)=>{const absorb=i+1<=options.assured_installments;const charge=absorb?card:card/(1-rate/100);return {n:i+1,rate,charge,net:absorb?card*(1-rate/100):card};});
 return <section className="rounded-2xl border border-orange-200 bg-white p-4 space-y-3">
 <h4 className="font-bold text-sm">Simulador de recebimento por participante</h4>
 <label className="block text-xs font-bold">Plano para simulação<select className="mt-1 w-full rounded-xl border p-2 bg-white text-sm" value={plan} onChange={e=>setPlan(e.target.value as keyof typeof rates)}><option value="d1">1 dia útil</option><option value="now">Na hora</option><option value="nitro">InfiniteNitro</option></select></label>
 <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">{[...(options.pix_enabled?[{label:"Pix",net:pix}]:[]),{label:"Cartão 1x",net:rows[0].net},{label:"Cartão 12x",net:rows[11].net}].map(r=><div key={r.label} className="rounded-xl bg-emerald-50 p-3"><span className="block text-xs text-emerald-800">{r.label} · líquido estimado</span><strong className="text-lg text-emerald-900">{money(r.net)}</strong></div>)}</div>
 <details className="group rounded-xl border"><summary className="cursor-pointer p-3 text-sm font-bold">Ver / recolher todas as 12 parcelas</summary><div className="max-h-64 overflow-auto overscroll-contain"><table className="w-full text-xs text-left"><thead className="sticky top-0 bg-gray-100"><tr>{["Parcelas","Taxa","Cliente paga","Você recebe"].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.n} className="border-t"><td className="p-2 font-bold">{r.n}x</td><td className="p-2">{r.rate.toFixed(2).replace(".",",")}%</td><td className="p-2">{money(r.charge)}</td><td className="p-2 font-bold text-emerald-800">{money(r.net)}</td></tr>)}</tbody></table></div></details>
 <p className="text-[11px] text-gray-600">Estimativa, não altera o plano contratado. Descontos simulados; confira taxas, repasse e arredondamento na InfinitePay. <a href="https://www.infinitepay.io/taxas" target="_blank" rel="noreferrer" className="underline">Tabela oficial (29/11/2026)</a>.</p>
 </section>;
}
