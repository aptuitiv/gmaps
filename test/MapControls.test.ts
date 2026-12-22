// @vitest-environment jsdom

/* ===========================================================================
    Tests for the built-in map control objects (CameraControl, ZoomControl and the rest), and
    for how the Map class stores them.

    The parts that pass the controls to Google (#getMapOptions() and the control setters on a
    displayed map) only run once the Google map exists, which these tests don't reach. See the
    note at the end of test/Map.test.ts.
=========================================================================== */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Map } from '../src/lib/Map';
import { CameraControl } from '../src/lib/Map/CameraControl';
import { FullscreenControl } from '../src/lib/Map/FullscreenControl';
import { MapTypeControl } from '../src/lib/Map/MapTypeControl';
import { RotateControl } from '../src/lib/Map/RotateControl';
import { ScaleControl } from '../src/lib/Map/ScaleControl';
import { StreetViewControl } from '../src/lib/Map/StreetViewControl';
import { ZoomControl } from '../src/lib/Map/ZoomControl';
import { ControlPosition, MapTypeControlStyle, MapTypeId, StreetViewSource } from '../src/lib/constants';
import { loader } from '../src/lib/Loader';
import { installGoogleMaps, mapsStats, uninstallGoogleMaps } from './support/googleMaps';

// The controls that have a position, with the map property each one is stored under
const positionedControls = [
    { name: 'CameraControl', Cls: CameraControl, key: 'cameraControl' },
    { name: 'FullscreenControl', Cls: FullscreenControl, key: 'fullscreenControl' },
    { name: 'MapTypeControl', Cls: MapTypeControl, key: 'mapTypeControl' },
    { name: 'RotateControl', Cls: RotateControl, key: 'rotateControl' },
    { name: 'StreetViewControl', Cls: StreetViewControl, key: 'streetViewControl' },
    { name: 'ZoomControl', Cls: ZoomControl, key: 'zoomControl' },
] as const;

const allControls = [
    ...positionedControls,
    { name: 'ScaleControl', Cls: ScaleControl, key: 'scaleControl' },
] as const;

describe.each(allControls)('$name enabled state', ({ Cls }) => {
    it('is not set until it is given a value', () => {
        expect(new Cls().isEnabledSet()).toBe(false);
        expect(new Cls({}).isEnabledSet()).toBe(false);
    });

    it('is set by the constructor, the property, enable() and disable()', () => {
        expect(new Cls(false).isEnabledSet()).toBe(true);
        expect(new Cls({ enabled: true }).isEnabledSet()).toBe(true);

        const byProperty = new Cls();
        byProperty.enabled = false;
        expect(byProperty.isEnabledSet()).toBe(true);
        expect(byProperty.enabled).toBe(false);

        expect(new Cls().enable().enabled).toBe(true);
        expect(new Cls().disable().enabled).toBe(false);
        expect(new Cls().disable().isEnabledSet()).toBe(true);
    });

    it('clone() is a separate copy with the same enabled state', () => {
        const unset = new Cls();
        expect(unset.clone().isEnabledSet()).toBe(false);

        const original = new Cls(false);
        const copy = original.clone();
        expect(copy).not.toBe(original);
        expect(copy).toBeInstanceOf(Cls);
        expect(copy.enabled).toBe(false);

        copy.enable();
        expect(original.enabled).toBe(false);
    });
});

describe('the enabled default when it is not set', () => {
    it('matches the Google default for each control', () => {
        expect(new CameraControl().enabled).toBe(true);
        expect(new FullscreenControl().enabled).toBe(true);
        expect(new MapTypeControl().enabled).toBe(true);
        expect(new RotateControl().enabled).toBe(true);
        expect(new StreetViewControl().enabled).toBe(true);
        expect(new ZoomControl().enabled).toBe(true);
        expect(new ScaleControl().enabled).toBe(false);
    });
});

