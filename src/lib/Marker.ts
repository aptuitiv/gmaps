/* ===========================================================================
    Enables building and managing markers on the map.

    https://developers.google.com/maps/documentation/javascript/markers
    https://developers.google.com/maps/documentation/javascript/reference/marker

    See https://aptuitiv.github.io/gmaps/api-reference/marker for documentation.
=========================================================================== */

/* global google */
/* eslint-disable @typescript-eslint/no-explicit-any -- Custom data could be anything within an obect */

import { EventCallback, EventConfig, EventListenerOptions } from './Evented';
import { icon, Icon, IconValue } from './Icon';
import { latLng, LatLng, LatLngValue } from './LatLng';
import Layer from './Layer';
import { loader } from './Loader';
import { Map } from './Map';
import { point, Point, PointValue } from './Point';
import { svgSymbol, SvgSymbol, SvgSymbolValue } from './SvgSymbol';
import { TooltipValue } from './Tooltip';
import { MarkerEvents } from './constants';
import {
    checkForGoogleMaps,
    isBoolean,
    isNullOrUndefined,
    isNumber,
    isNumberOrNumberString,
    isObject,
    isString,
    isStringOrNumber,
    isStringWithValue,
    objectHasValue,
} from './helpers';

export type MarkerLabel = google.maps.MarkerLabel;

// Option keys that are copied across as they are. These are held here rather than inside the
// methods that use them so that the arrays aren't rebuilt for every marker. At 20,000 markers
// that's 40,000 throwaway arrays and closures.
const STRING_OPTIONS: 'cursor'[] = ['cursor'];
const GOOGLE_OPTIONS_TO_SET: ('cursor' | 'title')[] = ['cursor', 'title'];

// Shared already-resolved promise, so that the common "the marker already exists" path doesn't
// build a promise and an executor closure. Every setter waits on #setupGoogleMarker().
const RESOLVED = Promise.resolve();

// Custom data to attach to the marker object
type CustomData = {
    [key: string]: any;
};

// Options that will be passed to the Google maps marker object
type GMMarkerOptions = {
    // The offset from the marker's position to the tip of an InfoWindow that has been opened with the marker as anchor.
    anchorPoint?: Point;
    // The cursor type to show on hover. Defaults to "pointer" if not set.
    cursor?: string;
    // Whether the marker can be dragged on the map. Defaults to false.
    draggable?: boolean;
    // The icon value for the marker
    icon?: Icon | SvgSymbol | string;
    // The label value for the marker
    label?: string | MarkerLabel;
    // The map to add the marker to. This is null if the marker was removed from the map.
    map?: Map | null;
    // Whether to optimize the rendering of the marker. Optimization renders many markers as a single static element,
    // which helps when there are a large number of markers. If not set then Google decides.
    // Optimization has no effect on vector maps.
    optimized?: boolean;
    // The position for the marker.
    position?: LatLng;
    // The title for the marker. Screen readers use it as the marker's name. If a custom tooltip is not used,
    // the browser also shows it as a tooltip when the marker is hovered.
    title?: string;
    // Whether the marker is visible on the map. Defaults to true.
    // A marker that isn't visible isn't drawn, so nothing is created on the Google map for it
    // until it's shown. Pass this with the "map" option for a marker that starts out hidden.
    visible?: boolean;
};

// Marker options that aren't part of the options used to set up the Google maps marker
export type MarkerOptions = GMMarkerOptions & {
    // The offset from the marker's position to the tip of an InfoWindow that has been opened with the marker as anchor.
    anchorPoint?: PointValue;
    // An object containing custom data to attach to the marker object
    data?: CustomData;
    // Whether dragging is enabled for this marker
    drag?: boolean;
    // The icon value for the marker
    icon?: IconValue;
    // The latitude for the marker. You can use "lat" or "latitude" as the property name.
    lat?: number | string;
    latitude?: number | string;
    // The longitude for the marker. You can use "lng" or "longitude" as the property name.
    lng?: number | string;
    longitude?: number | string;
    // The position for the marker.
    // This is an alternate to setting the latitude and longitude separately.
    position?: LatLngValue;
    // The SVG icon value for the marker
    // If it's a string then it's the path code for the SVG icon.
    svgIcon?: SvgSymbolValue | string;
    // The tooltip for the marker. This will show when hovering over the marker.
    tooltip?: TooltipValue;
};

// Google Maps library marker events
type MarkerEvent =
    | 'animation_changed'
    | 'click'
    | 'clickable_changed'
    | 'contextmenu'
    | 'cursor_changed'
    | 'dblclick'
    | 'drag'
    | 'dragend'
    | 'draggable_changed'
    | 'dragstart'
    | 'flat_changed'
    | 'icon_changed'
    | 'mousedown'
    | 'mouseout'
    | 'mouseover'
    | 'mouseup'
    | 'position_changed'
    | 'ready'
    | 'shape_changed'
    | 'title_changed'
    | 'visible_changed'
    | 'zindex_changed';

/**
 * Marker class to set up a single marker and add it to the map
 */
export class Marker extends Layer {
    /**
     * Holds any custom data to attach to the marker object
     *
     * @private
     * @type {CustomData}
     */
    #customData: CustomData = {};

    /**
     * Whether dragging is enabled for this marker
     *
     * @private
     * @type {boolean}
     */
    #drag: boolean = false;

    /**
     * Holds whether the marker was hidden when it was added to the map, so the Google marker
     * hasn't been created yet.
     *
     * A marker that isn't visible isn't drawn, so nothing is created for it until it's first
     * shown. This saves the work for markers that start out hidden, like ones a filter leaves out.
     *
     * @private
     * @type {boolean}
     */
    #isCreationDeferred: boolean = false;

    /**
     * Holds whether the title is taken off the Google marker while a tooltip or popup is shown
     * for it on hover. See hideNativeTitle().
     *
     * @private
     * @type {boolean}
     */
    #isNativeTitleHidden: boolean = false;

    /**
     * Holds if the marker is setting up
     *
     * @private
     * @type {boolean}
     */
    #isSettingUp: boolean = false;

    /**
     * The marker creation that is currently running, if there is one.
     *
     * Anything that has to wait for the marker waits on this rather than on the "ready" event.
     * They aren't the same thing: init() dispatches "ready" without creating a marker, so that a
     * tooltip or popup can set up its events without forcing one to be built. A waiter that
     * listened for "ready" could therefore be woken by that early event and carry on to use
     * #marker while it was still undefined.
     *
     * Cleared once creation settles, so that a later call takes the normal path.
     *
     * @private
     * @type {Promise<void>|undefined}
     */
    #creationPromise: Promise<void> | undefined;

    /**
     * Holds if the "ready" event has been dispatched
     *
     * @private
     * @type {boolean}
     */
    #isReady: boolean = false;

    /**
     * Holds the Google maps marker object
     *
     * @private
     * @type {google.maps.Marker}
     */
    #marker!: google.maps.Marker;

