/**
 * Represents a bitmap image. Bitmap operations report native failures as JavaScript {@link Error} exceptions.
 * Accessing a bitmap after its ownership has been transferred to a {@link Worker} also throws {@link Error}.
 * Some methods report failure through their return values. For example, {@link GdiBitmap#GetPixelData GetPixelData} can return <b>null</b> and {@link GdiBitmap#SaveAs SaveAs} can return <b>false</b>.
 *
 * {@link GdiBitmap#ApplyMask ApplyMask}, {@link GdiBitmap#RotateFlip RotateFlip} and {@link GdiBitmap#StackBlur StackBlur}
 * modify the current bitmap and return it. {@link GdiBitmap#Resize Resize}, {@link GdiBitmap#ApplyAlpha ApplyAlpha}
 * and {@link GdiBitmap#InvertColours InvertColours} each return a new bitmap.
 * Call {@link GdiBitmap#ReleaseGraphics ReleaseGraphics} before processing the bitmap or transferring it to a {@link Worker}.
 * @example
 * const cover = gdi.Image('D:\\Images\\cover.png');
 * if (cover) {
 *     const preview = cover.Resize(320, 320);
 *     console.log(preview.StackBlur(6) === preview); // true
 *     const faded = preview.ApplyAlpha(180);
 *     console.log(faded === preview); // false
 * }
 * @constructor
 * @param {GdiBitmap} arg
 * @throws {Error} If the source bitmap is invalid or detached, or the copy cannot be created.
 * @worker
 * @cloneable
 * @transferable
 */