describe.each(positionedControls)('$name position', ({ Cls }) => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('setPosition() takes a valid position', () => {
        const control = new Cls();
        control.setPosition(ControlPosition.LEFT_TOP);
        expect(control.position).toBe(ControlPosition.LEFT_TOP);
    });

    it('setPosition() ignores an invalid position with a warning, like the position property', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const control = new Cls({ position: ControlPosition.LEFT_TOP });
        // @ts-expect-error - testing a value that isn't a ControlPosition
        control.setPosition('nonsense');
        expect(control.position).toBe(ControlPosition.LEFT_TOP);
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('clone() copies the position', () => {
        const control = new Cls({ position: ControlPosition.RIGHT_BOTTOM });
        const copy = control.clone();
        expect(copy.position).toBe(ControlPosition.RIGHT_BOTTOM);

        copy.setPosition(ControlPosition.LEFT_TOP);
        expect(control.position).toBe(ControlPosition.RIGHT_BOTTOM);
    });
});

describe('the position when it is not set', () => {
    it("is Google's default for each control", () => {
        expect(new CameraControl().position).toBe(ControlPosition.INLINE_START_BLOCK_END);
        expect(new FullscreenControl().position).toBe(ControlPosition.INLINE_END_BLOCK_START);
        expect(new MapTypeControl().position).toBe(ControlPosition.BLOCK_START_INLINE_START);
        expect(new RotateControl().position).toBe(ControlPosition.INLINE_END_BLOCK_END);
        // Google doesn't document one for Street View. See StreetViewControl.position.
        expect(new StreetViewControl().position).toBe(ControlPosition.INLINE_END_BLOCK_END);
        expect(new ZoomControl().position).toBe(ControlPosition.INLINE_END_BLOCK_END);
    });
});

describe.each(positionedControls)('$name toGoogle() position', ({ Cls }) => {
    beforeEach(() => {
        installGoogleMaps();
        // toGoogle() waits for the Google library, which isn't loaded in the tests
        vi.spyOn(loader(), 'whenLoaded').mockResolvedValue();
    });

    afterEach(() => {
        uninstallGoogleMaps();
        vi.restoreAllMocks();
    });

    it('leaves the position out when it has not been set, so Google uses its default', async () => {
        const options = await new Cls().toGoogle();
        expect(options).not.toHaveProperty('position');
    });

    it('passes the position when it has been set', async () => {
        const options = await new Cls({ position: ControlPosition.BLOCK_END_INLINE_END }).toGoogle();
        // The test stub's google.maps.ControlPosition.BLOCK_END_INLINE_END
        expect(options).toHaveProperty('position', 2);
    });

    it('clone() keeps an unset position unset', async () => {
        const options = await new Cls().clone().toGoogle();
        expect(options).not.toHaveProperty('position');
    });
});

describe('MapTypeControl style', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('takes a valid style through the option, the property and setStyle()', () => {
        expect(new MapTypeControl({ style: MapTypeControlStyle.HORIZONTAL_BAR }).style).toBe(
            MapTypeControlStyle.HORIZONTAL_BAR,
        );

        const control = new MapTypeControl();
        control.style = MapTypeControlStyle.DROPDOWN_MENU;
        expect(control.style).toBe(MapTypeControlStyle.DROPDOWN_MENU);
        control.setStyle(MapTypeControlStyle.DEFAULT);
        expect(control.style).toBe(MapTypeControlStyle.DEFAULT);
    });

    it('ignores an invalid style with a warning, like the position', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const control = new MapTypeControl({ style: MapTypeControlStyle.DROPDOWN_MENU });

        // @ts-expect-error - testing a value that isn't a MapTypeControlStyle
        control.style = 'nonsense';
        // @ts-expect-error - testing a value that isn't a MapTypeControlStyle
        control.setStyle('nonsense');
        // @ts-expect-error - testing a value that isn't a MapTypeControlStyle
        expect(new MapTypeControl({ style: 'nonsense' }).style).toBe(MapTypeControlStyle.DEFAULT);

        expect(control.style).toBe(MapTypeControlStyle.DROPDOWN_MENU);
        expect(warn).toHaveBeenCalledTimes(3);
    });
});

