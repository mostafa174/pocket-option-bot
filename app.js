const $=id=>document.getElementById(id);let registration=null;
async function init(){
 if('serviceWorker' in navigator){try{registration=await navigator.serviceWorker.register('./sw.js');$('notifState').textContent='Service Worker ثبت شد. وضعیت مجوز: '+(Notification.permission||'نامشخص');}catch(e){$('notifState').textContent='ثبت Service Worker ناموفق: '+e.message;}}
 else $('notifState').textContent='این مرورگر از Service Worker پشتیبانی نمی‌کند.';
}
$('enable').onclick=async()=>{if(!('Notification'in window)){alert('اعلان در این مرورگر پشتیبانی نمی‌شود');return;}const p=await Notification.requestPermission();$('notifState').textContent='وضعیت مجوز اعلان: '+p;if(p==='granted'&&registration)registration.showNotification('اعلان فعال شد',{body:'اعلان آزمایشی ربات آماده است.'});};
async function localNotice(title,body){if(Notification.permission!=='granted'){alert('ابتدا مجوز اعلان را فعال کنید.');return;}if(!registration)registration=await navigator.serviceWorker.ready;registration.showNotification(title,{body,tag:'local-test'});}
$('test').onclick=()=>localNotice('آزمایش ربات','اعلان آزمایشی اندروید با موفقیت درخواست شد.');
$('call').onclick=()=>localNotice('سیگنال آزمایشی CALL','این فقط اعلان آزمایشی است؛ سیگنال بازار نیست.');
$('put').onclick=()=>localNotice('سیگنال آزمایشی PUT','این فقط اعلان آزمایشی است؛ سیگنال بازار نیست.');
function b64ToBytes(s){const pad='='.repeat((4-s.length%4)%4);const raw=atob((s+pad).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from([...raw].map(c=>c.charCodeAt(0)));}
$('subscribe').onclick=async()=>{
 const server=$('server').value.trim().replace(/\/$/,''),key=$('vapid').value.trim();
 if(!server.startsWith('https://')||!key){$('subState').textContent='آدرس HTTPS و کلید عمومی VAPID سرور را وارد کنید.';return;}
 if(!registration)registration=await navigator.serviceWorker.ready;
 if(!('PushManager'in window)){$('subState').textContent='Push API در این مرورگر پشتیبانی نمی‌شود.';return;}
 try{
  const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
  if(permission!=='granted')throw Error('مجوز اعلان داده نشد');
  const sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64ToBytes(key)});
  const res=await fetch(server+'/api/subscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(sub)});
  if(!res.ok)throw Error('سرور پاسخ ناموفق داد: '+res.status);
  $('subState').textContent='این گوشی برای دریافت Push ثبت شد.';
 }catch(e){$('subState').textContent='ثبت ناموفق: '+e.message;}
};
init();