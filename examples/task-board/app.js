/* SIC task board: read-only view of the SICEscrow contract on Base mainnet.
   No wallet, no keys, no backend. Only eth_call through a public RPC. */
(function () {
  'use strict';

  var cfg = window.SIC_BOARD_CONFIG;
  var params = new URLSearchParams(location.search);
  var rpcUrls = params.get('rpc') ? [params.get('rpc')].concat(cfg.rpcUrls) : cfg.rpcUrls.slice();

  var STATUS = ['None', 'Open', 'Assigned', 'Submitted', 'Disputed', 'Accepted', 'Refunded', 'Resolved', 'Cancelled'];
  var OPEN_STATUSES = { Open: true, Assigned: true, Submitted: true, Disputed: true };
  var SELECTORS = {
    nextTaskId: '0xfdc3d8d7',
    getTask: '0x1d65e77e',
    VERSION: '0xffa1ad74',
    feeBps: '0x24a9d853'
  };

  var state = { rpc: null, version: null, feeBps: null, tasks: [] };

  function pad32(hex) {
    return hex.replace(/^0x/, '').padStart(64, '0');
  }

  function word(data, i) {
    var body = data.replace(/^0x/, '');
    return body.slice(i * 64, (i + 1) * 64);
  }

  function toBigInt(wordHex) {
    return wordHex ? BigInt('0x' + wordHex) : 0n;
  }

  function addressFromWord(w) {
    return '0x' + w.slice(24);
  }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // One eth_call, retried on rate limits and transient errors.
  async function ethCall(to, data) {
    var lastErr = null;
    for (var attempt = 0; attempt <= cfg.maxRetries; attempt++) {
      try {
        var res = await fetch(state.rpc, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: to, data: data }, 'latest'] })
        });
        if (res.status === 429 || res.status >= 500) throw new Error('RPC answered HTTP ' + res.status);
        var json = await res.json();
        if (json.error) throw new Error(json.error.message || 'RPC error');
        return json.result;
      } catch (e) {
        lastErr = e;
        await sleep(400 * Math.pow(2, attempt));
      }
    }
    throw lastErr;
  }

  // Picks the first RPC that answers, remembering it for the rest of the session.
  async function pickRpc() {
    var errors = [];
    for (var i = 0; i < rpcUrls.length; i++) {
      try {
        state.rpc = rpcUrls[i];
        await ethCall(cfg.contract, SELECTORS.nextTaskId);
        return;
      } catch (e) {
        errors.push(rpcUrls[i] + ': ' + e.message);
      }
    }
    state.rpc = null;
    throw new Error('No RPC answered. Tried: ' + errors.join(' | '));
  }

  function decodeTask(id, data) {
    // getTask returns one struct: poster, worker, amount, deadline, postedAt, submittedAt,
    // feeBpsSnapshot, status, specHash, resultHash, disputeReasonHash (11 words for static fields).
    var body = data.replace(/^0x/, '');
    var w = function (i) { return body.slice(i * 64, (i + 1) * 64); };
    return {
      id: id,
      poster: addressFromWord(w(0)),
      worker: addressFromWord(w(1)),
      amount: toBigInt(w(2)),
      deadline: Number(toBigInt(w(3))),
      postedAt: Number(toBigInt(w(4))),
      submittedAt: Number(toBigInt(w(5))),
      status: STATUS[Number(toBigInt(w(7)))] || 'Unknown',
      specHash: '0x' + w(8)
    };
  }

  async function loadTasks() {
    var nextRaw = await ethCall(cfg.contract, SELECTORS.nextTaskId);
    var next = Number(toBigInt(nextRaw.replace(/^0x/, '')));
    var tasks = [];
    for (var start = 1; start < next; start += cfg.batchSize) {
      var ids = [];
      for (var id = start; id < Math.min(start + cfg.batchSize, next); id++) ids.push(id);
      for (var k = 0; k < ids.length; k++) {
        try {
          var raw = await ethCall(cfg.contract, SELECTORS.getTask + pad32(ids[k].toString(16)));
          tasks.push(decodeTask(ids[k], raw));
        } catch (e) {
          tasks.push({ id: ids[k], status: 'Unreadable (' + e.message + ')', error: true });
        }
      }
      if (start + cfg.batchSize < next) await sleep(cfg.pauseMs);
    }
    return tasks;
  }

  function usdc(amount) {
    var whole = amount / 1000000n;
    var frac = (amount % 1000000n).toString().padStart(6, '0').replace(/0+$/, '');
    return whole.toString() + (frac ? '.' + frac : '') + ' USDC';
  }

  function short(addr) {
    if (!addr || /^0x0{40}$/.test(addr)) return '—';
    return addr.slice(0, 6) + '…' + addr.slice(-4);
  }

  function deadlineText(ts) {
    if (!ts) return '—';
    var d = new Date(ts * 1000);
    var diff = d.getTime() - Date.now();
    var abs = Math.abs(diff);
    var unit = abs < 3600e3 ? Math.round(abs / 60e3) + ' min'
      : abs < 86400e3 ? Math.round(abs / 3600e3) + ' h'
      : Math.round(abs / 86400e3) + ' d';
    return d.toISOString().replace('.000Z', ' UTC') + ' (' + (diff >= 0 ? 'in ' : '') + unit + (diff < 0 ? ' ago' : '') + ')';
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function render() {
    var filter = document.getElementById('status').value;
    var tbody = document.querySelector('#tasks tbody');
    var shown = state.tasks.filter(function (t) { return filter === 'all' || t.status === filter; });
    tbody.innerHTML = shown.map(function (t) {
      var cls = OPEN_STATUSES[t.status] ? 'open' : 'done';
      return '<tr class="' + cls + '">' +
        '<td class="mono"><a href="' + cfg.explorer + '/address/' + cfg.contract + '" target="_blank" rel="noopener">#' + t.id + '</a></td>' +
        '<td><span class="badge ' + (cls === 'open' ? 'open' : '') + '">' + esc(t.status) + '</span></td>' +
        '<td>' + (t.error ? '—' : usdc(t.amount)) + '</td>' +
        '<td>' + (t.error ? '—' : esc(deadlineText(t.deadline)).replace(' UTC', '<span class="rel">UTC</span>')) + '</td>' +
        '<td class="mono" title="' + esc(t.poster || '') + '">' + esc(short(t.poster)) + '</td>' +
        '<td class="mono" title="' + esc(t.worker || '') + '">' + esc(short(t.worker)) + '</td>' +
        '<td class="mono">' + esc(t.specHash ? t.specHash.slice(0, 12) + '…' : '—') + '</td>' +
        '</tr>';
    }).join('');
    var open = state.tasks.filter(function (t) { return OPEN_STATUSES[t.status]; }).length;
    document.getElementById('summary').textContent =
      state.tasks.length + ' tasks · ' + open + ' open or in progress · ' + (state.tasks.length - open) + ' finished';
    document.getElementById('tasks').hidden = false;
    document.getElementById('loading').hidden = true;
  }

  function showError(e) {
    var box = document.getElementById('error');
    box.hidden = false;
    box.textContent = 'Could not read the contract right now: ' + e.message + '. Try Refresh in a moment, or open the page with ?rpc=<your RPC URL>.';
    document.getElementById('loading').hidden = true;
  }

  async function load() {
    document.getElementById('error').hidden = true;
    try {
      if (!state.rpc) await pickRpc();
      state.version = state.version || (await ethCall(cfg.contract, SELECTORS.VERSION));
      var fee = await ethCall(cfg.contract, SELECTORS.feeBps);
      state.feeBps = Number(toBigInt(fee.replace(/^0x/, '')));
      state.tasks = await loadTasks();
      var versionHex = state.version.replace(/^0x/, '');
      var len = Number(BigInt('0x' + versionHex.slice(64, 128)));
      var str = '';
      for (var i = 0; i * 64 < len; i++) {
        str += hexToAscii(versionHex.slice(128 + i * 64, 128 + (i + 1) * 64));
      }
      document.getElementById('version').textContent = str.slice(0, len);
      document.getElementById('fee').textContent = (state.feeBps / 100) + '%';
      var link = document.getElementById('contract');
      link.href = cfg.explorer + '/address/' + cfg.contract;
      link.textContent = cfg.contract;
      document.getElementById('updated').textContent = 'updated ' + new Date().toISOString().slice(11, 19) + ' UTC';
      render();
    } catch (e) {
      showError(e);
    }
  }

  function hexToAscii(h) {
    var s = '';
    for (var i = 0; i < h.length; i += 2) {
      var c = parseInt(h.slice(i, i + 2), 16);
      if (c) s += String.fromCharCode(c);
    }
    return s;
  }

  document.getElementById('refresh').addEventListener('click', load);
  document.getElementById('status').addEventListener('change', render);

  var sel = document.getElementById('status');
  STATUS.slice(1).forEach(function (s) {
    var o = document.createElement('option');
    o.value = s; o.textContent = s;
    sel.appendChild(o);
  });

  load();
})();
