/**
 * Represents a bitmap image. Native errors reported by bitmap operations are exposed as JavaScript Error exceptions.
 * Accessing a bitmap after its ownership has been transferred to a Worker also throws Error.
 * Some methods retain explicit failure return values (for example, null from GetPixelData or false from SaveAs); see their individual contracts.
 *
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
     * The original format is preserved by operations such as Clone, Resize and ApplyAlpha, as well as Worker cloning and transfer.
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
     * @param {number} alpha Valid values 0-255.
     * @return {D2DBitmap}
     * @throws {Error} If the resulting bitmap cannot be created or the alpha operation fails.
     * @worker
     */
    this.ApplyAlpha = function (alpha) { }; // (D2DBitmap)

    /**
     * Applies alpha to the entire image. Unlike {@link D2DBitmap#ApplyAlpha ApplyAlpha}, it modifies the current object.
     * @param {number} alpha Valid values 0-255.
     * @throws {Error} If the alpha operation fails.
     * @worker
     */
    this.ApplyAlphaIndirect = function (alpha) { }; // (void)

    /**
     * Changes will be saved in the current bitmap.
     *
     * @param {D2DBitmap} img
     *
     * @throws {Error} If the mask is null, its dimensions or pixel format do not match, or the mask operation fails.
     * @sourceFile ../../component/samples/basic/ApplyMask.js
     * @worker
     */
    this.ApplyMask = function (img) { }; // (void)

    /**
     * Applies a mask and returns a new bitmap, leaving the current bitmap unchanged.
     * The mask must have the same dimensions and pixel format as the current bitmap.
     *
     * @param {D2DBitmap} mask
     * @return {D2DBitmap}
     * @throws {Error} If the mask is null or its dimensions or pixel format do not match.
     * @worker
     */
    this.ApplyMaskNew = function (mask) { };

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
     * @see D2DBitmap#ApplyMask
     * @worker
     */
    this.CreateShapeMask = function (colour) { }; // (D2DBitmap) [, colour]

    /**
     * Returns up to max_count representative colours found in the image.<br>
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
     * Returns a JSON array in string form so you need to use JSON.parse() on the result.<br>
     * Each entry contains a colour and its relative frequency in the clustered image.<br>
     * Uses a different method for calculating colours than {@link D2DBitmap#GetColourScheme GetColourScheme}.<br>
     * Image is automatically resized during processing for performance reasons so there's no
     * need to resize before calling the method.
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
     * Returns a JSON array in string form so you need to use JSON.parse() on the result.<br>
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
     * <b>IMPORTANT</b>: You MUST call {@link D2DBitmap#ReleaseGraphics ReleaseGraphics} after work on {@link D2DGraphics D2DGraphics} is done!<br>
     * It is illegal to call any methods of {@link D2DBitmap D2DBitmap} object while working with the obtained {@link D2DGraphics D2DGraphics} object until {@link D2DBitmap#ReleaseGraphics ReleaseGraphics} is called.
     *
     * @return {D2DGraphics}
     * @throws {Error} If a graphics object cannot be created.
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
     * Inverts the colours in a bitmap, to create a negative image.
     * i.e. White becomes black, black becomes white, etc.
     * @return {D2DBitmap}
     * @throws {Error} If the inverted bitmap cannot be created.
     * @worker
     */
    this.InvertColours = function () { }; // (D2DBitmap)

    /**
     * @param {D2DGraphics} gr
     * @return {number} HRESULT. S_OK (0) on success; E_POINTER or E_INVALIDARG for invalid graphics objects.
     * @throws {Error} If finalizing the Direct2D drawing operation fails, or another exception is raised.
     * @worker
     */
    this.ReleaseGraphics = function (gr) { }; // (HRESULT)

    /**
     * @param {number} w
     * @param {number} h
     * @param {number=} [mode=0] See {@link module:Flags.InterpolationMode InterpolationMode}
     * @return {D2DBitmap}
     * @throws {Error} If the resized bitmap cannot be created.
     * @worker
     */
    this.Resize = function (w, h, mode) { }; // (D2DBitmap)

    /**
     * Resizes image. Unlike {@link D2DBitmap#Resize Resize} changes the current object
     * @param {number} w
     * @param {number} h
     * @param {number=} [mode=0] See {@link module:Flags.InterpolationMode InterpolationMode}
     * @param {number=} [sharpness=0.0]
     * @param {number=} [border_hard=false]
     * @param {number=} [cx=0] Scale center point x
     * @param {number=} [cy=0] Scale center point y
     * @throws {Error} If resizing fails.
     * @worker
     */
    this.ResizeIndirect = function (w, h, mode) { }; // (void)

    /**
     * Changes will be saved in the current bitmap.
     *
     * @param {number} mode See {@link module:Flags.RotateFlipType RotateFlipType}
     * @throws {Error} If the rotation or flip operation fails.
     * @worker
     */
    this.RotateFlip = function (mode) { }; // (void)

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
     * Changes will be saved in the current bitmap.
     * A native blur failure may leave the bitmap unchanged without throwing.
     *
     * @param {number} radius Valid values 2-254.
     *
     * @throws {Error} If the bitmap is detached or another exception is raised. Not every native blur failure is reported as an exception.
     * @example <caption>Blur image</caption>
     * // `samples/basic/StackBlur (image).js`
     *
     * @example <caption>Blur text</caption>
     * // `samples/basic/StackBlur (text).js`
     * @worker
     */
    this.StackBlur = function (radius) { }; // (void)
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
     * @param {number} index Index of effect input
     * @param {D2DBitmap} bitmap Input image
     * @param {boolean} [invalidate=true] Whether to invalidate the graph at the location of the effect input
    * @example
    * window.DrawMode = 1;
    * 
    * include(`${fb.ComponentPath}\\docs\\Effects.js`);
    * 
    * const img = d2d.Image(`${fb.ComponentPath}\\samples\\d2d\\images\\Flowers.jpg`);
    * 
    * const effect = d2d.Effect(Effects.Sepia.ID);
    * effect.SetInput(0, img);
    * effect.SetValue(Effects.Sepia.Intensity, 0.5);
    * 
    * function on_paint(dgr) {	
    *     dgr.DrawEffect(effect, 10, 10, 0, 0, img.Width, img.Height);
    * }
     * @worker
    */
    this.SetInput = function (index, bitmap, invalidate) { }; // (void)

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
     * @example
     * window.DrawMode = 1;
     * 
     * include(`${fb.ComponentPath}\\docs\\Effects.js`);
     * 
     * const img = d2d.Image(`${fb.ComponentPath}\\samples\\d2d\\images\\Flowers.jpg`);
     * 
     * const sepia = d2d.Effect(Effects.Sepia.ID);
     * sepia.SetInput(0, img);
     * sepia.SetValue(Effects.Sepia.Intensity, 0.5);
     *
     * const contrast = d2d.Effect(Effects.Contrast.ID);
     * contrast.SetInputEffect(0, sepia);
     * contrast.SetValue(Effects.Contrast.Contrast, 1.0);
     *
     * const scale = d2d.Effect(Effects.Scale.ID);
     * scale.SetInputEffect(0, contrast);
     * scale.SetValue(Effects.Scale.Scale, [0.7, 0.7]);
     * 
     * function on_paint(dgr) {	
     *     dgr.DrawEffect(scale, 10, 10, 0, 0, img.Width, img.Height);
     * }
     * @worker
     */
    this.SetInputEffect = function (index, effect, invalidate) { }; // (void)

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
     * @worker
     */
    this.SetValue = function (index, value) { };

    /**
     * Sets the corresponding property by name.
     * @param {string} name Index of input property. See {@link module:Effects Effects}
     * @param {Object} value Property value of corresponding type. See {@link module:Effects.D2DEffectPropertyType D2DEffectPropertyType}
     * @worker
     */
    this.SetValueByName = function (name, value) { };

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
     * @worker
     */
    this.Translate = function(dx, dy) {}

    /**
     * Applies rotation matrix to the current {@link D2DBrush D2DBrush} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-rotation}
     *
     * @param {float} angle Angle of rotation in degrees
     * @param {number=} [cx=0] Rotation center point x coord
     * @param {number=} [cy=0] Rotation center point y coord
     * @worker
     */
    this.Rotate = function(angle, cx, cy) {}

    /**
     * Applies scale matrix to the current {@link D2DBrush D2DBrush} matrix.<br>
     * For more information see {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1helper/nf-d2d1helper-matrix3x2f-scale(d2d1_size_f_d2d1_point_2f)}
     *
     * @param {float} sx The x-axis scale factor
     * @param {float=} [sy=0] The y-axis scale factor. If zero sx will be used as sy
     * @param {number=} [cx=0] Scale center point x coord
     * @param {number=} [cy=0] Scale center point y coord
     * @worker
     */
    this.Scale = function(sz, sy, cx, cy) {}
    
    /**
     * Applies skew matrix to the current {@link D2DBrush D2DBrush} matrix.<br>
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
     * Saves current {@link D2DBrush D2DBrush} matrix in internal stack. To restore the matrix use {@link D2DBrush#PopTransform PopTransform}.
     * @worker
     */
    this.PushTransform = function() {}

    /**
     * Restores {@link D2DBrush D2DBrush} matrix from internal stack pushed previously by {@link D2DBrush#PushTransform PushTransform}.
     * @worker
     */
    this.PopTransform = function() {}

    /**
     * Gets {@link D2DBrush D2DBrush} current transformation matrix of 3x2 size (Float32Array(6))<br>
     * Matrix3x2 helper class from the component/docs/Matrix.js will be useful
     * @return {Float32Array}
     * 
     * @sourceFile ../../component/docs/Matrix.js
     * @worker
     */
    this.GetTransform = function() {}

    /**
     * Replaces the current {@link D2DBrush D2DBrush} matrix with specified transformation matrix of 3x2 size.<br>
     * Matrix3x2 helper class from the component/docs/Matrix.js will be useful
     * @param {Float32Array} matrix Array that presents 3x2 matrix for transformation (length = 6)
     * 
     * @sourceFile ../../component/docs/Matrix.js
     * @worker
     */
    this.SetTransform = function(matrix) {}

    /**
     * Resets current {@link D2DBrush D2DBrush} matrix to original identity matrix.
     * @worker
     */
    this.ResetTransform = function () {}

    /**
     * Applies specified transformation matrix of 3x2 size to the current {@link D2DBrush D2DBrush} matrix.<br>
     * Matrix3x2 helper class from the component/docs/Matrix.js will be useful
     * @param {Float32Array} matrix Array that presents 3x2 matrix for transformation (length = 6)
     * 
     * @sourceFile ../../component/docs/Matrix.js
     * @worker
     */
    this.ApplyTransform = function(matrix) {}    
}