function GdiBitmap(arg) {

    /**
     * @type {number}
     * @readonly
     * @throws {Error} If the bitmap is detached.
     * @worker
     */
    this.Height = undefined;// (uint) (read)

    /**
     * @type {number}
     * @readonly
     * @throws {Error} If the bitmap is detached.
     * @worker
     */
    this.Width = undefined;// (uint) (read)

    /**
     * Original encoded image format, as an uppercase string (e.g. "JPEG", "PNG", "WEBP" or "SVG").
     * The format is determined by the decoder, not by the file extension. This also applies to embedded album artwork.
     * Returns null for bitmaps created from scratch or raw pixel data, or when the original format is unknown.
     * The original format is preserved by operations such as {@link GdiBitmap#Clone Clone}, {@link GdiBitmap#Resize Resize} and {@link GdiBitmap#ApplyAlpha ApplyAlpha}, as well as {@link Worker} cloning and transfer.
     * Saving the bitmap does not change this property.
     *
     * Recognized formats: BMP, JPEG, PNG, GIF, TIFF, ICO, WEBP, SVG, WMF, EMF, WMP, DDS, HEIF, DNG, RAW and JXL.
     * Actual format support depends on the backend and available image decoders.
     *
     * @type {?string}
     * @readonly
     * @example
     * const img = gdi.Image('D:\\Images\\cover.png');
     * if (img) console.log(img.SourceFormat); // "PNG"
     * console.log(gdi.CreateImage(100, 100).SourceFormat); // null
     * @throws {Error} If the bitmap is detached.
     * @worker
     */
    this.SourceFormat = undefined;

    /**
     * Scales the opacity of a copy.
     * @param {number} alpha Opacity multiplier from 0 (transparent) to 255 (unchanged).
     * @return {GdiBitmap} A new bitmap. The original stays unchanged.
     * @throws {Error} If the bitmap cannot be created or the alpha operation fails.
     * @worker
     */
    this.ApplyAlpha = function (alpha) { }; // (GdiBitmap)

    /**
     * Applies a mask to this bitmap.
     *
     * For reliable results, finish drawing on both the bitmap and the mask with {@link GdiBitmap#ReleaseGraphics ReleaseGraphics} before applying the mask.
     * @see {@link GdiBitmap#ApplyMaskNew ApplyMaskNew}
     * @param {GdiBitmap} mask A mask with matching dimensions.
     * @return {GdiBitmap} The same instance for method chaining.
     * @chainable
     * @throws {Error} If either bitmap is detached, the mask is invalid or the operation fails.
     * @sourceFile ../../component/samples/basic/ApplyMask.js
     * @worker
     */
    this.ApplyMask = function (mask) { }; // (GdiBitmap)

    /**
     * Applies a mask to a copy.
     * @see {@link GdiBitmap#ApplyMask ApplyMask}
     * @param {GdiBitmap} mask A mask with matching dimensions.
     * @return {GdiBitmap} A new bitmap. The original stays unchanged.
     * @throws {Error} If either bitmap is detached, the mask is invalid or the operation fails.
     * @example
     * const masked = cover.ApplyMaskNew(mask).StackBlur(4);
     * @worker
     */
    this.ApplyMaskNew = function (mask) { }; // (GdiBitmap)

    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @return {GdiBitmap}
     * @throws {Error} If the requested region cannot be copied.
     * @worker
     */
    this.Clone = function (x, y, w, h) { }; // (GdiBitmap)

    /**
     * Create a DDB bitmap from {@link GdiBitmap GdiBitmap}, which is used in {@link GdiGraphics#GdiDrawBitmap GdiGraphics.GdiDrawBitmap}
     *
     * @return {GdiRawBitmap}
     * @throws {Error} If the raw bitmap cannot be created.
     * @worker
     */
    this.CreateRawBitmap = function () { }; // (GdiRawBitmap)

    /**
     * Creates a new bitmap containing a solid-colour silhouette of the current image.
     * The source RGB channels are ignored; the alpha channel defines the shape, including antialiased edges.
     * The resulting alpha is the source alpha multiplied by the alpha of the specified colour.
     * With an opaque colour, the original transparency is preserved. Fully transparent pixels remain transparent.
     * This is not a binary or luminance mask. The current bitmap is not modified.
     * The new bitmap retains the original dimensions, DPI and {@link GdiBitmap#SourceFormat SourceFormat} metadata.
     * The operation is performed natively without creating a JavaScript pixel array.
     * Cache the result rather than creating a new bitmap on every {@link module:Callbacks.on_paint on_paint} call.
     *
     * @param {number=} [colour=0xFF000000] ARGB colour (0xAARRGGBB). Defaults to opaque black.
     * @return {GdiBitmap} A new bitmap containing the silhouette.
     * @throws {Error} If the mask cannot be created.
     * @example
     * const mask = img.CreateShapeMask();
     * const icon = img.CreateShapeMask(0xFF4285F4);
     * const shadow = img.CreateShapeMask(0x80000000);
     * shadow.StackBlur(10);
     * @sourceFile ../../component/samples/basic/CreateShapeMask.js
     * @see {@link GdiBitmap#ApplyMask ApplyMask}
     * @worker
     */
    this.CreateShapeMask = function (colour) { }; // (GdiBitmap) [, colour]

    /**
     * Returns up to <b>max_count</b> representative colours found in the image.<br>
     * This is a legacy colour extraction method. For colour frequency information and
     * more advanced clustering, use {@link GdiBitmap#GetColourSchemeJSON GetColourSchemeJSON}
     * or {@link GdiBitmap#GetColourSchemeJSONV2 GetColourSchemeJSONV2}.
     *
     * @param {number} max_count maximum number of colours to return
     * @return {Array<number>}
     * @throws {Error} If the bitmap is detached or the pixel data cannot be accessed.
     * @worker
     */
    this.GetColourScheme = function (max_count) { }; // (Array)

    /**
     * Extracts representative colours from the image using K-means clustering in the RGB colour space.<br>
     * Returns a JSON string. Use <b>JSON.parse</b> to obtain the array.<br>
     * Each entry's <b>freq</b> is the fraction of sampled pixels assigned to that colour cluster.<br>
     * Large images are sampled at regular intervals. If only the most frequent clusters are
     * returned, their frequencies may add up to less than 1.<br>
     * Uses a different method for calculating colours than {@link GdiBitmap#GetColourScheme GetColourScheme}.
     *
     * @param {number} max_count maximum number of colours to return
     * @return {string} JSON array string. May be "[]" if no colours can be extracted.
     *
     * @throws {Error} If the bitmap is detached or an exception is raised while extracting colours.
     * @example
     * // See docs\Helpers.js for "toRGB" function.
     * img = ... // use utils.GetAlbumArtV2 / gdi.Image / etc
     * colours = JSON.parse(img.GetColourSchemeJSON(5));
     * console.log(colours[0].col); // 4290772992
     * console.log(colours[0].freq); // 0.34
     * console.log(toRGB(colours[0].col)); // [192, 0, 0]
     * @worker
     */
    this.GetColourSchemeJSON = function (max_count) { }; // (string)

    /**
     * Extracts representative colours from the image using K-means++ clustering in the Oklab colour space.<br>
     * Returns a JSON string. Use <b>JSON.parse</b> to obtain the array.<br>
     * Each entry contains a colour and its relative frequency in the clustered image.<br>
     * K-means++ initialization improves the distribution of the initial cluster centres, while Oklab
     * provides a perceptually more uniform distance metric than RGB.<br>
     * The optional <b>min_chroma</b> parameter limits the initial cluster centre selection to pixels with at
     * least the specified Oklab chroma. It does not filter pixels or colours from the clustering result.
     *
     * @param {number} max_count maximum number of colours to return
     * @param {number} [min_chroma=0.0] minimum Oklab chroma for pixels used as initial cluster centres
     * @return {string} JSON array string. May be "[]" if no colours can be extracted.
     *
     * @throws {Error} If the bitmap is detached or an exception is raised while extracting colours.
     * @example
     * // See docs\Helpers.js for "toRGB" function.
     * img = ... // use utils.GetAlbumArtV2 / gdi.Image / etc
     * colours = JSON.parse(img.GetColourSchemeJSONV2(10, 0.02));
     * console.log(colours[0].col); // 4290772992
     * console.log(colours[0].freq); // 0.34
     * console.log(toRGB(colours[0].col)); // [192, 0, 0]
     * @worker
     */
    this.GetColourSchemeJSONV2 = function (max_count, min_chroma) { }; // (string)

    /**
     * Builds an image-derived UI colour scheme for styling interface surfaces, text and interaction states from the bitmap.<br>
     * <br>
     * The image is analysed in <b>OKLab</b> using the same weighted <b>K-means++</b> palette extraction as {@link GdiBitmap#GetColourSchemeJSONV2 GetColourSchemeJSONV2}.<br>
     * The palette stage uses <b>paletteSize</b> centroids, after which colours are assigned to five semantic UI roles:<br>
     * <b>Background</b>, <b>Text</b>, <b>Playing background</b>, <b>Focus frame</b> and <b>Selection background</b>.<br>
     * <br>
     * The returned colours are unsigned 32-bit <b>ARGB</b> values.<br>
     * <b>Background</b> and <b>Text</b> are opaque.<br>
     * State colours may contain alpha and are intended to be composited over <b>Background</b>.<br>
     * <b>playingBackgroundColor</b> contains the Playing accent RGB together with the recommended alpha for a background highlight.<br>
     * The same RGB channels can also be used at full opacity for a solid Playing indicator.<br>
     * <br>
     * * The algorithm favours a representative image colour family for <b>Background</b>, prefers light body text unless the selected surface requires dark text, and uses independent image colour families for interaction/state accents when suitable candidates are available.<br>
     * <br>
     * Returns an empty object <b>{}</b> if a colour scheme cannot be generated.<br>
     * 
     * @param {number} [paletteSize=15] <b>Palette size.</b> Number of <b>K-means++</b> colour centroids used as the input palette.<br>
     * @returns {string} <b>JSON object string.</b> Contains <b>backgroundColor</b>, <b>textColor</b>, <b>playingBackgroundColor</b>, <b>focusFrameColor</b> and <b>selectionBackgroundColor</b>.<br>
     *
     * @throws {Error} If the bitmap is detached or an exception is raised while generating the colour scheme.
     * @example
     * const colours = JSON.parse(image.GetThemeColourSchemeJSON());
     *
     * if (Object.keys(colours).length) {
     *     const playingIndicatorColor =
     *         0xFF000000 | (colours.playingBackgroundColor & 0x00FFFFFF);
     *
     *     console.log(colours.backgroundColor);
     *     console.log(colours.textColor);
     *     console.log(colours.playingBackgroundColor);
     *     console.log(playingIndicatorColor);
     *     console.log(colours.focusFrameColor);
     *     console.log(colours.selectionBackgroundColor);
     * }
     * 
     * @sourceFile ../../component/samples/complete/theme colour scheme.js
     * @worker
     */
    this.GetThemeColourSchemeJSON = function (paletteSize) { }; // (string)
    
    /**
     * Starts a drawing session on this bitmap. Call {@link GdiBitmap#ReleaseGraphics ReleaseGraphics} in a <b>finally</b> block to end it.
     * Keep a reference to the bitmap until the session ends. The graphics object does not keep its bitmap alive.
     * Release the graphics object before transferring this bitmap to a {@link Worker}.
     *
     * @return {GdiGraphics}
     * @throws {Error} If a graphics object cannot be created.
     * @example
     * const img = gdi.CreateImage(100, 100);
     * const gr = img.GetGraphics();
     * try {
     *     gr.FillSolidRect(10, 10, 80, 80, 0xffff0000);
     * } finally {
     *     img.ReleaseGraphics(gr);
     * }
     * const thumbnail = img.Resize(50, 50).StackBlur(5);
     * @worker
     */
    this.GetGraphics = function () { };

    /**
     * Extract raw pixels from bitmap as a byte array in specified pixel format.
     * Indexed and other uncommon source pixel formats are converted when necessary, without modifying the original bitmap.
     *
     * @param {string} [format="bgra32"] Pixel format string (default: "bgra32")
     * Supported formats:<br>
     *   "bgra32"  32bpp BGRA<br>
     *   "rgba32"  32bpp RGBA<br>
     *   "bgr24"   24bpp BGR<br>
     *   "rgb24"   24bpp RGB<br>
     * @returns {?Uint8Array} null if the requested format is unsupported or pixel extraction or conversion fails.
     * @throws {Error} If the bitmap is detached or a JavaScript exception occurs while preparing the result.
     * @example
     * const img = gdi.Image(`${fb.ComponentPath}\\samples\\d2d\\images\\Field.jpg`);
     * 
     * let imgPixelData = img.GetPixelData();
     * 
     * utils.WriteBinaryFile("D:\\Field.bin", imgPixelData);
     * 
     * let rData = utils.ReadBinaryFile("D:\\Field.bin");
     * 
     * let rImg = gdi.CreateImageFromPixelData(rData, 2208, 1242);
     * 
     * function on_paint(gr) {
     *     gr.DrawImage(rImg, 0, 0, img.Width, img.Height, 0, 0, img.Width, img.Height);
     * }
     * @worker
     */
    this.GetPixelData = function(format) { };

    /**
     * Checks whether the current bitmap contains at least one fully or partially transparent pixel (alpha less than 255).
     * An image with an alpha channel may still be fully opaque. Unlike {@link GdiBitmap#SourceFormat SourceFormat}, this method checks the current pixel data, not the original image format.
     * The result is not cached, so subsequent calls reflect changes to the bitmap.
     * Images without an alpha channel can be rejected without scanning their pixels.
     * Indexed images are checked using the palette entries actually referenced by their pixels.
     * No pixel array is created in JavaScript. Avoid calling this method repeatedly inside {@link module:Callbacks.on_paint on_paint}.
     *
     * @return {boolean} true if any pixel is not fully opaque; otherwise false.
     * @throws {Error} If the required pixel data cannot be accessed.
     * @example
     * const img = gdi.Image('D:\\Images\\cover.png');
     * if (img) {
     *     const preview = img.Resize(200, 200);
     *     const transparent = preview.HasTransparency();
     *     preview.SaveAs(transparent ? 'D:\\preview.png' : 'D:\\preview.jpg',
     *         transparent ? 'image/png' : 'image/jpeg');
     * }
     * @worker
     */
    this.HasTransparency = function () { }; // (boolean)

    /**
     * Inverts the colours of a copy.
     * @return {GdiBitmap} A new bitmap. The original stays unchanged.
     * @throws {Error} If the bitmap is detached or the inversion fails.
     * @worker
     */
    this.InvertColours = function () { }; // (GdiBitmap)

    /**
     * Ends the drawing session. To draw again, request a new graphics object with {@link GdiBitmap#GetGraphics GetGraphics}.
     *
     * @param {GdiGraphics} gr The graphics object returned by {@link GdiBitmap#GetGraphics GetGraphics} on this bitmap.
     * @return {number} HRESULT. <b>S_OK</b> (0) on success; <b>E_POINTER</b> or <b>E_INVALIDARG</b> for invalid graphics objects.
     * @throws {Error} If a JavaScript exception occurs while handling the graphics object.
     * @worker
     */
    this.ReleaseGraphics = function (gr) { }; // (HRESULT)

    /**
     * Creates a resized copy.
     * @param {number} w Width in pixels.
     * @param {number} h Height in pixels.
     * @param {number=} [mode=0] See {@link module:Flags.InterpolationMode InterpolationMode}
     * @return {GdiBitmap} A new bitmap. The original stays unchanged.
     * @throws {Error} If the bitmap is detached or resizing fails.
     * @worker
     */
    this.Resize = function (w, h, mode) { }; // (GdiBitmap)

    /**
     * Rotates or flips this bitmap.
     *
     * For reliable results, call {@link GdiBitmap#ReleaseGraphics ReleaseGraphics} before rotating or flipping the bitmap.
     * @see {@link GdiBitmap#RotateFlipNew RotateFlipNew}
     * @param {number} mode See {@link module:Flags.RotateFlipType RotateFlipType}
     * @return {GdiBitmap} The same instance for method chaining.
     * @chainable
     * @throws {Error} If the bitmap is detached or the rotation or flip fails.
     * @worker
     */
    this.RotateFlip = function (mode) { }; // (GdiBitmap)

    /**
     * Rotates or flips a copy.
     * @see {@link GdiBitmap#RotateFlip RotateFlip}
     * @param {number} mode See {@link module:Flags.RotateFlipType RotateFlipType}
     * @return {GdiBitmap} A new bitmap. The original stays unchanged.
     * @throws {Error} If the bitmap is detached or the rotation or flip fails.
     * @worker
     */
    this.RotateFlipNew = function (mode) { }; // (GdiBitmap)

    /**
     * Saves the bitmap to an image file.
     *
     * Relative filesystem paths are resolved as described in {@link utils.ReadTextFile}.
     *
     * @param {string} path Absolute or script-relative file path including file extension. The parent folder must already exist.
     * @param {string=} [format='image/png']
     *      "image/png"<br>
     *      "image/bmp"<br>
     *      "image/jpeg"<br>
     *      "image/gif"<br>
     *      "image/tiff"
     * @return {boolean} true on success; false on an ordinary encoding or file-saving failure.
     *
     * @throws {Error} If the bitmap is detached or another exception is raised. Ordinary encoding or file-saving failures are reported as false.
     * @example
     * let img = utils.GetAlbumArtEmbedded(fb.GetFocusItem().RawPath, 0);
     * if (img) {
     *     img.SaveAs("D:\\export.jpg", "image/jpeg");
     * }
     * @worker
     */
    this.SaveAs = function (path, format) { }; // (boolean) [, format]

    /**
     * Blurs this bitmap.
     * If GDI+ cannot lock the pixels, the image stays unblurred.
     *
     * For reliable results, call {@link GdiBitmap#ReleaseGraphics ReleaseGraphics} before blurring the bitmap.
     * @see {@link GdiBitmap#StackBlurNew StackBlurNew}
     * @param {number} radius Valid values 2-254.
     * @return {GdiBitmap} The same instance for method chaining.
     * @chainable
     * @throws {Error} If the bitmap is detached or another exception is raised.
     * @example <caption>Blur text</caption>
     * // `samples/basic/StackBlur (text).js`
     * @worker
     */
    this.StackBlur = function (radius) { }; // (GdiBitmap)

    /**
     * Blurs a copy.
     * If GDI+ cannot lock the pixels, the image stays unblurred.
     * @see {@link GdiBitmap#StackBlur StackBlur}
     * @param {number} radius Valid values 2-254.
     * @return {GdiBitmap} A new bitmap. The original stays unchanged.
     * @throws {Error} If the bitmap is detached or another exception is raised.
     * @sourceFile ../../component/samples/basic/StackBlur (image).js
     * @worker
     */
    this.StackBlurNew = function (radius) { }; // (GdiBitmap)
}

