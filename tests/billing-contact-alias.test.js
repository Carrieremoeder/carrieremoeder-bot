import test from 'node:test';
import assert from 'node:assert/strict';
import {syncStatus,currentStatus,canUseBot,billingContactId,botSubscriptions} from '../lib/botStatus.js';
process.env.SYSTEME_API_KEY='mock';
process.env.BOT_BILLING_ALIASES='{"200":"100"}';
const tag={name:'Always In Control BOT'};
let primary, alias, subscriptions, paths, down;
function contact(id,status=''){return {id,email:id+'@example.invalid',tags:[tag],fields:status?[{slug:'bot_status',value:status}]:[]}}
function init(status='active',old='abonnee sinds 15-12-2026',next=''){
 primary=contact(100,old); alias=contact(200,next); paths=[]; down=false;
 subscriptions=[{id:12,contactId:100,name:'Bot abonnement',status,createdAt:'2026-12-15T12:00:00Z'}];
}
globalThis.fetch=async (url,opt={})=>{
 let u=new URL(url); paths.push(u.pathname+u.search); if(down) throw new Error('test network');
 let obj;
 if(u.pathname.endsWith('/contacts/100')&&opt.method==='GET') obj=primary;
 else if(u.pathname.endsWith('/payment/subscriptions')) {assert.equal(u.searchParams.get('contact'),'100');obj={items:subscriptions,hasMore:false};}
 else if(u.pathname.endsWith('/contact_fields')) obj={items:[{slug:'bot_status'}]};
 else if(opt.method==='PATCH'&&/contacts\/(100|200)$/.test(u.pathname)){const target=u.pathname.endsWith('/100')?primary:alias;target.fields=JSON.parse(opt.body).fields;obj=target;}
 else throw Error('unexpected path '+u.pathname);
 return new Response(JSON.stringify(obj),{status:200});
};
test('mapped login queries only original subscription; blank status becomes subscriber',async()=>{init();let result=await syncStatus(alias);assert.equal(currentStatus(result),'abonnee sinds 15-12-2026');assert.equal(canUseBot(result),true);assert.ok(paths.some(p=>p.includes('contact=100')));});
test('failed payment blocks mapped login',async()=>{init('unpaid','abonnee sinds 15-12-2026','abonnee sinds 15-12-2026');assert.equal(canUseBot(await syncStatus(alias)),false)});
test('cancelled subscription blocks mapped login',async()=>{init('cancelled');assert.equal(canUseBot(await syncStatus(alias)),false)});
test('missing subscription blocks mapped login',async()=>{init();subscriptions=[];assert.equal(canUseBot(await syncStatus(alias)),false)});
test('temporary API outage blocks mapped login without writing status',async()=>{init('active','abonnee sinds 15-12-2026','abonnee sinds 15-12-2026');down=true;assert.equal(canUseBot(await syncStatus(alias)),false);assert.equal(currentStatus(alias),'abonnee sinds 15-12-2026')});
test('revoked tag on original blocks mapped login',async()=>{init();primary.tags=[];assert.equal(canUseBot(await syncStatus(alias)),false)});
test('withdrawn alias cannot regain access from original old purchase',async()=>{init('active','abonnee sinds 15-12-2026','herroepen per 16-12-2026');assert.equal(canUseBot(await syncStatus(alias)),false)});
test('cancellation and withdrawal lookup from bare alias id uses original',async()=>{init();assert.equal((await botSubscriptions({id:'200'}))[0].id,12);assert.equal(billingContactId({id:200}),'100')});
test('regular lifetime same eligibility and no mapping',()=>{assert.equal(canUseBot(contact(300)),true);assert.equal(billingContactId({id:300}),'300')});

test('cancelled past billing period is not mistaken for future paid access',async()=>{init('cancelled');subscriptions[0].paidUntil='2001-01-01';assert.equal(canUseBot(await syncStatus(alias)),false)});
test('cancelled but genuinely remaining prepaid period preserves access',async()=>{init('cancelled');subscriptions[0].paidUntil='2099-01-01';assert.equal(canUseBot(await syncStatus(alias)),true)});
