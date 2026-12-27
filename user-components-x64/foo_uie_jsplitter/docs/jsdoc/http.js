/**
 * Transfer progress passed to {@link HttpOptions.OnProgress OnProgress}.
 * All values are byte counts. Totals are <b>-1</b> when the server or transport has not reported a positive total.
 * Counters can reset on redirects; compressed transfers may report wire-byte counts rather than decoded response size.
 *
 * @typedef {Object} HttpProgress
 * @property {number} Downloaded Bytes received.
 * @property {number} DownloadTotal Total download size, or -1 when unknown.
 * @property {number} Uploaded Bytes sent.
 * @property {number} UploadTotal Total upload size, or -1 when unknown.
 */

/**
 * Optional settings for {@link http.RequestAsync} and {@link http.DownloadAsync}. All property names are case-sensitive.
 *
 * @typedef {Object} HttpOptions
 * @property {HttpMethod} [Method="GET"] HTTP method (case-insensitive). HEAD is supported only by {@link http.RequestAsync RequestAsync}.
 * @property {Object.<string, string>} [Headers] HTTP header names and string values. The default User-Agent is JSplitter/&lt;version&gt;. Header names and values must be valid HTTP headers.
 * @property {string|Uint8Array} [Body] Request body. Strings are encoded as UTF-8; a non-shared Uint8Array supplies raw bytes. Not accepted for GET or HEAD. Set <b>Content-Type</b> in {@link HttpOptions.Headers Headers} as appropriate.
 * @property {number} [Timeout=60000] Overall transfer timeout in milliseconds, excluding time spent waiting in the background task queue. 0 disables this timeout.
 * @property {number} [ConnectTimeout=15000] Connection timeout in milliseconds. 0 uses the transport's default. Both timeout values must be non-negative integers no greater than 2,147,483,647.
 * @property {boolean} [FollowRedirects=true] Follow up to 10 HTTP(S) redirects. Redirect handling follows the underlying HTTP client's semantics, including for custom methods.
 * @property {HttpResponseType} [ResponseType="text"] Response body format for {@link http.RequestAsync RequestAsync}. This option must be omitted for {@link http.DownloadAsync DownloadAsync}.
 * @property {function(HttpProgress):void} [OnProgress] Optional callback invoked in the JS context that started the operation. Notifications are throttled to approximately 100 ms and coalesced if that context is busy.<br>
 *    On successful completion the last actual progress sample, if available, is delivered before the {@link HttpTask#Result HttpTask.Result} Promise resolves; it may repeat the preceding sample. No synthetic 100% notification is generated. Pending progress is discarded on failure or cancellation; no progress is delivered after settlement.<br>
 *    Returning false does not cancel the operation. Call {@link HttpTask#Abort HttpTask.Abort} explicitly. If the callback throws, {@link HttpTask#Result HttpTask.Result} rejects with that exception and cancellation is attempted; the native operation may already have completed.
 */

/**
 * Response returned by {@link http.RequestAsync} through {@link HttpTask#Result HttpTask.Result}.
 *
 * @typedef {Object} HttpResponse
 * @property {number} Status HTTP status code.
 * @property {string} Url Effective URL after redirects.
 * @property {Object.<string, Array<string>>} Headers Response headers, keyed by lowercase name. Each value is an array of strings, including for headers that occur only once. Repeated headers are preserved.
 * @property {string|Uint8Array} Body Response body according to {@link HttpOptions.ResponseType ResponseType}.
 */

/**
 * Response returned by {@link http.DownloadAsync} through {@link HttpTask#Result HttpTask.Result} after a successful file commit.
 *
 * @typedef {Object} HttpDownloadResponse
 * @property {number} Status HTTP status code (2xx).
 * @property {string} Url Effective URL after redirects.
 * @property {Object.<string, Array<string>>} Headers Response headers, keyed by lowercase name. Each value is an array of strings; repeated headers are preserved.
 * @property {string} Path Resolved destination file path.
 */

/**
 * Asynchronous HTTP(S) requests and file downloads with Promise results, optional progress notifications and cancellation.<br>
 * Both methods return a {@link HttpTask} immediately. They use the same native network backend and execute outside the calling JS thread; no {@link Worker} is required to keep a panel responsive.<br>
 * Available in panels, script dialogs and Workers. Unloading the owning script context or terminating its {@link Worker} requests cancellation of outstanding operations and prevents delivery to the destroyed context.<br>
 * Only HTTP and HTTPS URLs are supported. TLS verification and proxy configuration follow the CPR HTTP client; foobar2000 SDK HTTP-client preferences are not explicitly imported.<br>
 * The existing {@link utils.HTTPRequestAsync} and {@link utils.DownloadFileAsync} methods remain available with their original callback-based interfaces.
 *
 * @namespace
 * @worker
 */
