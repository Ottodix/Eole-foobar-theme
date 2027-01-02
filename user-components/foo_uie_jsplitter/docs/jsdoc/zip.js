/**
 * Defaults for a new or existing ZIP. Existing entries retain their original compression and encryption when copied.
 * @typedef {Object} ZipOptions
 * @property {number} [Level=6] 0 stores files without compression, 1 to 9 select Deflate compression.
 * @property {boolean} [Overwrite=true] Default for additions and renames inside the archive.
 * @property {string} [Password=""] Password for reading protected entries and encrypting new files. An empty string leaves new files unencrypted.
 * @property {string} [Encryption="aes256"] Encryption for new files with a password. Use "zipcrypto" only for compatibility with older readers.
 * @property {number} [Codepage=65001] Filename code page for entries without a UTF-8 flag when opening an archive.
 */

/**
 * @typedef {Object} ZipAddOptions
 * @property {boolean} [Overwrite=undefined] Inherits {@link ZipOptions.Overwrite ZipOptions.Overwrite} (true by default). Set to false to keep an existing entry with the same path.
 * @property {number} [Level=undefined] Inherits {@link ZipOptions.Level ZipOptions.Level} (6 by default). Use 0 to store files without compression or 1 to 9 for Deflate.
 * @property {number} [Codepage=65001] Encoding for string data in {@link ZipArchive#Add ZipArchive.Add}.
 * @property {boolean} [WriteBOM=false] Prefix Unicode text with a byte order mark.
 */

/**
 * @typedef {Object} ZipEntry
 * @property {number} Index Zero-based index in the last saved directory, even for filtered lists.
 * @property {string} Path Relative path with forward slashes. Directory paths end in a slash.
 * @property {string} Name Last component without the trailing slash.
 * @property {number} Size Uncompressed bytes.
 * @property {number} CompressedSize Stored bytes, including encryption overhead.
 * @property {string} Method "store", "deflate" or "unknown".
 * @property {number} CRC32 Unsigned checksum. May be zero for AES entries.
 * @property {Date} Modified Last modification time.
 * @property {boolean} IsDirectory
 * @property {boolean} IsEncrypted
 * @property {string} Comment Entry comment.
 */

/**
 * @typedef {Object} ZipProgress
 * @property {string} Stage "preparing", "writing", "extracting" or "testing".
 * @property {string} Path Current entry path, or an empty string before processing.
 * @property {number} Processed Bytes processed. Saving counts compressed bytes for raw copies and input bytes for new entries.
 * @property {number} Total Total bytes, or -1 while preparing.
 * @property {number} EntriesProcessed Completed entries.
 * @property {number} EntriesTotal Number of selected entries once preparation is complete.
 */

/**
 * @typedef {Object} ZipTaskOptions
 * @property {function(ZipProgress):void} [OnProgress=undefined] No progress callback by default. The callback runs on the calling script thread. Updates are throttled and combined. An exception rejects {@link ZipTask#Result ZipTask.Result} and requests cancellation. Work already committed stays committed.
 * @property {boolean} [Overwrite=true] Controls files on disk independently of {@link ZipOptions}. When <b>false</b>, {@link ZipArchive#SaveAsync ZipArchive.SaveAsync} rejects if the destination exists and {@link ZipArchive#ExtractAsync ZipArchive.ExtractAsync} skips existing files.
 * @property {boolean} [Flatten=false] Set to true to extract files without their subdirectories.
 */

/**
 * ZIP and ZIP64 archives in panels and Workers. Use {@link zip.Create} to start an archive or {@link zip.Open} to inspect or edit an existing one.
 * Relative filesystem paths follow the same rules as {@link utils.ReadTextFile}. Internal paths are relative to the archive root.
 * See <a href="ZipArchive.html#entry-patterns">entry patterns</a> for selecting files by name, extension or directory.
 * @namespace
 * @worker
 */
let zip = {
    /**
     * Creates an empty archive. Choose a destination when calling {@link ZipArchive#SaveAsync ZipArchive.SaveAsync}.
     * @param {ZipOptions=} [options=undefined] Defaults for new entries. {@link ZipOptions.Codepage Codepage} applies only when opening an archive.
     * @return {ZipArchive}
     * @example
     * async function backup(folder, destination) {
     *     await zip.Create()
     *         .AddFolder(folder, 'data')
     *         .Remove(['data\\**\\*.tmp', 'data/cache/'])
     *         .Add('version.txt', '1')
     *         .SaveAsync(destination, { Overwrite: false }).Result;
     * }
     * @sourceFile ../../component/samples/basic/ZipArchive.js
     * @worker
     */
    Create: function (options) { },

    /**
     * Reads the central directory synchronously. Large archives with many entries can be opened inside a {@link Worker}.
     * File sources are reopened as needed. Reopen the archive if another application changes the file.
     * The supplied <b>Uint8Array</b> is copied. In-memory ZIPs and individual synchronous reads are limited to 2,147,483,647 bytes and available memory.
     * @param {string|Uint8Array} source File path or ZIP bytes.
     * @param {ZipOptions=} [options=undefined] Options for reading the archive and adding new entries.
     * @return {ZipArchive}
     * @throws {Error} If the archive cannot be opened or contains invalid relative paths.
     * @example
     * const archive = zip.Open('D:\\Backups\\music.zip');
     * for (const entry of archive.GetEntries('**\\cover.jpg')) console.log(entry.Path);
     * archive.Close();
     * @worker
     */
    Open: function (source, options) { }
};
