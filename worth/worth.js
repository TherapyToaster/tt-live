/* tt-worth v1: Therapy Toaster "What's your Twitter account worth?" widget.
   Renders into #ttworth-root. Optional attributes on the root: data-api, data-featured. */
(function () {
  var me = document.currentScript;
  var base = me && me.src ? me.src.replace(/[^/]*$/, '') : 'https://therapytoaster.github.io/tt-live/worth/';
  function boot() {
    var root = document.getElementById('ttworth-root');
    if (!root || root.getAttribute('data-ttw-ready')) return;
    root.setAttribute('data-ttw-ready', '1');
    var API = (root.getAttribute('data-api') || 'https://tt-worth.vercel.app').replace(/\/$/, '');
    var SHARE = (root.getAttribute('data-share') || 'https://worth.therapytoaster.com').replace(/\/$/, '');
    var FEAT = root.getAttribute('data-featured') || base + 'featured.json?v=' + Math.floor(Date.now() / 36e5);

    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function money(n) {
      var a = Math.abs(Math.round(n)), s;
      if (a >= 1e6) s = (a / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M';
      else s = a.toLocaleString('en-US');
      return (n < 0 ? '-$' : '$') + s;
    }
    function full(n) { return (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US'); }
    function num(n) { return n == null ? '\u2014' : Math.round(n).toLocaleString('en-US'); }

    root.innerHTML =
      '<p class="ttw-kicker">Therapy Toaster appraisal desk</p>' +
      '<h1 class="ttw-title ttw-glitch">What\'s your Twitter account worth?<span>Fortune or liability.</span></h1>' +
      '<p class="ttw-lede">Type any @handle. We price the followers, the reach and the engagement, then take money off for every bad habit. It can go negative.</p>' +
      '<form class="ttw-form" novalidate><label class="ttw-in"><b>@</b><input name="h" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40" placeholder="handle" aria-label="Twitter handle"></label>' +
      '<button class="ttw-btn" type="submit">Appraise</button></form>' +
      '<p class="ttw-msg" aria-live="polite"></p>' +
      '<div class="ttw-card" aria-live="polite"></div>' +
      '<section class="ttw-feat"><h2>The @TherapyToaster portfolio</h2><p class="ttw-sub">Loading the books\u2026</p><div class="ttw-ex"></div><div class="ttw-boards"></div></section>' +
      '<div class="ttw-how">' +
      '<div><b>Real numbers only.</b>Followers, following, post count, account age, plus views and engagement on original posts from the last 30 days, viral hits included.</div>' +
      '<div><b>Transparent math.</b>Every dollar has a line item. Big real accounts land in the millions. Dead eggs and follow-farms land below zero.</div>' +
      '<div><b>Roasts hit the stats.</b>Ratios, habits, silence. Never who anyone is.</div></div>' +
      '<p class="ttw-foot">Entertainment only. Not an offer to buy any account. Appraisals use public data from Twitter and are refreshed in the background. Leaderboards only show real computed values for accounts that follow @TherapyToaster. ' +
      'Built by <a href="https://www.therapytoaster.com" target="_blank" rel="noopener">Therapy Toaster</a> \u00b7 <a href="https://twitter.com/TherapyToaster" target="_blank" rel="noopener">@TherapyToaster</a></p>';

    var form = root.querySelector('form'), input = form.querySelector('input'), btn = form.querySelector('button');
    var msg = root.querySelector('.ttw-msg'), card = root.querySelector('.ttw-card');

    function say(t, err) { msg.className = 'ttw-msg' + (err ? ' err' : ''); msg.innerHTML = t; }

    /* @TherapyToaster's own appraisal is shown at 100x the appraised amount, for fun.
       Render-time only: stored snapshots and the API stay at the true 1x value. */
    var FUN_HANDLE = 'therapytoaster', FUN_MULT = 100;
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
    function boost(r) {
      if (!r || String(r.handle || '').replace(/^@/, '').toLowerCase() !== FUN_HANDLE || r.fun100) return r;
      var o = {}, k;
      for (k in r) o[k] = r[k];
      o.total = Math.round((r.total || 0) * FUN_MULT);
      o.items = (r.items || []).map(function (i) { var c = {}, j; for (j in i) c[j] = i[j]; c.amount = Math.round((i.amount || 0) * FUN_MULT); c.note = boostNote(i.note, c.amount); return c; });
      o.tier = tierFor(o.total);
      o.roast = roastFor(o);
      o.fun100 = true;
      return o;
    }
    function render(r) {
      r = boost(r);
      var neg = r.total < 0, s = r.stats || {};
      var rows = (r.items || []).map(function (i) {
        return '<tr class="' + (i.kind === 'debt' ? 'd' : 'a') + '"><td>' + esc(i.label) + '<span class="note">' + esc(i.note) + '</span></td><td>' + (i.amount > 0 ? '+' : '') + full(i.amount) + '</td></tr>';
      }).join('');
      var shareUrl = SHARE + '/s/' + encodeURIComponent(r.handle);
      var text = '@' + r.handle + ' is worth ' + full(r.total) + ' (' + r.tier + ') on the Therapy Toaster appraisal desk. What\'s your Twitter account worth?';
      card.innerHTML =
        '<div class="ttw-head">' + (r.avatar ? '<img class="ttw-av" alt="" src="' + esc(r.avatar) + '" referrerpolicy="no-referrer">' : '') +
        '<div class="ttw-who"><div class="n">' + esc(r.name || r.handle) + '</div><div class="h">@' + esc(r.handle) + '</div></div>' +
        '<span class="ttw-tier' + (neg ? ' neg' : '') + '">' + esc(r.tier) + '</span></div>' +
        '<div class="ttw-total' + (neg ? ' neg' : '') + '">' + full(r.total) + '</div>' +
        '<p class="ttw-roast">' + esc(r.roast) + '</p>' +
        '<div class="ttw-cols"><table class="ttw-items"><tbody>' + rows +
        '<tr class="t"><td>Net worth</td><td>' + full(r.total) + '</td></tr></tbody></table>' +
        '<div class="ttw-stats">' +
        '<div class="ttw-stat"><b>' + num(s.followers) + '</b><span>Followers</span></div>' +
        '<div class="ttw-stat"><b>' + num(s.following) + '</b><span>Following</span></div>' +
        '<div class="ttw-stat"><b>' + num(s.posts) + '</b><span>Posts</span></div>' +
        '<div class="ttw-stat"><b>' + (s.years != null ? s.years : '\u2014') + '</b><span>Years old</span></div>' +
        '<div class="ttw-stat"><b>' + num(s.views30) + '</b><span>Views, 30d</span></div>' +
        '<div class="ttw-stat"><b>' + num(s.posts30) + (s.capped ? '+' : '') + '</b><span>Original posts, 30d</span></div>' +
        '</div></div>' +
        '<div class="ttw-share"><a class="ttw-btn" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(shareUrl) + '">Share on Twitter</a>' +
        '<button type="button" class="ttw-btn ttw-ghost" data-copy="' + esc(shareUrl) + '">Copy link</button></div>';
      card.classList.add('on');
      var cp = card.querySelector('[data-copy]');
      cp.onclick = function () {
        var u = cp.getAttribute('data-copy');
        (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { cp.textContent = 'Copied'; }, function () { prompt('Copy this link', u); });
      };
    }

    function appraise(h) {
      h = String(h || '').trim().replace(/^https?:\/\/(www\.|mobile\.)?(twitter|x)\.com\//i, '').replace(/[/?#].*$/, '').replace(/^@/, '');
      if (!/^[A-Za-z0-9_]{1,15}$/.test(h)) { say('That is not a valid Twitter handle. Letters, numbers and _ only, 15 max.', true); return; }
      input.value = h; btn.disabled = true;
      say('<span class="ttw-spin"></span>Auditing @' + esc(h) + '\u2026');
      fetch(API + '/api/appraise?handle=' + encodeURIComponent(h)).then(function (res) {
        return res.json().catch(function () { return { error: 'bad', message: 'The appraiser coughed up gibberish. Try again.' }; });
      }).then(function (d) {
        if (d.error) { say(esc(d.message || 'Something went wrong.'), true); return; }
        say(d.cached ? 'Fresh from the books (appraised within the last day).' : 'Appraisal complete.');
        render(d);
        try { card.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
      }).catch(function () { say('Could not reach the appraiser. Check your connection and try again.', true); })
        .then(function () { btn.disabled = false; });
    }

    form.addEventListener('submit', function (e) { e.preventDefault(); appraise(input.value); });

    // featured leaderboard
    fetch(FEAT).then(function (r) { return r.json(); }).then(function (f) {
      var feat = root.querySelector('.ttw-feat');
      feat.querySelector('.ttw-sub').textContent = num(f.appraised) + ' of @' + f.owner.handle + '\u2019s ' + num(f.owner.followers) + ' followers appraised';
      var ex = feat.querySelector('.ttw-ex');
      if (f.owner.appraisal) {
        ex.innerHTML = '<button type="button">@' + esc(f.owner.handle) + '</button> See an example appraisal: <b style="color:#FFD400">' + full(boost(f.owner.appraisal).total) + '</b>';
        ex.querySelector('button').onclick = function () { say('Example appraisal from the featured portfolio.'); render(f.owner.appraisal); card.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      }
      function board(list, cls, title) {
        return '<div class="ttw-board ' + cls + '"><h3>' + title + '</h3><ol>' + (list || []).map(function (x) {
          return '<li><span class="rk">' + x.rank + '</span><span class="hd"><a href="https://twitter.com/' + esc(x.handle) + '" target="_blank" rel="noopener">@' + esc(x.handle) + '</a><small>' + esc(x.tier) + '</small></span><span class="v">' + money(x.value) + '</span></li>';
        }).join('') + '</ol></div>';
      }
      feat.querySelector('.ttw-boards').innerHTML = board(f.valuable, 'val', '\uD83D\uDC8E Most valuable followers') + board(f.toxic, 'tox', '\u2623\uFE0F Most toxic followers');
    }).catch(function () { root.querySelector('.ttw-feat .ttw-sub').textContent = 'Leaderboard is being re-audited. Check back soon.'; });

    var q = (location.search.match(/[?&]h=([^&]+)/) || [])[1];
    if (q) appraise(decodeURIComponent(q));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