describe('MapTypeControl keeps at least one map type', () => {
    it('ignores turning off the last map type, with a warning', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const control = new MapTypeControl();
        control.hybrid = false;
        control.roadmap = false;
        control.satellite = false;
        control.terrain = false;
        expect(control.terrain).toBe(true);
        expect(control.hasMapType(MapTypeId.TERRAIN)).toBe(true);
        expect(warn).toHaveBeenCalledTimes(1);
        warn.mockRestore();
    });

    it('lets the last map type go once another one is turned on', () => {
        const control = new MapTypeControl().setMapTypeIds([MapTypeId.TERRAIN]);
        control.roadmap = true;
        control.terrain = false;
        expect(control.terrain).toBe(false);
        expect(control.hasMapType(MapTypeId.TERRAIN)).toBe(false);
        expect(control.hasMapType(MapTypeId.ROADMAP)).toBe(true);
    });

    it('ignores an empty list in setMapTypeIds() the same way', () => {
        const control = new MapTypeControl().setMapTypeIds([MapTypeId.ROADMAP]);
        control.setMapTypeIds([]);
        expect(control.hasMapType(MapTypeId.ROADMAP)).toBe(true);
    });
});

describe('clone() copies the settings that only some controls have', () => {
    it('MapTypeControl map types and style', () => {
        const control = new MapTypeControl({
            mapTypeIds: [MapTypeId.ROADMAP, MapTypeId.SATELLITE],
            style: MapTypeControlStyle.DROPDOWN_MENU,
        });
        const copy = control.clone();
        expect(copy.hasMapType(MapTypeId.ROADMAP)).toBe(true);
        expect(copy.hasMapType(MapTypeId.SATELLITE)).toBe(true);
        expect(copy.hasMapType(MapTypeId.HYBRID)).toBe(false);
        expect(copy.hybrid).toBe(false);
        expect(copy.roadmap).toBe(true);
        expect(copy.style).toBe(MapTypeControlStyle.DROPDOWN_MENU);

        // The map type list is copied, not shared
        copy.terrain = true;
        expect(control.hasMapType(MapTypeId.TERRAIN)).toBe(false);
    });

    it('StreetViewControl sources', () => {
        const control = new StreetViewControl({ sources: StreetViewSource.OUTDOOR });
        const copy = control.clone();
        expect(copy.sources).toEqual([StreetViewSource.OUTDOOR]);
        expect(copy.sources).not.toBe(control.sources);
    });
});

describe('a control object given to more than one map', () => {
    beforeEach(() => {
        installGoogleMaps();
        const element = document.createElement('div');
        element.id = 'map1';
        document.body.appendChild(element);
    });

    afterEach(() => {
        uninstallGoogleMaps();
        document.body.innerHTML = '';
    });

    it.each(allControls)('is not changed when $key is set to a boolean on one map', ({ Cls, key }) => {
        const shared = new Cls(true);
        const map1 = new Map('#map1', { [key]: shared });
        const map2 = new Map('#map1', { [key]: shared });

        map1[key] = false;
        expect(map1[key].enabled).toBe(false);
        expect(shared.enabled).toBe(true);
        expect(map2[key]).toBe(shared);
        expect(map2[key].enabled).toBe(true);
    });

    it.each(allControls)('is not changed when setOptions() sets $key to a boolean', ({ Cls, key }) => {
        const shared = new Cls(true);
        const m = new Map('#map1', { [key]: shared });

        m.setOptions({ [key]: false });
        expect(m[key].enabled).toBe(false);
        expect(shared.enabled).toBe(true);
    });

    it('keeps the rest of its settings when a map turns it off', () => {
        const shared = new CameraControl({ position: ControlPosition.LEFT_TOP });
        const m = new Map('#map1', { cameraControl: shared });

        m.cameraControl = false;
        expect(m.cameraControl.position).toBe(ControlPosition.LEFT_TOP);
    });

    it('is left for Google to decide on a new map', () => {
        const m = new Map('#map1');
        expect(m.cameraControl.isEnabledSet()).toBe(false);
        expect(m.zoomControl.isEnabledSet()).toBe(false);

        m.zoomControl = true;
        expect(m.zoomControl.isEnabledSet()).toBe(true);
    });
});

