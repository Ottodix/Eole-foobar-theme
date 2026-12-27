/** 
 * @module Callbacks 
 */

/*
 * !!! Do NOT include this whole file !!!
 *
 * Only copy those callbacks that you actually need.
 */

/**
 * Called when "Always On Top" state changes: from using the menu, Alt + A, {@link fb.AlwaysOnTop} and etc.
 * 
 * @memberof module:Callbacks
 * @param {boolean} state
 */
function on_always_on_top_changed(state) { }

/**
 * To receive this callback, include {@link module:Flags.DLGC_WANTCHARS DLGC_WANTCHARS} in {@link window.DlgCode}.<br>
 * See {@link module:Flags.DLGC_WANTCHARS DLGC_WANTCHARS}
 *
 * @memberof module:Callbacks
 * @param {number} code UTF16 encoded char
 */
function on_char(code) { }

/**
 * Called when the host interface reports a colour change. Read {@link window.IsDark}
 * here to update a cached palette. To use the current interface colours, call
 * {@link window.GetColourDUI} for Default UI or {@link window.GetColourCUI} for Columns UI.
 * 
 * @memberof module:Callbacks
 */
function on_colours_changed() { }

/**
 * Called when new records are appended to foobar2000 console log.<br>
 * Note: Can used with {@link console.GetLines} or {@link console.ClearBacklog}<br>
 * CAUTION: Don't call {@link console.log} in this callback
 * 
 * @memberof module:Callbacks
 */
function on_console_refresh() { }

/**
 * Called when "cursor follow playback" state is changed.
 *
 * @memberof module:Callbacks
 * @param {boolean} state current "cursor follow playback" value
 */
function on_cursor_follow_playback_changed(state) { }

/**
 * See {@link fb.DoDragDrop} documentation and 
 * @sourceFile ../../component/samples/basic/DragnDrop.js
 *
 * @memberof module:Callbacks
 * @param {DropTargetAction} action
 * @param {number} x
 * @param {number} y
 * @param {number} mask Mask for mouse callbacks, see flags like {@link module:Flags.MK_LBUTTON MK_LBUTTON}
 */
function on_drag_drop(action, x, y, mask) { }

/**
 * See {@link fb.DoDragDrop} documentation and 
 * @sourceFile ../../component/samples/basic/DragnDrop.js
 *
 * @memberof module:Callbacks
 * @param {DropTargetAction} action
 * @param {number} x
 * @param {number} y
 * @param {number} mask Mask for mouse callbacks, see flags like {@link module:Flags.MK_LBUTTON MK_LBUTTON}
 */
function on_drag_enter(action, x, y, mask) { }

/**
 * See {@link fb.DoDragDrop} documentation and 
 * @sourceFile ../../component/samples/basic/DragnDrop.js
 *
 * @memberof module:Callbacks
 */
function on_drag_leave() { }

/**
 * See {@link fb.DoDragDrop} documentation and 
 * @sourceFile ../../component/samples/basic/DragnDrop.js
 *
 * @memberof module:Callbacks
 * @param {DropTargetAction} action
 * @param {number} x
 * @param {number} y
 * @param {number} mask Mask for mouse callbacks, see flags like {@link module:Flags.MK_LBUTTON MK_LBUTTON}
 */
function on_drag_over(action, x, y, mask) { }

/**
 * Called when DSP preset changes.<br>
 * Note: this callback is only available in foobar2000 v1.4 and later.<br>
 * Note2: does not get called when presets are added or removed.
 *
 * @memberof module:Callbacks
 */
function on_dsp_preset_changed() { }

/**
 *  Called when the panel gets or loses focus.
 *
 * @memberof module:Callbacks
 * @param {boolean} is_focused New focus state
 */
function on_focus(is_focused) { }

/**
 * Called when fonts are changed via DUI or CUI preferences.
 * Note: you can retrieve fonts using {@link window.GetFontDUI} / {@link window.GetFontCUI}.
 * 
 * @memberof module:Callbacks
 */
function on_font_changed() { }

/**
 * Called when {@link utils.GetAlbumArtAsync} completes.<br>
 * If the panel script is unloaded before delivery, the result is discarded.
 *
 * @memberof module:Callbacks
 * @param {FbMetadbHandle} handle
 * @param {number} art_id See {@link module:Flags.AlbumArtId AlbumArtId} flags
 * @param {?GdiBitmap} image (or {@link D2DBitmap} if {@link window.DrawMode} == 1). Null on failure
 * @param {string} image_path path to image file (or music file if image is embedded)
 * @worker
 */