/**
 * Constructor may fail if font is not present.<br>
 *
 * Performance note: try caching and reusing {@link GdiFont} objects,
 * since the maximum amount of such objects is hard-limited by Windows.
 * {@link GdiFont} creation will fail after reaching this limit.
 * @cloneable
 * @constructor
 * @param {string} name
 * @param {number} size_px See {@link module:Helpers.Point2Pixel Point2Pixel} function for conversions
 * @param {number=} [style=0] See {@link module:Flags.FontStyle FontStyle} flags
 * @worker
 */
function GdiFont(name, size_px, style) {
    /**
     * @type {number}
     * @readonly
     *
     * @example
     * console.log(my_font.Height); // 15
     * @worker
     */
    this.Height = undefined;//    (uint)(read)

    /**
     * @type {string}
     * @readonly
     *
     * @example
     * console.log(my_font.Name); // Segoe UI
     * @worker
     */
    this.Name = undefined;//    (string)(read)

    /**
     * @type {float}
     * @readonly
     *
     * @example
     * console.log(my_font.Size); // 12
     * @worker
     */
    this.Size = undefined;//    (float)(read)

    /**
     * See {@link module:Flags.FontStyle FontStyle} flags for value interpretation.
     *
     * @type {number}
     * @readonly
     *
     * @example
     * console.log(my_font.Style);
     * @worker
     */
    this.Style = undefined;//    (uint)(read)

    /**
     * Font weight. Common values follow Win32 font weights, for example 400 for normal and 700 for bold.
     *
     * @type {number}
     * @readonly
     * @worker
     */
    this.Weight = undefined;
}

