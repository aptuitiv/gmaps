/* ===========================================================================
    Set up the StreetView control object to configure how the
    street view control shows on the map
    https://developers.google.com/maps/documentation/javascript/controls
=========================================================================== */

/* global google */

import { loader } from '../Loader';
import { isBoolean, isObject } from '../helpers';
import {
    convertControlPosition,
    ControlPosition,
    ControlPositionValue,
    StreetViewSource,
    StreetViewSourceValue,
} from '../constants';

export type StreetViewControlOptions = {
    // Whether the StreetViewControl object is enabled
    enabled?: boolean;
    // The initial display position of the control.
    // Google doesn't document a default. It puts the control with the zoom and pan controls, which
    // are at ControlPosition.INLINE_END_BLOCK_END. When it isn't set, the control is left where
    // Google puts it.
    position?: ControlPositionValue;
    // The sources for the street view control
    sources?: StreetViewSourceValue | StreetViewSourceValue[];
};

/**
 * StreetView control class
 */
export class StreetViewControl {
    /**
     * Holds whether the StreetView control is enabled or not.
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
     * The sources of the street view control
     *
     * @private
     * @type {StreetViewSourceValue[]}
     */
    #sources: StreetViewSourceValue[] = [StreetViewSource.DEFAULT];

    /**
     * Class constructor
     *
     * @param {StreetViewControlOptions | boolean} [options] Either the StreetViewControl options or a boolean value to disable the control.
     */
    constructor(options?: StreetViewControlOptions | boolean) {
        // Set the enabled/disabled state of the control if necessary
        if (isBoolean(options)) {
            this.#enabled = options;
        }

        // If the options are set, then override the default values
        if (isObject(options)) {
            if (isBoolean(options.enabled)) {
                this.enabled = options.enabled;
            }
            if (options.position) {
                this.position = options.position;
            }
            if (options.sources) {
                this.sources = options.sources;
            }
        }
    }

    /**
     * Get whether the StreetView control is enabled.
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
     * Set whether the StreetView control is enabled.
     *
     * @param {boolean} value The enabled/disabled state
     */
    set enabled(value: boolean) {
        if (isBoolean(value)) {
            this.#enabled = value;
        }
    }

    /**
     * Get whether the enabled state of the StreetView control has been set.
     *
     * When it hasn't, the map leaves it to Google to decide whether to show the control.
     *
     * @returns {boolean}
     */
    isEnabledSet(): boolean {
        return isBoolean(this.#enabled);
    }

    /**
     * Get the street view control position
     *
     * If it hasn't been set, this returns INLINE_END_BLOCK_END. Google doesn't document a default
     * for this control, but puts it with the zoom and pan controls, which are there by default.
     *
     * @returns {ControlPosition}
     */
    get position(): ControlPositionValue {
        return this.#position ?? ControlPosition.INLINE_END_BLOCK_END;
    }

    /**
     * Set the street view control position
     *
     * @param {ControlPosition} value The position of the control
     */
    set position(value: ControlPositionValue) {
        if (Object.values(ControlPosition).includes(value)) {
            this.#position = value;
        } else {
            // eslint-disable-next-line no-console
            console.warn('The Street View position that you provided is not valid. You provided: ', value);
        }
    }

    /**
     * Get the sources of the street view control
     *
     * @returns {StreetViewSourceValue[]}
     */
    get sources(): StreetViewSourceValue[] {
        return this.#sources;
    }

    /**
     * Set the sources of the street view control
     *
     * @param {StreetViewSourceValue | StreetViewSourceValue[]} value The source or sources of the street view control
     */
    set sources(value: StreetViewSourceValue | StreetViewSourceValue[]) {
        const sources = Array.isArray(value) ? value : [value];
        const validSources = sources.filter((source) => Object.values(StreetViewSource).includes(source));
        if (validSources.length > 0) {
            this.#sources = validSources;
        } else {
            // eslint-disable-next-line no-console
            console.warn('The Street View sources that you provided are not valid. You provided: ', value);
        }
    }

    /**
     * Disable the StreetView control
     *
     * @returns {StreetViewControl}
     */
    disable(): StreetViewControl {
        this.#enabled = false;
        return this;
    }

    /**
     * Enable the StreetView control
     *
     * @returns {StreetViewControl}
     */
    enable(): StreetViewControl {
        this.#enabled = true;
        return this;
    }

    /**
     * Set the position of the control
     * https://developers.google.com/maps/documentation/javascript/reference/control#ControlPosition
     *
     * @param {ControlPositionValue} position The position of the control
     * @returns {StreetViewControl}
     */
    setPosition(position: ControlPositionValue): StreetViewControl {
        this.position = position;
        return this;
    }

    /**
     * Set the sources of the street view control
     *
     * @param {StreetViewSourceValue | StreetViewSourceValue[]} sources The source or sources of the street view control
     * @returns {StreetViewControl}
     */
    setSources(sources: StreetViewSourceValue | StreetViewSourceValue[]): StreetViewControl {
        this.sources = sources;
        return this;
    }

    /**
     * Make a copy of the Street View control.
     *
     * The map uses this when the control is turned on or off with a boolean, so that it doesn't
     * change a control object that was also given to other maps.
     *
     * @returns {StreetViewControl}
     */
    clone(): StreetViewControl {
        const control = new StreetViewControl();
        control.#enabled = this.#enabled;
        control.#position = this.#position;
        control.#sources = [...this.#sources];
        return control;
    }

    /**
     * Get the StreetView Control options Google Maps object
     *
     * @returns {Promise<google.maps.StreetViewControlOptions>}
     */
    toGoogle(): Promise<google.maps.StreetViewControlOptions> {
        return new Promise((resolve, reject) => {
            loader()
                .whenLoaded()
                .then(() => {
                resolve({
                    // Only passed when it has been set, so that Google's default is used otherwise
                    ...(this.#position ? { position: convertControlPosition(this.#position) } : {}),
                    // The StreetViewSource values are the same strings that Google's StreetViewSource enum uses
                    sources: this.#sources as unknown as google.maps.StreetViewSource[],
                });
            })
                .catch(reject);
        });
    }
}

export type StreetViewControlValue = StreetViewControlOptions | boolean | StreetViewControl;

/**
 * Helper function to set up the StreetViewControl object
 *
 * @param {StreetViewControlValue} options The StreetViewControl options, a boolean value to disable the control, or a StreetViewControl object.
 * @returns {StreetViewControl}
 */
export const streetViewControl = (options?: StreetViewControlValue): StreetViewControl => {
    if (options instanceof StreetViewControl) {
        return options;
    }
    return new StreetViewControl(options);
};
