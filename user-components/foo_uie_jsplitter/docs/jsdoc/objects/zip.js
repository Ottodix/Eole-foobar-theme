/**
 * Created by {@link zip.Create} or {@link zip.Open}. Editing methods return the same archive for method chaining.
 * Edits are queued in call order. {@link ZipArchive#Count Count}, {@link ZipArchive#GetEntry GetEntry},
 * {@link ZipArchive#GetEntries GetEntries}, reads, tests and extraction use the last saved contents until
 * {@link ZipArchive#SaveAsync SaveAsync} succeeds. Each successful save replaces that snapshot and clears the queue.
 *
 * Only one task can run per archive. Wait for {@link ZipTask#Result ZipTask.Result} before editing, closing or starting another task.
 * Examples below use <b>archive</b> for an open archive and <b>await</b> inside an async function.
 *
 * <h3>Entry patterns</h3>
 * {@link ZipArchive#GetEntries GetEntries}, {@link ZipArchive#Remove Remove} and {@link ZipArchive#ExtractAsync ExtractAsync}
 * match the entire path from the archive root. Matching is case-sensitive, so <b>*.txt</b> skips <b>README.TXT</b>.
 * Both slash styles work. The JavaScript strings <b>'docs/**&#47;*.txt'</b> and <b>'docs\\**\\*.txt'</b> select the same files.
 * Absolute paths and <b>..</b> are rejected.
 *
 * <div class="table-wrap"><table>
 * <thead><tr><th>Pattern</th><th>What it selects</th><th>Matching paths</th></tr></thead>
 * <tbody>
 * <tr><td><b>*.txt</b></td><td>Text files at the root. <b>*</b> matches zero or more characters within one name.</td><td><b>readme.txt</b></td></tr>
 * <tr><td><b>docs/*.txt</b></td><td>Text files directly inside <b>docs</b>.</td><td><b>docs/a.txt</b>, <b>docs/notes.txt</b></td></tr>
 * <tr><td><b>docs/?.txt</b></td><td>Exactly one Unicode character before <b>.txt</b>.</td><td><b>docs/a.txt</b>, <b>docs/Я.txt</b></td></tr>
 * <tr><td><b>docs/**&#47;*.txt</b></td><td>Text files anywhere under <b>docs</b>. Only a standalone <b>**</b> path component spans zero or more directory levels.</td><td><b>docs/a.txt</b>, <b>docs/en/a.txt</b></td></tr>
 * <tr><td><b>**&#47;cover.jpg</b></td><td>Files named <b>cover.jpg</b> at any depth, including the root.</td><td><b>cover.jpg</b>, <b>art/front/cover.jpg</b></td></tr>
 * <tr><td><b>docs/</b></td><td>The directory entry, if present, and its entire subtree.</td><td><b>docs/</b>, <b>docs/en/</b>, <b>docs/en/logo.png</b></td></tr>
 * <tr><td><b>**</b></td><td>Every entry, including explicit directories.</td><td><b>readme.txt</b>, <b>docs/</b>, <b>docs/en/a.txt</b></td></tr>
 * </tbody>
 * </table></div>
 *
 * Pass a nonempty array to match any of its patterns. Overlapping patterns select each entry once.
 * For example, <b>['docs/', 'docs/*.txt']</b> selects <b>docs/a.txt</b> once. Distinct entries with the same path keep their own indices.
 *
 * Use an exact path or a saved index for {@link ZipArchive#GetEntry GetEntry}, {@link ZipArchive#ReadText ReadText},
 * {@link ZipArchive#ReadBinary ReadBinary} and {@link ZipArchive#Rename Rename}.
 * @constructor
 * @hideconstructor
 * @example
 * async function example() {
 *     const archive = zip.Create().Add('docs/a.txt', 'Hello').Add('docs/en/b.txt', 'Hi');
 *     await archive.SaveAsync().Result;
 *     console.log(archive.GetEntries('docs/*.txt').length); // 1
 *     console.log(archive.GetEntries('docs/').length);      // 2
 *     archive.Close();
 * }
 * @worker
 */