/**
 * Options used by {@link d2d.StrokeStyle d2d.StrokeStyle}.
 * @typedef {Object} D2DStrokeStyleOptions
 * @property {CapStyle} [startCap=CapStyle.Flat] Cap at the start of an open stroke.
 * @property {CapStyle} [endCap=CapStyle.Flat] Cap at the end of an open stroke.
 * @property {CapStyle} [dashCap] Cap applied to each dash segment. If omitted, JSplitter uses {@link CapStyle.Round CapStyle.Round} for {@link DashStyle.Dot DashStyle.Dot}, {@link DashStyle.DashDot DashStyle.DashDot} and {@link DashStyle.DashDotDot DashStyle.DashDotDot} so their zero-length dot segments are visible; other dash styles use {@link CapStyle.Flat CapStyle.Flat}. An explicitly supplied dashCap is always used as-is.
 * @property {LineJoin} [lineJoin=LineJoin.Miter] Join used where consecutive line segments meet.
 * @property {number} [miterLimit=10] Positive miter limit used by miter-based joins.
 * @property {DashStyle} [dashStyle=DashStyle.Solid] Dash pattern. {@link DashStyle.Custom DashStyle.Custom} requires a non-empty dashes array.
 * @property {number} [dashOffset=0] Offset into the dash sequence.
 * @property {Array<number>} [dashes] Custom dash lengths expressed as multiples of the stroke width. Supplying this array selects {@link DashStyle.Custom DashStyle.Custom} automatically.
 * @worker
 */