function on_get_album_art_done(handle, art_id, image, image_path) { }

/**
 * Called when an Input Method Editor (IME) starts composing temporary text for the focused panel.
 * This includes input methods such as Windows handwriting recognition and East Asian IMEs.<br>
 * <br>
 * The composition is not committed text: it may change or be cancelled before input is finalized.
 * Use {@link module:Callbacks.on_ime_update on_ime_update} to display the current temporary text.
 * Final committed characters are delivered separately through {@link module:Callbacks.on_char on_char}.<br>
 * <br>
 * The panel must have keyboard focus. Scripts implementing a text field should enable
 * <b>features.grab_focus</b> in {@link window.DefineScript}. For custom-drawn text fields, the script can use
 * {@link window.SetImePosition} whenever its insertion point moves so Windows can place IME UI nearby.
 *
 * @sourceFile ../../component/samples/basic/IME Input.js
 * @memberof module:Callbacks
 */
function on_ime_start() { }

/**
 * Called when the temporary text currently being composed by an Input Method Editor (IME) changes.<br>
 * <br>
 * The supplied <b>text</b> is a live preview, not committed input. It can grow, shrink, be replaced,
 * become empty, or be cancelled entirely before {@link module:Callbacks.on_ime_end on_ime_end}.
 * Do not append it permanently to your text buffer; committed characters are delivered through
 * {@link module:Callbacks.on_char on_char}.
 *
 * @sourceFile ../../component/samples/basic/IME Input.js
 * @memberof module:Callbacks
 * @param {string} text Current temporary IME text.
 * @param {number} cursor Cursor position within <b>text</b>.
 */
function on_ime_update(text, cursor) { }

/**
 * Called when the current Input Method Editor (IME) composition ends.<br>
 * <br>
 * This callback only reports that the active IME composition has ended. If the IME commits text,
 * the final characters are delivered separately through {@link module:Callbacks.on_char on_char};
 * if it ends without committing text, no corresponding character callbacks are generated.
 *
 * @sourceFile ../../component/samples/basic/IME Input.js
 * @memberof module:Callbacks
 */
function on_ime_end() { }

/**
 * Called when focused item in playlist has been changed.
 *
 * @memberof module:Callbacks
 * @param {number} playlistIndex
 * @param {number} from index of the previous focused item or -1 if there was no focused item.
 * @param {number} to index of the new focued item
 */
function on_item_focus_change(playlistIndex, from, to) { }

/**
 * Called when at least one minute of the track has been played or the track has reached
 * its end after at least 1/3 of it has been played through.
 *
 * @memberof module:Callbacks
 * @param {FbMetadbHandle} handle
 */
function on_item_played(handle) { }

/**
 * Requires "Grab focus" enabled in the Configuration window.<br>
 * To receive arrow keys, include {@link module:Flags.DLGC_WANTARROWS DLGC_WANTARROWS} in {@link window.DlgCode}.<br>
 * <br>
 * Note: keyboard shortcuts defined in the main preferences are always executed first
 * and are not passed to the callback.
 *
 * @memberof module:Callbacks
 * @param {number} vkey Virtual Key Code (for example {@link module:Flags.VK_LEFT VK_LEFT}), refer to {@link http://msdn.microsoft.com/en-us/library/ms927178.aspx}
 */
function on_key_down(vkey) { }

/**
 * Requires "Grab focus" enabled in the Configuration window.<br>
 * To receive arrow keys, include {@link module:Flags.DLGC_WANTARROWS DLGC_WANTARROWS} in {@link window.DlgCode}.
 *
 * @memberof module:Callbacks
 * @param {number} vkey Virtual Key Code (for example {@link module:Flags.VK_LEFT VK_LEFT}), refer to {@link http://msdn.microsoft.com/en-us/library/ms927178.aspx}
 */
function on_key_up(vkey) { }

/**
 * @memberof module:Callbacks
 * @param {FbMetadbHandleList} handle_list
 */
function on_library_items_added(handle_list) { }

/**
 * @memberof module:Callbacks
 * @param {FbMetadbHandleList} handle_list
 */
function on_library_items_changed(handle_list) { }

/**
 * @memberof module:Callbacks
 * @param {FbMetadbHandleList} handle_list
 */
