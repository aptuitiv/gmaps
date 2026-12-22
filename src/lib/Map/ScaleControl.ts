/* ===========================================================================
    Set up the Scale control object to configure how the
    scale control shows on the map
    https://developers.google.com/maps/documentation/javascript/controls
=========================================================================== */

/* global google */

import { loader } from '../Loader';
import { isBoolean, isObject } from '../helpers';

export type ScaleControlOptions = {
    // Whether the ScaleControl object is enabled
    enabled?: boolean;
};

/**
 * Scale control class
 */
export class ScaleControl {
    /**
     * Holds whether the Scale control is enabled or not.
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
     * Class constructor
     *
     * @param {ScaleControlOptions | boolean} [options] Either the ScaleControl options or a boolean value to disable the control.
     */
    constructor(options?: ScaleControlOptions | boolean) {
        // Set the enabled/disabled state of the control if necessary
        if (isBoolean(options)) {
            this.#enabled = options;
        }

        // If the options are set, then override the default values
        if (isObject(options)) {
            if (isBoolean(options.enabled)) {
                this.#enabled = options.enabled;
            }
        }
    }

    /**
     * Get whether the Scale control is enabled.
     *
     * If it hasn't been set, this returns Google's default (false). In that case Google decides
     * whether to show the control, so it's hidden if the map's disableDefaultUI option is true.
     *
     * @returns {boolean}
     */
    get enabled(): boolean {
        return this.#enabled ?? false;
    }

    /**
     * Set whether the Scale control is enabled.
     *
     * @param {boolean} value The enabled/disabled state
     */
    set enabled(value: boolean) {
        if (isBoolean(value)) {
            this.#enabled = value;
        }
    }

    /**
     * Get whether the enabled state of the Scale control has been set.
     *
     * When it hasn't, the map leaves it to Google to decide whether to show the control.
     *
     * @returns {boolean}
     */
    isEnabledSet(): boolean {
        return isBoolean(this.#enabled);
    }

    /**
     * Disable the Scale control
     *
     * @returns {ScaleControl}
     */
    disable(): ScaleControl {
        this.#enabled = false;
        return this;
    }

    /**
     * Enable the Scale control
     *
     * @returns {ScaleControl}
     */
    enable(): ScaleControl {
        this.#enabled = true;
        return this;
    }

    /**
     * Make a copy of the Scale control.
     *
     * The map uses this when the control is turned on or off with a boolean, so that it doesn't
     * change a control object that was also given to other maps.
     *
     * @returns {ScaleControl}
     */
    clone(): ScaleControl {
        const control = new ScaleControl();
        control.#enabled = this.#enabled;
        return control;
    }

    /**
     * Get the Scale Control options Google Maps object
     *
     * @returns {Promise<google.maps.ScaleControlOptions>}
     */
    // eslint-disable-next-line class-methods-use-this
    toGoogle(): Promise<google.maps.ScaleControlOptions> {
        return new Promise((resolve, reject) => {
            loader()
                .whenLoaded()
                .then(() => {
                resolve({
                    style: google.maps.ScaleControlStyle.DEFAULT,
                });
            })
                .catch(reject);
        });
    }
}

export type ScaleControlValue = ScaleControlOptions | boolean | ScaleControl;

/**
 * Helper function to set up the ScaleControl object
 *
 * @param {ScaleControlValue} options The ScaleControl options, a boolean value to disable the control, or a ScaleControl object.
 * @returns {ScaleControl}
 */
export const scaleControl = (options?: ScaleControlValue): ScaleControl => {
    if (options instanceof ScaleControl) {
        return options;
    }
    return new ScaleControl(options);
};
