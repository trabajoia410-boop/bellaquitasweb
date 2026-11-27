import test from "node:test";
import assert from "node:assert/strict";
import {shotgunLink,ticketDraft,TICKETING_PENDING,ticketSettings,shotgunWidgetUrl} from "./shotgun-qa-config.js";
test("accept only official event and organizer links",()=>{
 assert.equal(shotgunLink("https://shotgun.live/fr/events/bellaquitas","events"),"https://shotgun.live/fr/events/bellaquitas");
 assert.equal(shotgunLink("https://shotgun.live/organizers/bellaquitas","organizers"),"https://shotgun.live/organizers/bellaquitas");
 for(const u of ["http://shotgun.live/events/example","https://shotgun.live.evil.test/events/example","https://evil.test/events/example","javascript:alert(1)","https://shotgun.live:444/events/example","https://user@shotgun.live/events/example","https://shotgun.live/events/example?token=secret","https://shotgun.live/events/example#x","https://shotgun.live/events/example/extra"]){
  assert.equal(shotgunLink(u,"events"),null,u);
 }
});
test("draft cannot enable sales or accept credentials",()=>{
 const base={organizer_url:"",event_url:"https://shotgun.live/events/bellaquitas",event_title:"Bellaquitas"};
 assert.deepEqual(ticketDraft(base),base);
 assert.equal(ticketDraft({...base,event_title:""}),null);
 assert.equal(ticketDraft({...base,api_token:"test"}),null);
 assert.equal(ticketDraft({...base,sales_enabled:true}),null);
 assert.equal(TICKETING_PENDING.sales_enabled,false);
 assert.equal(TICKETING_PENDING.api_connected,false);
});

test("settings validate points and generate only a trusted iframe URL",()=>{
 const d={organizer_url:"",event_url:"https://shotgun.live/fr/events/test-event",event_title:"Test",points_per_ticket:12,preview_enabled:true,confirm:true};
 assert.equal(ticketSettings(d).points_per_ticket,12);
 assert.equal(shotgunWidgetUrl(d.event_url),"https://shotgun.live/fr/events/test-event?embedded=true&ui=dark");
 for(const bad of [{...d,points_per_ticket:-1},{...d,points_per_ticket:1.5},{...d,event_url:"https://evil.test/events/test"},{...d,api_token:"fake"},{...d,confirm:false}])assert.equal(ticketSettings(bad),null);
 assert.equal(shotgunWidgetUrl("https://evil.test/events/test"),"");
});
