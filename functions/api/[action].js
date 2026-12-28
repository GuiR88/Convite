function json(data,status=200){
 return Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}})
}
const hash = value=>crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))
export async function onRequest({request:req,env}){
  const url=new URL(req.url)
  if(!url.pathname.startsWith("/api/")) return json({},404)
  const deleting=url.pathname==="/api/deletar"
  const admin=deleting || url.pathname==="/api/lista"
  if(!admin && url.pathname!=="/api/confirmar")return json({},404)
  if(req.method!=="POST")return json({},405)
  if(req.headers.get("Origin")!==url.origin || req.headers.get("Content-Type")!=="application/json")return json({},403)
  if(Number(req.headers.get("Content-Length")??Infinity)>4096)return json({},413)
  try{
   const minute=Math.floor(Date.now()/60000)
   const ip=req.headers.get("CF-Connecting-IP")||"local"
   const key=Array.from(new Uint8Array(await hash(minute+":"+admin+":"+ip))).join("-")
   const record=await env.DB.prepare("INSERT INTO limites(chave,minuto,total) VALUES(?,?,1) ON CONFLICT(chave) DO UPDATE SET total=total+1 RETURNING total").bind(key,minute).first()
   if(record.total===1)await env.DB.prepare("DELETE FROM limites WHERE minuto < ?").bind(minute-1).run()
   if(record.total>(admin?10:30))return json({},429)
   if(admin){
    if(!env.ADMIN_PASSWORD)return json({},503)
    const token=req.headers.get("Authorization")||""
    if(!crypto.subtle.timingSafeEqual(await hash(token),await hash("Bearer "+encodeURIComponent(env.ADMIN_PASSWORD))))return json({},401)
    if(deleting){
      const g=await req.json().catch(()=>null)
      if(!Number.isSafeInteger(g?.id)||g.id<1||!["nome","telefone","criado_em"].every(k=>typeof g[k]==="string"))return json({},400)
      const result=await env.DB.prepare("DELETE FROM confirmacoes WHERE id=? AND nome=? AND telefone=? AND criado_em=?").bind(g.id,g.nome,g.telefone,g.criado_em).run()
      if(result.meta.changes!==1)return json({},409)
    }
    const {results}=await env.DB.prepare("SELECT id, nome, telefone, criado_em FROM confirmacoes ORDER BY id DESC").all()
    return json({lista:results})
   }
   const data=await req.json().catch(()=>null)
   if(typeof data?.nome!=="string"||typeof data.telefone!=="string")return json({},400)
   const nome=data.nome.normalize("NFC").trim().replace(/\s+/g," ")
   if(nome.length>110||nome.split(" ").filter(w=>/\p{L}/u.test(w)).length<2||!/^\d{10,11}$/.test(data.telefone)||!/^[1-9]\d[2-9]/.test(data.telefone))return json({},400)
   await env.DB.prepare("INSERT INTO confirmacoes(nome,telefone,chave_nome) VALUES(?,?,?) ON CONFLICT(chave_nome,telefone) DO NOTHING").bind(nome,data.telefone,nome.toLowerCase()).run()
   return json({ok:true})
  }catch{return json({},503)}
 }