    /**
     * Holds the marker options
     *
     * The position is only set once there is a real one. It used to default to a 0,0 LatLng,
     * which meant every marker built a LatLng object that was thrown away as soon as a position
     * was set - and almost every marker has one. The position getter creates the 0,0 default if
     * something asks for a position that was never set.
     *
     * @private
     * @type {GMMarkerOptions}
     */
    #options: GMMarkerOptions = {};

    /**
     * Constructor
     *
     * @param {LatLngValue|MarkerOptions} [position] The latitude longitude pair
     * @param {MarkerOptions} [options] The marker options
     */
    constructor(position?: LatLngValue | MarkerOptions, options?: MarkerOptions) {
        super('marker', 'Marker');

        // Set the marker latitude and longitude value
        if (position instanceof LatLng || Array.isArray(position)) {
            // The value passed is a LatLng class object
            this.setPosition(position);
            // Set up the marker options
            if (isObject(options)) {
                this.setOptions(options);
            }
        } else if (isObject(position)) {
            // The value passed is a marker options object
            this.setOptions(position as MarkerOptions);
        }
    }

    /**
     * Get the anchor point for the marker
     *
     * @returns {Point | undefined}
     */
    get anchorPoint(): Point | undefined {
        return this.#options.anchorPoint;
    }

    /**
     * Set the anchor point for the marker
     *
     * @param {PointValue} value The anchor point for the marker
     */
    set anchorPoint(value: PointValue) {
        this.setAnchorPoint(value);
    }

    /**
     * Get the cursor type to show on hover
     *
     * @returns {string | undefined}
     */
    get cursor(): string | undefined {
        return this.#options.cursor;
    }

    /**
     * Set the cursor type to show on hover
     *
     * @param {string} value The cursor type to show on hover
     */
    set cursor(value: string) {
        this.setCursor(value);
    }

    /**
     * Get the custom data attached to the marker object
     *
     * @returns {CustomData}
     */
    get data(): CustomData {
        return this.#customData;
    }

    /**
     * Set custom data to attach to the marker object
     *
     * @param {CustomData} value The custom data to attach to the marker object
     */
    set data(value: CustomData) {
        if (isObject(value)) {
            this.#customData = value;
        }
    }

    /**
     * Returns whether dragging is enabled
     *
     * @returns {boolean}
     */
    get drag(): boolean {
        return this.#drag;
    }

    /**
     * Set whether the marker can be dragged on the map.
     *
     * @param {boolean} value Whether the marker can be dragged on the map
     */
    set drag(value: boolean) {
        if (isBoolean(value)) {
            if (value) {
                this.enableDrag();
            } else {
                this.disableDrag();
            }
        }
    }

    /**
     * Get the icon for the marker
     *
     * @returns {Icon | SvgSymbol | string | undefined}
     */
    get icon(): Icon | SvgSymbol | string | undefined {
        return this.#options.icon;
    }

    /**
     * Set the icon for the marker
     *
     * @param {Icon | SvgSymbol | string} value The icon value for the marker
     */
    set icon(value: Icon | SvgSymbol | string) {
        this.setIcon(value);
    }

    /**
     * Get the label for the marker
     *
     * @returns {string | number | MarkerLabel | undefined}
     */
    get label(): string | number | MarkerLabel | undefined {
        return this.#options.label;
    }

    /**
     * Set the label for the marker
     *
     * @param {string | number | MarkerLabel} value The label value for the marker
     */
    set label(value: string | number | MarkerLabel) {
        this.setLabel(value);
    }

    /**
     * Get the map object
     *
     * @returns {Map | null | undefined}
     */
    get map(): Map | null | undefined {
        return this.#options.map;
    }

    /**
     * Set the map object
     *
     * @param {Map|null} value The map object. Set to null if you want to remove the marker from the map.
     */
    set map(value: Map | null) {
        this.setMap(value);
    }

    /**
     * Get whether the marker rendering is optimized
     *
     * @returns {boolean | undefined} Undefined if it's not set, in which case Google decides.
     */
    get optimized(): boolean | undefined {
        return this.#options.optimized;
    }

    /**
     * Set whether the marker rendering is optimized
     *
     * @param {boolean} value Whether the marker rendering is optimized
     */
    set optimized(value: boolean) {
        this.setOptimized(value);
    }

