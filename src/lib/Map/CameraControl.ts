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
    // Default: ControlPosition.INLINE_END_BLOCK_END
    position?: ControlPositionValue;
};

/**
 * Camera control class
 */
export class CameraControl {
    /**
     * Holds whether the Camera control is enabled or not
     *
     * @private
     * @type {boolean}
     */
    #enabled: boolean = true;

    /**
     * The position of the control on the map
     *
     * https://developers.google.com/maps/documentation/javascript/reference/control#ControlPosition
     *
     * @private
     * @type {ControlPosition}
     */
    #position: ControlPositionValue = ControlPosition.INLINE_END_BLOCK_END;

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
     * @returns {boolean}
     */
    get enabled(): boolean {
        return this.#enabled;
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
     * Get the camera control position
     *
     * @returns {ControlPosition}
     */
    get position(): ControlPositionValue {
        return this.#position;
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
        this.#position = position;
        return this;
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
                        position: convertControlPosition(this.#position),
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
