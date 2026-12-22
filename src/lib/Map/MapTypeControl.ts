/* ===========================================================================
    Set up the MapTypeControl object to configure how the
    Map Type control shows on the map
    https://developers.google.com/maps/documentation/javascript/controls
=========================================================================== */

/* global google */

import { loader } from '../Loader';
import { isBoolean, isObject } from '../helpers';
import {
    convertControlPosition,
    convertMapTypeControlStyle,
    ControlPosition,
    ControlPositionValue,
    MapTypeControlStyle,
    MapTypeControlStyleValue,
    MapTypeId,
    MapTypeIdValue,
} from '../constants';

export type MapTypeControlOptions = {
    // Whether the MapTypeControl object is enabled
    enabled?: boolean;
    // IDs of map types to show in the control.
    // Default: [ROADMAP, SATELLITE, HYBRID, TERRAIN]
    mapTypeIds?: MapTypeIdValue[];
    // The initial display position of the control.
    // Default: ControlPosition.BLOCK_START_INLINE_START. When it isn't set, the control
    // is left where Google puts it.
    position?: ControlPositionValue;
    // The style of the control.
    // Default: MapTypeControlStyle.DEFAULT
    style?: MapTypeControlStyleValue;
};

/**
 * Map Type control class
 */
export class MapTypeControl {
    /**
     * Holds whether the Map Type control is enabled or not.
     *
     * This stays undefined until it's set. Then the map doesn't pass a value for the control to
     * Google, so Google decides whether to show it. That matters for disableDefaultUI: Google
     * hides the default controls with it, but a control that's explicitly enabled still shows.
     *
     * @private
     * @type {boolean|undefined}
     */
    #enabled: boolean | undefined;

    /**
     * The map type ids to include in the control
     *
     * https://developers.google.com/maps/documentation/javascript/reference/map#MapTypeId
     *
     * @private
     * @type {MapTypeId[]}
     */
    #mapTypeIds: MapTypeIdValue[];

    /**
     * The position of the control on the map
     *
     * This stays undefined until it's set. Then the position isn't passed to Google, and the
     * control is left where Google puts it.
     *
     * https://developers.google.com/maps/documentation/javascript/reference/control#ControlPosition
     *
     * @private
     * @type {ControlPosition|undefined}
     */
    #position: ControlPositionValue | undefined;

    /**
     * The style of the control
     *
     * https://developers.google.com/maps/documentation/javascript/reference/control#MapTypeControlStyle
     *
     * @private
     * @type {MapTypeControlStyle}
     */
    #style: MapTypeControlStyleValue = MapTypeControlStyle.DEFAULT;

    /**
     * Holds whether the hybrid map type is enabled
     *
     * @private
     * @type {boolean}
     */
    #typeHybrid: boolean = true;

    /**
     * Holds whether the roadmap map type is enabled
     *
     * @private
     * @type {boolean}
     */
    #typeRoadmap: boolean = true;

    /**
     * Holds whether the satellite map type is enabled
     *
     * @private
     * @type {boolean}
     */
    #typeSatellite: boolean = true;

    /**
     * Holds whether the terrain map type is enabled
     *
     * @private
     * @type {boolean}
     */
    #typeTerrain: boolean = true;

    /**
     * Class constructor
     *
     * @param {MapTypeControlOptions | boolean} [options] Either the MapTypeControl options or a boolean value to disable the control.
     */
    constructor(options?: MapTypeControlOptions | boolean) {
        // Set the enabled/disabled state of the control if necessary
        if (isBoolean(options)) {
            this.#enabled = options;
        }

        // Set the default map type values based on the enabled types.
        // This allows the developer to configure the types to show on the map before the map is loaded.
        this.#mapTypeIds = [];
        this.#mapTypeIds.push(MapTypeId.HYBRID);
        this.#mapTypeIds.push(MapTypeId.ROADMAP);
        this.#mapTypeIds.push(MapTypeId.SATELLITE);
        this.#mapTypeIds.push(MapTypeId.TERRAIN);

        // If the options are set, then override the default values
        if (isObject(options)) {
            if (isBoolean(options.enabled)) {
                this.enabled = options.enabled;
            }
            if (options.mapTypeIds) {
                this.setMapTypeIds(options.mapTypeIds);
            }
            if (options.position) {
                this.position = options.position;
            }
            if (options.style) {
                this.style = options.style;
            }
        }
    }

    /**
     * Get whether the Map Type control is enabled.
     *
     * If it hasn't been set, this returns Google's default (true). In that case Google decides
     * whether to show the control, so it's hidden if the map's disableDefaultUI option is true.
     *
     * @returns {boolean}
     */
    get enabled(): boolean {
        return this.#enabled ?? true;
    }

