/* ===========================================================================
    Set up the Camera control object to configure how the
    camera control shows on the map.
    This is the element that allows the user to pan and zoom the map.
    https://developers.google.com/maps/documentation/javascript/controls
=========================================================================== */

/* global google */

import { loader } from '../Loader';
import { isBoolean, isObject } from '../helpers';
import { convertControlPosition, ControlPosition, ControlPositionValue } from '../constants';

export type CameraControlOptions = {
    // Whether the CameraControl object is enabled
    enabled?: boolean;
    // The initial display position of the control.
    // Default: ControlPosition.INLINE_START_BLOCK_END. When it isn't set, the control
    // is left where Google puts it.
    position?: ControlPositionValue;
};

/**
 * Camera control class
 */
export class CameraControl {
    /**
     * Holds whether the Camera control is enabled or not.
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
     * @param {CameraControlOptions | boolean} [options] Either the CameraControl options or a boolean value to disable the control.
     */
    constructor(options?: CameraControlOptions | boolean) {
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
     * Get whether the Camera control is enabled.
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
     * Set whether the Camera control is enabled.
     *
     * @param {boolean} value The enabled/disabled state
     */
    set enabled(value: boolean) {
        if (isBoolean(value)) {
            this.#enabled = value;
        }
    }

    /**
     * Get whether the enabled state of the Camera control has been set.
     *
     * When it hasn't, the map leaves it to Google to decide whether to show the control.
     *
     * @returns {boolean}
     */
    isEnabledSet(): boolean {
        return isBoolean(this.#enabled);
    }

    /**
     * Get the camera control position
     *
     * If it hasn't been set, this returns Google's default position.
     *
     * @returns {ControlPosition}
     */
    get position(): ControlPositionValue {
        return this.#position ?? ControlPosition.INLINE_START_BLOCK_END;
    }

    /**
     * Set the camera control position
     *
     * @param {ControlPosition} value The position of the control
     */
    set position(value: ControlPositionValue) {
        if (Object.values(ControlPosition).includes(value)) {
            this.#position = value;
        } else {
            // eslint-disable-next-line no-console
            console.warn('The Camera position that you provided is not valid. You provided: ', value);
        }
    }

    /**
     * Disable the Camera control
     *
     * @returns {CameraControl}
     */
    disable(): CameraControl {
        this.#enabled = false;
        return this;
    }

    /**
     * Enable the Camera control
     *
     * @returns {CameraControl}
     */
    enable(): CameraControl {
        this.#enabled = true;
        return this;
    }

    /**
     * Set the position of the control
     * https://developers.google.com/maps/documentation/javascript/reference/control#ControlPosition
     *
     * @param {ControlPositionValue} position The position of the control
     * @returns {CameraControl}
     */
    setPosition(position: ControlPositionValue): CameraControl {
        this.position = position;
        return this;
    }

    /**
     * Make a copy of the Camera control.
     *
     * The map uses this when the control is turned on or off with a boolean, so that it doesn't
     * change a control object that was also given to other maps.
     *
     * @returns {CameraControl}
     */
    clone(): CameraControl {
        const control = new CameraControl();
        control.#enabled = this.#enabled;
        control.#position = this.#position;
        return control;
    }

    /**
     * Get the Camera Control options Google Maps object
     *
     * @returns {Promise<google.maps.CameraControlOptions>}
     */
    toGoogle(): Promise<google.maps.CameraControlOptions> {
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

export type CameraControlValue = CameraControlOptions | boolean | CameraControl;

/**
 * Helper function to set up the CameraControl object
 *
 * @param {CameraControlValue} options The CameraControl options, a boolean value to disable the control, or a CameraControl object.
 * @returns {CameraControl}
 */
export const cameraControl = (options?: CameraControlValue): CameraControl => {
    if (options instanceof CameraControl) {
        return options;
    }
    return new CameraControl(options);
};