/**
 * Reusable Direct2D stroke style describing line caps, joins and dash behaviour.<br>
 * Create with {@link d2d.StrokeStyle d2d.StrokeStyle} and reuse it across drawing calls instead of rebuilding the same stroke configuration every frame.<br><div class="doc-note"><b>Dotted strokes:</b> Direct2D defines the dot portions of {@link DashStyle.Dot DashStyle.Dot}, {@link DashStyle.DashDot DashStyle.DashDot} and {@link DashStyle.DashDotDot DashStyle.DashDotDot} as zero-length dash segments. When <b>dashCap</b> is omitted, JSplitter automatically uses {@link CapStyle.Round CapStyle.Round} for those predefined styles, matching the numeric {@link module:Flags.DashStyle DashStyle} shorthand used by D2D drawing methods. Specify <b>dashCap</b> explicitly to override this behaviour. See Microsoft documentation for {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1/ne-d2d1-d2d1_dash_style D2D1_DASH_STYLE} and {@link https://learn.microsoft.com/en-us/windows/win32/api/d2d1/ne-d2d1-d2d1_cap_style D2D1_CAP_STYLE}.</div>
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
 * Use on_paint(dgr) for {@link D2DGraphics D2DGraphics} members hints in auto-completion list.<br>
 * <div class="doc-note warning"><b>Direct2D 1.1 or later is required.</b><br>
 * Minimum OS requirements: Windows 8+ or Windows 7 Service Pack 1 with the Platform Update for Windows 7 installed.<br></div>
 * Note: there are many different ways to get colours:
 * {@link window.GetColourDUI window.GetColourDUI}/{@link window.GetColourCUI window.GetColourCUI},
 * RGB function from Helpers.js, {@link utils.ColourPicker utils.ColourPicker} and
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
     * Note: When the str contains a kerning pair that is found in the specified 
     * font, the return value will be larger than the actual drawn width of the
     * text. If accurate values are required, set use_exact to true.
     *
     * @param {string} str
     * @param {D2DFont} font
     * @param {boolean=} [use_exact=false] Uses a slower, but more accurate method of calculating text width which accounts for kerning pairs.  
     * @return {number}
     * @worker
     */
    this.CalcTextWidth = function (str, font, use_exact) { }; // (uint)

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
     * @param {CapStyle=} [startCap=CapStyle.Flat] Legacy start cap used only when strokeStyle is a {@link module:Flags.DashStyle DashStyle} value. A {@link D2DStrokeStyle D2DStrokeStyle} carries its own caps.
     * @param {CapStyle=} [endCap=CapStyle.Flat] Legacy end cap used only when strokeStyle is a {@link module:Flags.DashStyle DashStyle} value. A {@link D2DStrokeStyle D2DStrokeStyle} carries its own caps.
     * @sourceFile ../../component/samples/d2d/StrokeStyle.js
     * @worker
     */
    this.DrawLine = function (x1, y1, x2, y2, line_width, colour_or_brush, strokeStyle, startCap, endCap) { }; // (void)

    /**
     * Draws a connected sequence of lines.
     *
     * @param {*} colour_or_brush colour ARGB or {@link D2DBrush} object
     * @param {number} line_width
     * @param {Array<number>} points array of connected points [x1, y1, x2, y2, ...]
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
     * @param {Array<number>} points array of connected points [x1, y1, x2, y2, ...]
     * @param {(DashStyle|D2DStrokeStyle)=} [strokeStyle=DashStyle.Solid] {@link module:Flags.DashStyle DashStyle} shorthand or reusable {@link D2DStrokeStyle}
     * @sourceFile ../../component/samples/d2d/StrokeStyle.js
     * @worker
     */
    this.DrawPolygon = function (colour_or_brush, line_width, points, strokeStyle) { }; // (void)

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
     * @return {Array<Array>}
     *    index | meaning <br>
     *    [0] text line 1 <br>
     *    [1] width of text line 1 (in pixel) <br>
     *    [2] text line 2 <br>
     *    [3] width of text line 2 (in pixel) <br>
     *    ... <br>
     *    [2n + 2] text line n <br>
     *    [2n + 3] width of text line n (px)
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
     * @param {Array<Array<number>>} points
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
     * @param {float=} [sy=0] The y-axis scale factor. If zero sx will be used as sy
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
     * Matrix3x2 helper class from the component/docs/Matrix.js will be useful
     * @return {Float32Array}
     * 
     * @sourceFile ../../component/docs/Matrix.js
     * @worker
     */
    this.GetTransform = function() {}

    /**
     * Replaces the current {@link D2DGraphics D2DGraphics} matrix with specified transformation matrix of 3x2 size.<br>
     * Matrix3x2 helper class from the component/docs/Matrix.js will be useful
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
     * Matrix3x2 helper class from the component/docs/Matrix.js will be useful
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