    /**
     * Set whether the Map Type control is enabled.
     *
     * @param {boolean} value The enabled/disabled state
     */
    set enabled(value: boolean) {
        if (isBoolean(value)) {
            this.#enabled = value;
        }
    }

    /**
     * Get whether the enabled state of the Map Type control has been set.
     *
     * When it hasn't, the map leaves it to Google to decide whether to show the control.
     *
     * @returns {boolean}
     */
    isEnabledSet(): boolean {
        return isBoolean(this.#enabled);
    }

    /**
     * Get whether the hybrid map type is enabled
     *
     * @returns {boolean}
     */
    get hybrid(): boolean {
        return this.#typeHybrid;
    }

    /**
     * Set whether the hybrid map type is enabled
     *
     * @param {boolean} value The enabled/disabled state
     */
    set hybrid(value: boolean) {
        if (isBoolean(value) && this.#setMapType(MapTypeId.HYBRID, value)) {
            this.#typeHybrid = value;
        }
    }

    /**
     * Get the map type control position
     *
     * If it hasn't been set, this returns Google's default position.
     *
     * @returns {ControlPosition}
     */
    get position(): ControlPositionValue {
        return this.#position ?? ControlPosition.BLOCK_START_INLINE_START;
    }

    /**
     * Set the map type control position
     *
     * @param {ControlPosition} value The position of the control
     */
    set position(value: ControlPositionValue) {
        if (Object.values(ControlPosition).includes(value)) {
            this.#position = value;
        } else {
            // eslint-disable-next-line no-console
            console.warn('The MapType position that you provided is not valid. You provided: ', value);
        }
    }

    /**
     * Get whether the roadmap map type is enabled
     *
     * @returns {boolean}
     */
    get roadmap(): boolean {
        return this.#typeRoadmap;
    }

    /**
     * Set whether the roadmap map type is enabled
     *
     * @param {boolean} value The enabled/disabled state
     */
    set roadmap(value: boolean) {
        if (isBoolean(value) && this.#setMapType(MapTypeId.ROADMAP, value)) {
            this.#typeRoadmap = value;
        }
    }

    /**
     * Get whether the satellite map type is enabled
     *
     * @returns {boolean}
     */
    get satellite(): boolean {
        return this.#typeSatellite;
    }

    /**
     * Set whether the satellite map type is enabled
     *
     * @param {boolean} value The enabled/disabled state
     */
    set satellite(value: boolean) {
        if (isBoolean(value) && this.#setMapType(MapTypeId.SATELLITE, value)) {
            this.#typeSatellite = value;
        }
    }

    /**
     * Get the map type control style
     *
     * @returns {MapTypeControlStyle}
     */
    get style(): MapTypeControlStyleValue {
        return this.#style;
    }

    /**
     * Set the map type control style
     *
     * @param {MapTypeControlStyleValue} value The style of the control
     */
    set style(value: MapTypeControlStyleValue) {
        if (Object.values(MapTypeControlStyle).includes(value)) {
            this.#style = value;
        } else {
            // eslint-disable-next-line no-console
            console.warn('The MapType style that you provided is not valid. You provided: ', value);
        }
    }

    /**
     * Get whether the terrain map type is enabled
     *
     * @returns {boolean}
     */
    get terrain(): boolean {
        return this.#typeTerrain;
    }

    /**
     * Set whether the terrain map type is enabled
     *
     * @param {boolean} value The enabled/disabled state
     */
    set terrain(value: boolean) {
        if (isBoolean(value) && this.#setMapType(MapTypeId.TERRAIN, value)) {
            this.#typeTerrain = value;
        }
    }

    /**
     * Disable the Map Type control
     *
     * @returns {MapTypeControl}
     */
    disable(): MapTypeControl {
        this.#enabled = false;
        return this;
    }

    /**
     * Enable the Map Type control
     *
     * @returns {MapTypeControl}
     */
    enable(): MapTypeControl {
        this.#enabled = true;
        return this;
    }

    /**
     * Returns whether the Map Type control is using the map type id
     *
     * @param {MapTypeIdValue} mapTypeId The map type id to check
     * @returns {boolean}
     */
    hasMapType(mapTypeId: MapTypeIdValue): boolean {
        return this.#mapTypeIds.includes(mapTypeId);
    }

    /**
     * Add or remove a map type from the map types included in the control.
     *
     * This keeps the map type ids that are sent to Google in sync with the hybrid, roadmap, satellite,
     * and terrain properties.
     *
     * The control must include at least one map type, like setMapTypeIds() requires. Removing the last
     * one is ignored with a warning. To hide the control, disable it instead.
     *
     * @private
     * @param {MapTypeIdValue} mapTypeId The map type id to add or remove
     * @param {boolean} enabled Whether to include the map type in the control
     * @returns {boolean} Whether the change was made
     */
    #setMapType(mapTypeId: MapTypeIdValue, enabled: boolean): boolean {
        if (enabled) {
            if (!this.#mapTypeIds.includes(mapTypeId)) {
                this.#mapTypeIds.push(mapTypeId);
            }
            return true;
        }
        const mapTypeIds = this.#mapTypeIds.filter((id) => id !== mapTypeId);
        if (mapTypeIds.length === 0) {
            // eslint-disable-next-line no-console
            console.warn(
                `The ${mapTypeId} map type can't be removed because the Map Type control must include at least one map type.`,
                'Disable the control to hide it.'
            );
            return false;
        }
        this.#mapTypeIds = mapTypeIds;
        return true;
    }

