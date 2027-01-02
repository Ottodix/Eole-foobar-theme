# Eole Foobar theme - HiDPI version

This is a community-maintained skin for the [foobar2000](https://www.foobar2000.org) audio player. 
This theme requires foobar2000 2.26 or newer; both 32-bit and 64-bit builds are supported.
Follow the [instructions below](https://github.com/Ottodix/Eole-foobar-theme#installation) to install it properly.

## Contribute to the theme

If you've got some knowledge in Javascript, feel free to suggest code performance improvements, report bugs, or submit fixes.
Just open an issue ticket, share the code, or create a pull request. 

## Preview

![alt text](https://raw.githubusercontent.com/Ottodix/Eole-foobar-theme/master/preview.png)

## Installation

0. Close foobar.

1. Download this [github repository](https://github.com/Ottodix/Eole-foobar-theme/zipball/master/) and copy the matching folders into your foobar profile directory (`themes` and `milkdrop2`, plus the component folder for your architecture):
   - 64-bit foobar2000: `user-components-x64`
   - 32-bit foobar2000: `user-components`
   - STANDARD foobar2000 installation: your foobar profile directory is in here: `%AppData%\foobar2000` or `%AppData%\foobar2000-v2`
   - PORTABLE foobar2000 installation: your foobar profile directory is in a folder named "`profile`" inside your installation directory.

2. Run foobar, choose `Columns UI` as user interface (from the prompt, or in `File` > `Preferences` > `Display`).
   - If `Columns UI` is not present Download and install [Columns UI](https://www.foobar2000.org/components/view/foo_ui_columns) component, restart foobar. Select `Columns UI` from the user interface prompt.

4. From the Columns UI settings in `File` > `Preferences` > `Display` > `Columns UI`, click on `Import`, and select the following file: `[FOOBAR_PROFILE_DIRECTORY]\themes\eole\columnsUI_eole.fcl`.

## Optional
  
If you want some extra polish you can change the systray icon: Click the `Foobar` button in the top left and navigate to `File` > `Preferences` > `Display` > `Columns UI`. Go to the `Notification area` tab and tick `Use custom icon`, then click `Select icon...` and select the file `[FOOBAR_PROFILE_DIRECTORY]\themes\eole\img\systray icons\white\uniEC4F.ico` (or any of the alternative icons in this folder).

That's it! Enjoy your music!

## Useful to know

- Eole uses a cover cache. The cover cache is built little by little: when a cover is displayed, if it isn't stored yet in the cache, it will be added to it. So on first display of any cover, it will be a little bit slow, but it will be a lot faster on subeequent displays. This cache is based on the `%album artist%` and `%album%` tags. After updating an existing cover, you must manually refresh it in foobar. Just right click on the cover needing to be refreshed and click `Refresh this image`.

- The library browser panel has an option to load every cover from the image cache at startup, which is enabled by default and allows to browse your library without waiting for the covers to load. Foobar memory usage is higher when this option is enabled, because all the covers are loaded into memory. This option has an effect only once the image cache is already built, which is done little by little: when a cover is displayed, if it isn't stored yet in the cache, it will be added to the cache.

- Most panels have a settings menu which can be accessed with a right click. You can also look for the hamburger (3 dots) menu icons. And if you want to get your hands dirty and edit a panel, press `SHIFT` when right clicking and click `Configure` to see which files contain the related scripts.

## Credits
- [eepytofu](https://github.com/eepytofu/) - 64-bit port
- [NeroWolfe75](https://github.com/NeroWolfe75) - HiDPI version
- [dima-lur](https://github.com/dima-lur) — [JSplitter](https://github.com/dima-lur/jsplitter)
- [TheQwertiest](https://github.com/TheQwertiest): original Spider Monkey Panel [foo_spider_monkey_panel](https://github.com/TheQwertiest/foo_spider_monkey_panel)
- [marc2003](https://github.com/marc2k3): original [foo_jscript_panel](https://github.com/marc2k3/foo_jscript_panel)
- [T.P. Wang](https://hydrogenaud.io/index.php?action=profile;u=44175): original [WSH Panel Mod](https://code.google.com/archive/p/foo-wsh-panel-mod).
- [Br3tt aka Falstaff](https://www.deviantart.com/br3tt): original code for most of the panels
- [WilB](https://github.com/Wil-B): original code of the [library tree panel](https://github.com/Wil-B/Library-Tree), and [biography panel](https://github.com/Wil-B/Biography)
