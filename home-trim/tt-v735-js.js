/* tt-v735: Home "What's your Twitter account worth?" card. Renders into #ttw-home.
   Default view = static @TherapyToaster snapshot (works without the API). */
(function(){
  var B='https://therapytoaster.github.io/tt-live/worth/', API='https://tt-worth.vercel.app',SHARE='https://worth.therapytoaster.com', FULL='https://www.therapytoaster.com/worth';
  function boot(){
    var R=document.getElementById('ttw-home'); if(!R||R.getAttribute('data-ready'))return; R.setAttribute('data-ready','1');
    function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
    function usd(n){return(n<0?'-$':'$')+Math.abs(Math.round(n)).toLocaleString('en-US')}
    R.innerHTML='<div class="tw-bz"><div class="tw-cs" aria-hidden="true"></div><div class="tw-in">'+
      '<p class="tw-k">Therapy Toaster appraisal desk</p>'+
      '<h2 class="tw-h">What\'s your Twitter account worth?<small>Fortune or liability.</small></h2>'+
      '<form class="tw-form" novalidate><label class="tw-box"><b>@</b><input name="h" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40" placeholder="handle" aria-label="Twitter handle"></label>'+
      '<button class="tw-btn" type="submit">Appraise</button></form><p class="tw-msg" aria-live="polite"></p></div>'+
      '<div class="tw-out"></div>'+
      '<p class="tw-foot">Entertainment only. Not an offer to buy any account. Appraisals use public data from Twitter.</p></div>';
    var form=R.querySelector('form'),inp=form.querySelector('input'),btn=form.querySelector('button'),msg=R.querySelector('.tw-msg'),out=R.querySelector('.tw-out'),home=null;
    function say(t,err){msg.className='tw-msg'+(err?' err':'');msg.innerHTML=t}
    function show(r,isHome){
      var neg=r.total<0, share=SHARE+'/s/'+encodeURIComponent(r.handle);
      var text='@'+r.handle+' is worth '+usd(r.total)+' ('+r.tier+') on the Therapy Toaster appraisal desk. What\'s your Twitter account worth?';
      var rows=(r.items||[]).map(function(i){return'<tr class="'+(i.kind==='debt'?'d':'a')+'"><td>'+esc(i.label)+'<span class="n">'+esc(i.note)+'</span></td><td>'+(i.amount>0?'+':'')+usd(i.amount)+'</td></tr>'}).join('');
      out.innerHTML='<div class="tw-res"><div><div class="tw-who">'+(r.avatar?'<img class="tw-av" alt="" referrerpolicy="no-referrer" src="'+esc(r.avatar)+'">':'')+
        '<div class="tw-nm"><b>'+esc(r.name||r.handle)+'</b><span>@'+esc(r.handle)+'</span></div><span class="tw-tier'+(neg?' neg':'')+'">'+esc(r.tier)+'</span></div>'+
        '<div class="tw-tot'+(neg?' neg':'')+'">'+usd(r.total)+'</div><p class="tw-roast">'+esc(r.roast)+'</p>'+
        (isHome?'':'<button type="button" class="tw-back">Back to @TherapyToaster</button>')+'</div>'+
        '<table class="tw-tbl"><tbody>'+rows+'<tr class="t"><td>Net worth</td><td>'+usd(r.total)+'</td></tr></tbody></table></div>'+
        '<div class="tw-act"><a class="tw-btn" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text='+encodeURIComponent(text)+'&url='+encodeURIComponent(share)+'">Share on Twitter</a>'+
        '<a class="tw-btn tw-ghost" href="'+FULL+'?h='+encodeURIComponent(r.handle)+'">Open full appraiser</a></div>';
      var bk=out.querySelector('.tw-back'); if(bk)bk.onclick=function(){if(home){show(home,true);say('')}};
    }
    function fallback(h,why){say(esc(why)+' <a href="'+FULL+'?h='+encodeURIComponent(h)+'">Open the full appraiser</a>.',true)}
    form.addEventListener('submit',function(e){
      e.preventDefault();
      var h=String(inp.value||'').trim().replace(/^https?:\/\/(www\.|mobile\.)?(twitter|x)\.com\//i,'').replace(/[/?#].*$/,'').replace(/^@/,'');
      if(!/^[A-Za-z0-9_]{1,15}$/.test(h)){say('That is not a valid Twitter handle. Letters, numbers and _ only, 15 max.',true);return}
      inp.value=h;btn.disabled=true;say('<span class="tw-spin"></span>Auditing @'+esc(h)+'...');
      var done=false,t=setTimeout(function(){if(!done){done=true;btn.disabled=false;fallback(h,'The appraiser is slow right now.')}},15000);
      fetch(API+'/api/appraise?handle='+encodeURIComponent(h)).then(function(r){return r.json().catch(function(){return{error:'bad'}})}).then(function(d){
        if(done)return;done=true;clearTimeout(t);btn.disabled=false;
        if(d.error){ if(d.error==='not_found'||d.error==='suspended'||d.error==='bad_handle')say(esc(d.message),true); else fallback(h,d.message||'Live appraisals are unavailable right now.'); return}
        say(d.cached?'From the books (appraised within the last day).':'Appraisal complete.');show(d,false);
      }).catch(function(){if(done)return;done=true;clearTimeout(t);btn.disabled=false;fallback(h,'Could not reach the live appraiser.')});
    });
    fetch(B+'therapytoaster.json?v='+Math.floor(Date.now()/36e5)).then(function(r){return r.json()}).then(function(j){home=j.appraisal;show(home,true)}).catch(function(){
      out.innerHTML='<div class="tw-act"><a class="tw-btn" href="'+FULL+'?h=TherapyToaster">See the @TherapyToaster appraisal</a></div>'});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