function on_library_items_removed(handle_list) { }

/**
 * Called when {@link gdi.LoadImageAsync} or {@link d2d.LoadImageAsync} completes.<br>
 * If the panel script is unloaded before delivery, the result is discarded.
 *
 * @memberof module:Callbacks
 * @param {number} cookie the return value from the {@link gdi.LoadImageAsync} call
 * @param {?GdiBitmap} image (or {@link D2DBitmap} if {@link window.DrawMode} == 1). Null on failure (invalid path/not an image)
 * @param {string} image_path the resolved image path supplied to the background loader. Relative input paths are resolved as described in {@link utils.ReadTextFile}.
 * @worker
 */
function on_load_image_done(cookie, image, image_path) { }

/**
 * On the main menu>File>Spider Monkey Panel, there are 10 menu items and whichever number
 * is selected is sent as the <b>index</b> to this callback. <br>
 * Being main menu items now means you can bind them to global keyboard shortcuts, standard toolbar buttons, panel stack splitter
 * buttons, etc.<br>
 * Remember to think carefully about where you use this code as you probably only
 * want it to run once and so don't include it in common files and scripts where you might have
 * multiple instances.<br>
 * Important: you should avoid sharing scripts containing this code so as not to conflict with what other users may already be using.
 *
 * Deprecated: use {@link module:Callbacks.on_main_menu_dynamic on_main_menu_dynamic} instead.
 *
 * @deprecated
 * 
 * @memberof module:Callbacks
 * @param {number} index
 *
 * @example
 * function on_main_menu(index) {
 *     switch (index) {
 *     case 1: // triggered when File>Spider Monkey Panel>1 is run
 *         do_something();
 *         break;
 *     case 2: // triggered when File>Spider Monkey Panel>2 is run
 *         do_something_else();
 *         break;
 *     }
 * }
 */
function on_main_menu(index) { }

/**
 * Called when one of the commands corresponding to this panel from <b>main menu</b>><b>File</b>><b>Spider Monkey Panel</b>><b>Script commands</b> is executed.<br>
 * <br>
 * Related methods: {@link fb.RegisterMainMenuCommand}, {@link fb.UnregisterMainMenuCommand}
 *
 * @memberof module:Callbacks
 * @param {number} command_id Id of the associated command
 */
function on_main_menu_dynamic(command_id) { }

/**
 * Called when metadb contents change.
 *
 * @memberof module:Callbacks
 * @param {FbMetadbHandleList} handle_list affected items
 * @param {boolean} fromhook true if notification is not from tag update, but a component that provides
 *                           tag-like data from a database. E.g. foo_playcount and {@link FbMetadbHandle#RefreshStats FbMetadbHandle.RefreshStats}
 */
function on_metadb_changed(handle_list, fromhook) { }

/**
 * @memberof module:Callbacks
 * @param {number} x
 * @param {number} y
 * @param {number} mask Mask for mouse callbacks, see flags like {@link module:Flags.MK_LBUTTON MK_LBUTTON}
 * <br>Refer to {@link https://learn.microsoft.com/ru-ru/windows/win32/inputdev/wm-lbuttondblclk}
 */
function on_mouse_lbtn_dblclk(x, y, mask) { }

/**
 * @memberof module:Callbacks
 * @param {number} x
 * @param {number} y
 * @param {number} mask Mask for mouse callbacks, see flags like {@link module:Flags.MK_LBUTTON MK_LBUTTON}
 * <br>Refer to {@link https://learn.microsoft.com/ru-ru/windows/win32/inputdev/wm-lbuttondown}
 */
function on_mouse_lbtn_down(x, y, mask) { }

/**
 * @memberof module:Callbacks
 * @param {number} x
 * @param {number} y
 * @param {number} mask Mask for mouse callbacks, see flags like {@link module:Flags.MK_LBUTTON MK_LBUTTON}
 * <br>Refer to {@link https://learn.microsoft.com/ru-ru/windows/win32/inputdev/wm-lbuttonup}
 */
function on_mouse_lbtn_up(x, y, mask) { }

/**
 * @memberof module:Callbacks
 */
function on_mouse_leave() { }

/**
 * @memberof module:Callbacks
 * @param {number} x
 * @param {number} y
 * @param {number} mask Mask for mouse callbacks, see flags like {@link module:Flags.MK_LBUTTON MK_LBUTTON}
 * <br>Refer to {@link https://learn.microsoft.com/ru-ru/windows/win32/inputdev/wm-mbuttondblclk}
 */
