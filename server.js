// نمونه سرور Push. قبل از استفاده عمومی، HTTPS، احراز هویت و ذخیره امن subscription لازم است.
const express = require('express');
const webpush = require('web-push');
const app = express(); app.use(express.json({limit:'100kb'}));
const subscriptions = new Map();
const publicKey = process.env.VAPID_PUBLIC_KEY;
const privateKey = process.env.VAPID_PRIVATE_KEY;
const adminToken = process.env.ADMIN_TOKEN;
if (!publicKey || !privateKey || !adminToken) throw new Error('VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, ADMIN_TOKEN را تنظیم کنید.');
webpush.setVapidDetails('mailto:admin@example.com', publicKey, privateKey);
app.post('/api/subscribe',(req,res)=>{
  const s=req.body;
  if(!s || !s.endpoint || !s.keys) return res.status(400).json({error:'invalid subscription'});
  subscriptions.set(s.endpoint,s); res.json({ok:true});
});
app.post('/api/signal',async(req,res)=>{
  if(req.get('authorization') !== `Bearer ${adminToken}`) return res.sendStatus(401);
  const {symbol,direction,score,reason}=req.body||{};
  if(!symbol || !['CALL','PUT'].includes(direction) || !Number.isFinite(score)) return res.status(400).json({error:'invalid signal'});
  // سرور فقط اعلان می‌فرستد؛ سفارش معاملاتی ثبت نمی‌کند.
  const payload=JSON.stringify({title:`${direction} · ${symbol}`,body:`امتیاز تحلیلی: ${score}/100. ${reason||'برای بررسی برنامه را باز کنید.'}`,tag:`${symbol}-${direction}`});
  const results=await Promise.allSettled([...subscriptions.entries()].map(async([endpoint,s])=>{
    try { await webpush.sendNotification(s,payload); }
    catch(e){ if(e.statusCode===404||e.statusCode===410) subscriptions.delete(endpoint); throw e; }
  }));
  res.json({sent:results.filter(x=>x.status==='fulfilled').length,failed:results.filter(x=>x.status==='rejected').length});
});
app.get('/health',(req,res)=>res.json({ok:true,subscriptions:subscriptions.size,marketFeed:'not-connected'}));
app.listen(process.env.PORT||3000,()=>console.log('Push server ready'));
