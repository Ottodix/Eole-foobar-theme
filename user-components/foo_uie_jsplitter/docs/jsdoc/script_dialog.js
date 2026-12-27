/**
 * Callback invoked when a {@link ScriptDialog} receives a message.
 * @callback ScriptDialogMessageCallback
 * @param {MessageEvent} event The received message event.
 */

/**
 * Native modal script window created by {@link utils.ShowScriptDialog}.
 *
 * <p>A script dialog is a native Windows window containing a JSplitter panel. Its script can use the usual panel API, including drawing, input callbacks, timers, {@link http} and Workers.</p>
 *
 * <p>While the dialog is open, user input to its owner window is blocked. Other panel scripts continue to run, receive callbacks and repaint.</p>
 *
 * <h3>Quick start</h3>
 *
 * <p>Call {@link utils.ShowScriptDialog} from an ordinary panel. As with {@link Worker}, the first argument can be script source text or an object containing a file path.</p>
 *
 * ```js
 * utils.ShowScriptDialog(source, title, width, height, data = undefined,
 *     resizable = false, x = undefined, y = undefined);
 * ```
 *
 * <p>The following in-memory example paints a message and returns a value when clicked.</p>
 *
 * ```js
 * const dialog = utils.ShowScriptDialog(`
 *     const font = gdi.Font('Segoe UI', 14, 0);
 *     function on_paint(gr) {
 *         gr.FillSolidRect(0, 0, window.Width, window.Height, 0xff202020);
 *         gr.DrawString(window.Dialog.data.text, font, 0xffffffff,
 *             12, 12, Math.max(1, window.Width - 24), 32);
 *     }
 *     function on_mouse_lbtn_up() {
 *         window.Dialog.close({ accepted: true });
 *     }
 * `, 'Example', 360, 100, { text: 'Click to close' });
 *
 * dialog.closed.then(result => console.log(result), error => console.log(error));
 * ```
 *
 * <p>For a larger dialog, use a separate script file:</p>
 *
 * ```js
 * const dialog = utils.ShowScriptDialog(
 *     { file: 'dialogs/settings.js' }, 'Settings', 640, 480, settings
 * );
 * ```
 *
 * <p>Relative file paths are resolved in the same way as {@link Worker} source files. A string is treated as JavaScript code, not a file path. Dialog scripts must be classic scripts, not ES Modules.</p>
 *
 * <h3>Opening a dialog</h3>
 *
 * <p>The <b>width</b> and <b>height</b> arguments specify the client area in pixels, excluding the window frame and title bar.</p>
 * <p>By default the window is centered over the main foobar2000 window (or the top-level window containing the calling panel if different). The optional <b>x</b> and <b>y</b> arguments are screen-pixel coordinates of the outer window's upper-left corner. Omit either coordinate to center on that axis.</p>
 *
 * <h3>Accessing the dialog</h3>
 *
 * <p>The calling panel receives a {@link ScriptDialog} object from {@link utils.ShowScriptDialog ShowScriptDialog}. Inside the dialog script, use {@link window.Dialog}. Both objects provide {@link ScriptDialog#postMessage postMessage}, {@link ScriptDialog#onmessage onmessage} and {@link ScriptDialog#close close}.</p>
 * <p>The calling panel uses {@link ScriptDialog#closed closed} to receive the result when the window closes. The dialog uses {@link ScriptDialog#data data} to read its initial data. This data is a separate copy of the value passed to {@link utils.ShowScriptDialog ShowScriptDialog} and is available as soon as the dialog script starts. In an ordinary panel, {@link window.Dialog} is null.</p>
 *
 * <h3>Applying settings while the dialog is open</h3>
 *
 * <p>Use {@link ScriptDialog#postMessage postMessage} to apply settings without closing the dialog, and {@link ScriptDialog#close close} to return the final settings.</p>
 *
 * ```js
 * // CALLING PANEL
 * const dialog = utils.ShowScriptDialog({ file: 'settings.js' },
 *     'Settings', 640, 480, settings);
 *
 * dialog.onmessage = event => {
 *     const message = event.data;
 *     if (message.type === 'apply') {
 *         applySettings(message.settings);
 *         window.Repaint();
 *     }
 * };
 *
 * dialog.closed.then(result => {
 *     if (result !== undefined) applySettings(result);
 * }, error => console.log(error));
 * ```
 *
 * ```js
 * // DIALOG PANEL (settings.js)
 * const dialog = window.Dialog;
 * const draft = dialog.data;
 *
 * function apply() {
 *     dialog.postMessage({ type: 'apply', settings: draft });
 * }
 *
 * function ok() {
 *     dialog.close(draft);
 * }
 *
 * function cancel() {
 *     dialog.close();
 * }
 * ```
 *
 * <p>Apply, Reset, OK and Cancel are implemented by the script. In this example, Cancel discards only changes made since the last Apply. JSplitter does not save settings or undo changes automatically.</p>
 *
 * <h3>Messages and structured clone</h3>
 *
 * <p>The calling panel and the dialog can exchange messages privately using {@link ScriptDialog#postMessage postMessage} and {@link ScriptDialog#onmessage onmessage}. As with {@link BroadcastChannel}, each message is copied when sent and delivered asynchronously.</p>
 * <p>The receiver gets a {@link MessageEvent} with the payload in {@link MessageEvent#data MessageEvent.data}. The value of {@link MessageEvent#direction MessageEvent.direction} is <b>dialog</b>. The callback's <b>this</b>, {@link Event#target Event.target} and {@link Event#currentTarget Event.currentTarget} refer to the receiving {@link ScriptDialog} object during the callback.</p>
 * <p>Messages are delivered in the order they were sent in each direction. You can send messages immediately after calling {@link utils.ShowScriptDialog ShowScriptDialog}; they will be delivered after the dialog script has initialized. Set {@link ScriptDialog#onmessage onmessage} before expecting any messages, since messages delivered without a handler are discarded.</p>
 * <p>Initial data, messages and return values can contain structured-clone values such as objects, arrays, maps, sets and typed arrays. Functions cannot be copied. Supported JSplitter objects can also be copied using the same rules as {@link Worker}. Transfer lists are not supported.</p>
 * <p>A dialog starts in GDI mode. D2D bitmaps and brushes cannot be passed as initial data. Send them using {@link ScriptDialog#postMessage postMessage} after the receiving panel has enabled Direct2D (set {@link window.DrawMode} to <b>1</b>).</p>
 * <p>If a value cannot be serialized, {@link ScriptDialog#postMessage postMessage} throws an exception. If a message cannot be reconstructed, it is discarded and an error is logged to the console. Exceptions in {@link ScriptDialog#onmessage onmessage} are also logged to the console. Neither of these receiving-side errors stops the script. There is no separate <b>onmessageerror</b> handler.</p>
 *
 * <h3>Closing a dialog</h3>
 *
 * <p>{@link utils.ShowScriptDialog ShowScriptDialog} returns immediately. The window opens asynchronously, so the calling script can set up its message handler and {@link ScriptDialog#closed closed} Promise without waiting for the window to close.</p>
 * <p>Either panel can request closure using {@link ScriptDialog#close close}. The current callback can finish normally. Only the dialog itself can return a result, using {@link ScriptDialog#close close} on {@link window.Dialog} with <b>result</b>.</p>
 * <p>The {@link ScriptDialog#closed closed} Promise resolves after the dialog has closed, with the returned result or undefined if no result was supplied. Messages sent by the dialog before a normal close are delivered to the calling panel before {@link ScriptDialog#closed closed} resolves. If the dialog cannot be created or its script fails, {@link ScriptDialog#closed closed} rejects. Invalid arguments may throw directly from {@link utils.ShowScriptDialog ShowScriptDialog}.</p>
 * <p>You can close a dialog before its window opens. Repeated calls to {@link ScriptDialog#close close} are harmless, but {@link ScriptDialog#postMessage postMessage} throws once closing has been requested. Messages still waiting to be delivered to the dialog are discarded.</p>
 * <p>The dialog also closes if its calling panel is unloaded or reloaded, or if the dialog script calls {@link window.Reload}. Its timers, Workers and other script resources are released automatically.</p>
 *
 * <h3>Editing and debugging a dialog</h3>
 *
 * <p>A dialog is configured by the calling script, so the full JSplitter panel menu is not available. Custom context menus created with {@link window.CreatePopupMenu} work as usual.</p>
 * <p>Hold <b>Shift+Win</b> and right-click inside the dialog to access <b>Reload</b> and <b>Edit panel script...</b>. Use <b>Apply</b> in the editor to test changes without closing the window. Changes to a file script are saved to its file. Changes to an in-memory script last only until the dialog closes and do not modify the calling script.</p>
 * <p>Both the Reload command in the context menu and the Apply button in the script editor restart the dialog script without closing the dialog window. The window retains its position and size, and the calling panel keeps its {@link ScriptDialog} object. Its {@link ScriptDialog#closed closed} Promise remains pending.</p>
 * <p>The restarted script receives a new copy of the original initial data. Its previous timers and Workers are released, and pending messages are discarded.</p>
 * <p>If the restarted script fails, the window stays open so you can correct the code and apply it again. The calling panel cannot send messages to the failed script until it runs successfully. A request to close the dialog while its editor is open takes effect after the editor closes.</p>
 * <p>Unlike Reload from the menu, calling {@link window.Reload} in the dialog script closes the dialog.</p>
 *
 * <h3>Temporary panel properties</h3>
 *
 * <p>Use {@link window.GetProperty} and {@link window.SetProperty} as in any other panel. Dialog properties are independent of the calling panel's properties and survive Apply and Reload from the debug menu. They are discarded when the dialog closes. To save settings permanently, send them to the calling panel or return them as a close result and let the calling panel save them.</p>
 *
 * <h3>Keyboard handling and nested native dialogs</h3>
 *
 * <p>The system close button and Alt+F4 close the window without a result. Escape and Enter do not automatically close or accept it; the script decides how to handle them, for example:</p>
 *
 * ```js
 * function on_key_down(vkey) {
 *     if (vkey === 0x1b) window.Dialog.close(); // Escape
 * }
 * ```
 *
 * <p>You can open native pickers and HTML dialogs from a script dialog. Pass {@link window.ID} as the owner where required.</p>
 *
 * <h3>Current scope</h3>
 *
 * <p>Only one script dialog can be opening or open at a time. Calling {@link utils.ShowScriptDialog ShowScriptDialog} again before it closes throws an exception. Modeless windows are not supported.</p>
 *
 * <h3>Sample</h3>
 * <p>Load <b>Script Dialog.js</b> into an ordinary panel and open Settings. The separate child script changes the preview's text size, accent and detail visibility. Apply sends settings without closing the window and receives an acknowledgment; OK returns the final value, and Cancel discards unsubmitted changes.</p>
 *
 * @class
 * @hideconstructor
 * @sourceFile ../../component/samples/basic/Script Dialog.js
 * @sourceFile ../../component/samples/basic/script_dialog/Settings.js
 * @see {@link utils.ShowScriptDialog}
 * @see {@link window.Dialog}
 * @see {@link BroadcastChannel}
 * @see {@link Worker}
 * @see {@link MessageEvent}
 */