    /**
     * Get the marker position
     *
     * @returns {LatLng}
     */
    get position(): LatLng {
        // Only a draggable marker can move without the library being told, so only that case
        // needs to ask Google where the marker is now. Every other marker's stored position is
        // authoritative, because setPosition() updates both sides.
        //
        // This used to go to Google and build a new LatLng on every read, whatever kind of
        // marker it was, so anything that looped over markers - fitting bounds, filtering,
        // sorting by distance - allocated one object per marker per pass.
        if (this.#drag && this.#marker) {
            return latLng(this.#marker.getPosition() ?? undefined);
        }
        if (isNullOrUndefined(this.#options.position)) {
            // Nothing set a position, so fall back to 0,0. It's created here rather than in the
            // field initialiser so that a marker with a real position never builds it.
            this.#options.position = latLng([0, 0]);
        }
        return this.#options.position;
    }

    /**
     * Set the latitude and longitude value for the marker
     *
     * @param {LatLngValue} value The latitude/longitude position for the marker
     */
    set position(value: LatLngValue) {
        this.setPosition(value);
    }

    /**
     * Get the title for the marker
     *
     * @returns {string | undefined}
     */
    get title(): string | undefined {
        return this.#options.title;
    }

    /**
     * Set the title for the marker
     *
     * @param {string} value The title for the marker
     */
    set title(value: string) {
        this.setTitle(value);
    }

    /**
     * Get whether the marker is visible on the map
     *
     * @returns {boolean | undefined} Undefined if it hasn't been set, which means visible
     */
    get visible(): boolean | undefined {
        return this.#options.visible;
    }

    /**
     * Set whether the marker is visible on the map
     *
     * @param {boolean} value Whether the marker is visible on the map
     */
    set visible(value: boolean) {
        this.setVisible(value);
    }

    /**
     * Disable dragging for this marker
     *
     * @returns {Promise<Marker>}
     */
    async disableDrag(): Promise<Marker> {
        await this.#setupGoogleMarker();
        this.#setDraggable(false);
        return this;
    }

    /**
     * Adds the marker to the map object
     *
     * Alternate of show()
     *
     * @param {Map} map The map object
     * @returns {Marker}
     */
    display(map: Map): Marker {
        this.setMap(map);
        return this;
    }

    /**
     * Enable dragging for this marker
     *
     * @returns {Promise<Marker>}
     */
    async enableDrag(): Promise<Marker> {
        await this.#setupGoogleMarker();
        this.#setDraggable(true);
        return this;
    }

    /**
     * Get any custom data attached to the marker object.
     *
     * Optionally pass a data key to get the value for that key.
     *
     * @param {string} [key] The object key to get data for. If not set then all data is returned.
     * @returns {any}
     */
    getData(key?: string): any {
        if (isStringWithValue(key)) {
            if (objectHasValue(this.#customData, key)) {
                return this.#customData[key];
            }
            return null;
        }
        return this.#customData;
    }

    /**
     * Get the marker position (i.e. the LatLng object)
     *
     * https://developers.google.com/maps/documentation/javascript/reference/coordinates#LatLng
     *
     * @returns {LatLng}
     */
    getPosition(): LatLng {
        return this.position;
    }

    /**
     * Hide the marker
     *
     * @returns {Marker}
     */
    hide(): Marker {
        this.map = null;
        return this;
    }

    /**
     * Returns whether the Google maps marker object has been created yet.
     *
     * This lets other parts of the library avoid building the Google marker just to find out
     * that there isn't one, which toGoogleSync() would otherwise do.
     *
     * This is not intended to be called outside of this library.
     *
     * @internal
     * @returns {boolean}
     */
    hasGoogleMarker(): boolean {
        return isObject(this.#marker);
    }

    /**
     * Record the map that the marker is on without drawing it on that map.
     *
     * This is for the marker cluster. The cluster draws the markers itself, through their Google
     * marker objects, so the marker ends up on a map without this class ever being told about it.
     * Anything that needs to know which map the marker is on asks getMap(), and that would be
     * null - a popup or a tooltip attached to a clustered marker works out where to show itself
     * from it, and with nothing there neither of them shows at all.
     *
     * Only the map is recorded. The Google marker is deliberately left alone, because putting the
     * marker on the map here as well is the thing that the cluster is there to avoid.
     *
     * This is not intended to be called outside of this library.
     *
     * @internal
     * @param {Map|null} map The map that the marker is on, or null if it isn't on one any more
     * @returns {Marker}
     */
    setMapReference(map: Map | null): Marker {
        super.setMap(map);
        return this;
    }

    /**
     * Initialize the marker
     *
     * This is used when another element (like a tooltip) needs to be attached to the marker,
     * but needs to make sure that the marker exists first.
     *
     * This is not intended to be called outside of this library.
     *
     * @internal
     * @returns {Promise<void>}
     */
    init(): Promise<void> {
        return new Promise((resolve) => {
            if (isObject(this.#marker)) {
                // The marker is already created
                resolve();
                return;
            }
            // Nothing is created yet, and attaching a tooltip or a popup isn't a reason to create
            // it. Say that the marker is ready so that they can set up their events now. The
            // events are held until the marker is created and are added to it then.
            // The marker is created when it's added to a map, when it's shown, or when
            // toGoogle() is called.
            //
            // This matches what Polyline.init() already does. It is the change that stops a page
            // with a tooltip and a popup on every marker building a Google marker for each one
            // before anything is shown.
            this.#dispatchReady();
            resolve();
        });
    }

    /**
     * Returns whether the marker is draggable
     *
     * @returns {boolean}
     */
    isDraggable(): boolean {
        return this.drag;
    }

    /**
     * @inheritdoc
     */
    hasListener(type: MarkerEvent, callback?: EventCallback): boolean {
        return super.hasListener(type, callback);
    }

    /**
     * @inheritdoc
     */
    off(type?: MarkerEvent, callback?: EventCallback, options?: EventListenerOptions): void {
        super.off(type, callback, options);
    }

    /**
     * @inheritdoc
     */
    on(type: MarkerEvent, callback: EventCallback, config?: EventConfig): void {
        super.on(type, callback, config);
    }

    /**
     * @inheritdoc
     */
    onImmediate(type: MarkerEvent, callback: EventCallback, config?: EventConfig): void {
        super.onImmediate(type, callback, config);
    }

    /**
     * @inheritdoc
     */
    once(type: MarkerEvent, callback?: EventCallback, config?: EventConfig): void {
        super.once(type, callback, config);
    }

    /**
     * @inheritdoc
     */
    onceImmediate(type: MarkerEvent, callback?: EventCallback, config?: EventConfig): void {
        super.onceImmediate(type, callback, config);
    }

    /**
     * @inheritdoc
     */
    only(type: MarkerEvent, callback: EventCallback, config?: EventConfig): void {
        super.only(type, callback, config);
    }

    /**
     * @inheritdoc
     */
    onlyOnce(type: MarkerEvent, callback: EventCallback, config?: EventConfig): void {
        super.onlyOnce(type, callback, config);
    }

    /**
     * Add an event listener for when the marker's animation changes.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onAnimationChanged(callback: EventCallback): void {
        this.on(MarkerEvents.ANIMATION_CHANGED, callback);
    }

    /**
     * Add an event listener for when the marker icon is clicked.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onClick(callback: EventCallback): void {
        this.on(MarkerEvents.CLICK, callback);
    }

    /**
     * Add an event listener for when the marker clickable property changes.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onClickableChanged(callback: EventCallback): void {
        this.on(MarkerEvents.CLICKABLE_CHANGED, callback);
    }

    /**
     * Add an event listener for when the DOM context menu is triggered on the marker.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onContextMenu(callback: EventCallback): void {
        this.on(MarkerEvents.CONTEXT_MENU, callback);
    }

    /**
     * Add an event listener for when the marker cursor property changes.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onCursorChanged(callback: EventCallback): void {
        this.on(MarkerEvents.CURSOR_CHANGED, callback);
    }

    /**
     * Add an event listener for when the marker is double clicked.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onDblClick(callback: EventCallback): void {
        this.on(MarkerEvents.DBLCLICK, callback);
    }

    /**
     * Add an event listener for when the user drags the marker.
     *
     * This uses the Google Maps marker drag event
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onDrag(callback: EventCallback): void {
        this.on(MarkerEvents.DRAG, callback);
    }

    /**
     * Add an event listener for when the user stops dragging the marker.
     *
     * This uses the Google Maps marker dragend event
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onDragEnd(callback: EventCallback): void {
        this.on(MarkerEvents.DRAG_END, callback);
    }

    /**
     * Add an event listener for when the marker draggable property changes.
     *
     * This uses the Google Maps marker draggable_changed event
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onDraggableChanged(callback: EventCallback): void {
        this.on(MarkerEvents.DRAGGABLE_CHANGED, callback);
    }

    /**
     * Add an event listener for when the user starts dragging the marker.
     *
     * This uses the Google Maps marker dragstart event
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onDragStart(callback: EventCallback): void {
        this.on(MarkerEvents.DRAG_START, callback);
    }

    /**
     * Add an event listener for when the marker flat property changes.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onFlatChanged(callback: EventCallback): void {
        this.on(MarkerEvents.FLAT_CHANGED, callback);
    }

    /**
     * Add an event listener for when the marker icon property changes.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onIconChanged(callback: EventCallback): void {
        this.on(MarkerEvents.ICON_CHANGED, callback);
    }

    /**
     * Add an event listener for when the user's mouse is pressed down on the marker.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onMouseDown(callback: EventCallback): void {
        this.on(MarkerEvents.MOUSE_DOWN, callback);
    }

    /**
     * Add an event listener for when the user's mouse leaves the marker icon.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onMouseOut(callback: EventCallback): void {
        this.on(MarkerEvents.MOUSE_OUT, callback);
    }

    /**
     * Add an event listener for when the user's mouse enters the marker icon.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onMouseOver(callback: EventCallback): void {
        this.on(MarkerEvents.MOUSE_OVER, callback);
    }

    /**
     * Add an event listener for the mouseup event on the marker.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onMouseUp(callback: EventCallback): void {
        this.on(MarkerEvents.MOUSE_UP, callback);
    }

    /**
     * Add an event listener for when the marker's position property changes.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onPositionChanged(callback: EventCallback): void {
        this.on(MarkerEvents.POSITION_CHANGED, callback);
    }

    /**
     * Add an event listener for when the marker is loaded and ready for use.
     *
     * @param {EventCallback} [callback] The callback function to call when the event is dispatched.
     */
    onReady(callback: EventCallback): void {
        this.on(MarkerEvents.READY, callback);
    }

    /**
     * Add an event listener for when the marker's shape property changes.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onShapeChanged(callback: EventCallback): void {
        this.on(MarkerEvents.SHAPE_CHANGED, callback);
    }

    /**
     * Add an event listener for when the marker's title property changes.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onTitleChanged(callback: EventCallback): void {
        this.on(MarkerEvents.TITLE_CHANGED, callback);
    }

    /**
     * Add an event listener for when the marker's visible property changes.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onVisibleChanged(callback: EventCallback): void {
        this.on(MarkerEvents.VISIBLE_CHANGED, callback);
    }

    /**
     * Add an event listener for when the marker's zindex property changes.
     *
     * @param {EventCallback} callback The callback function to call when the event is dispatched.
     */
    onZIndexChanged(callback: EventCallback): void {
        this.on(MarkerEvents.ZINDEX_CHANGED, callback);
    }

    /**
     * Set the anchor point for the marker
     *
     * @param {PointValue} value The anchor point for the marker
     * @returns {Promise<Marker>}
     */
    async setAnchorPoint(value: PointValue): Promise<Marker> {
        await this.#setupGoogleMarker();
        this.#setAnchorPoint(value);
        return this;
    }

    /**
     * Set the anchor point for the marker syncronously.
     *
     * Only use this if you know that the Google Maps library is already loaded and you have to set up the marker
     * syncronously. If you don't have to set up the marker syncronously, then use setAnchorPoint() instead or pass the
     * anchor point to the constructor or setOptions().
     *
     * @param {PointValue} value The anchor point for the marker
     * @returns {Marker}
     */
    setAnchorPointSync(value: PointValue): Marker {
        this.#setupGoogleMarkerSync();
        this.#setAnchorPoint(value);
        return this;
    }

    /**
     * Set the anchor point for the marker
     *
     * @param {PointValue} value The anchor point for the marker
     */
    #setAnchorPoint(value: PointValue) {
        const anchor = point(value);
        if (anchor.isValid()) {
            this.#options.anchorPoint = anchor;
        } else {
            this.#options.anchorPoint = undefined;
        }
        this.#marker.setOptions({ anchorPoint: this.#options.anchorPoint?.toGoogle() });
    }

    /**
     * Set the cursor type to show on hover
     *
     * @param {string} value The cursor type to show on hover
     * @returns {Promise<Marker>}
     */
    async setCursor(value: string): Promise<Marker> {
        await this.#setupGoogleMarker();
        this.#setCursor(value);
        return this;
    }

    /**
     *  Set the cursor type to show on hover
     *
     * Only use this if you know that the Google Maps library is already loaded and you have to set up the marker
     * syncronously. If you don't have to set up the marker syncronously, then use setCursor() instead or pass the
     * cursor to the constructor or setOptions().
     *
     * @param {string} value The cursor type to show on hover
     * @returns {Marker}
     */
    setCursorSync(value: string): Marker {
        this.#setupGoogleMarkerSync();
        this.#setCursor(value);
        return this;
    }

    /**
     * Set the cursor for the marker
     *
     * @param {string} value The cursor type to show on hover
     */
    #setCursor(value: string) {
        if (isStringWithValue(value)) {
            this.#options.cursor = value;
        } else if (isNullOrUndefined(value)) {
            this.#options.cursor = undefined;
        }
        this.#marker.setCursor(this.#options.cursor);
    }

    /**
     * Set whether the marker can be dragged on the map
     *
     * @param {boolean} value Whether the marker can be dragged on the map
     */
    #setDraggable(value: boolean) {
        if (isBoolean(value)) {
            this.#drag = value;
            this.#marker.setDraggable(value);
        }
    }

    /**
     * Set the icon value for the marker
     *
     * @param {Icon | SvgSymbol | string} value The icon for the marker
     * @returns {Marker}
     */
    async setIcon(value: Icon | SvgSymbol | string): Promise<Marker> {
        await this.#setupGoogleMarker();
        this.#setIcon(value);
        return this;
    }

    /**
     * Set the icon value for the marker syncronously.
     *
     * Only use this if you know that the Google Maps library is already loaded and you have to set up the marker
     * syncronously. If you don't have to set up the marker syncronously, then use setIcon() instead or pass the
     * icon to the constructor or setOptions().
     *
     * @param {Icon | SvgSymbol | string} value The icon for the marker
     * @returns {Marker}
     */
    setIconSync(value: Icon | SvgSymbol | string): Marker {
        this.#setupGoogleMarkerSync();
        this.#setIcon(value);
        return this;
    }

    /**
     * Set the latitude and longitude value for the marker
     *
     * @param {Icon | SvgSymbol | string} value The icon for the marker
     */
    #setIcon(value: Icon | SvgSymbol | string) {
        if (isString(value) || value instanceof Icon || value instanceof SvgSymbol) {
            this.#options.icon = value;
        } else if (isNullOrUndefined(value)) {
            this.#options.icon = undefined;
        }

        if (isString(this.#options.icon)) {
            this.#marker.setIcon(this.#options.icon);
        } else {
            if (this.#options.icon instanceof SvgSymbol) {
                this.#options.icon.toGoogle().then((markerIcon) => {
                    this.#marker.setIcon(markerIcon);
                });
            } else if (this.#options.icon instanceof Icon) {
                this.#marker.setIcon(this.#options.icon.toGoogle());
            } else {
                // The icon was removed so reset the marker to the default icon
                this.#marker.setIcon(null);
            }
        }
    }

