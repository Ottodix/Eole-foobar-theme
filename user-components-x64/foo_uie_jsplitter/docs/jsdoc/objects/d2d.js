/**
 * Represents a bitmap image. Bitmap operations report native failures as JavaScript {@link Error} exceptions.
 * Accessing a bitmap after its ownership has been transferred to a {@link Worker} also throws {@link Error}.
 * Some methods report failure through their return values. For example, {@link D2DBitmap#GetPixelData GetPixelData} can return <b>null</b> and {@link D2DBitmap#SaveAs SaveAs} can return <b>false</b>.
 *
 * Chainable methods modify the current bitmap and return the same object.
 * Start with a copy-producing method to keep the original image intact.
 * Finish drawing with {@link D2DBitmap#ReleaseGraphics ReleaseGraphics} before processing the bitmap.
 * @example
 * const cover = d2d.Image('D:\\Images\\cover.png');
 * if (cover) {
 *     const preview = cover.Resize(320, 320).StackBlur(6).ApplyAlphaIndirect(180);
 *     console.log(preview === cover); // false
 *     console.log(preview.InvertColoursIndirect() === preview); // true
 * }
 * @constructor
 * @param {D2DBitmap} arg
 * @throws {Error} If the source bitmap is invalid or detached, or the copy cannot be created.
 * @worker
 * @cloneable
 * @transferable
 */
