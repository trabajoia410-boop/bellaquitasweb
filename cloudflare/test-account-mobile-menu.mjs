#!/usr/bin/env node
/* Browser-free QA for Mi cuenta drawer. No users, sessions or network. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {setupMobileAccountMenu} from "../account-mobile-menu.js";

const index=readFileSync("index.html","utf8");
const mirror=readFileSync("cloudflare/web-mirror.js","utf8");
const script=readFileSync("account-mobile-menu.js","utf8");
assert.match(index,/<script type="module" src="account-mobile-menu\.js"><\/script>/);
assert.match(mirror,/import \{setupMobileAccountMenu\} from "\.\.\/account-mobile-menu\.js"/);
assert.match(mirror,/\/espejo\/account-mobile-menu\.js/);
assert.match(mirror,/setupMobileAccountMenu\.toString\(\)/);
assert.doesNotMatch(script,/fetch\(|localStorage|sessionStorage|supabase|\/v1\/|roles?\s*=\s*['"]admin/i);
assert.match(script,/max-width:800px/);
assert.match(script,/\.mobile-appbar \.bf-account-menu-tab/);
assert.match(script,/\.sidebar/);
assert.match(script,/event\.key==="Escape"/);
assert.match(script,/touchstart/);
assert.match(script,/touchend/);
assert.match(script,/dx<0/);
assert.match(script,/Math\.abs\(dx\)>Math\.abs\(dy\)\*1\.7/);
assert.match(script,/prefers-reduced-motion/);

// Synthetic DOM tests intentionally contain no live auth, real user or API.
class FakeElement{
 constructor(tag="div",className=""){
  this.tagName=tag.toUpperCase();this.className=className;
  this.attrs={};this.children=[];this.parent=null;
  this.focused=0;this.classList={
   contains:(v)=>this.className.split(" ").includes(v),
   toggle:(v,on)=>{
    const parts=new Set(this.className.split(" ").filter(Boolean));
    const yes=on===undefined?!parts.has(v):!!on;
    if(yes)parts.add(v);else parts.delete(v);
    this.className=[...parts].join(" ");return yes;
   }
  };
 }
 setAttribute(k,v){this.attrs[k]=String(v);}
 getAttribute(k){return this.attrs[k]??null;}
 toggleAttribute(k,enabled){
  if(enabled)this.attrs[k]="";else delete this.attrs[k];
 }
 append(...nodes){
  for(const node of nodes){this.children.push(node);node.parent=this;}
 }
 appendChild(node){this.append(node);}
 focus(){this.focused++;}
 get isConnected(){return true;}
 querySelector(selector){
  const token=selector.trim().split(/\s+/).at(-1);
  const found=elem=>{
   for(const child of elem.children){
    if(token.startsWith(".")&&child.className.split(" ").includes(token.slice(1)))
     return child;
    const deep=found(child);if(deep)return deep;
   }
   return null;
  };
  return found(this);
 }
 closest(selector){
  const cl=selector.split(",").map(s=>s.trim());
  let node=this;
  while(node){
   if(cl.some(s=>s.startsWith(".")&&!s.includes(" ")&&
       node.className.split(" ").includes(s.slice(1))))
    return node;
   if(cl.some(s=>s===".app-shell .sidebar a[href]"&&
      node.tagName==="A"&&node.getAttribute("href")!==null&&
      node.parent?.className.includes("side-group")&&
      node.parent?.parent?.className.includes("sidebar")))
    return node;
   node=node.parent;
  }
  return null;
 }
}
function fakeShell(){
 const shell=new FakeElement("div","app-shell");
 const side=new FakeElement("aside","sidebar");
 const head=new FakeElement("div","side-head");
 const brand=new FakeElement("a","brand");
 head.append(brand);
 const body=new FakeElement("div","side-group");
 const link=new FakeElement("a","side-link");
 link.setAttribute("href","#/perfil");body.append(link);
 side.append(head,body);
 const main=new FakeElement("main","app-main");
 const bar=new FakeElement("nav","mobile-appbar");
 const home=new FakeElement("a","app-public-home");bar.append(home);
 shell.append(side,main,bar);
 return {shell,side,bar,head,link};
}
let mobile=true,observer=null;
const events=new Map();
let current=fakeShell(),width=390;
const fakeWindow={
 Element:FakeElement,
 matchMedia:()=>({matches:mobile}),
 addEventListener:(type,cb)=>events.set("win:"+type,cb)
};
const fakeDoc={
 head:new FakeElement("head"),documentElement:new FakeElement("html"),
 defaultView:fakeWindow,activeElement:new FakeElement("button","old-focus"),
 createElement:tag=>new FakeElement(tag),
 getElementById:id=>id==="app"?new FakeElement("div","root"):
  id==="bf-account-mobile-styles"&&fakeDoc.head.children.length?fakeDoc.head.children[0]:null,
 querySelector:selector=>selector==="#app > .app-shell"?current.shell:null,
 addEventListener:(type,handler)=>events.set(type,handler)
};
Object.defineProperty(fakeDoc.documentElement,"clientWidth",{get:()=>width});
globalThis.MutationObserver=class{
 constructor(cb){observer=cb;}observe(){}
};
setupMobileAccountMenu(fakeDoc);
assert.equal(fakeDoc.head.children.length,1,"CSS injected once");
const toggle=current.bar.querySelector(".bf-account-menu-tab");
const close=current.head.querySelector(".bf-account-drawer-close");
const overlay=current.shell.querySelector(".bf-account-drawer-overlay");
assert.ok(toggle&&close&&overlay);
assert.equal(toggle.getAttribute("aria-expanded"),"false");
assert.equal(current.side.getAttribute("aria-hidden"),"true");
assert.ok(Object.hasOwn(current.side.attrs,"inert"));
assert.equal(toggle.querySelector(".ico").textContent,"☰");
let prevented=0;
const click=target=>events.get("click")({target,preventDefault:()=>prevented++});
click(toggle);
assert.equal(toggle.getAttribute("aria-expanded"),"true");
assert.equal(close.focused,1);
assert.equal(current.shell.classList.contains("bf-account-drawer-open"),true);
assert.equal(current.side.getAttribute("aria-hidden"),"false");
assert.equal(Object.hasOwn(current.side.attrs,"inert"),false);
events.get("keydown")({key:"Escape",preventDefault:()=>prevented++});
assert.equal(toggle.getAttribute("aria-expanded"),"false");
assert.equal(fakeDoc.activeElement.focused,1);
click(toggle);
click(overlay);
assert.equal(toggle.getAttribute("aria-expanded"),"false");
click(toggle);
click(current.link);
assert.equal(toggle.getAttribute("aria-expanded"),"false","Navigation closes overlay");
assert.ok(prevented>=3);
// Left swipe starting from the right screen edge opens.
const touch=(type,x,y,target=current.shell)=>events.get(type)({
 target,touches:[{clientX:x,clientY:y}],
 changedTouches:[{clientX:x,clientY:y}]
});
touch("touchstart",386,250);
touch("touchend",296,253);
assert.equal(toggle.getAttribute("aria-expanded"),"true");
// Right swipe inside the drawer closes.
touch("touchstart",120,310,current.side);
touch("touchend",215,312,current.side);
assert.equal(toggle.getAttribute("aria-expanded"),"false");
// Vertical scroll and swipes far from right edge do not open.
touch("touchstart",386,100);
touch("touchend",365,275);
assert.equal(toggle.getAttribute("aria-expanded"),"false");
touch("touchstart",160,100);
touch("touchend",75,103);
assert.equal(toggle.getAttribute("aria-expanded"),"false");
// Desktop keeps the original visible sidebar; no inert attribute.
mobile=false;
events.get("win:resize")();
assert.equal(current.side.getAttribute("aria-hidden"),"false");
assert.equal(Object.hasOwn(current.side.attrs,"inert"),false);
// SPA route replacement gets a new working hamburger and resets state.
mobile=true;
current=fakeShell();observer();
assert.equal(current.bar.querySelector(".bf-account-menu-tab").getAttribute("aria-expanded"),"false");
assert.equal(current.side.getAttribute("aria-hidden"),"true");
console.log("PASS: Mi cuenta swipe left/right, bottom ☰, overlay, Escape, desktop sidebar, mobile re-render and no auth mutations.");