function ScriptDialog() {
    /**
     * Handler invoked asynchronously for messages from the other panel. Defaults to null.
     * @type {?ScriptDialogMessageCallback}
     */
    this.onmessage = null;

    /**
     * A copy of the initial data supplied to {@link utils.ShowScriptDialog ShowScriptDialog}. Available only inside the dialog through {@link window.Dialog}. Apply and Reload from the debug menu restore a copy of the original value.
     * @type {*}
     * @readonly
     */
    this.data = undefined;

    /**
     * Promise available on the calling panel's {@link ScriptDialog} object.
     * Resolves after the dialog closes, with its returned result or undefined. Rejects on creation or fatal script errors. Apply and Reload from the debug menu do not settle the Promise, even if the restarted script fails.
     * @type {Promise}
     * @readonly
     */
    this.closed = null;

    /**
     * Send a copy of a value asynchronously to the other panel. The argument is required; undefined is a valid value.
     * @param {*} data The message value.
     * @throws {Error} If the argument is missing, the value cannot be cloned, the dialog is closing or closed, or its script has failed during Apply or menu Reload.
     */
    this.postMessage = function (data) {};

    /**
     * Close the dialog asynchronously. When called inside the dialog, the optional <b>result</b> is copied and returned through the calling panel's {@link ScriptDialog#closed closed} Promise. When called by the calling panel, the argument is ignored.
     * @param {*} [result] Result to return from inside the dialog. Omit to resolve {@link ScriptDialog#closed closed} with undefined.
     * @throws {Error} If the child result cannot be cloned.
     */
    this.close = function (result) {};
}

