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
    /* @TherapyToaster's own card is shown at 100x the appraised amount, for fun.
       Applied at render time only, so the stored snapshot and the API stay at the true 1x value. */
    var FUN_HANDLE='therapytoaster', FUN_MULT=100;
    function tierFor(total){
      if(total>=1e6)return 'Unicorn territory';
      if(total>=1e5)return 'Blue-chip account';
      if(total>=1e4)return 'Solid investment';
      if(total>=1e3)return 'Penny stock';
      if(total>=0)return 'Pocket change';
      if(total>=-500)return 'Financial hazard';
      return 'Toxic liability';
    }
    function roastFor(s){
      var debts=(s.items||[]).filter(function(i){return i.kind==='debt'}).sort(function(a,b){return a.amount-b.amount});
      var worst=debts[0]&&debts[0].label, viral=(s.stats&&s.stats.viral30)||0, total=s.total;
      if(total>=1e6)return viral?'The timeline is a printing press. Viral hits on tap.':'Seven figures of pure reach. The algorithm pays rent here.';
      if(total>=1e5)return 'Blue-chip. Analysts would call this a strong hold.';
      if(worst==='Follow-back inflation')return 'Followers were acquired the old-fashioned way: by trade. The market noticed.';
      if(worst==='Follows way more than follow back')return 'Following column is writing checks the follower column can\'t cash.';
      if(worst==='Silent for 30 days')return 'Quiet quarter. Dividends are paid in posts, and none were issued.';
      if(worst==='Posting into the void')return 'High volume, low turnout. The posts go out, the engagement does not come back.';
      if(worst==='Default egg avatar')return 'Still in the original egg packaging. Collectors are not interested.';
      if(worst==='Barely ever posted')return 'Asset is mostly an empty lot with a username on it.';
      if(worst==='Likes everything, posts nothing')return 'Professional liker. Zero content in inventory.';
      if(total>=1e4)return 'Solid fundamentals. Not flashy, but the numbers hold up.';
      if(total>=1e3)return 'Penny stock with upside. A couple of hits away from a breakout.';
      if(total>=0)return 'Technically an asset. Like a gift card with three dollars on it.';
      return 'Liabilities exceed assets. Filing for timeline bankruptcy.';
    }
    /* Scale dollar figures inside a line-item note by FUN_MULT.
       "N followers at $X each" is recomputed from the boosted line amount / N so rounding stays exact
       (e.g. $1.53 -> $153.30, matching $432,300 / 2,820). Other $ amounts are multiplied directly. */
    function boostNote(note,amount){
      note=String(note==null?'':note);
      var m=note.match(/^([\d,]+) followers at \$/), followers, dollar=/\$[\d,]+(?:\.\d+)?/;
      if(m){
        followers=parseInt(m[1].replace(/,/g,''),10);
        if(followers>0){
          var each=(Math.abs(amount)/followers).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g,',');
          return note.replace(dollar, String.fromCharCode(36)+each);
        }
      }
      return note.replace(/\$(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?/g,function(_,whole,dec){
        var n=parseFloat(whole.replace(/,/g,'')+(dec||''))*FUN_MULT, decimals=dec?dec.length-1:0, parts=n.toFixed(decimals).split('.');
        parts[0]=parts[0].replace(/\B(?=(\d{3})+(?!\d))/g,',');
        return String.fromCharCode(36)+parts.join('.');
      });
    }
    function boost(r){
      if(!r||String(r.handle||'').replace(/^@/,'').toLowerCase()!==FUN_HANDLE||r.fun100)return r;
      var o={},k;for(k in r)o[k]=r[k];
      o.total=Math.round((r.total||0)*FUN_MULT);
      o.items=(r.items||[]).map(function(i){var c={},j;for(j in i)c[j]=i[j];c.amount=Math.round((i.amount||0)*FUN_MULT);c.note=boostNote(i.note,c.amount);return c});
      o.tier=tierFor(o.total);
      o.roast=roastFor(o);
      o.fun100=true;return o;
    }
    function show(r,isHome){
      r=boost(r);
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
