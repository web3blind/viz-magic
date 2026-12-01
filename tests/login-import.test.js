'use strict';
// Exercise the real screen handlers with controlled DOM/file/network boundaries.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../app');
const key = '5' + 'A'.repeat(50); // Deliberately synthetic; checksum tested in browser QA.
function fixture(lang) {
    const nodes = {}, readers = [], calls = [], events = [];
    function node(id) {
        return { id, value: '', type: id === 'login-key' ? 'password' : '', textContent: '', disabled: false,
            listeners: {}, classList: { contains: () => true },
            addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); },
            focus() { nodes.focused = id; },
            getAttribute(name) { return this[name]; }, setAttribute(name, value) { this[name] = value; },
            fire(name) { for (const fn of this.listeners[name] || []) fn.call(this, { preventDefault() {} }); }
        };
    }
    const screen = node('screen-login'); nodes['screen-login'] = screen;
    Object.defineProperty(screen, 'innerHTML', { set(html) {
        for (const id of html.matchAll(/\bid="([^"]+)"/g)) nodes[id[1]] = node(id[1]);
        screen.html = html;
    }});
    function Reader() { readers.push(this); }
    Reader.prototype.readAsText = function(file) { this.file = file; };
    const ctx = vm.createContext({ FileReader: Reader, navigator: {}, SoundManager: { play() {} },
        Helpers: { $: id => nodes[id], t: name => ctx[lang === 'ru' ? 'LangRU' : 'LangEN'][name], EventBus: { emit: (name, data) => events.push({ name, data }) } },
        VizAccount: { login: (account, secret, cb) => { calls.push({ account, key: secret }); cb(null, { synthetic: true }); } },
        viz: { utils: { validateAccountName: name => !/^[a-z][a-z0-9-]{2,15}$/.test(name) }, auth: { wifToPublic: value => { if (value !== key) throw Error('bad checksum'); return 'synthetic-public'; } } }
    });
    vm.runInContext(fs.readFileSync(path.join(root, 'js/i18n/' + lang + '.js'), 'utf8'), ctx);
    vm.runInContext(fs.readFileSync(path.join(root, 'js/ui/screens/login.js'), 'utf8'), ctx);
    ctx.LoginScreen.render();
    function select(text, opts = {}) {
        nodes['login-import'].files = [{ size: Buffer.byteLength(text), type: 'text/plain', ...opts }];
        nodes['login-import'].fire('change');
    }
    function finish(text, reader = readers.at(-1)) { reader.result = text; reader.onload(); }
    return { ctx, nodes, readers, calls, events, select, finish };
}
const good = 'VIZ registration\r\nAccount: synthetic-player\r\nMaster: NOT-A-SECRET-MASTER\r\nActive: NOT-A-SECRET-ACTIVE\r\nRegular: ' + key + '\r\nMemo: NOT-A-SECRET-MEMO\r\n';
for (const lang of ['ru', 'en']) {
    const f = fixture(lang), n = f.nodes;
    assert.match(n['screen-login'].html, /aria-describedby="login-import-help"/);
    f.select(good); f.finish(good);
    assert.equal(n['login-account'].value, 'synthetic-player'); assert.equal(n['login-key'].value, key);
    assert.equal(n['login-key'].type, 'password'); assert.equal(n['login-import'].value, '');
    assert.equal(f.calls.length, 0); assert.equal(n.focused, 'btn-login');
    for (const bad of [good + 'Account: duplicate\n', good + 'Regular: ' + key, good.replace('Regular:', 'Active:'), good.replace(key, key.slice(0, -1) + 'B'), good.replace('synthetic-player', '../invalid'), good + '\u0000', '<html>wrong format</html>']) {
        f.select(bad); f.finish(bad);
        assert.ok(n['login-error'].textContent); assert.equal(n['login-account'].value, 'synthetic-player');
        assert.equal(n['login-key'].value, key); assert.ok(!n['login-error'].textContent.includes(key));
    }
    for (const opts of [{ size: 16385 }, { size: 0 }, { type: 'application/pdf' }]) {
        const count = f.readers.length; f.select(good, opts);
        assert.equal(f.readers.length, count); assert.ok(n['login-error'].textContent);
    }
    f.select(good, { type: '' }); f.finish(good); assert.equal(n['login-error'].textContent, '');
    f.select(good); n['login-account'].value = 'manual-player'; n['login-form'].fire('input'); f.finish(good);
    assert.equal(n['login-account'].value, 'manual-player');
    f.select(good); const stale = f.readers.at(-1); f.ctx.LoginScreen.render(); f.finish(good, stale);
    assert.equal(n['login-account'].value, '');
    f.select(good); f.readers.at(-1).onerror(); assert.ok(n['login-error'].textContent);
    f.select(good); f.finish(good); n['btn-login-toggle-key'].fire('click'); assert.equal(n['login-key'].type, 'text');
    n['btn-login-toggle-key'].fire('click'); assert.equal(n['login-key'].type, 'password');
    n['login-form'].fire('submit'); assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].account, 'synthetic-player'); assert.equal(f.calls[0].key, key);
    assert.equal(f.events[0].name, 'account_login_complete'); assert.equal(f.events[0].data.user, 'synthetic-player');
    n['login-account'].value = '@manual-player'; n['login-form'].fire('submit'); assert.equal(f.calls[1].account, 'manual-player');
    assert.ok(!JSON.stringify(f.calls).includes('NOT-A-SECRET-MASTER'));
    console.log('PASS ' + lang + ': real screen handlers, bounded/atomic import, stale callbacks, explicit/manual submit, masked key and completion event');
}
async function clipboardRaces() {
    const f = fixture('en'), n = f.nodes;
    let resolve;
    f.ctx.navigator.clipboard = { readText: () => new Promise(r => { resolve = r; }) };
    n['btn-login-paste-key'].fire('click');
    f.select(good); f.finish(good); resolve('stale-clipboard');
    await new Promise(r => setImmediate(r));
    assert.equal(n['login-key'].value, key, 'old clipboard cannot overwrite imported key');
    n['btn-login-paste-key'].fire('click'); resolve(key);
    await new Promise(r => setImmediate(r));
    assert.equal(n['login-key'].value, key, 'normal clipboard still works');
    n['btn-login-paste-key'].fire('click');
    n['login-key'].value = 'manual'; n['login-form'].fire('input'); resolve('stale');
    await new Promise(r => setImmediate(r));
    assert.equal(n['login-key'].value, 'manual');
    console.log('PASS clipboard/import/manual-edit races and ordinary paste');
}
clipboardRaces().catch(e => { console.error(e); process.exitCode = 1; });
