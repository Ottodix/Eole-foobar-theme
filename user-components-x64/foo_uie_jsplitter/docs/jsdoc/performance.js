/**
 * Performance timeline entry created by {@link performance.mark performance.mark} or {@link performance.measure performance.measure}.
 * @typedef {Object} PerformanceEntry
 *
 * @property {string} entryType
 * Entry type. JSplitter currently supports "mark" and "measure".
 * @property {string} name
 * User-defined entry name.
 * @property {number} startTime
 * Start timestamp in milliseconds relative to {@link performance.timeOrigin}.
 * @property {number} duration
 * Entry duration in milliseconds. Always 0 for marks; for measures it is <b>endTime</b> − {@link PerformanceEntry.startTime startTime} and may be negative.
 * @property {*} detail
 * Optional metadata associated with the entry. Defaults to null.<br>
 * <b>JSplitter note:</b> unlike the Web User Timing specification, {@link PerformanceEntry.detail detail} is currently retained as the original JavaScript value and is not structured-cloned.
 * @worker
 */

/**
 * Options accepted by {@link performance.mark performance.mark}.
 * @typedef {Object} PerformanceMarkOptions
 *
 * @property {*} [detail=null]
 * Arbitrary metadata associated with the mark.<br>
 * <b>JSplitter note:</b> the value is not structured-cloned.
 * @property {number} [startTime]
 * Finite non-negative timestamp in milliseconds relative to {@link performance.timeOrigin}. Defaults to {@link performance.now performance.now}.
 * @worker
 */

/**
 * Options accepted by the standard options form of {@link performance.measure performance.measure}.
 * @typedef {Object} PerformanceMeasureOptions
 *
 * @property {*} [detail=null]
 * Arbitrary metadata associated with the measure.<br>
 * <b>JSplitter note:</b> the value is not structured-cloned.
 * @property {(string|number)} [start]
 * Start mark name or finite non-negative timestamp in milliseconds.
 * @property {number} [duration]
 * Finite non-negative duration in milliseconds. May be used together with {@link PerformanceMeasureOptions.start start} or {@link PerformanceMeasureOptions.end end}, but not together with both.
 * @property {(string|number)} [end]
 * End mark name or finite non-negative timestamp in milliseconds.
 * @worker
 */

/**
 * Options accepted by {@link PerformanceObserver#observe PerformanceObserver.observe}.
 * @typedef {Object} PerformanceObserverOptions
 *
 * @property {Array<string>} [entryTypes]
 * Entry types to observe. Unsupported types are ignored. Use either {@link PerformanceObserverOptions.entryTypes entryTypes} or {@link PerformanceObserverOptions.type type} for an observer, not both.
 * @property {string} [type]
 * A single entry type to observe. Unsupported types are ignored. Use either {@link PerformanceObserverOptions.type type} or {@link PerformanceObserverOptions.entryTypes entryTypes} for an observer, not both.
 * @worker
 */

/**
 * List of performance entries delivered to a {@link PerformanceObserver PerformanceObserver} callback.<br>
 * The entries in this list are ordered by {@link PerformanceEntry.startTime startTime}.
 * @constructor
 * @hideconstructor
 * @worker
 */
function PerformanceObserverEntryList() {

    /**
     * Returns all entries in this callback's entry list, ordered by {@link PerformanceEntry.startTime startTime}.
     * @return {Array<PerformanceEntry>}
     * @worker
     */
    this.getEntries = function () { };

    /**
     * Returns entries in this callback's entry list filtered by entry type and ordered by {@link PerformanceEntry.startTime startTime}.
     * @param {string} type Entry type, for example "mark" or "measure".
     * @return {Array<PerformanceEntry>}
     * @worker
     */
    this.getEntriesByType = function (type) { };

    /**
     * Returns entries in this callback's entry list filtered by name and, optionally, entry type. Results are ordered by {@link PerformanceEntry.startTime startTime}.
     * @param {string} name Entry name.
     * @param {string} [type] Optional entry type, for example "mark" or "measure".
     * @return {Array<PerformanceEntry>}
     * @worker
     */
    this.getEntriesByName = function (name, type) { };
}

