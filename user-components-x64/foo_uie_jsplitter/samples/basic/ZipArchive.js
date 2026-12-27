'use strict';

// Run in a panel. The example works entirely in memory.
async function example() {
    const archive = zip.Create()
        .Add('docs/readme.txt', 'Hello from JSplitter!')
        .Add('docs/draft.tmp', 'This file will be excluded')
        .Add('data.bin', new Uint8Array([0, 1, 2, 255]), { Level: 0 })
        .Remove('**/*.tmp')
        .Rename('docs/', 'notes/');

    archive.Comment = 'JSplitter ZIP example';
    const task = archive.SaveAsync({
        OnProgress: p => console.log(p.Stage, p.EntriesProcessed, '/', p.EntriesTotal)
    });
    const bytes = await task.Result;
    console.log('ZIP size', bytes.length);
    archive.Close();

    const copy = zip.Open(bytes);
    await copy.TestAsync().Result;
    for (const entry of copy.GetEntries()) console.log(entry.Path, entry.Size, entry.Method);
    console.log(copy.ReadText('notes/readme.txt'));
    console.log(Array.from(copy.ReadBinary('data.bin')));
    copy.Close();
}

// Optional disk example. Existing destination files are left untouched.
async function backup(folder, destination) {
    await zip.Create()
        .AddFolder(folder, 'files')
        .Remove(['files/cache/', 'files/**/*.tmp'])
        .SaveAsync(destination, { Overwrite: false }).Result;
}

example().catch(error => console.log('ZipArchive error', String(error)));