/**
 * Create a native modal window containing a JSplitter script panel. Returns a handle immediately; the window is opened asynchronously. See {@link ScriptDialog} for messaging, lifetime and usage examples.
 * @memberof utils
 * @param {(string|Object)} source JavaScript source text or a file descriptor such as { file: 'dialogs/settings.js' }. Uses Worker source-file resolution rules.
 * @param {string} title Native window title.
 * @param {number} width Client width in pixels (integer from 1 to 32767).
 * @param {number} height Client height in pixels (integer from 1 to 32767).
 * @param {*} [data] Initial structured-clone value, available through {@link ScriptDialog#data ScriptDialog.data} on {@link window.Dialog} inside the <b>source</b> script.
 * @param {boolean} [resizable=false] Allow resizing the native window.
 * @param {number} [x] Screen x coordinate of the outer window. If omitted, null or undefined, the dialog is centered horizontally over the main foobar2000 window (or the calling panel's top-level window if different).
 * @param {number} [y] Screen y coordinate of the outer window. If omitted, null or undefined, the dialog is centered vertically over the main foobar2000 window (or the calling panel's top-level window if different).
 * @returns {ScriptDialog} Dialog object for the calling panel.
 * @throws {Error} If a script dialog is already open or pending, the input is invalid, the source file cannot be resolved, or initial data cannot be cloned.
 * @sourceFile ../../component/samples/basic/Script Dialog.js
 * @see {@link ScriptDialog}
 */
function ShowScriptDialog(source, title, width, height, data, resizable, x, y) {}

/**
 * The {@link ScriptDialog} object available inside a script dialog; null in ordinary panels.
 * @memberof window
 * @type {?ScriptDialog}
 * @readonly
 * @see {@link ScriptDialog}
 */
const Dialog = null;