/**
 * Callback invoked when observed performance entries are delivered.
 *
 * @callback PerformanceObserverCallback
 * @param {PerformanceObserverEntryList} list Entries delivered in this callback.
 * @param {PerformanceObserver} observer Observer receiving the entries.
 * @return {void}
 * @worker
 */

/**
 * Creates a new observer for entries added to the JSplitter performance timeline.<br>
 *
 * The callback is invoked asynchronously when {@link performance.mark performance.mark} or {@link performance.measure performance.measure} records an entry whose type is currently observed. Entries created in the same event-loop burst may be delivered together in one callback.<br>
 * JSplitter currently supports only the "mark" and "measure" entry types. The Web Performance Timeline <b>buffered</b> option is not implemented.
 * @sourceFile ../../component/samples/basic/Performance.js
 * @constructor
 * @param {PerformanceObserverCallback} callback Callback invoked when matching entries are delivered.
 * @worker
 */
function PerformanceObserver(callback) {
    /**
     * JSplitter compatibility alias for the standard static {@link PerformanceObserver PerformanceObserver.supportedEntryTypes} property.<br>
     * Returns the same frozen array object as the static property.
     * @type {Array<string>}
     * @readonly
     * @worker
     */
    this.supportedEntryTypes = PerformanceObserver.supportedEntryTypes;

    /**
     * Registers performance entry types to observe.<br>
     *
     * Use either {@link PerformanceObserverOptions.entryTypes entryTypes} or {@link PerformanceObserverOptions.type type} for a given observer until {@link PerformanceObserver#disconnect disconnect} is called. Switching between the two modes throws an error.<br>
     * Repeated calls using the same mode add supported types to the observer's current set. Unsupported entry types are ignored.<br>
     * JSplitter currently supports only {@link PerformanceObserverOptions.entryTypes entryTypes} and {@link PerformanceObserverOptions.type type}; the Web Performance Timeline <b>buffered</b> option is not implemented.
     * @method
     * @param {PerformanceObserverOptions} options Observer options.
     * @throws {Error} If <b>options</b> is not an object or if the observer switches between {@link PerformanceObserverOptions.entryTypes entryTypes} and {@link PerformanceObserverOptions.type type} modes without first calling {@link PerformanceObserver#disconnect disconnect}.
     *
     * @example
     * function perfObserver(list, observer) {
     *   list.getEntries().forEach((entry) => {
     *     if (entry.entryType === "mark") {
     *       console.log(`${entry.name}'s startTime: ${entry.startTime}`);
     *     }
     *     if (entry.entryType === "measure") {
     *       console.log(`${entry.name}'s duration: ${entry.duration}`);
     *     }
     *   });
     * }
     *
     * const observer = new PerformanceObserver(perfObserver);
     * observer.observe({ entryTypes: ["mark", "measure"] });
     * @worker
     */
    this.observe = function (options) { };

    /**
     * Stops delivery of future performance entries, clears pending observer records, and resets the observer's registered entry types.<br>
     * The same observer may be configured again with {@link PerformanceObserver#observe observe} after disconnecting.
     * @method
     * @worker
     */
    this.disconnect = function () { };

    /**
     * Returns the performance entries currently waiting in the observer buffer and empties that buffer.<br>
     * Entries returned by this method will not later be delivered by the callback.
     * @method
     * @return {Array<PerformanceEntry>}
     * @worker
     */
    this.takeRecords = function () { };
}

/**
 * Frozen array of entry types supported by {@link PerformanceObserver PerformanceObserver}.<br>
 * JSplitter currently returns <b>["mark", "measure"]</b>. Repeated reads return the same frozen array object.
 * @type {Array<string>}
 * @readonly
 * @static
 * @worker
 */
