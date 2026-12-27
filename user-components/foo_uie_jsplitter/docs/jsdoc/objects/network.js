/**
 * Native handle to an asynchronous HTTP operation, returned by {@link http.RequestAsync} or {@link http.DownloadAsync}.<br>
 * The operation belongs to the script context that created it. Dropping the JavaScript reference or collecting the wrapper does not cancel the operation. The task is not a structured-clone value; keep it in its owning context and send ordinary response data to other contexts if needed.<br>
 * Always handle {@link HttpTask#Result Result}, even when cancellation is intentional. No global completion callback is used.
 *
 * @constructor
 * @hideconstructor
 * @worker
 */
function HttpTask() {
    /**
     * Promise for the operation's result. Resolves to a {@link HttpResponse} for {@link http.RequestAsync RequestAsync} or a {@link HttpDownloadResponse} for {@link http.DownloadAsync DownloadAsync}.<br>
     * Cancellation rejects with an {@link Error} whose {@link Error.name name} is <b>AbortError</b>. Other native operation failures reject with <b>NetworkError</b>. Both include a numeric <b>Status</b> property (0 when no HTTP status is available). If {@link HttpOptions.OnProgress OnProgress} throws, the Promise rejects with the thrown value instead.<br>
     * A final native {@link HttpTask#State State} can be visible before this Promise settles. Use {@link HttpTask#Result Result} as the authoritative completion notification in JavaScript; {@link HttpTask#State State} describes the native operation, not the success of JavaScript progress handling.
     *
     * @type {Promise.<(HttpResponse|HttpDownloadResponse)>}
     * @readonly
     * @worker
     */
    this.Result = undefined;

    /**
     * Current native operation state.
     * @type {HttpTaskState}
     * @readonly
     * @worker
     */
    this.State = undefined;

    /**
     * Requests cancellation of this operation without blocking the caller. A cancelled queued task does not open a connection; an active transfer is cancelled cooperatively by the native HTTP client. DNS resolution, connection setup or a stalled transfer can delay cancellation.<br>
     * Once the final file commit has begun or the native operation has finished, cancellation is no longer accepted. A successful return does not mean the operation has already stopped; wait for {@link HttpTask#Result Result} to settle.
     *
     * @return {boolean} true if this call accepted the cancellation request; false if cancellation was already requested, the operation has finished or file commit has begun.
     * @example
     * if (task.Abort()) console.log('Cancellation requested');
     * // Handle the Result Promise regardless of the return value.
     * @worker
     */
    this.Abort = function () { };
}