    /**
     * Set the map type ids to include in the control
     *
     * @param {MapTypeIdValue[]} mapTypeIds The map type ids to include in the control
     * @returns {MapTypeControl}
     */
    setMapTypeIds(mapTypeIds: MapTypeIdValue[]): MapTypeControl {
        if (Array.isArray(mapTypeIds) && mapTypeIds.length > 0) {
            const validMapTypeIds = mapTypeIds.filter((mapTypeId) => Object.values(MapTypeId).includes(mapTypeId));
            if (validMapTypeIds.length > 0) {
                this.#mapTypeIds = validMapTypeIds;
                this.#typeHybrid = validMapTypeIds.includes(MapTypeId.HYBRID);
                this.#typeRoadmap = validMapTypeIds.includes(MapTypeId.ROADMAP);
                this.#typeSatellite = validMapTypeIds.includes(MapTypeId.SATELLITE);
                this.#typeTerrain = validMapTypeIds.includes(MapTypeId.TERRAIN);
            }
        }
        return this;
    }

    /**
     * Set the position of the control
     * https://developers.google.com/maps/documentation/javascript/reference/control#ControlPosition
     *
     * @param {ControlPositionValue} position The position of the control
     * @returns {MapTypeControl}
     */
    setPosition(position: ControlPositionValue): MapTypeControl {
        this.position = position;
        return this;
    }

    /**
     * Set the style of the control
     * https://developers.google.com/maps/documentation/javascript/reference/control#MapTypeControlStyle
     *
     * @param {MapTypeControlStyleValue} style The style of the control
     * @returns {MapTypeControl}
     */
    setStyle(style: MapTypeControlStyleValue): MapTypeControl {
        this.style = style;
        return this;
    }

    /**
     * Make a copy of the Map Type control.
     *
     * The map uses this when the control is turned on or off with a boolean, so that it doesn't
     * change a control object that was also given to other maps.
     *
     * @returns {MapTypeControl}
     */
    clone(): MapTypeControl {
        const control = new MapTypeControl();
        control.#enabled = this.#enabled;
        control.#mapTypeIds = [...this.#mapTypeIds];
        control.#position = this.#position;
        control.#style = this.#style;
        control.#typeHybrid = this.#typeHybrid;
        control.#typeRoadmap = this.#typeRoadmap;
        control.#typeSatellite = this.#typeSatellite;
        control.#typeTerrain = this.#typeTerrain;
        return control;
    }

    /**
     * Get the MapTypeControl options Google Maps object
     *
     * @returns {Promise<google.maps.MapTypeControlOptions>}
     */
    toGoogle(): Promise<google.maps.MapTypeControlOptions> {
        return new Promise((resolve, reject) => {
            loader()
                .whenLoaded()
                .then(() => {
                resolve({
                    mapTypeIds: this.#mapTypeIds,
                    // Only passed when it has been set, so that Google's default is used otherwise
                    ...(this.#position ? { position: convertControlPosition(this.#position) } : {}),
                    // position: 21,
                    // style: this.#style,
                    // style: 2,
                    style: convertMapTypeControlStyle(this.#style),
                });
            })
                .catch(reject);
        });
    }
}

export type MapTypeControlValue = MapTypeControlOptions | boolean | MapTypeControl;

/**
 * Helper function to set up the MapTypeControl object
 *
 * @param {MapTypeControlValue} options The MapTypeControl options, a boolean value to disable the control, or a MapTypeControl object.
 * @returns {MapTypeControl}
 */
export const mapTypeControl = (options?: MapTypeControlValue): MapTypeControl => {
    if (options instanceof MapTypeControl) {
        return options;
    }
    return new MapTypeControl(options);
};
