// Bellaquitas: only public Shotgun links, no credentials or sales activation.
export function shotgunLink(value, kind) {
 if (typeof value !== "string" || value.length > 300) return null;
 if (!value) return "";
 if (!["events","organizers"].includes(kind)) return null;
 try {
  const u = new URL(value);
  if (u.protocol !== "https:" || u.hostname !== "shotgun.live" || u.port || u.username || u.password || u.search || u.hash) return null;
  const parts = u.pathname.split("/").filter(Boolean);
  if (parts.length === 3 && ["en","fr","es","pt","de","it","nl"].includes(parts[0])) parts.shift();
  if (parts.length !== 2 || parts[0] !== kind || !/^[A-Za-z0-9_-]{1,180}$/.test(parts[1])) return null;
  return u.href;
 } catch { return null; }
}
export function ticketDraft(input) {
 if (!input || typeof input !== "object" || Array.isArray(input)) return null;
 if (Object.keys(input).some(k => !["organizer_url","event_url","event_title"].includes(k))) return null;
 const organizer_url=shotgunLink(input.organizer_url,"organizers");
 const event_url=shotgunLink(input.event_url,"events");
 if (organizer_url === null || event_url === null || typeof input.event_title !== "string" || input.event_title.length > 100) return null;
 const event_title=input.event_title.trim();
 if (Boolean(event_url)!==Boolean(event_title)) return null;
 return {organizer_url,event_url,event_title};
}
export const TICKETING_PENDING=Object.freeze({provider:"shotgun",api_connected:false,widget_enabled:false,orders_synced:false,sales_enabled:false});

export function ticketSettings(input){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==6||input.confirm!==true||typeof input.preview_enabled!=="boolean"||!(input.points_per_ticket===null||Number.isSafeInteger(input.points_per_ticket)&&input.points_per_ticket>=0&&input.points_per_ticket<=10000))return null;
 const d=ticketDraft({organizer_url:input.organizer_url,event_url:input.event_url,event_title:input.event_title});
 if(!d||input.preview_enabled&&!d.event_url)return null;
 return {...d,preview_enabled:input.preview_enabled,points_per_ticket:input.points_per_ticket};
}
// The iframe is generated from the validated event URL, never arbitrary HTML or scripts.
export function shotgunWidgetUrl(event){
 const valid=shotgunLink(event,"events");if(!valid)return "";
 const u=new URL(valid);u.searchParams.set("embedded","true");u.searchParams.set("ui","dark");return u.href;
}
export async function readTicketSettings(env,ownerId){
 const row=await env.DB.prepare("SELECT organizer_url,event_url,event_title,points_per_ticket,preview_enabled FROM qa_ticket_settings WHERE owner_id=?").bind(ownerId).first();
 if(!row)return {...TICKETING_PENDING,...(ticketDraft({organizer_url:env.SHOTGUN_ORGANIZER_URL||"",event_url:env.SHOTGUN_EVENT_URL||"",event_title:env.SHOTGUN_EVENT_TITLE||""})||{organizer_url:"",event_url:"",event_title:""}),points_per_ticket:null,preview_enabled:false,widget_url:"",simulation:true};
 const d=ticketSettings({...row,preview_enabled:Number(row.preview_enabled)===1,confirm:true});
 if(!d)throw Error("invalid ticket settings");
 return {...TICKETING_PENDING,...d,widget_url:d.preview_enabled?shotgunWidgetUrl(d.event_url):"",simulation:true};
}