let http = {
    /**
     * Starts an HTTP request and receives the response body in memory.<br>
     * {@link HttpTask#Result HttpTask.Result} resolves to a {@link HttpResponse} for any successfully transferred HTTP response, including 4xx and 5xx. Check {@link HttpResponse.Status Status} before processing the body.<br>
     * Text responses are decoded as UTF-8 regardless of Content-Type. For other encodings or binary data, set {@link HttpOptions.ResponseType ResponseType} to <b>binary</b> and process the returned bytes as needed. For large files, use {@link http.DownloadAsync} instead of storing the whole response in memory.
     *
     * @param {string} url HTTP or HTTPS URL.
     * @param {HttpOptions=} [options=undefined] Optional request settings.
     * @return {HttpTask} The running or queued operation. Its {@link HttpTask#Result HttpTask.Result} Promise resolves to a {@link HttpResponse}, or rejects on cancellation or failure (see {@link HttpTask}).
     * @throws {Error} If the arguments are invalid or the operation cannot be started.
     * @example
     * async function request(url) {
     *     try {
     *         const task = http.RequestAsync(url, {
     *             Headers: { 'Accept': 'application/json' }
     *         });
     *         const response = await task.Result;
     *         if (response.Status !== 200) throw new Error(`HTTP ${response.Status}`);
     *         return JSON.parse(response.Body);
     *     } catch (e) {
     *         console.log(`${e.name}: ${e.message}`);
     *     }
     * }
     * @example
     * // Send a JSON body using POST.
     * const task = http.RequestAsync(url, {
     *     Method: 'POST',
     *     Headers: { 'Content-Type': 'application/json' },
     *     Body: JSON.stringify({ name: 'Example' })
     * });
     * task.Result.then(response => console.log(response.Status, response.Body))
     *     .catch(e => console.log(e.message));
     * @sourceFile ../../component/samples/basic/Network.js
     * @sourceFile ../../component/samples/complete/js/lastfm_web.js
     * @sourceFile ../../component/samples/complete/js/list.js
     * @see {@link http.DownloadAsync}
     * @worker
     */
    RequestAsync: function (url, options) { },

    /**
     * Downloads an HTTP response directly to a file without retaining the entire response body in memory.<br>
     * The parent directory must already exist. Data is written to a unique temporary file in the destination directory, and the destination is replaced only after a successful 2xx response and entry into the non-cancellable commit phase. On transfer failure or cancellation the temporary file is removed and an existing destination is left unchanged.<br>
     * Concurrent downloads to the same path are independent operations: the last successful commit wins. Use distinct paths when downloading unrelated files.<br>
     * Unlike {@link http.RequestAsync}, a non-2xx HTTP status rejects the {@link HttpTask#Result HttpTask.Result} Promise. HEAD and {@link HttpOptions.ResponseType ResponseType} are not supported by this method.
     *
     * @param {string} url HTTP or HTTPS URL.
     * @param {string} path Destination file path. Relative paths are resolved as described in {@link utils.ReadTextFile}.
     * @param {HttpOptions=} [options=undefined] Optional request settings.
     * @return {HttpTask} The running or queued operation. Its {@link HttpTask#Result HttpTask.Result} Promise resolves to a {@link HttpDownloadResponse}, or rejects on cancellation or failure (see {@link HttpTask}).
     * @throws {Error} If the arguments are invalid or the operation cannot be started.
     * @example
     * let activeTask = null;
     *
     * async function download(url, path) {
     *     if (activeTask) return;
     *     try {
     *         activeTask = http.DownloadAsync(url, path, {
     *             OnProgress: p => {
     *                 if (p.DownloadTotal > 0)
     *                     console.log(`${Math.floor(100 * p.Downloaded / p.DownloadTotal)}%`);
     *                 else
     *                     console.log(`${p.Downloaded} bytes received`);
     *             }
     *         });
     *         const response = await activeTask.Result;
     *         console.log(`Saved: ${response.Path}`);
     *     } catch (e) {
     *         if (e.name === 'AbortError') console.log('Cancelled');
     *         else console.log(`${e.name}: ${e.message}`);
     *     } finally {
     *         activeTask = null;
     *     }
     * }
     *
     * function cancelDownload() {
     *     if (activeTask) activeTask.Abort();
     * }
     * @sourceFile ../../component/samples/basic/Network.js
     * @sourceFile ../../component/samples/complete/js/thumbs.js
     * @see {@link http.RequestAsync}
     * @worker
     */
    DownloadAsync: function (url, path, options) { }
};
