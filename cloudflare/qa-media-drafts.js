// Private QA uploads to a fixed repo. No public gallery, no credentials returned.
const QA_MEDIA_REPO="https://api.github.com/repos/trabajoia410-boop/bellaquitas-media/contents/";
const QA_MEDIA_TYPES=Object.freeze({"image/jpeg":["fotos","jpg",1048576],"image/png":["fotos","png",1048576],"image/webp":["fotos","webp",1048576],"video/mp4":["videos","mp4",1048576]});
const QA_MEDIA_ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
function qaMediaReply(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"}});}
function qaMediaPath(id,mime){const m=Object.hasOwn(QA_MEDIA_TYPES,mime)?QA_MEDIA_TYPES[mime]:null;return m&&QA_MEDIA_ID.test(id)?m[0]+"/qa-"+id+"."+m[1]:null;}
export function qaMediaSignature(bytes,mime){
 if(!(bytes instanceof Uint8Array)||bytes.length<12)return false;
 const at=(i,s)=>[...s].every((c,n)=>bytes[i+n]===c.charCodeAt(0));
 if(mime==="image/jpeg")return bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217;
 if(mime==="image/png")return bytes[0]===137&&at(1,"PNG")&&bytes[4]===13&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10&&at(12,"IHDR");
 if(mime==="image/webp")return at(0,"RIFF")&&at(8,"WEBP");
 if(mime==="video/mp4")return at(4,"ftyp");
 return false;
}
export async function qaMediaRead(body,limit){
 if(!body)throw Error("missing body");
 const reader=body.getReader();let size=0;const chunks=[];
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error("too large");}chunks.push(value);}}finally{reader.releaseLock();}
 const out=new Uint8Array(size);let offset=0;for(const c of chunks){out.set(c,offset);offset+=c.byteLength;}return out;
}
function qaMediaBase64(bytes){
 if(typeof bytes.toBase64==="function")return bytes.toBase64();
 // No slow per-byte JS fallback in the free Worker.
 throw Error("Native base64 unavailable");
}
function qaMediaHeaders(env,accept="application/vnd.github+json"){
 return {"Authorization":"Bearer "+String(env.GITHUB_MEDIA_TOKEN||"").trim(),"Accept":accept,"X-GitHub-Api-Version":"2022-11-28","User-Agent":"Bellaquitas-Moments-QA"};
}
function qaMediaFailure(status){
 const reason=status>=300&&status<400?"upstream":status===401?"invalid_token":status===403?"access_denied":status===404?"not_found":status===429?"rate_limited":"upstream";
 return {connected:false,reason,upstreamStatus:status,error:"GitHub no ha autorizado la operación"};
}
export async function qaMediaProbe(env,fetcher=fetch){
 if(typeof env.GITHUB_MEDIA_TOKEN!=="string"||!env.GITHUB_MEDIA_TOKEN.trim())return {connected:false,reason:"missing_token",error:"Credencial multimedia no configurada"};
 try{
  const r=await fetcher(QA_MEDIA_REPO+"albums/index.json?ref=main",{method:"GET",redirect:"manual",headers:qaMediaHeaders(env,"application/vnd.github.raw+json")});
  if(!r.ok){await r.body?.cancel();return qaMediaFailure(r.status);}
  try{const bytes=await qaMediaRead(r.body,65536),data=JSON.parse(new TextDecoder().decode(bytes));
   if(data.version!==1||!Array.isArray(data.albums))throw Error("index");
   return {connected:true,albumCount:data.albums.length,mode:"read-only"};
  }catch{return {connected:false,reason:"invalid_index",error:"Índice inválido"};}
 }catch{return {connected:false,reason:"network",error:"Conexión multimedia no disponible"};}
}
// Member access is authorized by the caller using verified Clerk-to-profile linkage.
export async function qaMediaPublishedRoute(request,env,member,fetcher=fetch){
 const url=new URL(request.url),path=url.pathname;
 if(env.SITE_MODE!=="staging"||env.STAGING_MUTATIONS!=="disabled"||env.ALLOW_NEW_ACCOUNTS!=="no"||url.origin!=="https://pruebas.bellaquitas.fr"||!member?.id||!["admin","socio","puerta"].includes(member.role))return qaMediaReply({error:"No disponible"},403);
 if(request.method!=="GET")return qaMediaReply({error:"Método no permitido"},405);
 if(path==="/v1/qa/member/media-items"){
  try{const r=await env.DB.prepare("SELECT d.id,d.album,d.mime,d.bytes,p.published_at FROM qa_media_publications p JOIN qa_media_drafts d ON d.id=p.media_id AND d.owner_id=p.owner_id WHERE d.status='ready' ORDER BY p.published_at DESC,d.id LIMIT 20").all();return qaMediaReply({items:r.results||[]});}catch{return qaMediaReply({error:"Galería no disponible"},503);}
 }
 if(path!=="/v1/qa/member/media-file")return qaMediaReply({error:"No disponible"},404);
 const id=url.searchParams.get("id")||"";if(!QA_MEDIA_ID.test(id))return qaMediaReply({error:"Archivo inválido"},400);
 if(!env.GITHUB_MEDIA_TOKEN)return qaMediaReply({error:"Conexión no disponible"},503);
 try{
  const row=await env.DB.prepare("SELECT d.id,d.mime,d.bytes FROM qa_media_publications p JOIN qa_media_drafts d ON d.id=p.media_id AND d.owner_id=p.owner_id WHERE d.id=? AND d.status='ready'").bind(id).first();
  const key=row&&qaMediaPath(row.id,row.mime);
  if(!key||row.id!==id||!Number.isInteger(row.bytes)||row.bytes<1||row.bytes>QA_MEDIA_TYPES[row.mime][2])return qaMediaReply({error:"Archivo no encontrado"},404);
  const r=await fetcher(QA_MEDIA_REPO+key+"?ref=main",{method:"GET",redirect:"manual",headers:qaMediaHeaders(env,"application/vnd.github.raw+json")});
  if(!r.ok){await r.body?.cancel();return qaMediaReply({error:"Archivo no disponible"},502);}
  const bytes=await qaMediaRead(r.body,row.bytes);
  if(bytes.length!==row.bytes||!qaMediaSignature(bytes,row.mime))return qaMediaReply({error:"Archivo inválido"},502);
  return new Response(bytes,{headers:{"Content-Type":row.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"inline","Content-Security-Policy":"default-src 'none'; sandbox","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","Cross-Origin-Resource-Policy":"same-origin"}});
 }catch{return qaMediaReply({error:"Archivo no disponible"},502);}
}
export async function qaMediaRoute(request,env,owner,fetcher=fetch){
 const u=new URL(request.url),path=u.pathname;
 if(env.SITE_MODE!=="staging"||env.STAGING_MUTATIONS!=="disabled"||env.ALLOW_NEW_ACCOUNTS!=="no"||u.origin!=="https://pruebas.bellaquitas.fr"||owner?.role!=="admin"||!owner.id)return qaMediaReply({error:"No disponible"},403);
 if(path==="/v1/qa/owner/media-items"){
  if(request.method!=="GET")return qaMediaReply({error:"Método no permitido"},405);
  try{const r=await env.DB.prepare("SELECT d.id,d.album,d.mime,d.bytes,d.status,d.created_at,CASE WHEN p.media_id IS NOT NULL THEN 1 ELSE 0 END AS published FROM qa_media_drafts d LEFT JOIN qa_media_publications p ON p.media_id=d.id AND p.owner_id=d.owner_id WHERE d.owner_id=? ORDER BY d.created_at DESC,d.id DESC LIMIT 20").bind(owner.id).all();return qaMediaReply({items:r.results||[],draft:true,limits:{photo:1048576,photoSelection:25000000,video:1048576,videoTarget:300000000,largeVideoEnabled:false,items:20,total:10485760}});}catch{return qaMediaReply({error:"Inventario no disponible"},503);}
 }
 if(path==="/v1/qa/owner/media-file"){
  if(request.method!=="GET")return qaMediaReply({error:"Método no permitido"},405);
  if(!env.GITHUB_MEDIA_TOKEN)return qaMediaReply({error:"Conexión no disponible"},503);
  const id=u.searchParams.get("id")||"";if(!QA_MEDIA_ID.test(id))return qaMediaReply({error:"Archivo no válido"},400);
  try{const row=await env.DB.prepare("SELECT id,mime,bytes FROM qa_media_drafts WHERE id=? AND owner_id=? AND status='ready'").bind(id,owner.id).first();
   const key=row&&qaMediaPath(row.id,row.mime);if(!key||!Number.isInteger(row.bytes)||row.bytes<1||row.bytes>QA_MEDIA_TYPES[row.mime][2])return qaMediaReply({error:"Archivo no encontrado"},404);
   const r=await fetcher(QA_MEDIA_REPO+key+"?ref=main",{redirect:"manual",headers:qaMediaHeaders(env,"application/vnd.github.raw+json")});
   if(!r.ok){await r.body?.cancel();return qaMediaReply({error:"Archivo no disponible"},502);}
   const bytes=await qaMediaRead(r.body,row.bytes);if(bytes.length!==row.bytes||!qaMediaSignature(bytes,row.mime))return qaMediaReply({error:"Archivo inválido"},502);
   return new Response(bytes,{headers:{"Content-Type":row.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"inline","Content-Security-Policy":"default-src 'none'; sandbox","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","Cross-Origin-Resource-Policy":"same-origin"}});
  }catch{return qaMediaReply({error:"Archivo no disponible"},502);}
 }
 if(path==="/v1/qa/owner/media-publish"){
  if(request.method!=="POST")return qaMediaReply({error:"Método no permitido"},405);
  if(request.headers.get("Origin")!==u.origin||(request.headers.get("Sec-Fetch-Site")&&request.headers.get("Sec-Fetch-Site")!=="same-origin"))return qaMediaReply({error:"Origen no autorizado"},403);
  if(!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")||""))return qaMediaReply({error:"Se requiere JSON"},415);
  let input;try{input=JSON.parse(new TextDecoder().decode(await qaMediaRead(request.body,2048)));}catch{return qaMediaReply({error:"Solicitud inválida"},400);}
  if(!input||Object.keys(input).some(k=>!["album","publish","confirm","ids"].includes(k))||input.confirm!==true||typeof input.publish!=="boolean"||typeof input.album!=="string"||!input.album.trim()||input.album.length>80||/[\x00-\x1f\x7f]/.test(input.album))return qaMediaReply({error:"Confirmación o álbum inválido"},400);
  try{
   if(input.publish){
    // Only the exact ready files explicitly reviewed by the administrator.
    const ids=input.ids;
    if(!Array.isArray(ids)||ids.length<1||ids.length>20||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=="string"||!QA_MEDIA_ID.test(id)))return qaMediaReply({error:"Selección de archivos inválida"},400);
    const placeholders=ids.map(()=>"?").join(",");
    const r=await env.DB.prepare("INSERT OR IGNORE INTO qa_media_publications(media_id,owner_id) SELECT id,owner_id FROM qa_media_drafts WHERE owner_id=? AND album=? AND status='ready' AND id IN ("+placeholders+")").bind(owner.id,input.album,...ids).run();
    return qaMediaReply({ok:true,published:true,changed:r.meta?.changes||0});
   }
   const r=await env.DB.prepare("DELETE FROM qa_media_publications WHERE owner_id=? AND media_id IN (SELECT id FROM qa_media_drafts WHERE owner_id=? AND album=?)").bind(owner.id,owner.id,input.album).run();
   return qaMediaReply({ok:true,published:false,changed:r.meta?.changes||0});
  }catch{return qaMediaReply({error:"Publicación no confirmada"},503);}
 }
 if(path==="/v1/qa/owner/media-delete"){
  if(request.method!=="POST")return qaMediaReply({error:"Método no permitido"},405);
  if(request.headers.get("Origin")!==u.origin||(request.headers.get("Sec-Fetch-Site")&&request.headers.get("Sec-Fetch-Site")!=="same-origin"))return qaMediaReply({error:"Origen no autorizado"},403);
  if(!env.GITHUB_MEDIA_TOKEN)return qaMediaReply({error:"Conexión no disponible"},503);
  if(!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")||""))return qaMediaReply({error:"Se requiere JSON"},415);
  let input;try{input=JSON.parse(new TextDecoder().decode(await qaMediaRead(request.body,256)));}catch{return qaMediaReply({error:"Solicitud inválida"},400);}
  if(!input||Object.keys(input).length!==2||input.confirm!==true||typeof input.id!=="string"||!QA_MEDIA_ID.test(input.id))return qaMediaReply({error:"Confirmación o archivo inválido"},400);
  const id=input.id;
  try{
   const row=await env.DB.prepare("SELECT id,mime,bytes FROM qa_media_drafts WHERE id=? AND owner_id=? AND status='ready'").bind(id,owner.id).first();
   const key=row&&qaMediaPath(row.id,row.mime);
   if(!key||row.id!==id)return qaMediaReply({error:"Archivo no encontrado"},404);
   const folder=key.split("/")[0];
   // Fetch the directory metadata, not the binary or its base64 representation.
   const list=await fetcher(QA_MEDIA_REPO+folder+"?ref=main",{method:"GET",redirect:"manual",headers:qaMediaHeaders(env)});
   if(!list.ok){await list.body?.cancel();return qaMediaReply(qaMediaFailure(list.status),502);}
   const entries=JSON.parse(new TextDecoder().decode(await qaMediaRead(list.body,262144)));
   if(!Array.isArray(entries)||entries.length>=1000)return qaMediaReply({error:"Inventario remoto incompleto"},502);
   const found=entries.filter(item=>item?.path===key);
   if(found.length>1)return qaMediaReply({error:"Archivo ambiguo"},502);
   if(found.length===1){
    const file=found[0];
    if(file.type!=="file"||file.size!==row.bytes||typeof file.sha!=="string"||!/^[a-f0-9]{40}$/.test(file.sha))return qaMediaReply({error:"El archivo remoto ha cambiado"},409);
    const deleted=await fetcher(QA_MEDIA_REPO+key,{method:"DELETE",redirect:"manual",headers:{...qaMediaHeaders(env),"Content-Type":"application/json"},body:JSON.stringify({message:"Bellaquitas QA remove media "+id,sha:file.sha,branch:"main"})});
    const ok=deleted.status===200;await deleted.body?.cancel();
    if(!ok)return qaMediaReply(qaMediaFailure(deleted.status),502);
   }
   // Retry after a successful remote removal can finish a failed DB cleanup.
   const done=await env.DB.prepare("DELETE FROM qa_media_drafts WHERE id=? AND owner_id=? AND status='ready' AND bytes=? AND mime=?").bind(id,owner.id,row.bytes,row.mime).run();
   if(done.meta?.changes!==1)return qaMediaReply({error:"No se confirmó la actualización del inventario"},503);
   return qaMediaReply({ok:true,deleted:true});
  }catch{return qaMediaReply({error:"Eliminación no confirmada; revisa el inventario"},502);}
 }
 if(path!=="/v1/qa/owner/media-upload"||request.method!=="POST")return qaMediaReply({error:"Método no permitido"},405);
 if(request.headers.get("Origin")!==u.origin||(request.headers.get("Sec-Fetch-Site")&&request.headers.get("Sec-Fetch-Site")!=="same-origin"))return qaMediaReply({error:"Origen no autorizado"},403);
 if(!env.GITHUB_MEDIA_TOKEN)return qaMediaReply({error:"Conexión no disponible"},503);
 const mime=request.headers.get("Content-Type")||"",type=Object.hasOwn(QA_MEDIA_TYPES,mime)?QA_MEDIA_TYPES[mime]:null;
 if(!type)return qaMediaReply({error:"Formato no admitido"},415);
 const declared=Number(request.headers.get("Content-Length")||0);if(declared>type[2])return qaMediaReply({error:"Archivo demasiado grande"},413);
 let album;try{album=decodeURIComponent(request.headers.get("X-Bellaquitas-Album")||"").trim();}catch{return qaMediaReply({error:"Álbum inválido"},400);}
 if(!album||album.length>80||/[\x00-\x1f\x7f]/.test(album))return qaMediaReply({error:"Álbum inválido"},400);
 let bytes;try{bytes=await qaMediaRead(request.body,type[2]);}catch{return qaMediaReply({error:"Archivo demasiado grande"},413);}
 if(!qaMediaSignature(bytes,mime))return qaMediaReply({error:"Contenido incompatible con formato"},415);
 let content;try{content=qaMediaBase64(bytes);}catch{return qaMediaReply({error:"Codificación nativa no disponible"},503);}
 const probe=await qaMediaProbe(env,fetcher);
 if(!probe.connected)return qaMediaReply(probe,502);
 const id=crypto.randomUUID(),key=qaMediaPath(id,mime);
 try{
  // Reservation is atomic. Pending entries count against the cap even if the remote write fails.
  const r=await env.DB.prepare("INSERT INTO qa_media_drafts(id,owner_id,album,mime,bytes,status) SELECT ?,?,?,?,?,'pending' WHERE (SELECT COUNT(*) FROM qa_media_drafts)<20 AND (SELECT COALESCE(SUM(bytes),0) FROM qa_media_drafts)+?<=10485760 AND (SELECT COUNT(*) FROM qa_media_drafts WHERE created_at>=datetime('now','-1 minute'))<3").bind(id,owner.id,album,mime,bytes.length,bytes.length).run();
  if(r.meta?.changes!==1)return qaMediaReply({error:"Límite de borradores alcanzado"},429);
 }catch{return qaMediaReply({error:"Inventario no disponible"},503);}
 try{
  const r=await fetcher(QA_MEDIA_REPO+key,{method:"PUT",redirect:"manual",headers:{...qaMediaHeaders(env),"Content-Type":"application/json"},body:JSON.stringify({message:"Bellaquitas QA media draft "+id,content,branch:"main"})});
  const ok=r.status===201;await r.body?.cancel();
  if(!ok)return qaMediaReply({...qaMediaFailure(r.status),error:"Subida no confirmada; borrador pendiente"},502);
  const done=await env.DB.prepare("UPDATE qa_media_drafts SET status='ready' WHERE id=? AND owner_id=? AND status='pending'").bind(id,owner.id).run();
  if(done.meta?.changes!==1)return qaMediaReply({error:"Subida pendiente de conciliación"},503);
  return qaMediaReply({ok:true,id,draft:true},201);
 }catch{return qaMediaReply({error:"Subida no confirmada; borrador pendiente"},502);}
}