describe('a plain options object for a control', () => {
    beforeEach(() => {
        installGoogleMaps();
        const element = document.createElement('div');
        element.id = 'map1';
        document.body.appendChild(element);
    });

    afterEach(() => {
        uninstallGoogleMaps();
        document.body.innerHTML = '';
    });

    it.each(allControls)('makes a $name from the map options', ({ Cls, key }) => {
        const m = new Map('#map1', { [key]: { enabled: false } });
        expect(m[key]).toBeInstanceOf(Cls);
        expect(m[key].enabled).toBe(false);
        expect(m[key].isEnabledSet()).toBe(true);
    });

    it.each(allControls)('makes a $name when it is assigned to $key', ({ Cls, key }) => {
        const m = new Map('#map1');
        m[key] = { enabled: true };
        expect(m[key]).toBeInstanceOf(Cls);
        expect(m[key].enabled).toBe(true);
    });

    it.each(allControls)('makes a $name through setOptions()', ({ Cls, key }) => {
        const m = new Map('#map1');
        m.setOptions({ [key]: { enabled: false } });
        expect(m[key]).toBeInstanceOf(Cls);
        expect(m[key].enabled).toBe(false);
    });

    it('uses every option, not only enabled', () => {
        const m = new Map('#map1', {
            mapTypeControl: { position: ControlPosition.LEFT_TOP, style: MapTypeControlStyle.DROPDOWN_MENU },
            streetViewControl: { sources: StreetViewSource.OUTDOOR },
        });
        m.zoomControl = { position: ControlPosition.RIGHT_CENTER };

        expect(m.mapTypeControl.position).toBe(ControlPosition.LEFT_TOP);
        expect(m.mapTypeControl.style).toBe(MapTypeControlStyle.DROPDOWN_MENU);
        expect(m.streetViewControl.sources).toEqual([StreetViewSource.OUTDOOR]);
        expect(m.zoomControl.position).toBe(ControlPosition.RIGHT_CENTER);
        // Only the options that were given are set. The rest are left to Google.
        expect(m.zoomControl.isEnabledSet()).toBe(false);
    });

    it('replaces the control rather than changing the one that was there', () => {
        const original = new ZoomControl({ position: ControlPosition.LEFT_TOP });
        const m = new Map('#map1', { zoomControl: original });

        m.zoomControl = { enabled: false };
        expect(m.zoomControl).not.toBe(original);
        expect(original.enabled).toBe(true);
        // A new control, so the position that the old one had isn't kept
        expect(m.zoomControl.position).toBe(ControlPosition.INLINE_END_BLOCK_END);
    });
});

describe('a control replaced while the map is being created', () => {
    beforeEach(() => {
        installGoogleMaps();
        document.body.innerHTML = '';
        vi.spyOn(loader(), 'load').mockResolvedValue(undefined as never);
        vi.spyOn(loader(), 'whenLoaded').mockResolvedValue(undefined as never);
    });

    afterEach(() => {
        vi.restoreAllMocks();
        uninstallGoogleMaps();
        document.body.innerHTML = '';
    });

    /**
     * Put a map element on the page that looks visible, so the map is created right away rather
     * than waiting on an IntersectionObserver
     *
     * @returns {HTMLElement}
     */
    const visibleMapElement = (): HTMLElement => {
        const element = document.createElement('div');
        element.id = 'map1';
        Object.defineProperty(element, 'offsetHeight', { value: 400 });
        Object.defineProperty(element, 'offsetWidth', { value: 400 });
        document.body.appendChild(element);
        return element;
    };

    it('passes the new control to the map once it exists', async () => {
        visibleMapElement();
        const m = new Map('#map1');
        // The zoom control is the last one added to the map options. Turning the camera control
        // off while it's being converted replaces the camera control after its options were made.
        vi.spyOn(m.zoomControl, 'toGoogle').mockImplementation(async () => {
            m.cameraControl = false;
            return {};
        });

        await m.show();

        const created = mapsStats.lastInstanceOf('Map');
        expect(created).toBeDefined();
        expect(mapsStats.callsTo('Map', 'constructor')[0].args[1].cameraControl).toBeUndefined();
        // Passed to the map after it was created
        await vi.waitFor(() => {
            expect(created.__values.cameraControl).toBe(false);
        });
    });

    it('leaves the controls alone when none were replaced', async () => {
        visibleMapElement();
        const m = new Map('#map1');

        await m.show();

        expect(mapsStats.callsTo('Map', 'setOptions')).toHaveLength(0);
    });
});