function ZipArchive() {
    /**
     * Current filesystem path, or null for an in-memory archive.
     * @type {?string}
     * @readonly
     * @worker
     */
    this.Path = null;
    /**
     * Saved entries, including explicit directory entries.
     * @type {number}
     * @readonly
     * @worker
     */
    this.Count = 0;
    /**
     * Archive comment, including any pending edit. Up to 65,535 UTF-8 bytes.
     * @type {string}
     * @worker
     */
    this.Comment = '';
    /**
     * @type {boolean}
     * @readonly
     * @worker
     */
    this.IsBusy = false;
    /**
     * True if operations are queued or the comment changed.
     * @type {boolean}
     * @readonly
     * @worker
     */
    this.IsModified = false;
    /**
     * @type {boolean}
     * @readonly
     * @worker
     */
    this.IsClosed = false;

    /**
     * Lists saved entries in archive order. Filtering preserves each {@link ZipEntry.Index Index}.
     * Editing returned metadata has no effect on the archive.
     * @param {(string|Array.<string>)=} [pattern="**"] One <a href="#entry-patterns">entry pattern</a> or a nonempty array of patterns. Omit to list all saved entries.
     * @return {Array.<ZipEntry>}
     * @example
     * const paths = pattern => archive.GetEntries(pattern).map(e => e.Path);
     * console.log(paths('*.txt'));           // Root only
     * console.log(paths('docs/?.txt'));      // docs/a.txt, but not docs/ab.txt
     * console.log(paths('docs\\**\\*.txt'));  // docs/a.txt and docs/en/ab.txt
     * console.log(paths(['images/', '*.md'])); // All images/ entries and root .md files
     * @worker
     */
    this.GetEntries = function (pattern) { };

    /**
     * Looks up a saved entry. When names repeat, the first matching entry wins. Use an index to select a specific occurrence.
     * @param {string|number} path_or_index Exact archive path or zero-based index in the saved directory.
     * @return {?ZipEntry} Null if missing.
     * @example
     * const entry = archive.GetEntry('docs/readme.txt');
     * if (entry) console.log(entry.Index, entry.Size);
     * @worker
     */
    this.GetEntry = function (path_or_index) { };

    /**
     * Reads a complete file synchronously. Use {@link ZipArchive#ExtractAsync ExtractAsync} to stream large files to disk.
     * @param {string|number} path_or_index Exact archive path or zero-based index in the saved directory.
     * @param {number=} [codepage=65001] Defaults to UTF-8. Use 0 for automatic detection.
     * @return {string}
     * @example
     * for (const entry of archive.GetEntries('lyrics\\**\\*.lrc')) {
     *     console.log(entry.Path, archive.ReadText(entry.Index));
     * }
     * @worker
     */
    this.ReadText = function (path_or_index, codepage) { };

    /**
     * Reads a complete file synchronously.
     * @param {string|number} path_or_index Exact archive path or zero-based index in the saved directory.
     * @return {Uint8Array}
     * @example
     * const cover = archive.ReadBinary('images/cover.jpg');
     * console.log(cover.length);
     * @worker
     */
    this.ReadBinary = function (path_or_index) { };

    /**
     * Queues data from memory. Strings are encoded and binary data is copied when you call this method.
     * Use {@link ZipArchive#AddFile AddFile} to read a file from disk.
     * @param {string} path Relative path inside the archive. End it with a slash to add a directory.
     * @param {(string|Uint8Array)=} [data=undefined] Required for files. Use an empty string for a zero-byte file. Omit <b>data</b> for a directory.
     * @param {ZipAddOptions=} [options=undefined] Entry settings. {@link ZipAddOptions.Codepage Codepage} and {@link ZipAddOptions.WriteBOM WriteBOM} apply only to strings.
     * @return {ZipArchive} The same instance for method chaining.
     * @example
     * archive.Add('readme.txt', 'Hello').Add('empty/');
     * @worker
     * @chainable
     */
    this.Add = function (path, data, options) { };

    /**
     * Queues a file from disk. {@link ZipArchive#SaveAsync SaveAsync} reads the file. You can pass <b>options</b> in place of <b>path</b>.
     * @param {string} filename Source file on disk.
     * @param {string=} [path=""] Relative path inside the archive. An empty string uses the source file name at the archive root.
     * @param {ZipAddOptions=} [options=undefined] Only {@link ZipAddOptions.Overwrite Overwrite} and {@link ZipAddOptions.Level Level} apply.
     * @return {ZipArchive} The same instance for method chaining.
     * @example
     * archive.AddFile('D:\\Music\\cover.jpg', 'images/front.jpg');
     * @worker
     * @chainable
     */
    this.AddFile = function (filename, path, options) { };

    /**
     * Queues the contents of a directory. {@link ZipArchive#SaveAsync SaveAsync} walks it recursively and skips links.
     * The destination prefix is a literal path. To exclude files before compression, call {@link ZipArchive#Remove Remove}
     * after adding the folder and include the prefix in your patterns. You can pass <b>options</b> in place of <b>path</b>.
     * @param {string} folder Source directory on disk.
     * @param {string=} [path=""] Destination prefix. An empty string places the contents at the archive root.
     * @param {ZipAddOptions=} [options=undefined] Only {@link ZipAddOptions.Overwrite Overwrite} and {@link ZipAddOptions.Level Level} apply.
     * @return {ZipArchive} The same instance for method chaining.
     * @example
     * archive.AddFolder('D:\\Music', 'music')
     *     .Remove(['music/cache/', 'music\\**\\*.tmp']);
     * @worker
     * @chainable
     */
    this.AddFolder = function (folder, path, options) { };

    /**
     * Removes entries that match when the save operation reaches this edit. This includes earlier additions and renames.
     * Later additions are unaffected. Missing entries are ignored.
     * @param {string|Array.<string>|number} pattern_or_index One <a href="#entry-patterns">entry pattern</a>, a nonempty array of patterns or a zero-based saved index.
     * A path matches all copies. An index selects one.
     * @return {ZipArchive} The same instance for method chaining.
     * @example
     * archive.Remove(['**\\*.tmp', 'cache/']) // All .tmp files and the cache subtree at the root
     *     .Add('cache/keep.txt', 'Keep me'); // Later additions are kept
     * @example
     * // Keep the first copy of readme.txt and remove any duplicates.
     * for (const entry of archive.GetEntries('readme.txt').slice(1)) archive.Remove(entry.Index);
     * @worker
     * @chainable
     */
    this.Remove = function (pattern_or_index) { };

    /**
     * Renames a file or moves a subtree when both paths end in a slash. An index selects just one entry.
     * A missing source path or a directory target without a trailing slash fails at save time.
     * @param {string|number} path_or_index Exact path at this point in the queue or a zero-based saved index. Wildcards are not supported.
     * @param {string} new_path New path inside the archive.
     * @param {boolean=} [overwrite=undefined] Inherits {@link ZipOptions.Overwrite ZipOptions.Overwrite} (true by default). When false, conflicting entries keep their names.
     * @return {ZipArchive} The same instance for method chaining.
     * @example
     * archive.Rename('docs/', 'manual/')
     *     .Rename('manual/start.txt', 'manual/index.txt');
     * @worker
     * @chainable
     */
    this.Rename = function (path_or_index, new_path, overwrite) { };

    /**
     * Clears queued edits and restores the saved comment.
     * @return {ZipArchive} The same instance for method chaining.
     * @example
     * archive.Remove('drafts/');
     * archive.DiscardChanges(); // Undo all pending edits
     * @worker
     * @chainable
     */
    this.DiscardChanges = function () { };

    /**
     * Applies edits in the background. Existing entries are copied without recompression. File output is staged next to the
     * destination and replaced after checking the new directory. Failure or cancellation before replacement keeps the old file and queued edits.
     * The successful destination becomes the new source. You can pass <b>options</b> in place of <b>destination</b>.
     * If another {@link ZipArchive} replaces the source, saving a stale copy fails even with {@link ZipTaskOptions.Overwrite Overwrite} enabled.
     * Reopen the updated archive and reapply your edits before retrying.
     * @param {?string=} [destination=undefined] Omit to save to the current file or to memory if {@link ZipArchive#Path Path} is <b>null</b>. Pass <b>null</b> to force memory output.
     * @param {ZipTaskOptions=} [options=undefined] Only {@link ZipTaskOptions.Overwrite Overwrite} and {@link ZipTaskOptions.OnProgress OnProgress} apply.
     * @return {ZipTask} {@link ZipTask#Result ZipTask.Result} resolves to a <b>Uint8Array</b> for memory output or <b>undefined</b> for a file.
     * @example
     * const bytes = await archive.Remove('**\\*.bak').SaveAsync(null).Result;
     * console.log(bytes.length); // The edited ZIP is now in memory
     * @worker
     */
    this.SaveAsync = function (destination, options) { };

    /**
     * Streams selected saved files to disk. Completed files remain if the operation is cancelled. Links are rejected.
     * You can pass <b>options</b> in place of <b>pattern</b>. With {@link ZipTaskOptions.Flatten Flatten} enabled, {@link ZipTaskOptions.Overwrite Overwrite} also controls duplicate base names.
     * @param {string} destination Output directory on disk. By default, files keep their full archive paths.
     * @param {(string|Array.<string>)=} [pattern="**"] One <a href="#entry-patterns">entry pattern</a> or a nonempty array of patterns. Matching happens before flattening. Omit to extract all saved entries.
     * @param {ZipTaskOptions=} [options=undefined] Extraction settings and progress callback.
     * @return {ZipTask} {@link ZipTask#Result ZipTask.Result} resolves to <b>undefined</b>.
     * @example
     * // Extract the docs subtree and every cover.jpg, preserving their paths.
     * await archive.ExtractAsync('D:\\Export', ['docs/', '**\\cover.jpg'], { Overwrite: false }).Result;
     * @example
     * // Copy PNG files at any depth under art directly into the output folder.
     * const options = { Flatten: true, Overwrite: false };
     * await archive.ExtractAsync('D:\\Images', 'art\\**\\*.png', options).Result;
     * @worker
     */
    this.ExtractAsync = function (destination, pattern, options) { };

    /**
     * Reads and verifies saved files in the background without extracting them.
     * @param {ZipTaskOptions=} [options=undefined] Only {@link ZipTaskOptions.OnProgress OnProgress} applies.
     * @return {ZipTask} {@link ZipTask#Result ZipTask.Result} resolves to <b>true</b> on success and rejects on failure.
     * @example
     * await archive.TestAsync().Result;
     * console.log('All saved files passed verification.');
     * @worker
     */
    this.TestAsync = function (options) { };

    /**
     * Releases saved data and discards pending changes. Calling again is harmless.
     * @example
     * archive.Close();
     * console.log(archive.IsClosed); // true
     * @worker
     */
    this.Close = function () { };
}

/**
 * Returned by {@link ZipArchive#SaveAsync ZipArchive.SaveAsync}, {@link ZipArchive#ExtractAsync ZipArchive.ExtractAsync} and {@link ZipArchive#TestAsync ZipArchive.TestAsync}. Keep this object in the creating script.
 * Dropping the reference does not cancel a task. Always handle {@link ZipTask#Result Result}, including when cancelling.
 * @constructor
 * @hideconstructor
 * @worker
 */
function ZipTask() {
    /**
     * Resolves on completion. Rejects on failure or cancellation. A cancellation error has the name <b>AbortError</b>.
     * @type {Promise.<(Uint8Array|boolean|undefined)>}
     * @readonly
     * @worker
     */
    this.Result = undefined;
    /**
     * "pending", "running", "aborting", "aborted", "completed" or "failed".
     * @type {string}
     * @readonly
     * @worker
     */
    this.State = undefined;
    /**
     * Requests cooperative cancellation. Wait for {@link ZipTask#Result Result} before reusing the archive.
     * @return {boolean} False if cancellation was already requested, the operation is finishing or it has already failed.
     * @worker
     */
    this.Abort = function () { };
}