    /**
     * Set the label value for the marker
     *
     * @param {string | number | MarkerLabel} value The label for the marker
     * @returns {Marker}
     */
    async setLabel(value: string | number | MarkerLabel): Promise<Marker> {
        await this.#setupGoogleMarker();
        this.#setLabel(value);
        this.#marker.setLabel(this.#options.label);
        return this;
    }

    /**
     * Set the label value for the marker syncronously.
     *
     * Only use this if you know that the Google Maps library is already loaded and you have to set up the marker
     * syncronously. If you don't have to set up the marker syncronously, then use setLabel() instead or pass the
     * label to the constructor or setOptions().
     *
     * @param {string | number | MarkerLabel} value The label for the marker
     * @returns {Marker}
     */
    setLabelSync(value: string | number | MarkerLabel): Marker {
        this.#setupGoogleMarkerSync();
        this.#setLabel(value);
        this.#marker.setLabel(this.#options.label);
        return this;
    }

    /**
     * Set the label value for the marker
     *
     * @param {string | number | MarkerLabel} value The label for the marker
     */
    #setLabel(value: string | number | MarkerLabel) {
        if (isStringWithValue(value)) {
            this.#options.label = value;
        } else if (isNumber(value)) {
            // Google Maps requires the label to be a string
            this.#options.label = value.toString();
        } else if (isObject(value) && isStringOrNumber(value.text)) {
            this.#options.label = {
                text: value.text.toString(),
            };
            if (isStringWithValue(value.className)) {
                this.#options.label.className = value.className;
            }
            if (isStringWithValue(value.color)) {
                this.#options.label.color = value.color;
            }
            if (isStringWithValue(value.fontFamily)) {
                this.#options.label.fontFamily = value.fontFamily;
            }
            if (isStringWithValue(value.fontWeight)) {
                this.#options.label.fontWeight = value.fontWeight;
            }
            // The font size must be a string with a unit. If it's a number then add "px" to the end of it
            if (isStringWithValue(value.fontSize) || isNumber(value.fontSize)) {
                if (isNumber(value.fontSize)) {
                    this.#options.label.fontSize = `${value.fontSize}px`;
                } else {
                    this.#options.label.fontSize = value.fontSize.toString();
                }
            }
        } else if (isNullOrUndefined(value)) {
            this.#options.label = undefined;
        }
    }

    /**
     * Adds the marker to the map object
     *
     * Alternate of show()
     *
     * @param {Map} map The map object. Set to null if you want to remove the marker from the map.
     * @returns {Promise<Marker>}
     */
    async setMap(map: Map | null): Promise<Marker> {
        // Taking a marker off the map that was never drawn doesn't need one built first.
        // This used to create a Google marker purely so that setMap(null) had something to call,
        // so hiding a collection of markers that had never been shown built one for every marker.
        if (isNullOrUndefined(map) && !isObject(this.#marker)) {
            this.#isCreationDeferred = false;
            this.#options.map = null;
            super.setMap(null);
            return this;
        }
        await this.#setupGoogleMarker(map ?? undefined);
        this.#setMap(map);
        return this;
    }

    /**
     * Set the map object
     *
     * Only use this if you know that the Google Maps library is already loaded and you have to set up the marker
     * syncronously. If you don't have to set up the marker syncronously, then use setMap() instead or pass the
     * map to the constructor or setOptions().
     *
     * @param {Map|null} map The map object. Set to null if you want to remove the marker from the map.
     * @returns {Marker}
     */
    setMapSync(map: Map | null): Marker {
        this.#setupGoogleMarkerSync();
        this.#setMap(map);
        return this;
    }

    /**
     * Set the map object
     *
     * @param {Map|null} value The map object. Set to null if you want to remove the marker from the map.
     */
    #setMap(value: Map | null) {
        if (value instanceof Map) {
            // Set the map
            this.#options.map = value;
            super.setMap(value);
            if (value.getIsReady()) {
                this.#marker.setMap(value.toGoogle() ?? null);
            } else {
                // The map hasn't been rendered yet, for example because its element is hidden.
                // Add the marker once the map is ready, as long as the marker wasn't moved to another map in the meantime.
                value.onReady(() => {
                    if (this.#options.map === value && this.#marker) {
                        this.#marker.setMap(value.toGoogle() ?? null);
                    }
                });
            }
        } else if (isNullOrUndefined(value)) {
            // Remove the marker from the map
            this.#options.map = null;
            super.setMap(null);
            if (this.#marker) {
                this.#marker.setMap(null);
            }
        }
    }

    /**
     * Set whether the marker rendering is optimized
     *
     * Optimization renders many markers as a single static element, which helps when there are a large
     * number of markers. If it's not set then Google decides. Optimization has no effect on vector maps.
     *
     * It's best to set this in the marker options so that it's used when the marker is created.
     *
     * @param {boolean} value Whether the marker rendering is optimized. Pass undefined to let Google decide.
     * @returns {Promise<Marker>}
     */
    async setOptimized(value: boolean): Promise<Marker> {
        await this.#setupGoogleMarker();
        this.#setOptimized(value);
        return this;
    }

    /**
     * Set whether the marker rendering is optimized syncronously.
     *
     * Only use this if you know that the Google Maps library is already loaded and you have to set up the marker
     * syncronously. If you don't have to set up the marker syncronously, then use setOptimized() instead or pass the
     * optimized value to the constructor or setOptions().
     *
     * @param {boolean} value Whether the marker rendering is optimized. Pass undefined to let Google decide.
     * @returns {Marker}
     */
    setOptimizedSync(value: boolean): Marker {
        this.#setupGoogleMarkerSync();
        this.#setOptimized(value);
        return this;
    }

    /**
     * Set whether the marker rendering is optimized
     *
     * @param {boolean} value Whether the marker rendering is optimized
     */
    #setOptimized(value: boolean) {
        if (isBoolean(value)) {
            this.#options.optimized = value;
        } else if (isNullOrUndefined(value)) {
            this.#options.optimized = undefined;
        }
        this.#marker.setOptions({ optimized: this.#options.optimized });
    }

    /**
     * Set the marker options
     *
     * This intentionally does not set up the Google Maps marker object. This is so that when the
     * marker option is created all the options are set one time.
     *
     * @param {MarkerOptions} options The marker options
     * @returns {Marker}
     */
    setOptions(options: MarkerOptions): Marker {
        // Set the anchor point
        if (options.anchorPoint) {
            this.#options.anchorPoint = options.anchorPoint;
            if (this.#marker) {
                // The Google Maps marker is set up. Fully set the anchor point.
                this.anchorPoint = options.anchorPoint;
            }
        }

        // Set if the marker can be dragged
        if (isBoolean(options.drag)) {
            this.#drag = options.drag;
            if (this.#marker) {
                // The Google Maps marker is set up. Fully set the drag.
                this.drag = options.drag;
            }
        }

        // Set whether the marker rendering is optimized
        if (isBoolean(options.optimized)) {
            this.#options.optimized = options.optimized;
            if (this.#marker) {
                // The Google Maps marker is set up. Fully set the optimized value.
                this.optimized = options.optimized;
            }
        }

        // Set the icon
        if (options.icon) {
            this.#options.icon = icon(options.icon);
            if (this.#marker) {
                // The Google Maps marker is set up. Fully set the icon.
                this.icon = options.icon;
            }
        } else if (options.svgIcon) {
            if (isString(options.svgIcon)) {
                this.#options.icon = `data:image/svg+xml;base64,${btoa(options.svgIcon)}`;
            } else {
                this.#options.icon = svgSymbol(options.svgIcon);
            }
            if (this.#marker) {
                // The Google Maps marker is set up. Fully set the icon.
                this.icon = this.#options.icon;
            }
        }

        // Set the label
        if (
            isStringWithValue(options.label) ||
            isNumber(options.label) ||
            (isObject(options.label) && isStringOrNumber(options.label.text))
        ) {
            this.#setLabel(options.label);
            if (this.#marker) {
                // The Google Maps marker is set up. Fully set the label.
                this.label = options.label;
            }
        }

        // Set up the position
        if (
            isNumberOrNumberString(options.lat) ||
            isNumberOrNumberString(options.latitude) ||
            isNumberOrNumberString(options.lng) ||
            isNumberOrNumberString(options.longitude)
        ) {
            const latLngValue = latLng();
            if (isNumberOrNumberString(options.lat)) {
                latLngValue.lat = options.lat;
            } else if (isNumberOrNumberString(options.latitude)) {
                latLngValue.lat = options.latitude;
            }
            if (isNumberOrNumberString(options.lng)) {
                latLngValue.lng = options.lng;
            } else if (isNumberOrNumberString(options.longitude)) {
                latLngValue.lng = options.longitude;
            }
            this.#setPosition(latLngValue);
            if (this.#marker) {
                // The Google Maps marker is set up. Fully set the position.
                this.position = latLngValue;
            }
        } else if (options.position) {
            this.#setPosition(options.position);
            if (this.#marker) {
                // The Google Maps marker is set up. Fully set the position.
                this.position = options.position;
            }
        }

        // Set the title and tooltip.
        // The title is set even when there's a tooltip, because it's the marker's name for screen
        // readers. It's taken off while the tooltip is showing so that the browser doesn't show
        // it as a second tooltip. See hideNativeTitle().
        if (options.title) {
            // Held on the options rather than assigned through the public setter. The setter
            // awaits #setupGoogleMarker(), so setting a title used to build the Google marker
            // immediately - and because the value was applied after the await, the marker was
            // built without the title and then patched with an extra setTitle() call.
            // #createMarkerObject() reads it from the options, so it now goes in up front.
            this.#options.title = options.title;
            if (this.#marker) {
                // The Google Maps marker is set up. Fully set the title.
                this.title = options.title;
            }
        }
        if (options.tooltip) {
            let { tooltip } = options;
            if (options.title && isObject(tooltip) && !(tooltip instanceof HTMLElement || tooltip instanceof Text)) {
                // The title will be a custom tooltip that is added to the map container if the tooltip content isn't already set
                tooltip = { ...{ content: options.title }, ...tooltip };
            }
            this.attachTooltip(tooltip);
        }

        // Set simple options
        STRING_OPTIONS.forEach((key) => {
            if (options[key] && isStringWithValue(options[key])) {
                this.#options[key] = options[key];
            }
        });

        // Set whether the marker is visible before the map, so that a marker that starts out
        // hidden isn't drawn on the map
        if (isBoolean(options.visible)) {
            this.#options.visible = options.visible;
            this.isVisible = options.visible;
        }

        // Set the map. This must come last so that the other options are set.
        if (options.map) {
            this.#options.map = options.map;
            super.setMap(options.map);
            if (this.#options.visible === false) {
                // A hidden marker isn't drawn, so nothing is created for it yet. The visible
                // setter creates it when the marker is shown.
                //
                // Layer.setMap() sets isVisible to true for any non-null map, so the value set
                // from the visible option a few lines above has just been overwritten. Put it
                // back, because this marker is deliberately not visible.
                this.isVisible = false;
                this.#isCreationDeferred = true;
                // Say that the marker is ready so that a tooltip or popup can set up its events.
                // They're added to the Google marker when it's created.
                this.#dispatchReady();
            } else {
                // Passing the map displays the marker. This used to be guarded by
                // "if (this.#marker)", which is never true for a new marker, so the map option
                // set the map on the layer and then created and displayed nothing.
                //
                // setMap() is async, so the Google marker is created on a later microtask. Use
                // setMapSync() if it has to exist by the time the call returns.
                this.setMap(options.map);
            }
        }

        // Custom data
        if (options.data) {
            this.data = options.data;
        }

        return this;
    }

    /**
     * Set the latitude and longitude value for the marker
     *
     * @param {LatLngValue} value The latitude/longitude position for the marker
     * @returns {Promise<Marker>}
     */
    async setPosition(value: LatLngValue): Promise<Marker> {
        const isSet = this.#setPosition(value);
        await this.#setupGoogleMarker();
        if (isSet) {
            this.#setGoogleMarkerPosition();
        }
        return this;
    }

    /**
     * Set the latitude and longitude value for the marker syncronously.
     *
     * Only use this if you know that the Google Maps library is already loaded and you have to set up the marker
     * syncronously. If you don't have to set up the marker syncronously, then use setPosition() instead or pass the
     * position to the constructor or setOptions().
     *
     * @param {LatLngValue} value The latitude/longitude position for the marker
     * @returns {Marker}
     */
    setPositionSync(value: LatLngValue): Marker {
        const isSet = this.#setPosition(value);
        this.#setupGoogleMarkerSync();
        if (isSet) {
            this.#setGoogleMarkerPosition();
        }
        return this;
    }

    /**
     * Set the latitude and longitude value for the marker
     *
     * @param {LatLngValue} value The latitude/longitude position for the marker
     * @returns {boolean} Whether the value was valid and is now the stored position
     */
    #setPosition(value: LatLngValue): boolean {
        const position = latLng(value);
        if (position.isValid()) {
            this.#options.position = position;
            return true;
        }
        return false;
    }

    /**
     * Set the position for the marker on the Google marker object
     */
    #setGoogleMarkerPosition() {
        // The STORED position, never the position getter. For a draggable marker the getter asks
        // Google where the marker is now, so handing that back moved the marker to where it
        // already was: setPosition() on a draggable marker did nothing once the Google marker
        // existed. Only called after #setPosition() has stored a valid position.
        if (this.#options.position) {
            this.#marker.setPosition(this.#options.position.toGoogle());
        }
    }

    /**
     *Set the title for the marker
     *
     * @param {string} value The title to show on hover
     * @returns {Promise<Marker>}
     */
    async setTitle(value: string): Promise<Marker> {
        await this.#setupGoogleMarker();
        this.#setTitle(value);
        return this;
    }

    /**
     * Set the title for the marker
     *
     * Only use this if you know that the Google Maps library is already loaded and you have to set up the marker
     * syncronously. If you don't have to set up the marker syncronously, then use setTitle() instead or pass the
     * title to the constructor or setOptions().
     *
     * @param {string} value The title to show on hover
     * @returns {Marker}
     */
    setTitleSync(value: string): Marker {
        this.#setupGoogleMarkerSync();
        this.#setTitle(value);
        return this;
    }

    /**
     * Set the title for the marker
     *
     * @param {string} value The title to show on hover
     */
    #setTitle(value: string) {
        if (isStringWithValue(value)) {
            this.#options.title = value;
        } else if (isNullOrUndefined(value)) {
            this.#options.title = undefined;
        }
        // While a hover tooltip is showing the title stays off the Google marker. The new one is
        // put on when the pointer leaves.
        this.#marker.setTitle(this.#isNativeTitleHidden ? null : (this.#options.title ?? null));
    }

    /**
     * Hide or show the browser's own tooltip for the title while a tooltip or popup is shown for
     * the marker on hover.
     *
     * The title is the marker's name for screen readers, so it stays set. But the browser shows it
     * as its own tooltip too, which would sit on top of the custom one. So it's taken off the
     * Google marker while the pointer is on the marker, and put back when the pointer leaves.
     *
     * Google keeps the marker's aria-label when the title is taken off, so the name is still there
     * while it's hovered. Either way, keyboard focus doesn't trigger this.
     *
     * This is not intended to be called outside of this library.
     *
     * @internal
     * @param {boolean} isHidden Whether the browser's tooltip is hidden
     */
    hideNativeTitle(isHidden: boolean): void {
        if (this.#isNativeTitleHidden === isHidden) {
            return;
        }
        this.#isNativeTitleHidden = isHidden;
        if (this.#marker && this.#options.title) {
            this.#marker.setTitle(isHidden ? null : this.#options.title);
        }
    }

    /**
     * Set whether the marker is visible on the map.
     *
     * A marker that isn't visible isn't drawn, so nothing is created on the Google map for it
     * until it's shown. Setting it to visible draws it if it was waiting to be drawn.
     *
     * @param {boolean} visible Whether the marker is visible on the map
     * @returns {Marker}
     */
    setVisible(visible: boolean): Marker {
        if (isBoolean(visible)) {
            this.#options.visible = visible;
            this.isVisible = visible;
            if (visible && this.#isCreationDeferred) {
                // The marker was hidden when it was added to the map, so it wasn't drawn. Draw it now.
                this.#isCreationDeferred = false;
                const { map } = this.#options;
                this.#setupGoogleMarker(map ?? undefined).then(() => {
                    // Make sure the marker is still on the same map
                    if (map && this.#options.map === map && this.#marker) {
                        this.#marker.setMap(map.toGoogle() ?? null);
                    }
                });
            } else if (this.#marker) {
                this.#marker.setVisible(visible);
            }
        }
        return this;
    }

    /**
     * Adds the marker to the map object
     *
     * Alternate of setMap()
     *
     * @param {Map} map The map object
     * @returns {Promise<Marker>}
     */
    show(map: Map): Promise<Marker> {
        return this.setMap(map);
    }

    /**
     * Get the Google maps marker object
     *
     * https://developers.google.com/maps/documentation/javascript/reference/marker#Marker
     *
     * @returns {Promise<google.maps.Marker>}
     */
    toGoogle(): Promise<google.maps.Marker> {
        return new Promise((resolve, reject) => {
            this.#setupGoogleMarker().then(() => {
                resolve(this.#marker);
            })
                .catch(reject);
        });
    }

    /**
     * Get the Google maps marker object synchronously. Throw an error if the Google Maps library is not available.
     *
     * This is different from toGoogle() because it will throw an error if the Google Maps library is not available,
     * whereas toGoogle() will wait for the Google Maps library to load.
     *
     * Only use this when you have to get the Google Maps object synchronously and you know that the Google Maps library is already loaded.
     * If you don't have to get the Google Maps object synchronously, then use toGoogle() instead.
     *
     * @returns {google.maps.Marker}
     */
    toGoogleSync(): google.maps.Marker {
        this.#setupGoogleMarkerSync();
        return this.#marker;
    }

    /**
     * Set up the Google maps marker object if necessary
     *
     * @private
     * @param {Map} [map] The map object. If it's set then it will be initialized if the Google maps object isn't available yet.
     * @returns {Promise<void>}
     */
    #setupGoogleMarker(map?: Map): Promise<void> {
        // The marker already exists, which is the case for every setter call after the first.
        // Returning a shared resolved promise avoids building a promise and an executor closure
        // for each one, which adds up when options are set across a lot of markers.
        if (isObject(this.#marker)) {
            return RESOLVED;
        }
        const creation = this.#startGoogleMarkerSetup(map);
        // Held so that anything else asking for the marker while this is running waits on this
        // same creation. Forgotten once it settles, whether or not a marker came out of it, so
        // that a later call starts again rather than getting a stale answer.
        this.#creationPromise = creation;
        creation.then(
            () => {
                this.#creationPromise = undefined;
            },
            () => {
                this.#creationPromise = undefined;
            },
        );
        return creation;
    }

    /**
     * Start setting up the Google maps marker object
     *
     * @private
     * @param {Map} [map] The map object. If it's set then it will be initialized if the Google maps object isn't available yet.
     * @returns {Promise<void>}
     */
    #startGoogleMarkerSetup(map?: Map): Promise<void> {
        // A creation is already running, so wait for that one to finish rather than starting
        // another. This used to wait for the "ready" event instead, which is not the same thing:
        // init() dispatches "ready" with no marker, and onceImmediate() fires straight away for
        // an event that has already been dispatched. So a setter could be woken by that early
        // event and then use #marker while it was still undefined. Waiting on the creation
        // itself means it can only continue once there really is a marker.
        if (this.#creationPromise) {
            return this.#creationPromise;
        }
        return new Promise((resolve, reject) => {
            if (!this.#isSettingUp && !isObject(this.#marker)) {
                this.#isSettingUp = true;
                if (checkForGoogleMaps('Marker', 'Marker', false)) {
                    this.#createMarkerObject().then(() => {
                        // The marker exists now, so it's no longer being set up. This was never
                        // cleared, which left the flag true for the life of the marker.
                        this.#isSettingUp = false;
                        this.#dispatchReady();
                        resolve();
                    });
                } else {
                    // Trigger the map to load if it's set.
                    if (map instanceof Map) {
                        // The rejection is logged rather than dropped. init() rejects when the
                        // Google Maps library can't be loaded, and a dropped rejection surfaces as
                        // an unhandled error pointing at the library rather than at the failed load.
                        map.init().catch((error) => {
                            // eslint-disable-next-line no-console
                            console.error('The map could not be loaded, so the marker was not set up.', error);
                        });
                    }

                    // The Google maps object isn't available yet. Wait for it to load.
                    // The developer may have set the map on the marker before the Google maps object was available.
                    //
                    // whenMapLoaded() rather than the "map_load" event, which is only dispatched on
                    // success - waiting on it alone meant a failed load left this promise unsettled
                    // and the marker silently never appeared.
                    loader()
                        .whenMapLoaded()
                        .then(() => {
                            this.#createMarkerObject().then(() => {
                                // Make sure that the map is still set.
                                // It's unlikely, but possible, that the developer could have removed the map
                                // from the marker before the Google maps object was available.
                                const thisMap = this.getMap();
                                if (this.#marker && thisMap) {
                                    this.#marker.setMap(thisMap.toGoogle() ?? null);
                                } else if (this.#marker && map) {
                                    this.#marker.setMap(map.toGoogle() ?? null);
                                }
                                this.#dispatchReady();
                                resolve();
                            });
                        })
                        .catch((error) => {
                            this.#isSettingUp = false;
                            reject(error);
                        });
                }
            } else {
                // Only reached when the marker already exists. #isSettingUp is set in the branch
                // above and #creationPromise is assigned in the same synchronous step, so there
                // is no point at which a setup is running but unguarded - a caller in that state
                // gets the creation promise back before reaching here.
                resolve();
            }
        });
    }

    /**
     * Set up the Google maps marker object syncronously.
     */
    #setupGoogleMarkerSync(): void {
        if (!isObject(this.#marker)) {
            if (checkForGoogleMaps('Marker', 'Marker', false)) {
                // Built right away, even when the map isn't ready yet. Everything that calls this
                // is a synchronous method - toGoogleSync() and the "Sync" setters - and they use
                // the Google marker as soon as this returns, so it has to exist by then. It used
                // to wait for the map, which left #marker undefined and made those methods throw
                // or hand back undefined.
                //
                // An asynchronous creation that's already running is not waited for here, for the
                // same reason: waiting would mean returning without a marker. It builds the marker
                // now, and the waiting creation attaches the map to this one rather than building
                // another.
                //
                // Dispatch the "ready" event once the marker exists, the same as #setupGoogleMarker() does.
                // Tooltips and popups wait for it before they add their event listeners to the marker.
                const creation = this.#createMarkerObject(true).then(() => {
                    this.#dispatchReady();
                });
                // Recorded for the same reason as in #setupGoogleMarker(): anything asking for
                // the marker while this is still running waits on this creation instead of
                // starting its own. This path used to record nothing at all.
                this.#creationPromise = creation;
                creation.then(
                    () => {
                        this.#creationPromise = undefined;
                    },
                    () => {
                        this.#creationPromise = undefined;
                    },
                );
            } else {
                throw new Error(
                    'The Google maps library is not available so the marker object cannot be created. Load the Google maps library first.',
                );
            }
        }
    }

    /**
     * Dispatch the event to say that the marker is ready.
     *
     * It's only dispatched once, even if the marker is set up both syncronously and asyncronously.
     *
     * @private
     */
    #dispatchReady(): void {
        if (!this.#isReady) {
            this.#isReady = true;
            this.dispatch(MarkerEvents.READY);
        }
    }

    /**
     * Create the marker object
     *
     * @private
     * @param {boolean} [createNow] Whether to build the marker straight away instead of waiting
     *      for the map to be ready. Used by the synchronous methods, which have to hand back a
     *      marker by the time they return. The marker is put on the map once the map is ready.
     * @returns {Promise<void>}
     */
    #createMarkerObject(createNow: boolean = false): Promise<void> {
        return new Promise((resolve) => {
            if (!this.#marker) {
                (async () => {
                    const markerOptions: google.maps.MarkerOptions = {};
                    // Options that can be set on the marker without any modification
                    GOOGLE_OPTIONS_TO_SET.forEach((key) => {
                        if (typeof this.#options[key] !== 'undefined') {
                            markerOptions[key] = this.#options[key];
                        }
                    });

                    // Options that have to be converted to Google maps objects
                    if (this.#options.anchorPoint) {
                        markerOptions.anchorPoint = this.#options.anchorPoint.toGoogle();
                    }
                    if (this.#drag) {
                        markerOptions.draggable = true;
                    }
                    if (isBoolean(this.#options.optimized)) {
                        markerOptions.optimized = this.#options.optimized;
                    }
                    if (this.#options.icon) {
                        if (isString(this.#options.icon)) {
                            markerOptions.icon = this.#options.icon;
                        } else if (this.#options.icon instanceof SvgSymbol) {
                            this.#options.icon
                                .toGoogle()
                                .then((markerIcon) => {
                                    if (this.#marker) {
                                        this.#marker.setIcon(markerIcon);
                                    } else {
                                        // The marker is created later, after the map is ready, so use the icon when it's created.
                                        markerOptions.icon = markerIcon;
                                    }
                                })
                                .catch((error) => {
                                    // Nothing is waiting on this - the marker is built either way,
                                    // just without the icon. SvgSymbol.toGoogle() rejects when the
                                    // library can't be loaded, so it is logged rather than dropped.
                                    // eslint-disable-next-line no-console
                                    console.error('The icon could not be set on the marker.', error);
                                });
                        } else if (this.#options.icon instanceof Icon) {
                            markerOptions.icon = this.#options.icon.toGoogle();
                        }
                    }
                    if (this.#options.position) {
                        markerOptions.position = this.#options.position.toGoogle();
                    }
                    if (this.#options.label) {
                        markerOptions.label = this.#options.label;
                    }
                    if (this.#options.map && !createNow) {
                        // Wait until the map is ready before creating the marker object. This runs right away if the
                        // map is already ready. Don't wait for the "idle" event because it may have already happened,
                        // which would leave the marker hidden until the next time the map is panned or zoomed.
                        this.#options.map.onReady(() => {
                            // Get the Google map now instead of before waiting. If the map hadn't been rendered yet,
                            // for example because its element was hidden, then the Google map didn't exist yet.
                            if (this.#options.map) {
                                markerOptions.map = this.#options.map.toGoogle();
                            }
                            if (this.#marker) {
                                // A synchronous call needed the marker before the map was ready and built one
                                // already. Put it on the map instead of building a second one over the top of it.
                                this.#marker.setMap(markerOptions.map ?? null);
                            } else {
                                this.#marker = new google.maps.Marker(markerOptions);
                                this.setEventGoogleObject(this.#marker);
                            }
                            resolve();
                        });
                    } else if (this.#options.map) {
                        // A synchronous caller needs the marker to exist by the time it returns, and the map isn't
                        // ready yet. Build it without a map now. The marker isn't displayed until the map is ready,
                        // which is the same as waiting, but the object exists so that toGoogleSync() and the "Sync"
                        // setters have something to work with.
                        //
                        // Nothing is registered here to put it on the map later. Every route that leaves a map in
                        // the options has already gone through #setMap(), which registers that itself and re-checks
                        // for the marker when it runs. Registering another one here just meant setMap() being
                        // called on the same marker twice.
                        this.#marker = new google.maps.Marker(markerOptions);
                        this.setEventGoogleObject(this.#marker);
                        resolve();
                    } else {
                        this.#marker = new google.maps.Marker(markerOptions);
                        this.setEventGoogleObject(this.#marker);
                        resolve();
                    }
                })();
            } else {
                resolve();
            }
        });
    }
}

// The possible values for the position parameter
export type MarkerValue = Marker | MarkerOptions | LatLngValue;

/**
 * Helper function to set up the marker object
 *
 * @param {MarkerValue} [position] The latitude/longitude pair or the marker options
 * @param {MarkerOptions} [options] The marker options
 * @returns {Marker}
 */
export const marker = (position?: MarkerValue, options?: MarkerOptions): Marker => {
    if (position instanceof Marker) {
        return position;
    }
    return new Marker(position, options);
};