function on_mouse_mbtn_dblclk(x, y, mask) { }

/**
 * @memberof module:Callbacks
 * @param {number} x
 * @param {number} y
 * @param {number} mask Mask for mouse callbacks, see flags like {@link module:Flags.MK_LBUTTON MK_LBUTTON}
 * <br>Refer to {@link https://learn.microsoft.com/ru-ru/windows/win32/inputdev/wm-mbuttondown}
 */
function on_mouse_mbtn_down(x, y, mask) { }

/**
 * @memberof module:Callbacks
 * @param {number} x
 * @param {number} y
 * @param {number} mask Mask for mouse callbacks, see flags like {@link module:Flags.MK_LBUTTON MK_LBUTTON}
 * <br>Refer to {@link https://learn.microsoft.com/ru-ru/windows/win32/inputdev/wm-mbuttonup}
 */
function on_mouse_mbtn_up(x, y, mask) { }

/**
 * @memberof module:Callbacks
 * @param {number} x
 * @param {number} y
 * @param {number} mask Mask for mouse callbacks, see flags like {@link module:Flags.MK_LBUTTON MK_LBUTTON}
 * <br>Refer to {@link https://learn.microsoft.com/ru-ru/windows/win32/inputdev/wm-mousemove}
 */
function on_mouse_move(x, y, mask) { }

/**
 * @memberof module:Callbacks
 * @param {number} x
 * @param {number} y
 * @param {number} mask Mask for mouse callbacks, see flags like {@link module:Flags.MK_LBUTTON MK_LBUTTON}
 * <br>Refer to {@link https://learn.microsoft.com/ru-ru/windows/win32/inputdev/wm-rbuttondblclk}
 */
function on_mouse_rbtn_dblclk(x, y, mask) { }

/**
 * @memberof module:Callbacks
 * @param {number} x
 * @param {number} y
 * @param {number} mask Mask for mouse callbacks, see flags like {@link module:Flags.MK_LBUTTON MK_LBUTTON}
 * <br>Refer to {@link https://learn.microsoft.com/ru-ru/windows/win32/inputdev/wm-rbuttondown}
 */
function on_mouse_rbtn_down(x, y, mask) { }

/**
 * You must return true, if you want to suppress the default context menu.<br>
 * Note: left shift + left windows key will bypass this callback and will open default context menu.
 *
 * @memberof module:Callbacks
 * @param {number} x
 * @param {number} y
 * @param {number} mask Mask for mouse callbacks, see flags like {@link module:Flags.MK_LBUTTON MK_LBUTTON}
 * <br>Refer to {@link https://learn.microsoft.com/ru-ru/windows/win32/inputdev/wm-rbuttonup}
 * 
 * @return {boolean}
 */
function on_mouse_rbtn_up(x, y, mask) { }

/**
 * Scroll up/down
 *
 * @memberof module:Callbacks
 * @param {number} step scroll direction: -1 or 1
 */
function on_mouse_wheel(step) { }
// 

/**
 * Scroll left/right
 *
 * @memberof module:Callbacks
 * @param {number} step scroll direction: -1 or 1
 */
function on_mouse_wheel_h(step) { }

/**
 * Called synchronously when another panel invokes {@link window.NotifyOthers}.
 * <div class="doc-note warning">
 *     <b>Shared data in existing scripts</b><br>
 *     Do not modify <b>info</b>. It is shared between panels and is valid only during this callback.
 *     To retain a value, copy it before returning. This also applies to properties such as {@link FbMetadbHandle#Path FbMetadbHandle.Path}.<br>
 *     Use <b>String(info)</b> for strings, <b>JSON.parse(JSON.stringify(info))</b> for JSON data or a copy constructor for supported objects such as {@link GdiBitmap} and {@link FbMetadbHandleList}.
 * </div>
 *
 * @memberof module:Callbacks
 * @deprecated A future release of JSplitter will remove this callback along with {@link window.NotifyOthers}. Migrate receivers to {@link BroadcastChannel#onmessage BroadcastChannel.onmessage}.
 * @param {string} name Notification name.
 * @param {*} info Data shared with the sending panel and other receivers.
 * @example
 * // Receive notifications in another panel using the same channel name.
 * const channel = new BroadcastChannel('titleChanged');
 * channel.onmessage = event => console.log(event.data.title);
 */
