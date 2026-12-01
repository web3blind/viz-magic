# Login and registration file import

Use your VIZ account name as **Login** and its private **Regular** key as **Key for login**. This remains VIZ authentication, not an ordinary password account. Master, Active and Memo keys are not login inputs.

Alternatively, select the `viz-registration.txt` downloaded by [VIZ registration](https://start.viz.world). The game fills Login and the masked Regular key; press **Enter the Realm** to sign in. Manual typing, clipboard paste and showing/hiding the key remain available.

The **Register** link opens the existing registration site in a new tab. Create an account there, save its registration file, then return to the game and select that file. Registration is not performed by the game.

## File handling

Import accepts the registrar's `VIZ registration` text format, with one `Account:` and one `Regular:` line, up to 16 KiB. Optional Master/Active/Memo lines are ignored, never copied into application state, logged, saved or uploaded. The bounded file is necessarily read transiently in browser memory. The file input is cleared after selection.

Import itself does not persist credentials or sign in. Explicit sign-in retains the existing game's session behavior. Invalid, duplicate, nontext or oversized files leave both fields unchanged. Keep your original backup safe: importing does not create recovery or a new backup.

## Development checks

Run `node tests/login-import.test.js` for real screen handlers with controlled DOM/file/account boundaries and synthetic nonsecret fixtures. These tests cover bounded and atomic imports, stale callbacks, masked keys, explicit/manual sign-in and the existing completion event. Browser validation additionally exercises the actual VIZ library, file reading, accessible labels and responsive layout. No real account or signing key is needed.
