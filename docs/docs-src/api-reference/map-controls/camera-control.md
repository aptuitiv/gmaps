---
---

# CameraControl

The CameraControl object is used to configure the [Camera control](https://developers.google.com/maps/documentation/javascript/controls) on the map.

![camera control](@site/static/img/camera-control.png)

The CameraControl object lets you change the position of the camera control.

[See the Map Controls guide page for more information](/guides/map/controls).

## Example usage

```js
const cameraControl = G.cameraControl({
    position: G.ControlPosition.LEFT_CENTER,
});

const map = G.map('map', {
    center: [40.7128, -74.0060],
    cameraControl: cameraControl,
});
```

## Creating the CameraControl object

`G.cameraControl(options?: CameraControlValue): CameraControl`

There are a few ways to setup the `CameraControl` object.

**Pass no value.**

`G.cameraControl(): CameraControl`

```js
const control = G.cameraControl();
control.position = G.ControlPosition.LEFT_CENTER;
```

**Pass a boolean value to disable the Camera control.**

`G.cameraControl(value: boolean): CameraControl`

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| value | boolean | Yes | Whether to enable the Camera control. |

If you pass a `false` value to the `cameraControl` method then that will disable and hide the Camera control when this is associated with a map.

```js
const control = G.cameraControl(false);
```

**Pass an object of options.**

`G.cameraControl(options: CameraControlOptions): CameraControl`

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| options | [CameraControlOptions](#camera-control-options) | Yes | The configuration options. |

```js
const cameraControl = G.cameraControl({
    position: G.ControlPosition.LEFT_CENTER,
});
```

**Pass an existing CameraControl object.**

`G.cameraControl(value: CameraControl): CameraControl`

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| value | CameraControl | Yes | The existing CameraControl object. |

```js
const control = G.cameraControl(existingCameraControlObject);
```

## Camera Control options

Type `CameraControlOptions`.

CameraControlOptions is an object containing the configuration options for the CameraControl object.

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| enabled | boolean | true | Whether the Camera control is enabled and will display on the map. If it isn't set, Google decides whether to show the control, and the map's [disableDefaultUI](/api-reference/map#disabledefaultui) option hides it. |
| position | [ControlPosition](/api-reference/constants#controlposition) | `INLINE_START_BLOCK_END` | The display position of the control. |

## Properties

| Property  | Type   | Description                             |
|-----------|--------|-----------------------------------------|
| enabled | boolean | Whether the Camera control is enabled and will display on the map. If it isn't set, Google decides whether to show the control, and the map's [disableDefaultUI](/api-reference/map#disabledefaultui) option hides it. |
| position | [ControlPosition](/api-reference/constants#controlposition) | The display position of the control. If it hasn't been set, this is Google's default position. |

## Methods

### clone

`clone(): CameraControl`

Get a copy of the Camera control with the same settings.

```js
const copy = control.clone();
```

### disable

`disable(): CameraControl`

Disables and hides the Camera control.

```js
control.disable();
```

### enable

`enable(): CameraControl`

Enables and shows the Camera control.

```js
control.enable();
```

### isEnabledSet

`isEnabledSet(): boolean`

Get whether the enabled state of the Camera control has been set, either with the `enabled` option or property, or with `enable()` or `disable()`. When it hasn't been set, the map doesn't pass it to Google, and Google decides whether to show the control.

```js
if (!control.isEnabledSet()) {
    // Google decides whether to show the control
}
```

### setPosition

`setPosition(position: ControlPosition): CameraControl`

Set the display position of the control on the map.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| position | [ControlPosition](/api-reference/constants#controlposition) | Yes | The display position of the control. |

```js
control.setPosition(G.ControlPosition.BLOCK_END_INLINE_START)
```

### toGoogle

`toGoogle(): Promise<google.maps.CameraControlOptions>`

Get the object to use to pass the CameraControl options to the Google Map instance.

```js
control.toGoogle().then((options) => {
    // Do something with the options
});
```