function on_notify_data(name, info) { }

/**
 * Called when output device changes. Use {@link fb.GetOutputDevices} to retrieve settings.<br>
 * Note: available only in foobar2000 v1.4 and later.
 * 
 * @memberof module:Callbacks
 */
function on_output_device_changed() { }

/**
 * Called once per paint operation for both GDI and Direct2D. Coordinates are in panel client pixels.<br>
 * By default the callback receives five arguments describing the graphics context and the bounding
 * rectangle of the update. Set {@link window.UseUpdateRegion} to <b>true</b> to receive the sixth argument, <b>rects</b>.<br>
 * Windows can merge or split requests from {@link window.RepaintRect}. The rectangles are sorted
 * from top to bottom and left to right and do not overlap. A rectangular update, including a full
 * repaint, has one entry. An empty update has none. When the region is unavailable or the panel
 * supplies a background to pseudo-transparent children, the list falls back to the bounds.<br>
 * Direct2D uses a bounding clip for script drawing. When skipping content between rectangles,
 * keep your background and translucent drawing inside the updated areas. Use separate fills or
 * a matching {@link D2DGraphics#PushClip D2DGraphics.PushClip} and {@link D2DGraphics#PopClip D2DGraphics.PopClip} pair for each rectangle. Use {@link window.Repaint} for a full repaint.
 *
 * @memberof module:Callbacks
 * @param {D2DGraphics|GdiGraphics} gr Current graphics context.
 * @param {number} x Left edge of the bounding rectangle.
 * @param {number} y Top edge of the bounding rectangle.
 * @param {number} width Width of the bounding rectangle.
 * @param {number} height Height of the bounding rectangle.
 * @param {Object[]} [rects] Array of rectangles with integer <b>x</b>, <b>y</b>, <b>width</b> and <b>height</b> fields.
 * @sourceFile ../../component/samples/basic/Paint Rectangles.js
 */
function on_paint(gr, x, y, width, height, rects) { }

/**
 * Called when "playback follow cursor" state is changed.
 *
 * @memberof module:Callbacks
 * @param {boolean} state current "playback follow cursor" value
 */
function on_playback_follow_cursor_changed(state) { }

/**
 * Called when dynamic info (VBR bitrate etc) changes.
 *
 * @memberof module:Callbacks
 */
function on_playback_dynamic_info() { }

/**
 * Called when Per-track dynamic info (stream track titles etc) changes.<br>
 * Happens less often than {@link module:Callbacks.on_playback_dynamic_info on_playback_dynamic_info}.
 *
 * @memberof module:Callbacks
 */
function on_playback_dynamic_info_track() { }

/**
 * Called when currently playing file gets edited.<br>
 * It's also called by components that provide tag-like data such as foo_playcount.
 *
 * @memberof module:Callbacks
 * @param {FbMetadbHandle} handle
 */
function on_playback_edited(handle) { }

/**
 * Playback advanced to the new track.
 *
 * @memberof module:Callbacks
 * @param {FbMetadbHandle} handle
 */
function on_playback_new_track(handle) { }

/**
 * Called when playback order is changed.
 *
 * @memberof module:Callbacks
 * @param {any} new_order_index see {@link module:Flags.PlaybackOrder PlaybackOrder} enum
 */
function on_playback_order_changed(new_order_index) { }

/**
 * @memberof module:Callbacks
 * @param {boolean} state true when paused, false when unpaused.
 */
function on_playback_pause(state) { }

/**
 * @memberof module:Callbacks
 * @param {number} origin see {@link module:Flags.QueueChangeOrigin QueueChangeOrigin} enum
 */
function on_playback_queue_changed(origin) { }

/**
 * @memberof module:Callbacks
 * @param {float} time new position in seconds
 */
function on_playback_seek(time) { }

/**
 * Playback process is being initialized.<br>
 * {@link module:Callbacks.on_playback_new_track on_playback_new_track} should be called soon after this when first file is successfully opened for decoding.
 *
 * @memberof module:Callbacks
 * @param {number} cmd see {@link module:Flags.PlaybackStartCmd PlaybackStartCmd} enum<br>
 *     - 0 Default<br>
 *     - 1 Play<br>
 *     - 2 Plays the next track from the current playlist according to the current playback order<br>
 *     - 3 Plays the previous track from the current playlist according to the current playback order<br>
 *     - 4 settrack (internal fb2k value)<br>
 *     - 5 Plays a random track from the current playlist<br>
 *     - 6 resume (internal fb2k value)
 * @param {boolean} is_paused Current paused state
 * 
 */