/**
 * Object used for drawing as alternative for simple colour.<br>
 * Can also be used to reuse brushes for drawing instead of creating them every time for any primitive drawing operation (if just a color is specified in the Draw/Fill methods, a brush is always created).<br>
 * Created by {@link gdi.Brush}
 * @constructor
 * @param {GdiBrush} arg
 * @cloneable
 * @sourceFile ../../component/samples/basic/Brushes.js
 * @worker
 */
function GdiBrush(arg) {

    /**
     * Brush type.<br>
     * See {@link module:Flags.BrushType BrushType}
     * @type {BrushType}
     * @readonly
     * @worker
     */
    this.Type = undefined;// (uint) (read)

    /**
     * Wrap mode responsible for how the brush gradient or image is repeated when drawing<br>
     * See {@link module:Flags.BrushWrapMode BrushWrapMode}
     * @type {BrushWrapMode} 
     * @readonly
     * @worker
     */
    this.WrapMode = undefined;// (uint) (read, write)

    /**
     * Applies translation matrix to the current {@link GdiBrush GdiBrush} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-translation(d2d1_size_f)}
     *
     * @param {number} dx
     * @param {number} dy
     * @return {GdiBrush} The same instance for method chaining.
     * @worker
     * @chainable
     */
    this.Translate = function (dx, dy) { }; // (GdiBrush)

    /**
     * Applies rotation matrix to the current {@link GdiBrush GdiBrush} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-rotation}
     *
     * @param {float} angle Angle of rotation in degrees
     * @param {number=} [cx=0] Rotation center point x coord
     * @param {number=} [cy=0] Rotation center point y coord
     * @return {GdiBrush} The same instance for method chaining.
     * @worker
     * @chainable
     */
    this.Rotate = function (angle, cx, cy) { }; // (GdiBrush)

    /**
     * Applies scale matrix to the current {@link GdiBrush GdiBrush} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-scale(d2d1_size_f_d2d1_point_2f)}
     *
     * @param {float} sx The x-axis scale factor
     * @param {float=} [sy=0] The y-axis scale factor. If zero <b>sx</b> will be used as <b>sy</b>
     * @param {number=} [cx=0] Scale center point x coord
     * @param {number=} [cy=0] Scale center point y coord
     * @return {GdiBrush} The same instance for method chaining.
     * @worker
     * @chainable
     */
    this.Scale = function (sx, sy, cx, cy) { }; // (GdiBrush)
    
    /**
     * Applies skew matrix to the current {@link GdiBrush GdiBrush} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-skew}
     *
     * @param {float} angleX The x-axis skew angle, which is measured in degrees counterclockwise from the y-axis.
     * @param {float} angleY The y-axis skew angle, which is measured in degrees clockwise from the x-axis.
     * @param {number=} [cx=0] Skew center point x coord
     * @param {number=} [cy=0] Skew center point y coord
     * @return {GdiBrush} The same instance for method chaining.
     * @worker
     * @chainable
     */
    this.Skew = function (angleX, angleY, cx, cy) { }; // (GdiBrush)

    /**
     * Saves current {@link GdiBrush GdiBrush} matrix in internal stack. To restore the matrix use {@link GdiBrush#PopTransform PopTransform}.
     * @return {GdiBrush} The same instance for method chaining.
     * @worker
     * @chainable
     */
    this.PushTransform = function () { }; // (GdiBrush)

    /**
     * Restores {@link GdiBrush GdiBrush} matrix from internal stack pushed previously by {@link GdiBrush#PushTransform PushTransform}.
     * If the stack is empty, the current transform stays unchanged.
     * @return {GdiBrush} The same instance for method chaining.
     * @worker
     * @chainable
     */
    this.PopTransform = function () { }; // (GdiBrush)

    /**
     * Gets {@link GdiBrush GdiBrush} current transformation matrix of 3x2 size (Float32Array(6))<br>
     * {@link module:Matrix.Matrix3x2 Matrix3x2} helper class from the {@link module:Matrix component/docs/Matrix.js} will be useful
     * @return {Float32Array}
     * 
     * @sourceFile ../../component/docs/Matrix.js
     * @worker
     */
    this.GetTransform = function() {}

    /**
     * Replaces the current {@link GdiBrush GdiBrush} matrix with specified transformation matrix of 3x2 size.<br>
     * {@link module:Matrix.Matrix3x2 Matrix3x2} helper class from the {@link module:Matrix component/docs/Matrix.js} will be useful
     * @param {Float32Array} matrix Array that presents 3x2 matrix for transformation (length = 6)
     * @return {GdiBrush} The same instance for method chaining.
     * @sourceFile ../../component/docs/Matrix.js
     * @worker
     * @chainable
     */
    this.SetTransform = function (matrix) { }; // (GdiBrush)

    /**
     * Resets current {@link GdiBrush GdiBrush} matrix to original identity matrix.
     * @return {GdiBrush} The same instance for method chaining.
     * @worker
     * @chainable
     */
    this.ResetTransform = function () { }; // (GdiBrush)

    /**
     * Applies specified transformation matrix of 3x2 size to the current {@link GdiBrush GdiBrush} matrix.<br>
     * {@link module:Matrix.Matrix3x2 Matrix3x2} helper class from the {@link module:Matrix component/docs/Matrix.js} will be useful
     * @param {Float32Array} matrix Array that presents 3x2 matrix for transformation (length = 6)
     * @return {GdiBrush} The same instance for method chaining.
     * @sourceFile ../../component/docs/Matrix.js
     * @worker
     * @chainable
     */
    this.ApplyTransform = function (matrix) { }; // (GdiBrush)
}

