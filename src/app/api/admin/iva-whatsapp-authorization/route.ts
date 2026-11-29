import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export async function POST(){return NextResponse.json({error:"Recurso desativado"},{status:410,headers:{"cache-control":"no-store"}});}
