/**
 * Viz Magic — Login Screen
 * For existing VIZ account holders
 */
var LoginScreen = (function() {
    'use strict';

    function render() {
        var t = Helpers.t;
        var el = Helpers.$('screen-login');
        if (!el) return;

        el.innerHTML =
            '<div class="screen-content login-screen">' +
                '<h1>' + t('login_title') + '</h1>' +
                '<p class="login-subtitle">' + t('login_subtitle') + '</p>' +
                '<form id="login-form" class="login-form">' +
                    '<div class="form-group">' +
                        '<label for="login-account">' + t('login_account_label') + '</label>' +
                        '<input type="text" id="login-account" class="input-field" ' +
                            'placeholder="' + t('login_account_placeholder') + '" ' +
                            'autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" ' +
                            'aria-label="' + t('login_account_label') + '">' +
                    '</div>' +
                    '<div class="form-group">' +
                        '<label for="login-key">' + t('login_key_label') + '</label>' +
                        '<input type="password" id="login-key" class="input-field" ' +
                            'placeholder="' + t('login_key_placeholder') + '" ' +
                            'autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" ' +
                            'aria-describedby="login-key-help" aria-label="' + t('login_key_label') + '">' +
                        '<p id="login-key-help">' + t('login_key_help') + '</p>' +
                        '<div class="login-key-actions" aria-label="' + t('login_key_actions') + '">' +
                            '<button type="button" class="btn btn-secondary btn-sm" id="btn-login-paste-key">' + t('login_paste_key') + '</button>' +
                            '<button type="button" class="btn btn-secondary btn-sm" id="btn-login-toggle-key">' + t('login_show_key') + '</button>' +
                        '</div>' +
                    '</div>' +
                    '<div class="form-group">' +
                        '<label for="login-import">' + t('login_import_label') + '</label>' +
                        '<input type="file" id="login-import" class="input-field" accept=".txt,text/plain" aria-describedby="login-import-help">' +
                        '<p id="login-import-help">' + t('login_import_help') + '</p>' +
                    '</div>' +
                    '<details class="login-help">' +
                        '<summary>' + t('login_keyboard_help') + '</summary>' +
                        '<p>' + t('login_keyboard_help_text') + '</p>' +
                    '</details>' +
                    '<div id="login-error" class="error-message" role="alert" aria-live="assertive"></div>' +
                    '<div id="login-status" class="login-status" aria-live="polite"></div>' +
                    '<button type="submit" class="btn btn-primary btn-large" id="btn-login">' +
                        t('login_button') +
                    '</button>' +
                '</form>' +
                '<p class="login-subtitle"><a href="https://start.viz.world" target="_blank" rel="noopener noreferrer">' + t('login_register_action') + '</a>. ' + t('login_register_hint') + '</p>' +
                '<p class="login-back">' +
                    '<a href="#" id="btn-login-back">' + t('login_back') + '</a>' +
                '</p>' +
            '</div>';

        var form = Helpers.$('login-form');
        var revision = 0;
        function current(version) {
            return version === revision && form === Helpers.$('login-form') &&
                el.classList.contains('active');
        }
        // Ignore an asynchronous read after manual edits, submit, navigation or re-render.
        form.addEventListener('input', function() { revision++; });
        form.addEventListener('submit', function() { revision++; });
        var picker = Helpers.$('login-import');
        picker.addEventListener('change', function() {
            var version = ++revision;
            var file = picker.files && picker.files[0];
            picker.value = '';
            if (!file) return;
            var errorEl = Helpers.$('login-error');
            var statusEl = Helpers.$('login-status');
            errorEl.textContent = '';
            statusEl.textContent = '';
            if (file.size === 0 || file.size > 16384 || (file.type && file.type !== 'text/plain')) {
                errorEl.textContent = t('login_import_error');
                return;
            }
            var reader = new FileReader();
            reader.onerror = function() {
                if (current(version)) errorEl.textContent = t('login_import_error');
            };
            reader.onload = function() {
                if (!current(version)) return;
                var parsed = _parseRegistration(reader.result);
                if (!parsed) {
                    errorEl.textContent = t('login_import_error');
                    return;
                }
                Helpers.$('login-account').value = parsed.account;
                var keyInput = Helpers.$('login-key');
                keyInput.type = 'password';
                keyInput.value = parsed.key;
                Helpers.$('btn-login-toggle-key').textContent = t('login_show_key');
                statusEl.textContent = t('login_import_ready');
                Helpers.$('btn-login').focus();
            };
            reader.readAsText(file, 'UTF-8');
        });
        form.addEventListener('submit', function(e) {
            e.preventDefault();
            _doLogin();
        });

        Helpers.$('btn-login-back').addEventListener('click', function(e) {
            e.preventDefault();
            revision++;
            SoundManager.play('tap');
            Helpers.EventBus.emit('navigate', 'landing');
        });

        Helpers.$('btn-login-toggle-key').addEventListener('click', function() {
            var keyInput = Helpers.$('login-key');
            var showing = keyInput.getAttribute('type') === 'text';
            keyInput.setAttribute('type', showing ? 'password' : 'text');
            this.textContent = showing ? t('login_show_key') : t('login_hide_key');
            keyInput.focus();
        });

        Helpers.$('btn-login-paste-key').addEventListener('click', function() {
            var version = ++revision;
            var keyInput = Helpers.$('login-key');
            var errorEl = Helpers.$('login-error');
            if (!navigator.clipboard || !navigator.clipboard.readText) {
                errorEl.textContent = t('login_clipboard_unavailable');
                keyInput.focus();
                return;
            }
            navigator.clipboard.readText().then(function(text) {
                if (!current(version)) return;
                keyInput.value = (text || '').trim();
                keyInput.focus();
            }).catch(function() {
                if (!current(version)) return;
                errorEl.textContent = t('login_clipboard_unavailable');
                keyInput.focus();
            });
        });
    }

    // Parse the public registrar's bounded ASCII export, never retaining other roles.
    // WIF checksum validation is local; chain authority is still checked only on Login.
    function _parseRegistration(text) {
        if (typeof text !== 'string' || text.length > 16384) return null;
        text = text.replace(/^\uFEFF/, '');
        if (/[^\x09\x0A\x0D\x20-\x7E]/.test(text)) return null;
        var lines = text.trim().split(/\r?\n/);
        if (lines.shift() !== 'VIZ registration') return null;
        var seen = {};
        var account = '';
        var key = '';
        for (var i = 0; i < lines.length; i++) {
            var match = /^(Account|Master|Active|Regular|Memo): ([^\r\n]+)$/.exec(lines[i]);
            if (!match || seen[match[1]]) return null;
            seen[match[1]] = true;
            if (match[1] === 'Account') account = match[2];
            if (match[1] === 'Regular') key = match[2];
        }
        if (viz.utils.validateAccountName(account) ||
            !/^5[1-9A-HJ-NP-Za-km-z]{50}$/.test(key)) return null;
        try { viz.auth.wifToPublic(key); } catch (e) { return null; }
        return { account: account, key: key };
    }

    function _doLogin() {
        var t = Helpers.t;
        var account = Helpers.$('login-account').value.trim().toLowerCase();
        var key = Helpers.$('login-key').value.trim();
        var errorEl = Helpers.$('login-error');
        var statusEl = Helpers.$('login-status');
        var btn = Helpers.$('btn-login');

        errorEl.textContent = '';
        statusEl.textContent = t('login_connecting');
        btn.disabled = true;

        if (account.charAt(0) === '@') account = account.substring(1);

        if (!account) {
            errorEl.textContent = t('error_no_mage_name');
            statusEl.textContent = '';
            btn.disabled = false;
            return;
        }
        if (!key) {
            errorEl.textContent = t('error_empty_key');
            statusEl.textContent = '';
            btn.disabled = false;
            return;
        }

        VizAccount.login(account, key, function(err, accountData) {
            btn.disabled = false;
            statusEl.textContent = '';

            if (err) {
                var msg = t('error_' + err.message) || t('error_generic');
                errorEl.textContent = msg;
                SoundManager.play('error');
                return;
            }

            SoundManager.play('success');
            SoundManager.play('tap');

            // Account metadata is a display/cache hint only. App rebuilds
            // authoritative progression before deciding on onboarding.
            Helpers.EventBus.emit('account_login_complete', { user: account, accountData: accountData });
        });
    }

    return { render: render };
})();
