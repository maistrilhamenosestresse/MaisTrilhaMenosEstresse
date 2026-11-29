import type { PGlite } from "@electric-sql/pglite";
const tables = new Set(["clients","reservas","agendas","iva_commercial_consents","notificacoes","infinitepay_checkouts","corrida_competitors","corrida_score_events"]);
const rpcNames = new Set(["corrida_register_referral","corrida_accept_rules","corrida_group_membership","corrida_award_message","corrida_referral_purchase_summary","iva_issue_checkout_link","iva_open_checkout_link","iva_link_reservation_batch","iva_report_sale_attribution","iva_record_inbound_interest","create_pending_reservation","finalize_trail_payment"]);
function identifier(s:string){if(!/^[a-z_][a-z0-9_]*$/.test(s))throw Error("Unsupported lab identifier");return '"'+s+'"';}
type Row=Record<string,unknown>;
export function isolatedAdapter(db:PGlite){
 return {
  async rpc(name:string,args:Row){
   if(!rpcNames.has(name))throw Error("RPC not allowed in lab: "+name);
   try{
    const keys=Object.keys(args);
    const result=await db.query("select public."+identifier(name)+"("+keys.map((k,i)=>identifier(k)+" => $"+(i+1)).join(",")+") as value",keys.map(k=>args[k]));
    return {data:(result.rows[0] as Row).value,error:null};
   }catch(error){return {data:null,error};}
  },
  from(table:string){
   if(!tables.has(table))throw Error("Table not allowed in lab: "+table);
   let columns="*",mode="select",values:Row={},conflict="",filters:string[]=[],params:unknown[]=[],order="",limit:number|undefined,offset=0,single=false,maybe=false;
   const bind=(v:unknown)=>{params.push(v);return "$"+params.length};
   const chain={
    select(s:string){columns=s;return chain},
    eq(k:string,v:unknown){filters.push(identifier(k)+"="+bind(v));return chain},
    neq(k:string,v:unknown){filters.push(identifier(k)+"<>"+bind(v));return chain},
    ilike(k:string,v:unknown){filters.push(identifier(k)+" ilike "+bind(v));return chain},
    in(k:string,v:unknown[]){filters.push(identifier(k)+"=any("+bind(v)+")");return chain},
    order(k:string){order=" order by "+identifier(k);return chain},
    range(a:number,b:number){offset=a;limit=b-a+1;return chain},
    limit(n:number){limit=n;return chain},
    single(){single=true;return chain},
    maybeSingle(){maybe=true;return chain},
    insert(v:Row){mode="insert";values=v;return chain},
    upsert(v:Row,opts:{onConflict:string}){mode="upsert";values=v;conflict=opts.onConflict;return chain},
    update(v:Row){mode="update";values=v;return chain},
    delete(){mode="delete";return chain},
    async then(resolve:(r:unknown)=>unknown,reject?:(e:unknown)=>unknown){
     try {
      const t=identifier(table),where=filters.length?" where "+filters.join(" and "):"";
      let sql:string;
      const joined=columns==="*, clients!reservas_client_id_fkey(*), agendas(*)";
      if(mode==="select"){const cols=joined?"reservas.*, (select row_to_json(c) from clients c where c.id=reservas.client_id) clients, (select row_to_json(a) from agendas a where a.id=reservas.agenda_id) agendas":columns==="*"?"*":columns.split(",").map(c=>identifier(c.trim())).join(",");sql="select "+cols+" from "+t+where+order+(limit!==undefined?" limit "+limit+" offset "+offset:"");}
      else if(mode==="insert"||mode==="upsert"){const keys=Object.keys(values);sql="insert into "+t+"("+keys.map(identifier).join(",")+") values("+keys.map(k=>bind(values[k])).join(",")+")";if(mode==="upsert")sql+=" on conflict("+identifier(conflict)+") do update set "+keys.filter(k=>k!==conflict).map(k=>identifier(k)+"=excluded."+identifier(k)).join(",");sql+=" returning *";}
      else if(mode==="update")sql="update "+t+" set "+Object.keys(values).map(k=>identifier(k)+"="+bind(values[k])).join(",")+where+" returning *";
      else sql="delete from "+t+where+" returning *";
      const rows=(await db.query(sql,params)).rows;
      if(single&&rows.length!==1)throw Error("Expected one row");
      if(maybe&&rows.length>1)throw Error("Expected at most one row");
      return resolve({data:single||maybe?rows[0]??null:rows,error:null});
     }catch(error){try{return resolve({data:null,error})}catch(e){return reject?.(e)}}
    }
   };return chain;
  }
 };
}