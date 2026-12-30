// Saving. Everything lives in one table in your Supabase account, public.cap7: a row per thing, with
// list, id and data. If js/config.js is empty, it stays in this browser instead.
// What hasn't reached the account yet is kept in the browser and sent again, so losing the connection
// in the middle of a set of questions loses nothing.
const LISTS = ['chapters', 'cards', 'days', 'work', 'mocks', 'settings'];

const Store = (() => {
  const data = Object.fromEntries(LISTS.map(list => [list, {}]));
  const read = key => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private window */ } };
  const LOCAL = 'cap7:data';
  // The database gives the keys back in its own order, so they're sorted before comparing
  const flat = x => JSON.stringify(x, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
  let sb = null, keep = '', waiting = {}, timer, sending = false, newest = '', changed = () => {}, status = () => {};

  const apply = (list, id, row) => { if (!data[list]) return; if (row) data[list][id] = row; else delete data[list][id]; };

  function put(list, id, row) {
    apply(list, id, row);
    if (!sb) return write(LOCAL, data);
    waiting[list + '/' + id] = row || null;
    write(keep, waiting);
    clearTimeout(timer); timer = setTimeout(send, 400);
  }

  async function send() {
    if (sending || !Object.keys(waiting).length) return;
    sending = true;
    const batch = { ...waiting }, rows = [], gone = [];
    for (const [key, row] of Object.entries(batch)) {
      const cut = key.indexOf('/'), list = key.slice(0, cut), id = key.slice(cut + 1);
      if (row) rows.push({ list, id, data: row }); else gone.push([list, id]);
    }
    let ok = true;
    try {
      if (rows.length) { const { error } = await sb.from('cap7').upsert(rows, { onConflict: 'owner,list,id' }); if (error) throw error; }
      for (const [list, id] of gone) { const { error } = await sb.from('cap7').delete().eq('list', list).eq('id', id); if (error) throw error; }
      for (const key in batch) if (waiting[key] === batch[key]) delete waiting[key];
      write(keep, waiting);
    } catch { ok = false; }
    sending = false;
    status(ok);
    if (Object.keys(waiting).length) { clearTimeout(timer); timer = setTimeout(send, ok ? 400 : 15000); }
  }

  // Everything the first time, and after that only what's new: Claude marking your French, or another computer
  async function fetchNew() {
    let news = false;
    for (let from = 0; ; from += 1000) { // the API hands out at most 1000 rows at a time
      let ask = sb.from('cap7').select('list,id,data,updated_at');
      if (newest) ask = ask.gt('updated_at', newest);
      const { data: rows, error } = await ask.order('updated_at').order('list').order('id').range(from, from + 999);
      if (error) throw error;
      for (const r of rows) {
        if (waiting[r.list + '/' + r.id] === undefined && flat(data[r.list]?.[r.id]) !== flat(r.data)) { apply(r.list, r.id, r.data); news = true; }
      }
      if (rows.length < 1000) { if (rows.length) newest = rows.at(-1).updated_at; return news; }
    }
  }
  const look = async () => { if (document.visibilityState !== 'visible' || !sb) return; send(); try { if (await fetchNew()) changed(); } catch { /* next time */ } };

  async function open(client, user) {
    sb = client; keep = 'cap7:waiting:' + user.id; waiting = read(keep);
    await fetchNew();
    for (const [key, row] of Object.entries(waiting)) apply(key.slice(0, key.indexOf('/')), key.slice(key.indexOf('/') + 1), row);
    send();
    document.addEventListener('visibilitychange', look); addEventListener('online', look); setInterval(look, 60000);
  }

  return {
    data, put,
    onChange: fn => { changed = fn; }, onStatus: fn => { status = fn; },
    // Ready to use, or {signIn} when nobody is signed in. Signing in to Dash counts: it's the same account on the same site.
    async start() {
      if (!ACCOUNT.url) { const mine = read(LOCAL); for (const list of LISTS) Object.assign(data[list], mine[list]); return {}; }
      await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: 'lib/supabase.js?v=1', onload: ok, onerror: no })));
      const client = window.supabase.createClient(ACCOUNT.url, ACCOUNT.key);
      const { data: now } = await client.auth.getSession();
      if (now.session) { await open(client, now.session.user); return {}; }
      return { signIn: async (email, password) => {
        const { data: done, error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await open(client, done.user);
      } };
    },
    signOut: async () => { await sb?.auth.signOut(); location.reload(); },
    get account() { return !!sb; },
    // Ticks French in Dash for that day. It looks for a daily task called French, or with TEF in its name.
    async tickDash(date) {
      if (!sb) return false;
      try {
        const { data: tasks } = await sb.from('items').select('id,data').eq('list', 'activities');
        const task = tasks?.find(t => !t.data.once && /french|fran[cç]ais|\btef\b/i.test(t.data.name || ''));
        if (!task) return false;
        const { error } = await sb.rpc('merge_item', { p_list: 'days', p_id: date, p_data: { date, done: { [task.id]: true } } });
        return !error;
      } catch { return false; }
    }
  };
})();
