/* ===========================================================================
    Set up the Fullscreen control object to configure how the
    fullscreen control shows on the map
    https://developers.google.com/maps/documentation/javascript/controls
=========================================================================== */

/* global google */

import { loader } from '../Loader';
import { isBoolean, isObject } from '../helpers';
import { convertControlPosition, ControlPosition, ControlPositionValue } from '../constants';

export type FullscreenControlOptions = {
    // Whether the FullscreenControl object is enabled
    enabled?: boolean;
    // The initial display position of the control.
    // Default: ControlPosition.INLINE_END_BLOCK_START. When it isn't set, the control
    // is left where Google puts it.
    position?: ControlPositionValue;
};

/**
 * Fullscreen control class
 */
export class FullscreenControl {
    /**
     * Holds whether the Fullscreen control is enabled or not.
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
     * Class constructor
     *
     * @param {FullscreenControlOptions | boolean} [options] Either the FullscreenControl options or a boolean value to disable the control.
     */
    constructor(options?: FullscreenControlOptions | boolean) {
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
        }
    }

    /**
     * Get whether the Fullscreen control is enabled.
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
     * Set whether the Fullscreen control is enabled.
     *
     * @param {boolean} value The enabled/disabled state
     */
    set enabled(value: boolean) {
        if (isBoolean(value)) {
            this.#enabled = value;
        }
    }

    /**
     * Get whether the enabled state of the Fullscreen control has been set.
     *
     * When it hasn't, the map leaves it to Google to decide whether to show the control.
     *
     * @returns {boolean}
     */
    isEnabledSet(): boolean {
        return isBoolean(this.#enabled);
    }

    /**
     * Get the fullscreen control position
     *
     * If it hasn't been set, this returns Google's default position.
     *
     * @returns {ControlPosition}
     */
    get position(): ControlPositionValue {
        return this.#position ?? ControlPosition.INLINE_END_BLOCK_START;
    }

    /**
     * Set the fullscreen control position
     *
     * @param {ControlPosition} value The position of the control
     */
    set position(value: ControlPositionValue) {
        if (Object.values(ControlPosition).includes(value)) {
            this.#position = value;
        } else {
            // eslint-disable-next-line no-console
            console.warn('The Fullscreen position that you provided is not valid. You provided: ', value);
        }
    }

    /**
     * Disable the Fullscreen control
     *
     * @returns {FullscreenControl}
     */
    disable(): FullscreenControl {
        this.#enabled = false;
        return this;
    }

    /**
     * Enable the Fullscreen control
     *
     * @returns {FullscreenControl}
     */
    enable(): FullscreenControl {
        this.#enabled = true;
        return this;
    }

    /**
     * Set the position of the control
     * https://developers.google.com/maps/documentation/javascript/reference/control#ControlPosition
     *
     * @param {ControlPositionValue} position The position of the control
     * @returns {FullscreenControl}
     */
    setPosition(position: ControlPositionValue): FullscreenControl {
        this.position = position;
        return this;
    }

    /**
     * Make a copy of the Fullscreen control.
     *
     * The map uses this when the control is turned on or off with a boolean, so that it doesn't
     * change a control object that was also given to other maps.
     *
     * @returns {FullscreenControl}
     */
    clone(): FullscreenControl {
        const control = new FullscreenControl();
        control.#enabled = this.#enabled;
        control.#position = this.#position;
        return control;
    }

    /**
     * Get the Fullscreen Control options Google Maps object
     *
     * @returns {Promise<google.maps.FullscreenControlOptions>}
     */
    toGoogle(): Promise<google.maps.FullscreenControlOptions> {
        return new Promise((resolve, reject) => {
            loader()
                .whenLoaded()
                .then(() => {
                resolve({
                    // Only passed when it has been set, so that Google's default is used otherwise
                    ...(this.#position ? { position: convertControlPosition(this.#position) } : {}),
                });
            })
                .catch(reject);
        });
    }
}

export type FullscreenControlValue = FullscreenControlOptions | boolean | FullscreenControl;

/**
 * Helper function to set up the FullscreenControl object
 *
 * @param {FullscreenControlValue} options The FullscreenControl options, a boolean value to disable the control, or a FullscreenControl object.
 * @returns {FullscreenControl}
 */
export const fullscreenControl = (options?: FullscreenControlValue): FullscreenControl => {
    if (options instanceof FullscreenControl) {
        return options;
    }
    return new FullscreenControl(options);
};