function on_playback_starting(cmd, is_paused) { }

/**
 * @memberof module:Callbacks
 * @param {number} reason see {@link module:Flags.PlaybackStopReason PlaybackStopReason} enum
 */
function on_playback_stop(reason) { }

/**
 * Called every second, for time display.
 *
 * @memberof module:Callbacks
 * @param {float} time current playback time in seconds
 */
function on_playback_time(time) { }

/**
 * @memberof module:Callbacks
 * @param {number} playlistIndex
 * @param {number} playlistItemIndex
 */
function on_playlist_item_ensure_visible(playlistIndex, playlistItemIndex) { }

/**
 * @memberof module:Callbacks
 * @param {number} playlistIndex
 */
function on_playlist_items_added(playlistIndex) { }

/**
 * @memberof module:Callbacks
 * @param {number} playlistIndex
 * @param {number} new_count
 */
function on_playlist_items_removed(playlistIndex, new_count) { }

/**
 * Changes selection too. Doesn't actually change the set of items that are selected or item having focus, just changes their order.
 *
 * @memberof module:Callbacks
 * @param {number} playlistIndex
 */
function on_playlist_items_reordered(playlistIndex) { }

/**
 * Workaround for some 3rd party playlist viewers not working with {@link module:Callbacks.on_selection_changed on_selection_changed}.
 *
 * @memberof module:Callbacks
 */
function on_playlist_items_selection_change() { }

/**
 * Called when "stop after current" is enabled/disabled.
 *
 * @memberof module:Callbacks
 * @param {boolean} state "stop after current" value
 */
function on_playlist_stop_after_current_changed(state) { }

/**
 * @memberof module:Callbacks
 */
function on_playlist_switch() { }

/**
 * Called when:<br>
 * - Playlists are added/removed/reordered/renamed.<br>
 * - A playlist's lock status changes through the use of {@link plman.SetPlaylistLockedActions} or
 *   components such as <b>foo_utils</b> or <b>foo_playlist_attributes</b>.
 *
 * @memberof module:Callbacks
 */
function on_playlists_changed() { }

/**
 * Note: available only in foobar2000 v1.4 and later.
 *
 * @memberof module:Callbacks
 * @param {number} new_mode see {@link module:Flags.ReplayGainMode ReplayGainMode} enum
 */
function on_replaygain_mode_changed(new_mode) { }

/**
 * Called when:<br>
 * - Panel script is reloaded via context menu > Reload.<br>
 * - Panel script is changed via panel menu > Configure.<br>
 * - fb2k is exiting normally.<br>
 * Not called when:<br>
 * - Script fails with error.<br>
 * - fb2k closed externally (e.g. killed with process manager).<br>
 * - fb2k fails with exception.
 *
 * @memberof module:Callbacks
 */
function on_script_unload() { }

/**
 * Called when selection changes based on "File>Preferences>Display>Selection viewers".
 *
 * @memberof module:Callbacks
 */
function on_selection_changed() { }

/**
 * Called when panel is resized.<br>
 * Note: <b>width</b> and <b>height</b> arguments have the same values as {@link window.Width} and {@link window.Height}.<br>
 * <b>IMPORTANT</b>: do NOT call {@link window.Repaint} from this callback!
 *
 * @memberof module:Callbacks
 * @param {number} width
 * @param {number} height
 */
function on_size(width, height) { }

/**
 * Called when effective panel visibility changes, including visibility changes of parent windows.
 * The argument matches {@link window.IsVisible}. Minimizing the main window alone does not change this state.
 * Read {@link window.IsVisible} to obtain initial visibility; this callback reports subsequent changes only.
 * Rapid visibility changes may be coalesced.
 *
 * @memberof module:Callbacks
 * @param {boolean} is_visible
 */
function on_visibility_changed(is_visible) { }

/**
 * @memberof module:Callbacks
 * @param {float} val volume level in dB. Minimum is -100. Maximum is 0.
 */
function on_volume_change(val) { }

/**
 * @memberof module:Callbacks
 * @param {number} id of button created with {@link window.CreateButton} and accessed by {@link ButtonObject#ID ButtonObject.ID} property.
 */
