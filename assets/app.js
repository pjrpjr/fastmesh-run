/* FastMesh 算力社区 · 前端逻辑（无依赖） */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const LOGO = {cloud:['#2563eb','量'], never:['#4f46e5','N'], g1:['#0ea5e9','G'], p119:['#6366f1','1'], quikwin:['#0f766e','快'], procvora:['#059669','P'], ccgateway:['#7c3aed','S'], tmdapi:['#b45309','T'], richguyone:['#be123c','R'], lx:['#475569','量'], mt:['#1f2937','s']};
  const FAMILY = {cloud:'Gemini / Claude', never:'Gemini', g1:'Gemini', p119:'Gemini', quikwin:'Gemini', procvora:'Gemini', ccgateway:'Claude', tmdapi:'Claude', richguyone:'GCP300', lx:'Gemini', mt:'Gemini'};
  const statusText = (p) => {
    if (p.status === 'open') return `<span class="status open"><i></i>可领 ${p.stock ?? '—'}（源站库存）</span>`;
    if (p.status === 'paused') return `<span class="status paused"><i></i>暂停上号</span>`;
    if (p.status === 'empty') return `<span class="status empty"><i></i>暂无库存</span>`;
    if (p.status === 'stopped') return `<span class="status stopped"><i></i>已停用 / 归零</span>`;
    return `<span class="status unknown"><i></i>待同步</span>`;
  };
  const fmtPrice = (v) => (v === null || v === undefined) ? '—' : '¥' + Number(v).toFixed(v === 1.675 ? 3 : 2);
  const fmtDay = (d) => { const m = /^\d{4}-(\d\d)-(\d\d)$/.exec(d || ''); return m ? `${m[1]}/${m[2]}` : (d || ''); };
  const fmtTime = (iso) => { if (!iso) return '—'; const d = new Date(iso); if (isNaN(d)) return iso; return d.toLocaleString('zh-CN', {timeZone:'Asia/Shanghai', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false}).replace(/\//g, '/'); };

  let STATE = null;
  let ui = { family: 'all', q: '' };

  function sparkline(trend, chg) {
    const vals = (trend || []).map(v => (v === null || v === undefined) ? null : Number(v));
    const nums = vals.filter(v => v !== null);
    if (nums.length < 2) return '<span class="pct flat">—</span>';
    const min = Math.min(...nums), max = Math.max(...nums);
    const W = 92, H = 26, pad = 3;
    const span = (max - min) || 1;
    const step = W / Math.max(1, vals.length - 1);
    const pts = [];
    vals.forEach((v, i) => { if (v !== null) pts.push([pad + i * step * ((W - pad * 2) / W), H - pad - ((v - min) / span) * (H - pad * 2)]); });
    const color = (chg ?? 0) > 0 ? '#0a9b6c' : (chg ?? 0) < 0 ? '#e0453a' : '#7b8aa0';
    const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    const last = pts[pts.length - 1];
    const pct = chg === null || chg === undefined ? '—' : (chg > 0 ? '+' : '') + chg.toFixed(2) + '%';
    const cls = (chg ?? 0) > 0 ? 'up' : (chg ?? 0) < 0 ? 'dn' : 'flat';
    return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${path}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.6" fill="${color}"/></svg><span class="pct ${cls}">${pct}</span>`;
  }

  function renderHero(st) {
    $('#heroMeta').textContent = `行情更新于 ${fmtTime(st.generated_at)}（北京时间） · 收录 ${st.stats.platforms} 个平台 / ${st.sources.length} 个公开源 · 原始快照留存`;
    $('#updatedAt').textContent = fmtTime(st.generated_at);
    $('#sPlatforms').textContent = st.stats.platforms;
    $('#sOpen').textContent = st.stats.open_platforms;
    $('#sStock').textContent = Number(st.stats.public_stock || 0).toLocaleString('en-US');
    $('#sSources').textContent = st.sources.length + ' 源';
    const top = [];
    for (const p of st.platforms) {
      if (p.status !== 'open') continue;
      for (const t of p.tiers) if (t.price > 0 && (t.unit === 'USD')) top.push({p, t});
    }
    top.sort((a, b) => b.t.price - a.t.price);
    const want = [['cloud', 'Ultra'], ['p119', '统一价'], ['g1', '统一价'], ['never', 'Ultra']];
    const rows = [];
    for (const [pid, tier] of want) { const it = top.find(x => x.p.id === pid && x.t.name === tier); if (it) rows.push(it); }
    for (const it of top) { if (rows.length >= 4) break; if (!rows.includes(it)) rows.push(it); }
    $('#heroRows').innerHTML = rows.slice(0, 4).map(({p, t}) => `<div class="hc-row"><div><span class="pname">${esc(p.name)}</span><span class="ptier">${esc(t.name)} · ${esc(t.unit)}</span></div><div class="pprice">${fmtPrice(t.price)}<small>/ ${esc(t.unit)}</small></div></div>`).join('');
    // ticker: meaningful changes (prev != price)
    const changes = (st.events || []).filter(e => e.prev !== null && e.prev !== undefined && e.price !== null && e.price !== e.prev).slice(0, 10);
    const nameOf = id => (st.platforms.find(p => p.id === id) || {}).name || id;
    const track = changes.map(ev => {
      const pname = nameOf(ev.platform);
      const dir = ev.price > ev.prev ? 'up' : 'dn';
      return `<span class="tick">${esc(pname)} · ${esc(ev.tier)} <span class="old">${fmtPrice(ev.prev)}</span><span class="to ${dir}">${fmtPrice(ev.price)}</span></span>`;
    }).join('');
    $('#tickerTrack').innerHTML = track || '<span class="tick">暂无调价记录</span>';
  }

  function renderMarket(st) {
    const fam = ui.family, q = ui.q.trim().toLowerCase();
    let html = '';
    for (const p of st.platforms) {
      const familyOk = fam === 'all' || (p.family || FAMILY[p.id] || '').includes(fam);
      const matchQ = !q || p.name.toLowerCase().includes(q) || p.id.includes(q) || p.tiers.some(t => t.name.toLowerCase().includes(q));
      if (!familyOk || !matchQ) continue;
      const [color, glyph] = LOGO[p.id] || ['#475569', p.name.slice(0, 1)];
      const tiers = p.tiers.filter(t => t.price !== null || t.trend.some(v => v !== null));
      tiers.forEach((t, idx) => {
        const priceStr = t.price === null ? '—' : fmtPrice(t.price);
        const unit = t.unit === '积分' ? '积分' : 'USD';
        let chgHtml = '<span class="chg flat">—</span>';
        if (t.prev !== null && t.prev !== undefined && t.price !== null) {
          const d = t.price - t.prev;
          const pct = t.prev ? (d / t.prev * 100) : 0;
          if (Math.abs(d) < 1e-9) chgHtml = '<span class="chg flat">与昨日持平</span>';
          else chgHtml = `<span class="chg ${d > 0 ? 'up' : 'dn'}">${d > 0 ? '↑' : '↓'} ${fmtPrice(Math.abs(d))}（${d > 0 ? '+' : ''}${pct.toFixed(2)}%）</span>`;
        }
        const tierCls = /ultra/i.test(t.name) ? 'ultra' : (/pro/i.test(t.name) ? 'pro' : '');
        html += `<div class="mrow">
          ${idx === 0 ? `<div class="pcell"><span class="plogo" style="background:${color}">${esc(glyph)}</span><div class="pinfo"><div class="pname">${esc(p.name)}</div><span class="pnote" title="${esc(p.note)}">${esc(p.note)}</span></div></div>` : '<div class="pcell"></div>'}
          <div class="tier-cell"><span class="tier-pill ${tierCls}">${esc(t.name)}</span></div>
          <div class="price-cell num"><span class="mobile-label">报价</span><span class="price">${priceStr}<small>/ ${unit}</small></span></div>
          <div class="chg-cell num"><span class="mobile-label">较昨日</span>${chgHtml}</div>
          <div class="spark-cell spark">${sparkline(t.trend, t.chg7)}</div>
          <div class="status-cell">${statusText(p)}</div>
        </div>`;
      });
    }
    $('#marketRows').innerHTML = html || '<div class="loading">没有匹配的平台或档位</div>';
    $('#marketNote').textContent = `${st.notice} 行情、库存与调价记录来自公开源站：${st.sources.map(s => s.name).join('、')}。`;
  }

  function renderHistory(st) {
    const evs = (st.events || []).slice(0, 24);
    $('#eventCount').textContent = evs.length + ' 条';
    const nameOf = id => (st.platforms.find(p => p.id === id) || {}).name || id;
    $('#eventList').innerHTML = evs.map(e => {
      const hasPrev = e.prev !== null && e.prev !== undefined;
      return `<div class="ev"><div class="ev-l"><span class="ev-t">${esc(nameOf(e.platform))} · ${esc(e.tier)}</span><span class="ev-s">${fmtTime(new Date(e.at).toISOString())} 北京时间${hasPrev ? ' · 团队调价' : ' · 首次报价'}</span></div><div class="ev-r">${hasPrev ? `<span class="old">${fmtPrice(e.prev)}</span>` : '<span style="color:var(--mut);font-weight:500;font-size:12px">首次</span> '}<span>${fmtPrice(e.price)}</span></div></div>`;
    }).join('') || '<div class="loading">暂无调价事件</div>';

    const hist = (st.history || []).slice().sort((a, b) => a.date.localeCompare(b.date)).slice(-7);
    let thead = '<thead><tr><th>平台 · 主档位</th>' + hist.map(h => `<th>${fmtDay(h.date)}</th>`).join('') + '</tr></thead>';
    let tbody = '';
    for (const p of st.platforms) {
      const main = p.tiers[0]; if (!main) continue;
      if (p.status === 'stopped' && p.price === 0) continue;
      tbody += `<tr><td><b>${esc(p.name)}</b> <span style="color:var(--mut)">· ${esc(main.name)}</span></td>` + hist.map((h, i) => {
        const v = ((h.rates || {})[p.id] || {})[main.id];
        const isToday = i === hist.length - 1;
        if (v === null || v === undefined) return '<td class="nil">—</td>';
        return `<td class="${isToday ? 'today' : ''}">${v === 0 ? '0.00' : Number(v).toFixed(v === 1.675 ? 3 : 2)}</td>`;
      }).join('') + '</tr>';
    }
    $('#matrixTable').innerHTML = thead + '<tbody>' + tbody + '</tbody>';

    const cross = st.cross || [];
    if (cross.length) {
      $('#crossTable').innerHTML = '<thead><tr><th>平台</th><th>模型</th><th>报价</th><th>记录日期</th><th>备注</th></tr></thead><tbody>' + cross.map(c => `<tr><td><b>${esc(c.platform)}</b></td><td>${esc(c.brand)}</td><td style="font-weight:700">${esc(c.price)}</td><td>${esc(c.date || '—')}</td><td style="text-align:left;color:var(--mut)">${esc(c.note || '')}</td></tr>`).join('') + '</tbody>';
    } else {
      $('#crossTable').innerHTML = '<tbody><tr><td class="nil">暂无可比数据</td></tr></tbody>';
    }
  }

  function renderRules(st) {
    $('#ruleCycle').textContent = 'T+1 · 次日 15:00–17:00';
    $('#ruleFx').textContent = '1 USD = ' + (st.settlement && st.settlement.fx ? st.settlement.fx.replace('1 USD = ', '') : '¥6.70');
    $('#ruleCards').innerHTML = st.platforms.map(p => `<div class="rc"><b>${esc(p.name)}</b><span>${esc(p.note)}</span></div>`).join('');
  }

  function initCalc(st) {
    const sel = $('#calcGroup'), price = $('#calcPrice');
    const opts = [];
    for (const p of st.platforms) for (const t of p.tiers) if (t.price > 0) opts.push({label: `${p.name} · ${t.name}（${fmtPrice(t.price)}/${t.unit}）`, price: t.price});
    sel.innerHTML = '<option value="">自定义 · 元/USD</option>' + opts.map((o, i) => `<option value="${i}">${esc(o.label)}</option>`).join('');
    const calc = () => {
      const unitPrice = parseFloat(price.value);
      const costSum = parseFloat($('#costSum').value), count = parseInt($('#count').value, 10), extra = parseFloat($('#extra').value) || 0, amount = parseFloat($('#calcUsage').value) || 0;
      const out = $('#calcOut');
      if (!(unitPrice > 0) || !(costSum >= 0) || !(count >= 1)) { out.innerHTML = '<div class="calc-empty">填写单价后查看结果（也可从上方选择模型档位自动代入）。</div>'; return; }
      const totalCost = costSum + extra;
      const allocated = totalCost / count;
      const roundUp4 = x => Math.ceil(x * 10000 - 1e-9) / 10000;
      const beTotal = roundUp4(totalCost / unitPrice), beOne = roundUp4(allocated / unitPrice);
      const revenue = amount * unitPrice, profit = revenue - totalCost;
      const roi = totalCost > 0 ? (profit / totalCost * 100) : null;
      const progress = totalCost > 0 ? Math.min(100, Math.max(0, revenue / totalCost * 100)) : 100;
      const paidBack = revenue >= totalCost;
      out.innerHTML = `<div class="calc-res">
        <div><span>单号分摊成本</span><b>¥${allocated.toFixed(2)}</b></div>
        <div><span>整组回本量</span><b>${beTotal.toFixed(4)}</b></div>
        <div><span>单号回本量</span><b>${beOne.toFixed(4)}</b></div>
        <div><span>整组用量</span><b>${amount} USD</b></div>
        <div><span>预计净收益</span><b class="${profit >= 0 ? 'profit-pos' : 'profit-neg'}">¥${profit.toFixed(2)}</b></div>
        <div><span>收益率</span><b class="${(roi ?? 0) >= 0 ? 'profit-pos' : 'profit-neg'}">${roi === null ? '—' : (roi >= 0 ? '+' : '') + roi.toFixed(1) + '%'}</b></div>
      </div>
      <div class="progress" aria-label="回本进度"><i style="width:${progress.toFixed(1)}%"></i></div>
      <div class="calc-status"><span>${paidBack ? '已回本 · 成本覆盖率 ' + progress.toFixed(1) + '%' : '距回本还差 ' + (beTotal - amount > 0 ? (beTotal - amount).toFixed(4) : '0') + ' USD 用量'}</span><span>毛利 = 用量 × 单价 − 整组成本 − 额外成本</span></div>`;
    };
    sel.addEventListener('change', () => { if (sel.value !== '') { price.value = opts[parseInt(sel.value, 10)].price; } calc(); });
    ['calcPrice', 'costSum', 'count', 'extra', 'calcUsage'].forEach(id => $('#' + id).addEventListener('input', calc));
    calc();
  }

  function initRT() {
    const conv = () => {
      const src = $('#rtInput').value || '';
      const out = [];
      for (const rawLine of src.split(/\r?\n/)) {
        const line = rawLine.trim(); if (!line) continue;
        const em = line.match(/[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/);
        if (!em) continue;
        const email = em[0];
        let rest = line.replace(email, ' ').replace(/----/g, ' ').replace(/[|,;\t ]+/g, ' ').trim();
        const toks = rest.split(' ').filter(Boolean).sort((a, b) => b.length - a.length);
        const rt = toks.find(t => t.length >= 20 && /^[A-Za-z0-9_\-.\/=+]+$/.test(t));
        if (rt) out.push(email + '----' + rt);
      }
      $('#rtOutput').value = out.join('\n');
      $('#rtStatus').textContent = out.length ? `已识别并转换 ${out.length} 条（纯本地，未联网）` : '没有识别到「邮箱 + Refresh Token」组合';
    };
    $('#rtConvert').addEventListener('click', conv);
    $('#rtClear').addEventListener('click', () => { $('#rtInput').value = ''; $('#rtOutput').value = ''; $('#rtStatus').textContent = ''; });
    const copy = async (text, el) => {
      try { await navigator.clipboard.writeText(text); el.textContent = '已复制 ✓'; setTimeout(() => { el.textContent = ''; }, 1800); }
      catch { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); el.textContent = '已复制 ✓'; setTimeout(() => { el.textContent = ''; }, 1800); }
    };
    $('#rtCopy').addEventListener('click', () => { if ($('#rtOutput').value) copy($('#rtOutput').value, $('#rtStatus')); });
    $('#tplCopy').addEventListener('click', () => {
      const btn = $('#tplCopy'); copy($('#partnerTpl').textContent, { set textContent(v) { btn.textContent = v || '复制合作模板'; } });
    });
  }

  function initMail() {
    const to = 'ceo@fastmesh.dev';
    const memberSub = encodeURIComponent('首批体验官申请 · FastMesh 算力社区');
    const memberBody = encodeURIComponent('你好，我申请成为 FastMesh 算力社区首批体验官。\n\n称呼 / X 或 TG 账号：\n目前手里的账号/额度类型（Gemini / Claude / GCP / 其他）：\n每天可跑的用量规模：\n希望优先获得哪个平台的上号名额：\n收款方式（币安 UID / 欧易 UID / 钱包地址网络）：\n\n（请勿在邮件中发送密码、密钥或完整账号凭据）');
    $('#mailMember').href = `mailto:${to}?subject=${memberSub}&body=${memberBody}`;
    const pSub = encodeURIComponent('平台合作申请 · FastMesh 算力社区');
    const pBody = encodeURIComponent('平台名称及工作台网址：\n支持模型及套餐档位：\n计价单位、单价与生效时间：\n结算周期（如 T+1）及统计时区：\n首批供号数量与对账导出方式：\n异常与风控停用复核渠道：\n\n（请勿附带密码、密钥或敏感信息）');
    $('#mailPartner').href = `mailto:${to}?subject=${pSub}&body=${pBody}`;
  }

  async function main() {
    initRT(); initMail();
    try {
      const res = await fetch('data/state.json?t=' + Date.now(), {cache: 'no-store'});
      if (!res.ok) throw new Error('HTTP ' + res.status);
      STATE = await res.json();
    } catch (err) {
      $('#marketRows').innerHTML = '<div class="loading">行情数据暂时无法读取，请稍后刷新。</div>';
      $('#heroMeta').textContent = '行情数据暂时无法读取：' + err.message;
      return;
    }
    const st = STATE;
    renderHero(st); renderMarket(st); renderHistory(st); renderRules(st); initCalc(st);
    $$('#familyTabs button').forEach(b => b.addEventListener('click', () => { $$('#familyTabs button').forEach(x => x.classList.remove('active')); b.classList.add('active'); ui.family = b.dataset.family; renderMarket(st); }));
    $('#search').addEventListener('input', e => { ui.q = e.target.value; renderMarket(st); });
  }
  document.addEventListener('DOMContentLoaded', main);
})();
