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
