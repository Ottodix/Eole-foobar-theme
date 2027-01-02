'use strict';

// Load this script in a panel. The same suite runs first here and then in a Worker.
// Disk tests only use a newly created temporary subfolder of the profile.
async function checkArchive(where, root) {
    let checks = 0;
    function check(ok, name) {
        if (!ok) throw new Error(where + ' failed at ' + name);
        ++checks;
    }
    function throws(fn, name) {
        try { fn(); } catch (e) { check(true, name); return; }
        check(false, name);
    }
    async function rejects(promise, name) {
        try { await promise; } catch (e) { check(true, name); return e; }
        check(false, name);
    }

    const a = zip.Create();
    check(a.Count === 0 && !a.IsModified && !a.IsBusy && a.Path === null, 'initial');
    check(zip.Create.length === 0 && zip.Open.length === 1 && a.TestAsync.length === 0, 'optional arguments');
    throws(() => a.TestAsync.call(zip), 'archive receiver');
    const empty = await a.SaveAsync().Result;
    check(zip.Open(empty).Count === 0, 'empty ZIP');
    const input = new Uint8Array([1, 2, 3, 4]);
    check(a.Add('d/', undefined) === a, 'directory identity');
    check(a.Add('d/тест.txt', 'A\0Б', { Codepage: 1200, WriteBOM: true }) === a, 'text identity');
    check(a.Add('raw', input.subarray(1, 3), { Level: 0 }) === a, 'binary identity');
    input.fill(0);
    a.Comment = 'Первая версия';
    check(a.IsModified && !a.Count && a.GetEntry('raw') === null, 'deferred snapshot');
    let progress;
    const save = a.SaveAsync({ OnProgress: p => { progress = p; } });
    check(a.IsBusy && save.Result instanceof Promise, 'task started');
    check(save.Result === save.Result, 'Result identity');
    throws(() => { save.Result = null; }, 'read-only Result');
    throws(() => save.Abort.call(a), 'task receiver');
    throws(() => a.Close(), 'busy close');
    throws(() => a.Add('x', 'y'), 'busy edit');
    throws(() => a.TestAsync(), 'busy task');
    const bytes = await save.Result;
    check(bytes instanceof Uint8Array && !a.IsBusy && !a.IsModified, 'publish');
    check(progress && progress.EntriesProcessed === 3 && progress.Processed === progress.Total, 'progress');
    check(save.State === 'completed' && !save.Abort(), 'completed');
    check(a.Count === 3 && a.Comment === 'Первая версия', 'comment');
    check(a.GetEntry(0).IsDirectory && a.GetEntry(0).Name === 'd', 'directory');
    const entry = a.GetEntries('**/????.txt')[0];
    check(entry.Index === 1 && entry.Path === 'd/тест.txt' && entry.Name === 'тест.txt', 'metadata');
    check(entry.Modified instanceof Date && entry.Size === 8 && entry.Method === 'deflate', 'text metadata');
    check(a.ReadText(entry.Index, 0) === 'A\0Б', 'UTF-16 BOM');
    check(a.GetEntry('raw').Method === 'store' && a.ReadBinary('raw').join() === '2,3', 'binary copy');
    const b = zip.Open(bytes);
    bytes.fill(0);
    check(await b.TestAsync().Result === true, 'owned input');
    throws(() => b.TestAsync(null), 'null options');
    throws(() => b.TestAsync({ get OnProgress() { b.Close(); } }), 'reentrant task options');
    check(!b.IsClosed && !b.IsBusy && await b.TestAsync(undefined).Result === true, 'explicit undefined after error');
    check(b.Rename('d/', 'other/').Remove(['raw', '**/nope']) === b, 'rename/remove identity');
    check(b.GetEntry('raw') && b.GetEntry('other/тест.txt') === null, 'old snapshot');
    await b.SaveAsync().Result;
    check(!b.GetEntry('raw') && b.ReadText('other/тест.txt', 1200) === 'A\0Б', 'rename subtree');
    for (const overwrite of [true, false]) {
        const move = zip.Create().Add('docs/sub/sub/x', 'deep').Add('docs/sub/x', 'top');
        await move.SaveAsync().Result;
        await move.Rename('docs/sub/', 'docs/', overwrite).SaveAsync().Result;
        check(move.Count === 2 && move.ReadText('docs/x') === 'top' &&
            move.ReadText('docs/sub/x') === 'deep', 'move to ancestor, overwrite=' + overwrite);
        move.Close();
    }
    const implicit = zip.Create().Add('old/a', 'original').Add('newa', 'independent');
    await implicit.SaveAsync().Result;
    await rejects(implicit.Rename('old/', 'new').SaveAsync().Result, 'folder target missing slash');
    check(implicit.IsModified && !implicit.IsBusy && implicit.ReadText('newa') === 'independent' &&
        implicit.ReadText('old/a') === 'original', 'invalid rename rollback');
    await implicit.DiscardChanges().Rename('old/', 'new/').SaveAsync().Result;
    check(implicit.ReadText('new/a') === 'original' && implicit.ReadText('newa') === 'independent', 'retry rename');
    implicit.Close();
    b.Comment = '';
    check(b.Remove('**').DiscardChanges() === b && !b.IsModified && b.Comment === a.Comment, 'discard');
    await b.Add('dup', 'first').Add('dup', 'ignored', { Overwrite: false }).SaveAsync().Result;
    check(b.ReadText('dup') === 'first', 'keep');
    await b.Add('dup', 'last').SaveAsync().Result;
    check(b.ReadText('dup') === 'last', 'replace');
    await b.Remove(b.GetEntry('dup').Index).SaveAsync().Result;
    check(!b.GetEntry('dup'), 'remove by index');
    for (const name of ['../bad', 'C:\\bad', '/bad', 'a/../../bad', 'nul\0bad'])
        throws(() => b.Add(name, 'bad'), 'path validation');
    throws(() => b.Add('bad', {}), 'invalid data');
    throws(() => b.Remove([]), 'empty patterns');
    throws(() => b.ReadBinary(999), 'invalid index');
    throws(() => b.Add('bad', 'x', { get Level() { b.Close(); return 1; } }), 'reentrant options');
    throws(() => zip.Open(new Uint8Array([1, 2, 3])), 'invalid ZIP');
    throws(() => zip.Create({ Level: 10 }), 'invalid level');
    throws(() => b.ExtractAsync(root, { OnProgress: 1 }), 'invalid progress');
    const error = await rejects(b.TestAsync({ OnProgress() { throw new Error('callback'); } }).Result, 'callback');
    check(error.message === 'callback' && !b.IsBusy, 'callback error identity');
    for (const Encryption of ['aes256', 'zipcrypto']) {
        const data = await zip.Create({ Password: 'test', Encryption }).Add('secret', 'value').SaveAsync().Result;
        const locked = zip.Open(data);
        check(locked.GetEntry(0).IsEncrypted, Encryption);
        await rejects(locked.TestAsync().Result, 'password required');
        const unlocked = zip.Open(data, { Password: 'test' });
        await unlocked.Rename('secret', 'moved').SaveAsync().Result;
        check(unlocked.ReadText('moved') === 'value', 'encrypted raw copy');
    }

    check(!utils.IsDirectory(root) && utils.CreateFolder(root), 'unique test directory');
    try {
        const inputDir = root + '\\input';
        const target = root + '\\archive.zip';
        const output = root + '\\out';
        const c = zip.Create();
        check(c.AddFolder(inputDir, 'data') === c, 'AddFolder identity');
        check(c.Remove('data/**/*.tmp') === c, 'Remove identity');
        check(c.AddFile(inputDir + '\\late.txt', 'copy.txt') === c, 'AddFile identity');
        check(utils.CreateFolder(inputDir), 'create input after queueing');
        check(utils.WriteTextFile(inputDir + '\\late.txt', 'late', false), 'write input');
        check(utils.WriteTextFile(inputDir + '\\omit.tmp', 'skip', false), 'write excluded');
        check(await c.SaveAsync(target).Result === undefined && c.Path !== null, 'disk save');
        check(c.Count === 2 && c.ReadText('data/late.txt') === 'late', 'deferred files');
        await c.ExtractAsync(output, 'data/', { Flatten: true }).Result;
        check(utils.ReadTextFile(output + '\\late.txt') === 'late' && !utils.IsFile(output + '\\copy.txt'), 'extract');
        await c.Remove('data/').Add('new', 'ok').SaveAsync().Result;
        check(zip.Open(target).ReadText('new') === 'ok', 'update original');
        const bad = c.AddFile(inputDir + '\\missing.txt').SaveAsync();
        await rejects(bad.Result, 'missing file');
        check(bad.State === 'failed' && c.IsModified && !c.IsBusy, 'retry state');
        check(!bad.Abort(), 'cannot cancel failed save');
        check(zip.Open(target).Count === 2, 'rollback');
        c.DiscardChanges();
        const cancel = c.Add('large', new Uint8Array(4 * 1024 * 1024)).SaveAsync();
        if (cancel.Abort()) {
            const reason = await rejects(cancel.Result, 'abort');
            check(reason.name === 'AbortError' && cancel.State === 'aborted', 'abort state');
            check(c.IsModified && zip.Open(target).Count === 2, 'abort rollback');
            c.DiscardChanges();
        } else await cancel.Result; // The native operation can win the race.
        check(await c.SaveAsync(null).Result instanceof Uint8Array && c.Path === null, 'back to memory');
        c.Close();
        c.Close();
        check(c.IsClosed, 'close');
        throws(() => c.GetEntries(), 'after close');

        const writers = [zip.Open(target), zip.Open(target)];
        const saves = writers.map((writer, i) => writer.Add('writer' + i, String(i)).SaveAsync());
        const results = await Promise.allSettled(saves.map(task => task.Result));
        const winner = results.findIndex(result => result.status === 'fulfilled');
        check(winner !== -1 && results[1 - winner].status === 'rejected', 'one concurrent save succeeds');
        const loser = writers[1 - winner];
        check(!loser.IsBusy && loser.IsModified && saves[1 - winner].State === 'failed', 'stale edits retained');
        const current = zip.Open(target);
        check(current.ReadText('writer' + winner) === String(winner) &&
            !current.GetEntry('writer' + (1 - winner)), 'winner survives stale save');
        current.Close();
        writers.forEach(writer => writer.Close());
    } finally {
        check(utils.RemovePath(root) > 0, 'cleanup');
    }
    return where + ' PASS (' + checks + ')';
}

async function runZipTests() {
    const prefix = fb.ProfilePath + 'zip-test-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    console.log(await checkArchive('Panel', prefix + '-panel'));
    console.log(await Worker.RunAsync(checkArchive, 'Worker', prefix + '-worker'));
    console.log('ZipArchive ALL PASS');
}
runZipTests().catch(error => console.log('ZipArchive FAILED', String(error), error.stack || ''));