PerformanceObserver.supportedEntryTypes = ["mark", "measure"];

/**
 * High-resolution timing API implementing the JSplitter subset of the Web High Resolution Time, User Timing, and Performance Timeline APIs.<br>
 * JSplitter currently records only user-created "mark" and "measure" entries; browser-specific navigation, resource, paint, and similar performance entry types are not available.<br>
 * For the corresponding Web standards, see {@link https://www.w3.org/TR/hr-time-2/ High Resolution Time}, {@link https://www.w3.org/TR/user-timing/ User Timing}, and {@link https://www.w3.org/TR/performance-timeline/ Performance Timeline}.
 * @sourceFile ../../component/samples/basic/Performance.js
 * @namespace performance
 * @worker
 */
let performance = {

    /**
     * Returns a monotonically increasing high-resolution timestamp in milliseconds relative to {@link performance.timeOrigin timeOrigin}. The value may contain a fractional part; actual resolution depends on the underlying system clock.<br>
     * Unlike <b>Date.now</b>, this timestamp is intended for measuring elapsed time and is not affected by wall-clock adjustments.
     * @return {number}
     * @example
     * const t0 = performance.now();
     * doSomething();
     * const t1 = performance.now();
     * console.log(`Call to doSomething took ${t1 - t0} milliseconds.`);
     * @worker
     */
    now: function () { },

    /**
     * Creates a named {@link PerformanceEntry} with {@link PerformanceEntry.entryType entryType} "mark" and adds it to the performance timeline.<br>
     * Multiple marks may use the same name. All marks remain in the timeline until cleared; when a mark name is later used by {@link performance.measure measure}, the most recently created matching mark is used.
     *
     * @param {string} name Mark name.
     * @param {PerformanceMarkOptions} [markOptions] Optional mark timestamp and metadata.
     * @return {PerformanceEntry} The created mark entry.
     * @throws {Error} If {@link PerformanceMarkOptions.startTime startTime} is not a finite non-negative number.
     * @example
     * const beginMark = performance.mark("work-begin", {
     *   detail: { description: "Begin of some important work", id: 777 }
     * });
     *
     * doSomething();
     * performance.mark("work-end");
     *
     * const measure = performance.measure("work-duration", "work-begin", "work-end");
     * console.log(`"${beginMark.detail.description}" for id=${beginMark.detail.id} took ${measure.duration} ms`);
     *
     * performance.clearMarks();
     * performance.clearMeasures();
     * @worker
     */
    mark: function (name, markOptions) { },

    /**
     * Creates a named {@link PerformanceEntry} with {@link PerformanceEntry.entryType entryType} "measure" and adds it to the performance timeline.<br>
     *
     * Standard forms of {@link performance.measure measure} supported by JSplitter:
     *
     * ```js
     * performance.measure(name);                     // Timestamp 0 to performance.now().
     * performance.measure(name, startMark);          // Most recent start mark to now.
     * performance.measure(name, startMark, endMark); // Between the named marks.
     * performance.measure(name, options);            // Explicit start/end/duration options.
     * performance.measure(name, {}, endMark);        // Timestamp 0 to the named end mark.
     * ```
     *
     * See {@link PerformanceMeasureOptions} for the options object.
     *
     * In <b>options</b>, {@link PerformanceMeasureOptions.start start} and {@link PerformanceMeasureOptions.end end} may be either mark names or finite non-negative timestamps. {@link PerformanceMeasureOptions.duration duration} may be supplied with exactly one of {@link PerformanceMeasureOptions.start start} or {@link PerformanceMeasureOptions.end end}. If an explicitly named mark does not exist, an error is thrown.<br>
     * Multiple measures may use the same name. Named mark lookup always uses the most recently created matching mark.<br>
     *
     * <b>Compatibility note:</b> for historical JSplitter compatibility, a fourth <b>legacyMeasureOptions</b> argument is also accepted. This form preserves the previous JSplitter precedence rules: existing explicit <b>startMark</b>/<b>endMark</b> values take precedence, while numeric <b>start</b>, <b>end</b>, or <b>duration</b> options fill missing values. New code should prefer the standard forms above.<br>
     * For backward compatibility, an empty positional mark name (<b>""</b>) is treated as omitted rather than as a mark named with an empty string.
     *
     * @param {string} measureName Measure name.
     * @param {(string|PerformanceMeasureOptions)} [startOrMeasureOptions] Start mark name or standard measure options.
     * @param {string} [endMark] End mark name.
     * @param {Object} [legacyMeasureOptions] JSplitter legacy four-argument options object. Supports numeric <b>start</b>, <b>end</b>, <b>duration</b>, and arbitrary <b>detail</b>.
     * @return {PerformanceEntry} The created measure entry.
     * @throws {Error} If a named mark cannot be resolved, a numeric timestamp/duration is invalid, or the standard options contain an invalid combination.
     * @example
     * performance.mark("work-start");
     * doSomething();
     * performance.mark("work-end");
     *
     * const byMarks = performance.measure("work", "work-start", "work-end");
     * const byTimestamp = performance.measure("custom-range", { start: 10, duration: 25 });
     *
     * console.log(byMarks.duration);
     * console.log(byTimestamp.duration);
     * @worker
     */
    measure: function (measureName, startOrMeasureOptions, endMark, legacyMeasureOptions) { },

    /**
     * Returns all {@link PerformanceEntry} objects currently stored in the performance timeline, ordered by {@link PerformanceEntry.startTime startTime}.
     * @return {Array<PerformanceEntry>}
     * @worker
     */
    getEntries: function () { },

    /**
     * Returns timeline entries filtered by entry type and ordered by {@link PerformanceEntry.startTime startTime}.
     * @param {string} type Entry type, for example "mark" or "measure".
     * @return {Array<PerformanceEntry>}
     * @worker
     */
    getEntriesByType: function (type) { },

    /**
     * Returns timeline entries filtered by name and, optionally, entry type. Results are ordered by {@link PerformanceEntry.startTime startTime}.
     * @param {string} name Entry name.
     * @param {string} [type] Optional entry type, for example "mark" or "measure".
     * @return {Array<PerformanceEntry>}
     * @worker
     */
    getEntriesByName: function (name, type) { },

    /**
     * Removes mark entries from the performance timeline.<br>
     * If <b>name</b> is supplied, all marks with that name are removed. If omitted, all mark entries are removed. Clearing a mark also removes it from subsequent named-mark lookup by {@link performance.measure measure}.
     * @param {string} [name] Mark name to clear.
     * @return {undefined}
     * @worker
     */
    clearMarks: function (name) { },

    /**
     * Removes measure entries from the performance timeline.<br>
     * If <b>name</b> is supplied, all measures with that name are removed. If omitted, all measure entries are removed.
     * @param {string} [name] Measure name to clear.
     * @return {undefined}
     * @worker
     */
    clearMeasures: function (name) { },

    /**
     * JSplitter extension that returns a human-readable dump of the current performance timeline.
     * @return {string}
     * @worker
     */
    toString: function () { },

    /**
     * JSplitter compatibility factory that creates a {@link PerformanceObserver PerformanceObserver}.<br>
     * New code may use the standard {@link PerformanceObserver} constructor with a <b>callback</b> argument instead.
     * @param {PerformanceObserverCallback} callback Callback invoked when matching entries are delivered.
     * @return {PerformanceObserver}
     * @worker
     */
    Observer: function (callback) { },

    /**
     * Read-only Unix timestamp in milliseconds corresponding to the origin used by this performance timeline.<br>
     * {@link performance.now now} values are measured relative to this origin.
     *
     * @type {number}
     * @readonly
     * @worker
     */
    timeOrigin: 0.0
};