function D2DBitmap(arg) {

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
     * The original format is preserved by operations such as {@link D2DBitmap#Clone Clone}, {@link D2DBitmap#Resize Resize} and {@link D2DBitmap#ApplyAlpha ApplyAlpha}, as well as {@link Worker} cloning and transfer.
     * Saving the bitmap does not change this property.
     *
     * Recognized formats: BMP, JPEG, PNG, GIF, TIFF, ICO, WEBP, SVG, WMF, EMF, WMP, DDS, HEIF, DNG, RAW and JXL.
     * Actual format support depends on the backend and available image decoders.
     *
     * @type {?string}
     * @readonly
     * @example
     * const img = d2d.Image('D:\\Images\\cover.png');
     * if (img) console.log(img.SourceFormat); // "PNG"
     * console.log(d2d.CreateImage(100, 100).SourceFormat); // null
     * @throws {Error} If the bitmap is detached.
     * @worker
     */
    this.SourceFormat = undefined;

    /**
     * Scales the opacity of a copy.
     * @see {@link D2DBitmap#ApplyAlphaIndirect ApplyAlphaIndirect}
     * @param {number} alpha Opacity multiplier from 0 (transparent) to 255 (unchanged).
     * @return {D2DBitmap} A new bitmap. The original stays unchanged.
     * @throws {Error} If the bitmap cannot be created or the alpha operation fails.
     * @worker
     */
    this.ApplyAlpha = function (alpha) { }; // (D2DBitmap)

    /**
     * Scales the opacity of this bitmap.
     *
     * If you used {@link D2DBitmap#GetGraphics GetGraphics}, call {@link D2DBitmap#ReleaseGraphics ReleaseGraphics} before changing the opacity.
     *
     * This method replaces the underlying Direct2D bitmap. Existing effect inputs still use the previous bitmap.
     * Call {@link D2DEffect#SetInput D2DEffect.SetInput} again after the last change to update each affected input.
     * @see {@link D2DBitmap#ApplyAlpha ApplyAlpha}
     * @param {number} alpha Opacity multiplier from 0 (transparent) to 255 (unchanged).
     * @return {D2DBitmap} The same instance for method chaining.
     * @chainable
     * @throws {Error} If the bitmap is detached or the alpha operation fails.
     * @worker
     */
    this.ApplyAlphaIndirect = function (alpha) { }; // (D2DBitmap)

    /**
     * Applies a mask to this bitmap.
     *
     * Call {@link D2DBitmap#ReleaseGraphics ReleaseGraphics} on each bitmap you drew on, including the mask, before applying it.
     *
     * This method replaces the underlying Direct2D bitmap. Existing effect inputs still use the previous bitmap.
     * Call {@link D2DEffect#SetInput D2DEffect.SetInput} again after the last change to update each affected input.
     * @see {@link D2DBitmap#ApplyMaskNew ApplyMaskNew}
     * @param {D2DBitmap} mask A mask with matching dimensions and pixel format.
     * @return {D2DBitmap} The same instance for method chaining.
     * @chainable
     * @throws {Error} If either bitmap is detached, the mask is invalid or the operation fails.
     * @sourceFile ../../component/samples/basic/ApplyMask.js
     * @worker
     */
    this.ApplyMask = function (mask) { }; // (D2DBitmap)

    /**
     * Applies a mask to a copy.
     * @see {@link D2DBitmap#ApplyMask ApplyMask}
     * @param {D2DBitmap} mask A mask with matching dimensions and pixel format.
     * @return {D2DBitmap} A new bitmap. The original stays unchanged.
     * @throws {Error} If either bitmap is detached, the mask is invalid or the operation fails.
     * @example
     * const masked = cover.ApplyMaskNew(mask).StackBlur(4);
     * @worker
     */
    this.ApplyMaskNew = function (mask) { }; // (D2DBitmap)

    /**
     * Create partial copy of image represented by {@link D2DBitmap D2DBitmap} object
     * 
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @return {D2DBitmap}
     * @throws {Error} If the requested region cannot be copied.
     * @worker
     */
    this.Clone = function (x, y, w, h) { }; // (D2DBitmap)

    /**
     * Create clone bitmap from {@link D2DBitmap D2DBitmap} object
     *
     * @return {D2DBitmap}
     * @throws {Error} If the raw bitmap cannot be created.
     * @worker
     */
    this.CreateRawBitmap = function () { }; // (D2DBitmap)

    /**
     * Creates a new bitmap containing a solid-colour silhouette of the current image.
     * The source RGB channels are ignored; the alpha channel defines the shape, including antialiased edges.
     * The resulting alpha is the source alpha multiplied by the alpha of the specified colour.
     * With an opaque colour, the original transparency is preserved. Fully transparent pixels remain transparent.
     * This is not a binary or luminance mask. The current bitmap is not modified.
     * The new bitmap retains the original dimensions, DPI and {@link D2DBitmap#SourceFormat SourceFormat} metadata.
     * The operation uses a native opacity mask without reading pixels back from the GPU.
     * Premultiplied colour and alpha values may be subject to GPU rounding.
     * Cache the result rather than creating a new bitmap on every {@link module:Callbacks.on_paint on_paint} call.
     *
     * @param {number=} [colour=0xFF000000] ARGB colour (0xAARRGGBB). Defaults to opaque black.
     * @return {D2DBitmap} A new bitmap containing the silhouette.
     * @throws {Error} If the mask cannot be created.
     * @example
     * const mask = img.CreateShapeMask();
     * const icon = img.CreateShapeMask(0xFF4285F4);
     * const shadow = img.CreateShapeMask(0x80000000);
     * shadow.StackBlur(10);
     * @sourceFile ../../component/samples/basic/CreateShapeMask.js
     * @see {@link D2DBitmap#ApplyMask ApplyMask}
     * @worker
     */
    this.CreateShapeMask = function (colour) { }; // (D2DBitmap) [, colour]

    /**
     * Returns up to <b>max_count</b> representative colours found in the image.<br>
     * This is a legacy colour extraction method. For colour frequency information and
     * more advanced clustering, use {@link D2DBitmap#GetColourSchemeJSON GetColourSchemeJSON}
     * or {@link D2DBitmap#GetColourSchemeJSONV2 GetColourSchemeJSONV2}.
     *
     * @param {number} max_count maximum number of colours to return
     * @return {Array<number>} May be empty if no colours can be extracted.
     * @throws {Error} If the bitmap is detached or an exception is raised while extracting colours.
     * @worker
     */
    this.GetColourScheme = function (max_count) { }; // (Array)

    /**
     * Extracts representative colours from the image using K-means clustering in the RGB colour space.<br>
     * Returns a JSON string. Use <b>JSON.parse</b> to obtain the array.<br>
     * Each entry's <b>freq</b> is the fraction of sampled pixels assigned to that colour cluster.<br>
     * Large images are sampled at regular intervals. If only the most frequent clusters are
     * returned, their frequencies may add up to less than 1.<br>
     * Uses a different method for calculating colours than {@link D2DBitmap#GetColourScheme GetColourScheme}.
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
     * The image is analysed in <b>OKLab</b> using the same weighted <b>K-means++</b> palette extraction as {@link D2DBitmap#GetColourSchemeJSONV2 GetColourSchemeJSONV2}.<br>
     * The palette stage uses <b>paletteSize</b> centroids after which colours are assigned to five semantic UI roles:<br>
     * <b>Background</b>, <b>Text</b>, <b>Playing background</b>, <b>Focus frame</b> and <b>Selection background</b>.<br>
     * <br>
     * The returned colours are unsigned 32-bit <b>ARGB</b> values.<br>
     * <b>Background</b> and <b>Text</b> are opaque.<br>
     * State colours may contain alpha and are intended to be composited over <b>Background</b>.<br>
     * <b>playingBackgroundColor</b> contains the Playing accent RGB together with the recommended alpha for a background highlight.<br>
     * The same RGB channels can also be used at full opacity for a solid Playing indicator.<br>
     * <br>
     * The algorithm favours a representative image colour family for <b>Background</b>, prefers light body text unless the selected surface requires dark text, and uses independent image colour families for interaction/state accents when suitable candidates are available.<br>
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
     * Starts a drawing session on this bitmap. Call {@link D2DBitmap#ReleaseGraphics ReleaseGraphics} in a <b>finally</b> block to end it.
     * Wait until the session ends before calling other methods on this bitmap. Direct2D finishes drawing when you release the graphics object.
     *
     * If the bitmap was created without render target support, this method replaces it with a drawable copy.
     * Existing effect inputs still refer to the original. To show your changes, call {@link D2DEffect#SetInput D2DEffect.SetInput}
     * again after {@link D2DBitmap#ReleaseGraphics ReleaseGraphics}.
     *
     * @return {D2DGraphics}
     * @throws {Error} If a graphics object cannot be created.
     * @example
     * const img = d2d.CreateImage(100, 100);
     * const gr = img.GetGraphics();
     * try {
     *     gr.FillSolidRect(10, 10, 80, 80, 0xffff0000);
     * } finally {
     *     img.ReleaseGraphics(gr);
     * }
     * img.ResizeIndirect(50, 50).StackBlur(5);
     * @worker
     */
    this.GetGraphics = function () { };

    /**
     * Extract raw pixels from bitmap as a byte array in specified pixel format
     *
     * @param {string} [format="bgra32"] Pixel format string (default: "bgra32")
     * Supported formats:<br>
     *   "bgra32"  32bpp BGRA<br>
     *   "rgba32"  32bpp RGBA<br>
     *   "bgr24"   24bpp BGR<br>
     *   "rgb24"   24bpp RGB<br>
     * @returns {?Uint8Array} null if the requested format is unsupported or pixel extraction fails.
     * 
     * @throws {Error} If the bitmap is detached or a JavaScript exception occurs while preparing the result.
     * @sourceFile ../../component/samples/basic/CreateImageFromPixelData.js
     * @worker
     */
    this.GetPixelData = function(format) { };

    /**
     * Checks whether the current bitmap contains at least one fully or partially transparent pixel (alpha less than 255).
     * An image with an alpha channel may still be fully opaque. Unlike {@link D2DBitmap#SourceFormat SourceFormat}, this method checks the current pixel data, not the original image format.
     * The result is not cached, so subsequent calls reflect changes to the bitmap.
     * This operation may require reading bitmap data back from the GPU.
     * No pixel array is created in JavaScript. Avoid calling this method repeatedly inside {@link module:Callbacks.on_paint on_paint}.
     *
     * @return {boolean} true if any pixel is not fully opaque; otherwise false.
     * @throws {Error} If the required pixel data cannot be accessed.
     * @example
     * const img = d2d.Image('D:\\Images\\cover.png');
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
     * @see {@link D2DBitmap#InvertColoursIndirect InvertColoursIndirect}
     * @return {D2DBitmap} A new bitmap. The original stays unchanged.
     * @throws {Error} If the bitmap is detached or the inversion fails.
     * @worker
     */
    this.InvertColours = function () { }; // (D2DBitmap)

    /**
     * Inverts the colours of this bitmap.
     *
     * If you used {@link D2DBitmap#GetGraphics GetGraphics}, call {@link D2DBitmap#ReleaseGraphics ReleaseGraphics} before inverting the colours.
     *
     * This method replaces the underlying Direct2D bitmap. Existing effect inputs still use the previous bitmap.
     * Call {@link D2DEffect#SetInput D2DEffect.SetInput} again after the last change to update each affected input.
     * @see {@link D2DBitmap#InvertColours InvertColours}
     * @return {D2DBitmap} The same instance for method chaining.
     * @chainable
     * @throws {Error} If the bitmap is detached or the inversion fails.
     * @worker
     */
    this.InvertColoursIndirect = function () { }; // (D2DBitmap)

    /**
     * Ends the drawing session by calling <b>EndDraw</b>. To draw again, request a new graphics object with {@link D2DBitmap#GetGraphics GetGraphics}.
     *
     * @param {D2DGraphics} gr The graphics object returned by {@link D2DBitmap#GetGraphics GetGraphics} on this bitmap.
     * @return {number} HRESULT. <b>S_OK</b> (0) on success; <b>E_POINTER</b> or <b>E_INVALIDARG</b> for invalid graphics objects.
     * @throws {Error} If finalizing the Direct2D drawing operation fails, or another exception is raised.
     * @worker
     */
    this.ReleaseGraphics = function (gr) { }; // (HRESULT)

    /**
     * Creates a resized copy.
     * @see {@link D2DBitmap#ResizeIndirect ResizeIndirect}
     * @param {number} w Width in pixels.
     * @param {number} h Height in pixels.
     * @param {number=} [mode=0] See {@link module:Flags.InterpolationMode InterpolationMode}
     * @return {D2DBitmap} A new bitmap. The original stays unchanged.
     * @throws {Error} If the bitmap is detached or resizing fails.
     * @worker
     */
    this.Resize = function (w, h, mode) { }; // (D2DBitmap)

    /**
     * Resizes this bitmap. Uses the Direct2D Scale effect.
     *
     * If you used {@link D2DBitmap#GetGraphics GetGraphics}, call {@link D2DBitmap#ReleaseGraphics ReleaseGraphics} before resizing the bitmap.
     *
     * This method replaces the underlying Direct2D bitmap. Existing effect inputs still use the previous bitmap.
     * Call {@link D2DEffect#SetInput D2DEffect.SetInput} again after the last change to update each affected input.
     * @see {@link D2DBitmap#Resize Resize}
     * @param {number} w Width in pixels.
     * @param {number} h Height in pixels.
     * @param {number=} [mode=0] See {@link module:Flags.InterpolationMode InterpolationMode}
     * @param {number=} [sharpness=0.0]
     * @param {boolean=} [border_hard=false]
     * @param {number=} [cx=0] Scale center point x
     * @param {number=} [cy=0] Scale center point y
     * @return {D2DBitmap} The same instance for method chaining.
     * @chainable
     * @throws {Error} If the bitmap is detached or resizing fails.
     * @worker
     */
    this.ResizeIndirect = function (w, h, mode, sharpness, border_hard, cx, cy) { }; // (D2DBitmap)

    /**
     * Rotates or flips this bitmap.
     *
     * If you used {@link D2DBitmap#GetGraphics GetGraphics}, call {@link D2DBitmap#ReleaseGraphics ReleaseGraphics} before rotating or flipping the bitmap.
     *
     * This method replaces the underlying Direct2D bitmap. Existing effect inputs still use the previous bitmap.
     * Call {@link D2DEffect#SetInput D2DEffect.SetInput} again after the last change to update each affected input.
     * @see {@link D2DBitmap#RotateFlipNew RotateFlipNew}
     * @param {number} mode See {@link module:Flags.RotateFlipType RotateFlipType}
     * @return {D2DBitmap} The same instance for method chaining.
     * @chainable
     * @throws {Error} If the bitmap is detached or the rotation or flip fails.
     * @worker
     */
    this.RotateFlip = function (mode) { }; // (D2DBitmap)

    /**
     * Rotates or flips a copy.
     * @see {@link D2DBitmap#RotateFlip RotateFlip}
     * @param {number} mode See {@link module:Flags.RotateFlipType RotateFlipType}
     * @return {D2DBitmap} A new bitmap. The original stays unchanged.
     * @throws {Error} If the bitmap is detached or the rotation or flip fails.
     * @worker
     */
    this.RotateFlipNew = function (mode) { }; // (D2DBitmap)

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
     *
     * If you used {@link D2DBitmap#GetGraphics GetGraphics}, call {@link D2DBitmap#ReleaseGraphics ReleaseGraphics} before blurring the bitmap.
     *
     * This method replaces the underlying Direct2D bitmap. Existing effect inputs still use the previous bitmap.
     * Call {@link D2DEffect#SetInput D2DEffect.SetInput} again after the last change to update each affected input.
     * @see {@link D2DBitmap#StackBlurNew StackBlurNew}
     * @param {number} radius Valid values 2-254.
     * @return {D2DBitmap} The same instance for method chaining.
     * @chainable
     * @throws {Error} If the bitmap is detached or the blur operation fails.
     * @example <caption>Blur text</caption>
     * // `samples/basic/StackBlur (text).js`
     * @worker
     */
    this.StackBlur = function (radius) { }; // (D2DBitmap)

    /**
     * Blurs a copy.
     * @see {@link D2DBitmap#StackBlur StackBlur}
     * @param {number} radius Valid values 2-254.
     * @return {D2DBitmap} A new bitmap. The original stays unchanged.
     * @throws {Error} If the bitmap is detached or the blur operation fails.
     * @sourceFile ../../component/samples/basic/StackBlur (image).js
     * @worker
     */
    this.StackBlurNew = function (radius) { }; // (D2DBitmap)
}

/**
 * Reusable DirectWrite text layout created by {@link d2d.TextLayout d2d.TextLayout}.
 * Stores the text, its line wrapping and measured geometry natively. Reuse it for painting and
 * hit testing; do not create a layout inside {@link module:Callbacks.on_paint on_paint}.
 * Changing {@link D2DTextLayout#MaxWidth MaxWidth}, {@link D2DTextLayout#MaxHeight MaxHeight},
 * {@link D2DTextLayout#WordWrapping WordWrapping}, {@link D2DTextLayout#TextAlignment TextAlignment} or {@link D2DTextLayout#SetLineSpacing SetLineSpacing} recomputes geometry as needed.
 * Coordinates from hit testing are relative to the layout origin; {@link D2DGraphics#DrawTextLayout D2DGraphics.DrawTextLayout} adds its own drawing origin.
 *
 * Positions and {@link D2DTextLayout#Length Length} count UTF-16 code units (JavaScript string indices).
 * This object cannot be constructed with <b>new</b>, and is neither cloneable nor transferable.
 *
 * @constructor
 * @sourceFile ../../component/samples/d2d/TextLayout.js
 * @worker
 */
function D2DTextLayout() {
    /**
     * Layout text length in UTF-16 code units (including newline characters).
     * @type {number}
     * @readonly
     * @worker
     */
    this.Length = undefined;

    /**
     * Maximum width. Reassign on resize to reuse the same layout.
     * @type {number}
     * @worker
     */
    this.MaxWidth = undefined;

    /**
     * Maximum height. Does not change the source string.
     * @type {number}
     * @worker
     */
    this.MaxHeight = undefined;

    /**
     * Paragraph alignment relative to the text reading direction.
     * @type {D2DTextAlignment}
     * @worker
     */
    this.TextAlignment = undefined;

    /**
     * Word wrapping mode.
     * @type {D2DWordWrapping}
     * @worker
     */
    this.WordWrapping = undefined;

    /**
     * Overall DirectWrite text metrics. <b>Width</b> and <b>Height</b> measure laid-out text;
     * <b>LayoutWidth</b> and <b>LayoutHeight</b> are the limits of the layout box.
     * @return {Object} <b>Left</b>, <b>Top</b>, <b>Width</b>, <b>WidthIncludingTrailingWhitespace</b>, <b>Height</b>, <b>LayoutWidth</b>, <b>LayoutHeight</b>, <b>MaxBidiReorderingDepth</b> and <b>LineCount</b>.
     * @throws {Error} If DirectWrite cannot measure the text.
     * @worker
     */
    this.GetMetrics = function () { };

    /**
     * Per-line geometry and text ranges. Newline characters are included in <b>Length</b>.
     * <b>TextPosition</b> is the first UTF-16 code unit of that line.
     * Avoid calling this on every paint for very long documents.
     * @return {Array<Object>} Each entry contains <b>TextPosition</b>, <b>Length</b>, <b>TrailingWhitespaceLength</b>, <b>NewlineLength</b>, <b>Height</b>, <b>Baseline</b> and <b>IsTrimmed</b>.
     * @throws {Error} If DirectWrite cannot retrieve the line metrics.
     * @worker
     */
    this.GetLineMetrics = function () { };

    /**
     * Returns the current line spacing configuration.
     * @return {D2DLineSpacingInfo} Current line spacing method, spacing and baseline.
     * @worker
     */
    this.GetLineSpacing = function () { };

    /**
     * Changes the native line-spacing mode. Uniform mode applies the specified spacing and baseline.
     * Both numeric arguments must be finite and non-negative. To restore defaults, use (0, 0, 0).
     * @param {D2DLineSpacingMethod} method Line-spacing mode.
     * @param {number} spacing Line height for Uniform mode.
     * @param {number} baseline Baseline offset for Uniform mode.
     * @throws {Error} If the arguments are invalid or DirectWrite rejects the settings.
     * @worker
     */
    this.SetLineSpacing = function (method, spacing, baseline) { };

    /**
     * Maps a point in layout-local coordinates to a text cluster. Returns flags indicating whether
     * the point lies inside the text and whether the trailing edge of the cluster was hit.
     * @param {number} x X relative to the layout's drawing origin.
     * @param {number} y Y relative to the layout's drawing origin.
     * @return {Object} <b>TextPosition</b>, <b>Length</b>, <b>Left</b>, <b>Top</b>, <b>Width</b>, <b>Height</b>, <b>BidiLevel</b>, <b>IsText</b>, <b>IsTrimmed</b>, <b>IsTrailingHit</b> and <b>IsInside</b>.
     * @throws {Error} If coordinates are invalid or the hit test fails.
     * @worker
     */
    this.HitTestPoint = function (x, y) { };

    /**
     * Maps a UTF-16 text offset to its caret position in local layout coordinates.
     * Position may equal {@link D2DTextLayout#Length Length} to address the end of the text.
     * @param {number} position UTF-16 code-unit offset from 0 through {@link D2DTextLayout#Length Length}.
     * @param {boolean} trailing True to use the trailing edge of the cluster.
     * @return {Object} <b>X</b>, <b>Y</b>, <b>TextPosition</b>, <b>Length</b>, <b>Left</b>, <b>Top</b>, <b>Width</b>, <b>Height</b>, <b>BidiLevel</b>, <b>IsText</b> and <b>IsTrimmed</b>.
     * @throws {Error} If the offset is invalid or DirectWrite rejects the request.
     * @worker
     */
    this.HitTestTextPosition = function (position, trailing) { };

    /**
     * Returns rectangles for a UTF-16 range in local layout coordinates. A range spanning multiple
     * wrapped lines can return multiple rectangles. An empty range returns [].
     * @param {number} position Range start from 0 through {@link D2DTextLayout#Length Length}.
     * @param {number} length Number of UTF-16 code units; <b>position</b> + <b>length</b> must not exceed {@link D2DTextLayout#Length Length}.
     * @return {Array<Object>} Each entry has <b>TextPosition</b>, <b>Length</b>, <b>Left</b>, <b>Top</b>, <b>Width</b>, <b>Height</b>, <b>BidiLevel</b>, <b>IsText</b> and <b>IsTrimmed</b>.
     * @throws {Error} If the range is invalid or DirectWrite cannot calculate its geometry.
     * @worker
     */
    this.HitTestTextRange = function (position, length) { };
}

/**
 * Constructor may fail if font is not present.<br>
 *
 * Performance note: try caching and reusing {@link D2DFont} objects,
 * since the maximum amount of such objects is hard-limited by Windows.
 * {@link D2DFont} creation will fail after reaching this limit.
 * @cloneable
 * @constructor
 * @param {string} name
 * @param {number} size_px See {@link module:Helpers.Point2Pixel Point2Pixel} function for conversions
 * @param {number=} [style=0] See {@link module:Flags.FontStyle FontStyle} flags
 * @worker
 */
function D2DFont(name, size_px, style) {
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
 * Creates Direct2D effect.
 * @constructor
 * @param {string} CLSID CLSID of Direct2D effect. See {@link module:Effects Effects} for effects' CLSID.
 * @worker
 */
function D2DEffect(CLSID) {

    /**
     * CLSID of this effect.
     * @type {string}
     * @readonly
     * @worker
     */
    this.CLSID = ""; // (string) (read)

    /**
     * Human-readable name of effect.
     * @type {string}
     * @readonly
     * @worker
     */
    this.Name = ""; // (string) (read)

    /**
     * Description string for this effect.
     * @type {string}
     * @readonly
     * @worker
     */
    this.Description = // (string) (read)

    /**
     * Get/Set input count for effect.
     * @type {number}
     * @readonly
     * @worker
     */
    this.InputCount = // (number) (read, write)

    /**
     * Connects the current Direct2D bitmap to this effect input.
     * If a method replaces the underlying bitmap, the effect keeps using the previous one even though the JavaScript object is the same.
     *
     * Call {@link D2DEffect#SetInput SetInput} again with the same <b>index</b> and <b>bitmap</b> after the last change.
     * This applies to {@link D2DBitmap#ResizeIndirect D2DBitmap.ResizeIndirect}, {@link D2DBitmap#ApplyAlphaIndirect D2DBitmap.ApplyAlphaIndirect},
     * {@link D2DBitmap#InvertColoursIndirect D2DBitmap.InvertColoursIndirect}, {@link D2DBitmap#ApplyMask D2DBitmap.ApplyMask},
     * {@link D2DBitmap#RotateFlip D2DBitmap.RotateFlip} and {@link D2DBitmap#StackBlur D2DBitmap.StackBlur}.
     * {@link D2DBitmap#GetGraphics D2DBitmap.GetGraphics} can also replace the bitmap. In that case, reconnect it after {@link D2DBitmap#ReleaseGraphics D2DBitmap.ReleaseGraphics}.
     *
     * @param {number} index Index of effect input
     * @param {D2DBitmap} bitmap Input image
     * @param {boolean} [invalidate=true] Whether to invalidate the graph at the location of the effect input
     * @return {D2DEffect} The same instance for method chaining.
     * @example
     * window.DrawMode = 1;
     *
     * include(`${fb.ComponentPath}\\docs\\Effects.js`);
     *
     * const img = d2d.Image(`${fb.ComponentPath}\\samples\\d2d\\images\\Flowers.jpg`);
     *
     * const effect = d2d.Effect(Effects.Sepia.ID)
     *     .SetInput(0, img)
     *     .SetValue(Effects.Sepia.Intensity, 0.5);
     *
     * function on_paint(dgr) {
     *     dgr.DrawEffect(effect, 10, 10, 0, 0, img.Width, img.Height);
     * }
     * @worker
     * @chainable
     */
    this.SetInput = function (index, bitmap, invalidate) { }; // (D2DEffect)

    /**
     * Returns the bitmap currently connected to the specified input, or null when the input does not contain a bitmap.
     *
     * @param {number} index Index of effect input
     * @return {?D2DBitmap}
     * @worker
     */
    this.GetInput = function (index) { };

    /**
     * @param {number} index Index of effect input
     * @param {D2DEffect} effect Input effect
     * @param {boolean} [invalidate=true] Whether to invalidate the graph at the location of the effect input
     * @return {D2DEffect} The same instance for method chaining.
     * @example
     * window.DrawMode = 1;
     *
     * include(`${fb.ComponentPath}\\docs\\Effects.js`);
     *
     * const img = d2d.Image(`${fb.ComponentPath}\\samples\\d2d\\images\\Flowers.jpg`);
     *
     * const sepia = d2d.Effect(Effects.Sepia.ID)
     *     .SetInput(0, img)
     *     .SetValue(Effects.Sepia.Intensity, 0.5);
     *
     * const contrast = d2d.Effect(Effects.Contrast.ID)
     *     .SetInputEffect(0, sepia)
     *     .SetValue(Effects.Contrast.Contrast, 1.0);
     *
     * const scale = d2d.Effect(Effects.Scale.ID)
     *     .SetInputEffect(0, contrast)
     *     .SetValue(Effects.Scale.Scale, new Float32Array([0.7, 0.7]));
     *
     * function on_paint(dgr) {
     *     dgr.DrawEffect(scale, 10, 10, 0, 0, img.Width, img.Height);
     * }
     * @worker
     * @chainable
     */
    this.SetInputEffect = function (index, effect, invalidate) { }; // (D2DEffect)

    /**
     * Renders the current effect graph into a new bitmap without changing any input connections.
     * The bitmap starts at (0, 0) in effect coordinates. The output is clipped to the bitmap
     * without scaling, and uncovered pixels remain transparent.
     * Use {@link D2DGraphics#DrawEffect D2DGraphics.DrawEffect} to draw directly onto an existing surface.
     * @param {number} w Output width in pixels.
     * @param {number} h Output height in pixels.
     * @return {D2DBitmap} An independent snapshot of the rendered graph.
     * @throws {Error} If Direct2D cannot create the bitmap or render the effect.
     * @example
     * window.DrawMode = 1;
     * include(`${fb.ComponentPath}\\docs\\Effects.js`);
     *
     * const img = d2d.Image(`${fb.ComponentPath}\\samples\\d2d\\images\\Flowers.jpg`);
     * const blur = d2d.Effect(Effects.GaussianBlur.ID)
     *     .SetInput(0, img)
     *     .SetValue(Effects.GaussianBlur.StandardDeviation, 3);
     * const result = blur.Render(img.Width, img.Height);
     * @worker
     */
    this.Render = function (w, h) { }; // (D2DBitmap)

    /**
     * @param {number} index Index of effect property. See {@link module:Effects Effects}
     * @return {D2DEffectPropertyType} See {@link module:Effects.D2DEffectPropertyType D2DEffectPropertyType}
     * @worker
     */
    this.GetPropertyType = function (index) { }; // (uint32)

    /**
     * Sets the corresponding property by index.
     * @param {number} index Index of input property. See {@link module:Effects Effects}
     * @param {Object} value Property value of corresponding type. See {@link module:Effects.D2DEffectPropertyType D2DEffectPropertyType}
     * @return {D2DEffect} The same instance for method chaining.
     * @worker
     * @chainable
     */
    this.SetValue = function (index, value) { }; // (D2DEffect)

    /**
     * Sets the corresponding property by name.
     * @param {string} name Name of the effect property. See {@link module:Effects Effects}
     * @param {Object} value Property value of corresponding type. See {@link module:Effects.D2DEffectPropertyType D2DEffectPropertyType}
     * @return {D2DEffect} The same instance for method chaining.
     * @worker
     * @chainable
     */
    this.SetValueByName = function (name, value) { }; // (D2DEffect)

    /**
     * Gets effect property value by index.
     * @param {number} index Index of input property. See {@link module:Effects Effects}
     * @return {Object} Property value of corresponding type. See {@link module:Effects.D2DEffectPropertyType D2DEffectPropertyType}
     * @worker
     */
    this.GetValue = function (index) { };    
    
    /**
     * Gets effect property value by name.
     * @param {number} index Index of input property. See {@link module:Effects Effects}
     * @return {Object} Property value of corresponding type. See {@link module:Effects.D2DEffectPropertyType D2DEffectPropertyType}
     * @worker
     */
    this.GetValueByName = function (name) { };
}

/**
 * Object used for drawing as alternative for simple colour.<br>
 * Can also be used to reuse brushes for drawing instead of creating them every time for any primitive drawing operation (if just a color is specified in the Draw/Fill methods, a brush is always created).<br>
 * Created by {@link d2d.Brush}
 * @constructor
 * @param {D2DBrush} arg
 * @cloneable
 * @sourceFile ../../component/samples/basic/Brushes.js
 * @worker
 */
function D2DBrush(arg) {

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
     * Applies translation matrix to the current {@link D2DBrush D2DBrush} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-translation(d2d1_size_f)}
     *
     * @param {number} dx
     * @param {number} dy
     * @return {D2DBrush} The same instance for method chaining.
     * @worker
     * @chainable
     */
    this.Translate = function (dx, dy) { }; // (D2DBrush)

    /**
     * Applies rotation matrix to the current {@link D2DBrush D2DBrush} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-rotation}
     *
     * @param {float} angle Angle of rotation in degrees
     * @param {number=} [cx=0] Rotation center point x coord
     * @param {number=} [cy=0] Rotation center point y coord
     * @return {D2DBrush} The same instance for method chaining.
     * @worker
     * @chainable
     */
    this.Rotate = function (angle, cx, cy) { }; // (D2DBrush)

    /**
     * Applies scale matrix to the current {@link D2DBrush D2DBrush} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-scale(d2d1_size_f_d2d1_point_2f)}
     *
     * @param {float} sx The x-axis scale factor
     * @param {float=} [sy=0] The y-axis scale factor. If zero <b>sx</b> will be used as <b>sy</b>
     * @param {number=} [cx=0] Scale center point x coord
     * @param {number=} [cy=0] Scale center point y coord
     * @return {D2DBrush} The same instance for method chaining.
     * @worker
     * @chainable
     */
    this.Scale = function (sx, sy, cx, cy) { }; // (D2DBrush)
    
    /**
     * Applies skew matrix to the current {@link D2DBrush D2DBrush} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-skew}
     *
     * @param {float} angleX The x-axis skew angle, which is measured in degrees counterclockwise from the y-axis.
     * @param {float} angleY The y-axis skew angle, which is measured in degrees clockwise from the x-axis.
     * @param {number=} [cx=0] Skew center point x coord
     * @param {number=} [cy=0] Skew center point y coord
     * @return {D2DBrush} The same instance for method chaining.
     * @worker
     * @chainable
     */
    this.Skew = function (angleX, angleY, cx, cy) { }; // (D2DBrush)

    /**
     * Saves current {@link D2DBrush D2DBrush} matrix in internal stack. To restore the matrix use {@link D2DBrush#PopTransform PopTransform}.
     * @return {D2DBrush} The same instance for method chaining.
     * @worker
     * @chainable
     */
    this.PushTransform = function () { }; // (D2DBrush)

    /**
     * Restores {@link D2DBrush D2DBrush} matrix from internal stack pushed previously by {@link D2DBrush#PushTransform PushTransform}.
     * If the stack is empty, the current transform stays unchanged.
     * @return {D2DBrush} The same instance for method chaining.
     * @worker
     * @chainable
     */
    this.PopTransform = function () { }; // (D2DBrush)

    /**
     * Gets {@link D2DBrush D2DBrush} current transformation matrix of 3x2 size (Float32Array(6))<br>
     * {@link module:Matrix.Matrix3x2 Matrix3x2} helper class from the {@link module:Matrix component/docs/Matrix.js} will be useful
     * @return {Float32Array}
     * 
     * @sourceFile ../../component/docs/Matrix.js
     * @worker
     */
    this.GetTransform = function() {}

    /**
     * Replaces the current {@link D2DBrush D2DBrush} matrix with specified transformation matrix of 3x2 size.<br>
     * {@link module:Matrix.Matrix3x2 Matrix3x2} helper class from the {@link module:Matrix component/docs/Matrix.js} will be useful
     * @param {Float32Array} matrix Array that presents 3x2 matrix for transformation (length = 6)
     * @return {D2DBrush} The same instance for method chaining.
     * @sourceFile ../../component/docs/Matrix.js
     * @worker
     * @chainable
     */
    this.SetTransform = function (matrix) { }; // (D2DBrush)

    /**
     * Resets current {@link D2DBrush D2DBrush} matrix to original identity matrix.
     * @return {D2DBrush} The same instance for method chaining.
     * @worker
     * @chainable
     */
    this.ResetTransform = function () { }; // (D2DBrush)

    /**
     * Applies specified transformation matrix of 3x2 size to the current {@link D2DBrush D2DBrush} matrix.<br>
     * {@link module:Matrix.Matrix3x2 Matrix3x2} helper class from the {@link module:Matrix component/docs/Matrix.js} will be useful
     * @param {Float32Array} matrix Array that presents 3x2 matrix for transformation (length = 6)
     * @return {D2DBrush} The same instance for method chaining.
     * @sourceFile ../../component/docs/Matrix.js
     * @worker
     * @chainable
     */
    this.ApplyTransform = function (matrix) { }; // (D2DBrush)
}

/**
 * Options used by {@link d2d.StrokeStyle d2d.StrokeStyle}.
 * @typedef {Object} D2DStrokeStyleOptions
 * @property {CapStyle} [startCap=CapStyle.Flat] Cap at the start of an open stroke.
 * @property {CapStyle} [endCap=CapStyle.Flat] Cap at the end of an open stroke.
 * @property {CapStyle} [dashCap] Cap applied to each dash segment. If omitted, JSplitter uses {@link CapStyle.Round CapStyle.Round} for {@link DashStyle.Dot DashStyle.Dot}, {@link DashStyle.DashDot DashStyle.DashDot} and {@link DashStyle.DashDotDot DashStyle.DashDotDot} so their zero-length dot segments are visible; other dash styles use {@link CapStyle.Flat CapStyle.Flat}. An explicitly supplied {@link D2DStrokeStyleOptions.dashCap dashCap} is always used as-is.
 * @property {LineJoin} [lineJoin=LineJoin.Miter] Join used where consecutive line segments meet.
 * @property {number} [miterLimit=10] Positive miter limit used by miter-based joins.
 * @property {DashStyle} [dashStyle=DashStyle.Solid] Dash pattern. {@link DashStyle.Custom DashStyle.Custom} requires a non-empty {@link D2DStrokeStyleOptions.dashes dashes} array.
 * @property {number} [dashOffset=0] Offset into the dash sequence.
 * @property {Array<number>} [dashes] Custom dash lengths expressed as multiples of the stroke width. Supplying this array selects {@link DashStyle.Custom DashStyle.Custom} automatically.
 * @worker
 */

/**
 * Reusable Direct2D stroke style describing line caps, joins and dash behaviour.<br>
 * Create with {@link d2d.StrokeStyle d2d.StrokeStyle} and reuse it across drawing calls instead of rebuilding the same stroke configuration every frame.<br><div class="doc-note"><b>Dotted strokes:</b> Direct2D defines the dot portions of {@link DashStyle.Dot DashStyle.Dot}, {@link DashStyle.DashDot DashStyle.DashDot} and {@link DashStyle.DashDotDot DashStyle.DashDotDot} as zero-length dash segments. When {@link D2DStrokeStyleOptions.dashCap dashCap} is omitted, JSplitter automatically uses {@link CapStyle.Round CapStyle.Round} for those predefined styles, matching the numeric {@link module:Flags.DashStyle DashStyle} shorthand used by D2D drawing methods. Specify {@link D2DStrokeStyleOptions.dashCap dashCap} explicitly to override this behaviour. See Microsoft documentation for {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1/ne-d2d1-d2d1_dash_style D2D1_DASH_STYLE} and {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1/ne-d2d1-d2d1_cap_style D2D1_CAP_STYLE}.</div>
 * @cloneable
 * @constructor
 * @hideconstructor
 * @sourceFile ../../component/samples/d2d/StrokeStyle.js
 * @worker
 */
function D2DStrokeStyle() {
    /**
     * @type {CapStyle}
     * @readonly
     * @worker
     */
    this.StartCap = undefined;

    /**
     * @type {CapStyle}
     * @readonly
     * @worker
     */
    this.EndCap = undefined;

    /**
     * @type {CapStyle}
     * @readonly
     * @worker
     */
    this.DashCap = undefined;

    /**
     * @type {LineJoin}
     * @readonly
     * @worker
     */
    this.LineJoin = undefined;

    /**
     * @type {number}
     * @readonly
     * @worker
     */
    this.MiterLimit = undefined;

    /**
     * @type {DashStyle}
     * @readonly
     * @worker
     */
    this.DashStyle = undefined;

    /**
     * @type {number}
     * @readonly
     * @worker
     */
    this.DashOffset = undefined;

    /**
     * @type {Array<number>}
     * @readonly
     * @worker
     */
    this.Dashes = undefined;
}

/**
 * Typically used inside {@link module:Callbacks.on_paint on_paint}.<br>
 * Name the graphics parameter <b>dgr</b> in {@link module:Callbacks.on_paint on_paint} to see {@link D2DGraphics} members in the autocomplete list.<br>
 * <div class="doc-note warning"><b>Direct2D 1.1 or later is required.</b><br>
 * Minimum OS requirements: Windows 8+ or Windows 7 Service Pack 1 with the Platform Update for Windows 7 installed.<br></div>
 * Note: there are many different ways to get colours:
 * {@link window.GetColourDUI window.GetColourDUI}/{@link window.GetColourCUI window.GetColourCUI},
 * {@link module:Helpers.RGB RGB} function from {@link module:Helpers Helpers.js}, {@link utils.ColourPicker utils.ColourPicker} and
 * etc.
 *
 * @constructor
 * @hideconstructor
 * @worker
 */
function D2DGraphics() {
    /**
     * Calculates text height for {@link D2DGraphics#DrawText DrawText}.<br>
     * Note: this will only calculate the text height of one line.
     *
     * @param {string} str
     * @param {D2DFont} font
     * @return {number}
     * @worker
     */
    this.CalcTextHeight = function (str, font) { }; // (uint)

    /**
     * Calculates text width for {@link D2DGraphics#DrawText DrawText}.
     * 
     * Note: When the <b>str</b> contains a kerning pair that is found in the specified 
     * font, the return value will be larger than the actual drawn width of the
     * text. If accurate values are required, set <b>use_exact</b> to true.
     *
     * @param {string} str
     * @param {D2DFont} font
     * @param {boolean=} [use_exact=false] Uses a slower, but more accurate method of calculating text width which accounts for kerning pairs.  
     * @return {number}
     * @worker
     */
    this.CalcTextWidth = function (str, font, use_exact) { }; // (uint)

    /**
     * Replaces the pixels in the current drawing area with a single colour.
     * On a bitmap with an alpha channel, {@link D2DGraphics#Clear Clear} erases previous drawing to transparent black.
     * A transparent {@link D2DGraphics#FillSolidRect FillSolidRect} leaves the existing pixels unchanged.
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
     * const layer = d2d.CreateImage(64, 16);
     * redraw(layer, 0);
     * redraw(layer, 32);
     */
    this.Clear = function (colour) { }; // (void)

    /**
     * @param {D2DEffect} img
     * @param {number} dstX
     * @param {number} dstY
     * @param {number} srcX
     * @param {number} srcY
     * @param {number} srcW
     * @param {number} srcH
     * @param {CompositeMode=} [compositionMode=CompositeMode.SourceOver] See {@link module:Flags.CompositeMode CompositeMode}
     * @worker
     */
    this.DrawEffect = function (effect, dstX, dstY, srcX, srcY, srcW, srcH, compositionMode) { };

    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {number} line_width
     * @param {*} colour_or_brush colour ARGB or {@link D2DBrush} object
     * @param {(DashStyle|D2DStrokeStyle)=} [strokeStyle=DashStyle.Solid] {@link module:Flags.DashStyle DashStyle} shorthand or reusable {@link D2DStrokeStyle}
     * @sourceFile ../../component/samples/d2d/StrokeStyle.js
     * @worker
     */
    this.DrawEllipse = function (x, y, w, h, line_width, colour_or_brush, strokeStyle) { }; // (void)

    /**
     * @param {D2DBitmap} img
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
     * Compatibility alias of {@link D2DGraphics#DrawImage DrawImage}.
     *
     * @param {D2DBitmap} img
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
    this.GdiDrawBitmap = function (img, dstX, dstY, dstW, dstH, srcX, srcY, srcW, srcH) { };

    /**
     * @param {number} x1
     * @param {number} y1
     * @param {number} x2
     * @param {number} y2
     * @param {number} line_width
     * @param {*} colour_or_brush colour ARGB or {@link D2DBrush} object
     * @param {(DashStyle|D2DStrokeStyle)=} [strokeStyle=DashStyle.Solid] {@link module:Flags.DashStyle DashStyle} shorthand or reusable {@link D2DStrokeStyle}
     * @param {CapStyle=} [startCap=CapStyle.Flat] Legacy start cap used only when <b>strokeStyle</b> is a {@link module:Flags.DashStyle DashStyle} value. A {@link D2DStrokeStyle D2DStrokeStyle} carries its own caps.
     * @param {CapStyle=} [endCap=CapStyle.Flat] Legacy end cap used only when <b>strokeStyle</b> is a {@link module:Flags.DashStyle DashStyle} value. A {@link D2DStrokeStyle D2DStrokeStyle} carries its own caps.
     * @sourceFile ../../component/samples/d2d/StrokeStyle.js
     * @worker
     */
    this.DrawLine = function (x1, y1, x2, y2, line_width, colour_or_brush, strokeStyle, startCap, endCap) { }; // (void)

    /**
     * Draws a connected sequence of lines.
     *
     * @param {*} colour_or_brush colour ARGB or {@link D2DBrush} object
     * @param {number} line_width
     * @param {Array<number>} points Flat array of numeric coordinate pairs [x1, y1, x2, y2, ...]. The array length must be even; do not pass nested arrays such as [[x1, y1], [x2, y2]].
     * @param {(DashStyle|D2DStrokeStyle)=} [strokeStyle=DashStyle.Solid] {@link module:Flags.DashStyle DashStyle} shorthand or reusable {@link D2DStrokeStyle}
     * @sourceFile ../../component/samples/d2d/StrokeStyle.js
     * @worker
     */
    this.DrawLines = function (colour_or_brush, line_width, points, strokeStyle) { };

    /**
     * Draws a connected sequence of lines with connection of last and first points (unlike {@link D2DGraphics#DrawLines DrawLines}).
     * 
     * @param {*} colour_or_brush colour ARGB or {@link D2DBrush} object
     * @param {number} line_width
     * @param {Array<number>} points Flat array of numeric coordinate pairs [x1, y1, x2, y2, ...]. The array length must be even; do not pass nested arrays such as [[x1, y1], [x2, y2]].
     * @param {(DashStyle|D2DStrokeStyle)=} [strokeStyle=DashStyle.Solid] {@link module:Flags.DashStyle DashStyle} shorthand or reusable {@link D2DStrokeStyle}
     * @sourceFile ../../component/samples/d2d/StrokeStyle.js
     * @worker
     */
    this.DrawPolygon = function (colour_or_brush, line_width, points, strokeStyle) { }; // (void)

    /**
     * Draws a persistent {@link D2DTextLayout} at the specified origin (<b>x</b>, <b>y</b>) using
     * the supplied ARGB colour or {@link D2DBrush}. The same layout can be drawn many
     * times or after {@link D2DTextLayout#MaxWidth D2DTextLayout.MaxWidth} changes without rebuilding its source text.
     * Hit-test coordinates are relative to this drawing origin.
     *
     * @param {D2DTextLayout} layout Previously created DirectWrite layout.
     * @param {number} x
     * @param {number} y
     * @param {(number|D2DBrush)} colour_or_brush ARGB colour or Direct2D brush.
     * @throws {Error} If the layout/brush is invalid or the drawing operation fails.
     * @sourceFile ../../component/samples/d2d/TextLayout.js
     * @worker
     */
    this.DrawTextLayout = function (layout, x, y, colour_or_brush) { };

    /**
     * Should be only used when {@link D2DGraphics#DrawText DrawText} is not applicable.
     *
     * @param {string} str
     * @param {D2DFont} font
     * @param {*} colour_or_brush colour ARGB or {@link D2DBrush} object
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
     * @param {*} colour_or_brush colour ARGB or {@link D2DBrush} object
     * @param {(DashStyle|D2DStrokeStyle)=} [strokeStyle=DashStyle.Solid] {@link module:Flags.DashStyle DashStyle} shorthand or reusable {@link D2DStrokeStyle}
     * @sourceFile ../../component/samples/d2d/StrokeStyle.js
     * @worker
     */
    this.DrawRect = function (x, y, w, h, line_width, colour_or_brush, strokeStyle) { }; // (void)

    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {number} arc_width
     * @param {number} arc_height
     * @param {number} line_width
     * @param {*} colour_or_brush colour ARGB or {@link D2DBrush} object
     * @param {(DashStyle|D2DStrokeStyle)=} [strokeStyle=DashStyle.Solid] {@link module:Flags.DashStyle DashStyle} shorthand or reusable {@link D2DStrokeStyle}
     * @sourceFile ../../component/samples/d2d/StrokeStyle.js
     * @worker
     */
    this.DrawRoundRect = function (x, y, w, h, arc_width, arc_height, line_width, colour_or_brush, strokeStyle) { }; // (void)

    /**
     * @param {string} str
     * @param {D2DFont} font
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
     * @param {*} colour_or_brush colour ARGB or {@link D2DBrush} object
     * @worker
     */
    this.FillEllipse = function (x, y, w, h, colour_or_brush) { }; // (void)

    /**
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
     *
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
     * @param {*} colour_or_brush colour ARGB or {@link D2DBrush} object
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
     * @param {*} colour_or_brush colour ARGB or {@link D2DBrush} object
     * @worker
     */
    this.FillRoundRect = function (x, y, w, h, arc_width, arc_height, colour_or_brush) { }; // (void)

    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {*} colour_or_brush colour ARGB or {@link D2DBrush} object
     * @worker
     */
    this.FillSolidRect = function (x, y, w, h, colour_or_brush) { }; // (void)

    /**
     * @param {D2DBitmap} img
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
    this.AlphaBlend = function (img, dstX, dstY, dstW, dstH, srcX, srcY, srcW, srcH, alpha) { }; // (void) [, alpha]

    /**
     * Compatibility alias of {@link D2DGraphics#AlphaBlend AlphaBlend}.
     *
     * @param {D2DBitmap} img
     * @param {number} dstX
     * @param {number} dstY
     * @param {number} dstW
     * @param {number} dstH
     * @param {number} srcX
     * @param {number} srcY
     * @param {number} srcW
     * @param {number} srcH
     * @param {number=} [alpha=255]
     * @worker
     */
    this.GdiAlphaBlend = function (img, dstX, dstY, dstW, dstH, srcX, srcY, srcW, srcH, alpha) { };

    /**
     * Provides faster and better rendering than {@link D2DGraphics#DrawString DrawString}.<br>
     * <br>
     * Do not use this to draw text on transparent background or
     * with {@link D2DGraphics D2DGraphics} other than the one passed in {@link module:Callbacks.on_paint on_paint} callback:
     * this will result in visual artifacts caused by ClearType hinting.<br>
     * Use {@link D2DGraphics#DrawString DrawString} instead in such cases.<br>
     * <br>
     * To calculate text dimensions use {@link D2DGraphics#CalcTextHeight CalcTextHeight}, {@link D2DGraphics#CalcTextWidth CalcTextWidth}.<br>
     * <br>
     * Note: uses special rules for <b>&</b> character by default, which consumes the <b>&</b> and causes the next character to be underscored.
     * This behaviour can be changed (or disabled) via <b>format</b> parameter.
     *
     * @param {string} str
     * @param {D2DFont} font
     * @param {*} colour_or_brush colour ARGB or {@link D2DBrush} object
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {number=} [format=0] See flags like {@link module:Flags.DT_LEFT DT_LEFT}
     * @worker
     */
    this.DrawText = function (str, font, colour_or_brush, x, y, w, h, format) { };

    /**
     * Draws stroked text in clipped rectangle. Flags for formatting text are not supported.
     * @param {string} str
     * @param {D2DFont} font
     * @param {number} strokeColor
     * @param {number} strokeWidth
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @worker
     */
    this.DrawStrokedText = function (str, font, strokeColor, strokeWidth, fillColor, x, y, w, h) { };

    /**
     * Calculates text dimensions for {@link D2DGraphics#DrawString DrawString}.
     *
     * @param {string} str
     * @param {D2DFont} font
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
     * Calls may be nested and should be paired with {@link D2DGraphics#PopClip PopClip}.<br>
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
     * Restores the clipping region that was active before the matching {@link D2DGraphics#PushClip PushClip} call.<br>
     * Does nothing if the clip stack is empty.<br>
     * The current transform and other graphics state are not affected.
     * @worker
     */
    this.PopClip = function() { };

    /**
     * Applies translation matrix to the current {@link D2DGraphics D2DGraphics} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-translation(d2d1_size_f)}
     *
     * @param {number} dx
     * @param {number} dy
     * @worker
     */
    this.Translate = function(dx, dy) { }

    /**
     * Applies rotation matrix to the current {@link D2DGraphics D2DGraphics} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-rotation}
     *
     * @param {float} angle Angle of rotation in degrees
     * @param {number=} [cx=0] Rotation center point x coord
     * @param {number=} [cy=0] Rotation center point y coord
     * @worker
     */
    this.Rotate = function(angle, cx, cy) { };

    /**
     * Applies scale matrix to the current {@link D2DGraphics D2DGraphics} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-scale(d2d1_size_f_d2d1_point_2f)}
     *
     * @param {float} sx The x-axis scale factor
     * @param {float=} [sy=0] The y-axis scale factor. If zero <b>sx</b> will be used as <b>sy</b>
     * @param {number=} [cx=0] Scale center point x coord
     * @param {number=} [cy=0] Scale center point y coord
     * @worker
     */
    this.Scale = function(sz, sy, cx, cy) { }
    
    /**
     * Applies skew matrix to the current {@link D2DGraphics D2DGraphics} matrix.<br>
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
     * Saves current {@link D2DGraphics D2DGraphics} matrix in internal stack. To restore the matrix use {@link D2DGraphics#PopTransform PopTransform}.
     * @worker
     */
    this.PushTransform = function() {}

    /**
     * Restores {@link D2DGraphics D2DGraphics} matrix from internal stack pushed previously by {@link D2DGraphics#PushTransform PushTransform}.
     * @worker
     */
    this.PopTransform = function() {}

    /**
     * Gets {@link D2DGraphics D2DGraphics} current transformation matrix of 3x2 size (Float32Array(6))<br>
     * {@link module:Matrix.Matrix3x2 Matrix3x2} helper class from the {@link module:Matrix component/docs/Matrix.js} will be useful
     * @return {Float32Array}
     * 
     * @sourceFile ../../component/docs/Matrix.js
     * @worker
     */
    this.GetTransform = function() {}

    /**
     * Replaces the current {@link D2DGraphics D2DGraphics} matrix with specified transformation matrix of 3x2 size.<br>
     * {@link module:Matrix.Matrix3x2 Matrix3x2} helper class from the {@link module:Matrix component/docs/Matrix.js} will be useful
     * @param {Float32Array} matrix Array that presents 3x2 matrix for transformation (length = 6)
     * 
     * @sourceFile ../../component/docs/Matrix.js
     * @worker
     */
    this.SetTransform = function(matrix) {}

    /**
     * Resets current {@link D2DGraphics D2DGraphics} matrix to original identity matrix.
     * @worker
     */
    this.ResetTransform = function () {}

    /**
     * Applies specified transformation matrix of 3x2 size to the current {@link D2DGraphics D2DGraphics} matrix.<br>
     * {@link module:Matrix.Matrix3x2 Matrix3x2} helper class from the {@link module:Matrix component/docs/Matrix.js} will be useful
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
 * Result of {@link d2d.Compile} or {@link d2d.CompileAsync}
 * @constructor
 * @hideconstructor
 * @worker
 * @cloneable
 */
function D2DCompileInfo() {

    /**
     * Compiled shader (bytecode)
     * @type {Uint8Array}
     * @readonly
     * @worker
     */
    this.Code = [];

    /**
     * Nonempty compiler diagnostic when {@link d2d.Compile} or {@link d2d.CompileAsync}
     * cannot compile the supplied HLSL. For asynchronous compilation this is
     * returned in a resolved Promise, not as a Promise rejection.
     * @type {string}
     * @readonly
     * @worker
     */
    this.Error = "";
}

/**
 * Line-spacing configuration returned by {@link D2DTextLayout#GetLineSpacing D2DTextLayout.GetLineSpacing}.
 * @typedef {Object} D2DLineSpacingInfo
 * @property {D2DLineSpacingMethod} Method Line-spacing mode.
 * @property {number} Spacing Line spacing.
 * @property {number} Baseline Baseline offset.
 * @worker
 */