/**
 * Typically used inside {@link module:Callbacks.on_paint on_paint}.<br>
 * When using {@link GdiBitmap#GetGraphics GdiBitmap.GetGraphics}, keep the bitmap alive until you call
 * {@link GdiBitmap#ReleaseGraphics GdiBitmap.ReleaseGraphics}. Drawing with the released graphics object throws an {@link Error}.
 *
 * Note: there are many different ways to get colours:
 * {@link window.GetColourDUI window.GetColourDUI}/{@link window.GetColourCUI window.GetColourCUI},
 * {@link module:Helpers.RGB RGB} function from {@link module:Helpers Helpers.js}, {@link utils.ColourPicker utils.ColourPicker} and
 * etc.
 *
 * @constructor
 * @hideconstructor
 * @worker
 */
function GdiGraphics() {
    /**
     * Calculates text height for {@link GdiGraphics#GdiDrawText GdiDrawText}.<br>
     * Note: this will only calculate the text height of one line.
     *
     * @param {string} str
     * @param {GdiFont} font
     * @return {number}
     * @worker
     */
    this.CalcTextHeight = function (str, font) { }; // (uint)

    /**
     * Calculates text width for {@link GdiGraphics#GdiDrawText GdiDrawText}.
     * 
     * Note: When the <b>str</b> contains a kerning pair that is found in the specified 
     * font, the return value will be larger than the actual drawn width of the
     * text. If accurate values are required, set <b>use_exact</b> to true.
     *
     * @param {string} str
     * @param {GdiFont} font
     * @param {boolean=} [use_exact=false] Uses a slower, but more accurate method of calculating text width which accounts for kerning pairs.  
     * @return {number}
     * @worker
     */
    this.CalcTextWidth = function (str, font, use_exact) { }; // (uint)

    /**
     * Replaces the pixels in the current drawing area with a single colour.
     * On a bitmap with an alpha channel, {@link GdiGraphics#Clear Clear} erases previous drawing to transparent black.
     * A transparent {@link GdiGraphics#FillSolidRect FillSolidRect} leaves the existing pixels unchanged.
     *
     * @param {number=} [colour=0x00000000] ARGB colour.
     * @worker
     * @example
     * // Redraw a reusable transparent layer.
     * function redraw(layer, x) {
     *     const gr = layer.GetGraphics();
     *     try {
     *         gr.Clear();
     *         gr.FillSolidRect(x, 0, 16, 16, 0x80ff8000);
     *     } finally {
     *         layer.ReleaseGraphics(gr);
     *     }
     * }
     * const layer = gdi.CreateImage(64, 16);
     * redraw(layer, 0);
     * redraw(layer, 32);
     */
    this.Clear = function (colour) { }; // (void)

    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {number} line_width
     * @param {*} colour_or_brush colour ARGB or {@link GdiBrush} object
     * @worker
     */
    this.DrawEllipse = function (x, y, w, h, line_width, colour_or_brush) { }; // (void)

    /**
     * @param {GdiBitmap} img
     * @param {number} dstX
     * @param {number} dstY
     * @param {number} dstW
     * @param {number} dstH
     * @param {number} srcX
     * @param {number} srcY
     * @param {number} srcW
     * @param {number} srcH
     * @param {float=} [angle=0]
     * @param {number=} [alpha=255] Valid values 0-255.
     * @worker
     */
    this.DrawImage = function (img, dstX, dstY, dstW, dstH, srcX, srcY, srcW, srcH, angle, alpha) { }; // (void) [, angle][, alpha]

    /**
     * Compatibility alias of {@link GdiGraphics#DrawImage DrawImage}.
     *
     * @param {GdiBitmap} img
     * @param {number} dstX
     * @param {number} dstY
     * @param {number} dstW
     * @param {number} dstH
     * @param {number} srcX
     * @param {number} srcY
     * @param {number} srcW
     * @param {number} srcH
     * @worker
     */
    this.DrawBitmap = function (img, dstX, dstY, dstW, dstH, srcX, srcY, srcW, srcH) { };

    /**
     * @param {number} x1
     * @param {number} y1
     * @param {number} x2
     * @param {number} y2
     * @param {number} line_width
     * @param {*} colour_or_brush colour ARGB or {@link GdiBrush} object
     * @worker
     */
    this.DrawLine = function (x1, y1, x2, y2, line_width, colour_or_brush) { }; // (void)

    /**
     * Draws a connected sequence of lines.
     *
     * @param {*} colour_or_brush colour ARGB or {@link GdiBrush} object
     * @param {number} line_width
     * @param {Array<number>} points Flat array of numeric coordinate pairs [x1, y1, x2, y2, ...]. The array length must be even; do not pass nested arrays such as [[x1, y1], [x2, y2]].
     * @worker
     */
    this.DrawLines = function (colour_or_brush, line_width, points) { };

    /**
     * Draws a connected sequence of lines with connection of last and first points (unlike {@link GdiGraphics#DrawLines DrawLines}).
     * 
     * @param {*} colour_or_brush colour ARGB or {@link GdiBrush} object
     * @param {number} line_width
     * @param {Array<number>} points Flat array of numeric coordinate pairs [x1, y1, x2, y2, ...]. The array length must be even; do not pass nested arrays such as [[x1, y1], [x2, y2]].
     * @worker
     */
    this.DrawPolygon = function (colour_or_brush, line_width, points) { }; // (void)

    /**
     * Should be only used when {@link GdiGraphics#GdiDrawText GdiDrawText} is not applicable.
     *
     * @param {string} str
     * @param {GdiFont} font
     * @param {*} colour_or_brush colour ARGB or {@link GdiBrush} object
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {number=} [flags=0] See {@link module:Flags.StringFormatFlags StringFormatFlags} flags
     * @worker
     */
    this.DrawString = function (str, font, colour_or_brush, x, y, w, h, flags) { }; // (void) [, flags]

    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {number} line_width
     * @param {*} colour_or_brush colour ARGB or {@link GdiBrush} object
     * @worker
     */
    this.DrawRect = function (x, y, w, h, line_width, colour_or_brush) { }; // (void)

    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {number} arc_width
     * @param {number} arc_height
     * @param {number} line_width
     * @param {*} colour_or_brush colour ARGB or {@link GdiBrush} object
     * @worker
     */
    this.DrawRoundRect = function (x, y, w, h, arc_width, arc_height, line_width, colour_or_brush) { }; // (void)

    /**
     * @param {string} str
     * @param {GdiFont} font
     * @param {number} max_width
     * @return {Array<(string|number)>} A flat array of alternating line text and measured width in pixels: [text1, width1, text2, width2, ...]. For the nth line (1-based), text is at index 2 * (n - 1) and width at index 2 * (n - 1) + 1.
     * @example
     * const lines = gr.EstimateLineWrap("Some text to wrap", font, 150);
     * for (let i = 0; i < lines.length; i += 2) {
     *     const text = lines[i];
     *     const width = lines[i + 1];
     *     console.log(text, width);
     * }
     * @worker
     */
    this.EstimateLineWrap = function (str, font, max_width) { }; // (Array)

    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {*} colour_or_brush colour ARGB or {@link GdiBrush} object
     * @worker
     */
    this.FillEllipse = function (x, y, w, h, colour_or_brush) { }; // (void)

    /**
     * Note: this may appear buggy depending on rectangle size. The easiest fix is
     * to adjust the "angle" by a degree or two.
     *
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {float} angle
     * @param {number} colour1
     * @param {number} colour2
     * @param {float} [focus=1.0] Specify where the centred colour will be at its highest intensity. Valid values between 0 and 1.
     * @worker
     */
    this.FillGradRect = function (x, y, w, h, angle, colour1, colour2, focus) { }; // (void) [, focus]

    /**
     * Fills rect with gradient in arbitrary quantity of stops.
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {float} angle
     * @param {Array} stops Specifies gradient stops in form of [pos0, argb0, ..., posN, argbN]
     * @example
     * dgr.FillGradRectV2(10, 10, 200, 100, 0, [0.0, 0xFF0000FF, 0.5, 0xFFFF0000, 1.0, 0xFF000000]);
     * @worker
     */
    this.FillGradRectV2 = function (x, y, w, h, angle, stops) { };

    /**
     * @param {*} colour_or_brush colour ARGB or {@link GdiBrush} object
     * @param {number} fillmode 0 alternate, 1 winding.
     * @param {Array<number>} points Flat array of numeric coordinate pairs [x1, y1, x2, y2, ...]. The array length must be even; do not pass nested arrays such as [[x1, y1], [x2, y2]].
     * @example
     * const points = [10, 10, 100, 10, 55, 80];
     * gr.FillPolygon(0xFF336699, 0, points);
     * @worker
     */
    this.FillPolygon = function (colour_or_brush, fillmode, points) { }; // (void)

    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {number} arc_width
     * @param {number} arc_height
     * @param {*} colour_or_brush colour ARGB or {@link GdiBrush} object
     * @worker
     */
    this.FillRoundRect = function (x, y, w, h, arc_width, arc_height, colour_or_brush) { }; // (void)

    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {*} colour_or_brush colour ARGB or {@link GdiBrush} object
     * @worker
     */
    this.FillSolidRect = function (x, y, w, h, colour_or_brush) { }; // (void)

    /**
     * @param {GdiRawBitmap} img
     * @param {number} dstX
     * @param {number} dstY
     * @param {number} dstW
     * @param {number} dstH
     * @param {number} srcX
     * @param {number} srcY
     * @param {number} srcW
     * @param {number} srcH
     * @param {number=} [alpha=255] Valid values 0-255.
     * @worker
     */
    this.GdiAlphaBlend = function (img, dstX, dstY, dstW, dstH, srcX, srcY, srcW, srcH, alpha) { }; // (void) [, alpha]

    /**
     * Always faster than {@link GdiGraphics#DrawImage DrawImage}, does not support alpha channel.
     *
     * @param {GdiRawBitmap} img
     * @param {number} dstX
     * @param {number} dstY
     * @param {number} dstW
     * @param {number} dstH
     * @param {number} srcX
     * @param {number} srcY
     * @param {number} srcW
     * @param {number} srcH
     * @worker
     */
    this.GdiDrawBitmap = function (img, dstX, dstY, dstW, dstH, srcX, srcY, srcW, srcH) { }; // (void)

    /**
     * Provides faster and better rendering than {@link GdiGraphics#DrawString DrawString}.<br>
     * <br>
     * Do not use this to draw text on transparent background or
     * with {@link GdiGraphics GdiGraphics} other than the one passed in {@link module:Callbacks.on_paint on_paint} callback:
     * this will result in visual artifacts caused by ClearType hinting.<br>
     * Use {@link GdiGraphics#DrawString DrawString} instead in such cases.<br>
     * <br>
     * To calculate text dimensions use {@link GdiGraphics#CalcTextHeight CalcTextHeight}, {@link GdiGraphics#CalcTextWidth CalcTextWidth}.<br>
     * <br>
     * Note: uses special rules for <b>&</b> character by default, which consumes the <b>&</b> and causes the next character to be underscored.
     * This behaviour can be changed (or disabled) via <b>format</b> parameter.
     *
     * @param {string} str
     * @param {GdiFont} font
     * @param {number} colour
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {number=} [format=0] See flags like {@link module:Flags.DT_LEFT DT_LEFT}
     * @worker
     */
    this.GdiDrawText = function (str, font, colour, x, y, w, h, format) { };

    /**
     * Alias of {@link GdiGraphics#GdiDrawText GdiDrawText}.
     *
     * @param {string} str
     * @param {GdiFont} font
     * @param {number} colour
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {number=} [format=0]
     * @worker
     */
    this.DrawText = function (str, font, colour, x, y, w, h, format) { };

    /**
     * Calculates text dimensions for {@link GdiGraphics#DrawString DrawString}.
     *
     * @param {string} str
     * @param {GdiFont} font
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {number=} [flags=0] See {@link module:Flags.StringFormatFlags StringFormatFlags} flags
     * @return {MeasureStringInfo}
     * @worker
     */
    this.MeasureString = function (str, font, x, y, w, h, flags) { }; // (MeasureStringInfo) [, flags]

     /**
     * Pushes a rectangular clipping region onto the clip stack.<br>
     * The new clipping region is intersected with the current clipping region.<br>
     * Calls may be nested and should be paired with {@link GdiGraphics#PopClip PopClip}.<br>
     * The current transform and other graphics state are not affected.
     *
     * @param {number} x left coordinate of the clipping rectangle
     * @param {number} y top coordinate of the clipping rectangle
     * @param {number} width width of the clipping rectangle
     * @param {number} height height of the clipping rectangle
      * @worker
     */
    this.PushClip = function(x, y, width, height) { };

    /**
     * Restores the clipping region that was active before the matching {@link GdiGraphics#PushClip PushClip} call.<br>
     * Does nothing if the clip stack is empty.<br>
     * The current transform and other graphics state are not affected.
     * @worker
     */
    this.PopClip = function() { };

    /**
     * Applies translation matrix to the current {@link GdiGraphics GdiGraphics} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-translation(d2d1_size_f)}
     *
     * @param {number} dx
     * @param {number} dy
     * @worker
     */
    this.Translate = function(dx, dy) {}

    /**
     * Applies rotation matrix to the current {@link GdiGraphics GdiGraphics} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-rotation}
     *
     * @param {float} angle Angle of rotation in degrees
     * @param {number=} [cx=0] Rotation center point x coord
     * @param {number=} [cy=0] Rotation center point y coord
     * @worker
     */
    this.Rotate = function(angle, cx, cy) {}

    /**
     * Applies scale matrix to the current {@link GdiGraphics GdiGraphics} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-scale(d2d1_size_f_d2d1_point_2f)}
     *
     * @param {float} sx The x-axis scale factor
     * @param {float=} [sy=0] The y-axis scale factor. If zero <b>sx</b> will be used as <b>sy</b>
     * @param {number=} [cx=0] Scale center point x coord
     * @param {number=} [cy=0] Scale center point y coord
     * @worker
     */
    this.Scale = function(sz, sy, cx, cy) {}
    
    /**
     * Applies skew matrix to the current {@link GdiGraphics GdiGraphics} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-skew}
     *
     * @param {float} angleX The x-axis skew angle, which is measured in degrees counterclockwise from the y-axis.
     * @param {float} angleY The y-axis skew angle, which is measured in degrees clockwise from the x-axis.
     * @param {number=} [cx=0] Skew center point x coord
     * @param {number=} [cy=0] Skew center point y coord
     * @worker
     */
    this.Skew = function(angleX, angleY, cx, cy) {}

    /**
     * Saves current {@link GdiGraphics GdiGraphics} matrix in internal stack. To restore the matrix use {@link GdiGraphics#PopTransform PopTransform}.
     * @worker
     */
    this.PushTransform = function() {}

    /**
     * Restores current {@link GdiGraphics GdiGraphics} matrix from internal stack pushed previously by {@link GdiGraphics#PushTransform PushTransform}.
     * @worker
     */
    this.PopTransform = function() {}

    /**
     * Gets {@link GdiGraphics GdiGraphics} current transformation matrix of 3x2 size (Float32Array(6))
     * Matrix helpers from the {@link module:Matrix component/docs/Matrix.js} will be useful
     * @return {Float32Array}
     * 
     * @sourceFile ../../component/docs/Matrix.js
     * @worker
     */
    this.GetTransform = function() {}

    /**
     * Replaces the current {@link GdiGraphics GdiGraphics} matrix with specified transformation matrix of 3x2 size.<br>
     * Matrix helpers from the {@link module:Matrix component/docs/Matrix.js} will be useful
     * @param {Float32Array} matrix Array that presents 3x2 matrix for transformation (length = 6)
     * 
     * @sourceFile ../../component/docs/Matrix.js
     * @worker
     */
    this.SetTransform = function(matrix) {}

    /**
     * Resets current {@link GdiGraphics GdiGraphics} matrix to original identity matrix.
     * @worker
     */
    this.ResetTransform = function () {}

    /**
     * Applies specified transformation matrix of 3x2 size to the current {@link GdiGraphics GdiGraphics} matrix.<br>
     * Matrix helpers from the {@link module:Matrix component/docs/Matrix.js} will be useful
     * @param {Float32Array} matrix Array that presents 3x2 matrix for transformation (length = 6)
     * 
     * @sourceFile ../../component/docs/Matrix.js
     * @worker
     */
    this.ApplyTransform = function(matrix) {}

    /**
     * @constructor
     * @hideconstructor
     *
     * @example
     * include(`${fb.ComponentPath}docs\\Flags.js`);
     * include(`${fb.ComponentPath}docs\\Helpers.js`);
     *
     * let sf = StringFormat(StringAlignment.Near, StringAlignment.Near);
     * let text = utils.ReadTextFile("z:\\info.txt");
     * let font = window.GetFontDUI(0);
     *
     * function on_paint(gr) {
     *     gr.DrawString(text, font, RGB(255, 0, 0), 0, 0, window.Width, window.Height, sf);
     *     let temp = gr.MeasureString(text, font, 0, 0, window.Width, 10000, sf);
     *     // If we want to calculate height, we must set the height to be far larger than what
     *     // the text could possibly be.
     *
     *     console.log(temp.Height); // 2761.2421875 // far larger than my panel height!
     *     console.log(temp.Chars); // 7967
     * }
     * @worker
     * @cloneable
     */
    function MeasureStringInfo() {

        /**
         * @type {number}
         * @readonly
         * @worker
         */
        this.Chars = undefined; // (uint) (read)

        /**
         * @type {float}
         * @readonly
         * @worker
         */
        this.Height = undefined; // (float) (read)

        /**
         * @type {number}
         * @readonly
         * @worker
         */
        this.Lines = undefined; // (uint) (read)

        /**
         * @type {float}
         * @readonly
         * @worker
         */
        this.X = undefined; // (float) (read)

        /**
         * @type {float}
         * @readonly
         * @worker
         */
        this.Y = undefined; // (float) (read)

        /**
         * @type {float}
         * @readonly
         * @worker
         */
        this.Width = undefined; // (float) (read)
    }

    /**
     * @param {number=} [mode=0] See {@link module:Flags.InterpolationMode InterpolationMode} enum
     * @worker
     */
    this.SetInterpolationMode = function (mode) { }; // (void)

    /**
     * @param {number=} [mode=0] See {@link module:Flags.SmoothingMode SmoothingMode} enum
     * @worker
     */
    this.SetSmoothingMode = function (mode) { }; // (void)

    /**
     * @param {number=} [mode=0] See {@link module:Flags.TextRenderingHint TextRenderingHint} enum
     * @worker
     */
    this.SetTextRenderingHint = function (mode) { }; // (void)

    /**
     * Currect width of device context surface.
     * @type {number}
     * @readonly
     * @worker
     */
    this.Width = 640;
    /**
     * Currect height of device context surface.
     * @type {number}
     * @readonly
     * @worker
     */
    this.Height = 480;
}

/**
 * @constructor
 * @hideconstructor
 * @worker
 */
function GdiRawBitmap() {

    /**
     * @type {number}
     * @readonly
     * @worker
     */
    this.Width = undefined; // (uint) (read)

    /**
     * @type {number}
     * @readonly
     * @worker
     */
    this.Height = undefined; // (uint) (read)
}