function on_button_click(id) { }

/**
 * Raises when mouse pointer entering JSplitter child panel area<br>
 * Works only if {@link window.TrackMouseEnterLeaveOnPanels} is true
 * @memberof module:Callbacks
 * @param {string} name of panel mouse pointer enters
 */
 function on_panel_mouse_enter(name) { }

 /**
 * Raises when mouse pointer moving over JSplitter child panel area<br>
 * Works only if {@link window.TrackMouseMoveOnPanels} is true
 * @memberof module:Callbacks
 * @param {string} name of panel mouse pointer moves over
 * @param {number} x
 * @param {number} y
 * @param {number} mask Mask for mouse callbacks, see flags like {@link module:Flags.MK_LBUTTON MK_LBUTTON}
*/
 function on_panel_mouse_move(name, x, y, mask) { }

/**
 * Raises when mouse pointer leaving JSplitter child panel area<br>
 * Works only if {@link window.TrackMouseEnterLeaveOnPanels} is true
 * @memberof module:Callbacks
 * @param {string} name of panel mouse pointer leaves
 */
function on_panel_mouse_leave(name) { }

/**
 * Called when {@link utils.DownloadFileAsync} thread is finished
 * 
 * @memberof module:Callbacks
 * @param {string} path of downloaded file
 * @param {boolean} success 
 * @param {string} error_text
 * @worker
 */
function on_download_file_done(path, success, error_text) { }

/**
 * Called when {@link fb.AddLocationsAsync} thread is finished
 * 
 * @memberof module:Callbacks
 * @param {number} task_id
 * @param {FbMetadbHandleList} handles
 * 
 * @example
 * function on_mouse_lbtn_dblclk() {
 *     var files = ["z:\\1.mp3", "z:\\2.flac"];
 *     var task_id = fb.AddLocationsAsync(files);
 *     console.log("got task_id", task_id);
 * }
 *
 * function on_locations_added(task_id, handle_list) {
 *     console.log("callback task_id", task_id);
 *     console.log(handle_list.Count);
 * }
 * @worker
 */
function on_locations_added(task_id, handles) { }

/**
 * Called when {@link utils.HTTPRequestAsync} request is finished
 * 
 * @memberof module:Callbacks
 * @param {number} task_id task id returned by {@link utils.HTTPRequestAsync}
 * @param {boolean} success 
 * @param {string} response_text
 * @param {number} status HTTP response code
 * @param {string} response_headers stringified JSON containing response headers
 * @worker
 */
function on_http_request_done(task_id, success, response_text, status, response_headers) { }

/**
 * Callback that will be invoked when observed performance events are recorded. Specified in {@link PerformanceObserver} constructor<br>
 * @memberof module:Callbacks
 * @param {PerformanceObserverEntryList} entries The list of performance observer entries.
 * @param {PerformanceObserver} observer The observer object that is receiving the above entries.
 */
function PerformanceObserverCallback (entries, observer) { }

/**
 * Called when a process started by {@link utils.RunCmdAsync utils.RunCmdAsync} finishes, fails to start, or times out.
 * 
 * @memberof module:Callbacks
 *
 * @param {number} task_id
 * Task id returned by {@link utils.RunCmdAsync utils.RunCmdAsync}.<br>
 * @param {boolean} success
 * true only when the process was started, finished before timeout, and exited with code 0.<br>
 * false when the process fails to start, times out, or exits with a non-zero code.<br>
 * @param {number} exit_code
 * Process exit code.<br>
 * If the process timed out, this value is 0xFFFFFFFF.<br>
 * @param {string} stdout
 * Captured standard output.<br>
 * @param {string} stderr
 * Captured standard error and internal error messages.<br>
 * @worker
 */
function on_run_cmd_async_done(task_id, success, exit_code, stdout, stderr) { }

/**
 * Called when an asynchronous folder size calculation started by {@link utils.GetFolderSizeAsync utils.GetFolderSizeAsync} is finished.<br>
 *
 * @memberof module:Callbacks
 * @param {number} task_id Task id returned by {@link utils.GetFolderSizeAsync utils.GetFolderSizeAsync}
 * @param {boolean} success true if the calculation completed successfully
 * @param {number} size Total folder size in bytes. 0 if the operation failed.
 * @param {string} error_text Error message, or an empty string on success
 * @worker
 */
function on_get_folder_size_done(task_id, success, size, error_text) { }
