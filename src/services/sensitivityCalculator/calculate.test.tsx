import { afterEach, describe, expect, test, vi } from 'vitest';
import { AxiosError, CanceledError, InternalAxiosRequestConfig } from 'axios';
import { publicAxios } from '@/services/api/client';
import { BAND_1_STR, SA_AA2, SA_AA_STAR, SA_CUSTOM } from '@/utils/constants';
import {
  getObservationSchema,
  newSvObservation,
  OBSERVING_MODE,
  TELESCOPE,
  zoomChannelWidthHz,
  type ObservationValues
} from '@/models/proposals/observations';
import {
  newTarget,
  REFERENCE_COORDINATE_KIND,
  type TargetValues
} from '@/models/proposals/targets';
import { DATA_PRODUCT_KIND, type DataProductInput } from '@/models/proposals/dataProducts';
import { MockObservatoryDataFrontend } from '@/utils/osd/testing/mockObservatoryDataFrontend';
import {
  buildSensitivityRequest,
  getSensitivityDataProduct,
  SENS_CALC_MODE,
  sendSensitivityRequest,
  sensitivitySpectralResolutionKhz
} from './calculate';
import { SENS_CALC_ERROR_KIND } from './client';
import type { ContinuumResult, ZoomResult } from './types';

const OSD = MockObservatoryDataFrontend.capabilities;

// A valid target: the coordinates given, with a new target's other values
const target = (
  id: string,
  name: string,
  referenceCoordinate: TargetValues['referenceCoordinate']
): TargetValues =>
  ({
    ...newTarget(id, referenceCoordinate.kind),
    name,
    referenceCoordinate
  }) as TargetValues;

const ICRS_TARGET = target('target-1', 'M1', {
  kind: REFERENCE_COORDINATE_KIND.ICRS,
  raStr: '05:34:31.94',
  decStr: '+22:00:52.2'
});

const GALACTIC_TARGET = target('target-2', 'Galactic', {
  kind: REFERENCE_COORDINATE_KIND.GALACTIC,
  l: 10,
  b: 5
});

const SSO_TARGET = target('target-3', 'Mars', {
  kind: REFERENCE_COORDINATE_KIND.SPECIAL,
  name: 'Mars'
});

const imageDataProduct = (overrides: Record<string, unknown> = {}): DataProductInput =>
  ({
    id: 'dp-1',
    observationId: 'obs-1',
    kind: DATA_PRODUCT_KIND.CONTINUUM_IMAGE,
    imageSize: { value: 2.2, unit: 'deg' },
    pixelSize: { value: 1, unit: 'deg' },
    weighting: { type: 'natural' },
    taper: 0,
    channelsOut: 40,
    polarisations: ['I'],
    ...overrides
  }) as DataProductInput;

const VISIBILITIES: DataProductInput = {
  id: 'dp-2',
  observationId: 'obs-1',
  kind: DATA_PRODUCT_KIND.CONTINUUM_VISIBILITIES,
  timeAveragingS: 3.4,
  frequencyAveragingKhz: 21.7
};

// The SV defaults: LOW AA2 at 199.609375 MHz (200 MHz for spectral line), for 1 h at 15 degrees
const svObservation = (mode: ObservationValues['observingMode']) =>
  getObservationSchema().parse({ ...newSvObservation(mode, 15), id: 'obs-1' });
const LOW_CONTINUUM = svObservation(OBSERVING_MODE.CONTINUUM);
// 1000 channels of zoom factor 8
const LOW_ZOOM = svObservation(OBSERVING_MODE.SPECTRAL);
const LOW_PST = svObservation(OBSERVING_MODE.PST);

const MID_CONTINUUM = {
  id: 'obs-mid',
  groupId: null,
  telescope: TELESCOPE.MID,
  subarray: SA_AA_STAR,
  observingBand: BAND_1_STR,
  weather: 5,
  elevation: 45,
  numberOfSubBands: 1,
  integrationTime: { value: 1, unit: 'h' },
  centralFrequency: { value: 797.5, unit: 'MHz' },
  observingMode: OBSERVING_MODE.CONTINUUM,
  bandwidth: { value: 400, unit: 'MHz' }
} as ObservationValues;

// 1000 channels of zoom factor 7, 13.44 kHz
const MID_ZOOM = {
  ...MID_CONTINUUM,
  observingMode: OBSERVING_MODE.SPECTRAL,
  bandwidth: { value: 13.44, unit: 'MHz' },
  zoomFactor: 7,
  zoomChannels: 1000
} as ObservationValues;

const quantity = (value: number, unit = 'uJy / beam') => ({ value, unit });
const beam = { beam_maj: quantity(1, 'arcsec'), beam_min: quantity(2, 'arcsec') };

const SPECTRAL_RESULT: ZoomResult = {
  weighted_spectral_sensitivity: quantity(6),
  spectral_confusion_noise: quantity(7),
  total_spectral_sensitivity: quantity(8),
  spectral_synthesized_beam_size: beam,
  spectral_surface_brightness_sensitivity: quantity(9, 'K')
};

const CONTINUUM_RESULT: ContinuumResult = {
  ...SPECTRAL_RESULT,
  weighted_continuum_sensitivity: quantity(1),
  continuum_confusion_noise: quantity(2),
  total_continuum_sensitivity: quantity(3),
  continuum_synthesized_beam_size: beam,
  continuum_surface_brightness_sensitivity: quantity(4, 'K')
};

const continuumResponse = { data: [{ transformed_result: CONTINUUM_RESULT }] };
const zoomResponse = { data: [{ transformed_result: [SPECTRAL_RESULT] }] };

const mockPost = (response: unknown) => vi.spyOn(publicAxios, 'post').mockResolvedValue(response);

/** The request for an observation, target and data product the calculator supports. */
const build = (
  observation: ObservationValues,
  target: TargetValues,
  dataProduct: DataProductInput
) => {
  const request = buildSensitivityRequest(observation, target, dataProduct, OSD);
  if (!request) throw new Error('Expected a sensitivity request');
  return request;
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('buildSensitivityRequest', () => {
  test('LOW continuum', () => {
    const request = build(LOW_CONTINUUM, ICRS_TARGET, imageDataProduct());

    expect(request.mode).toBe(SENS_CALC_MODE.CONTINUUM);
    expect(request.path).toBe('low/continuum/calculate');
    expect(request.body).toEqual({
      subarray_configuration: 'LOW_AA2_all',
      weighting_mode: 'natural',
      integration_time_h: 1,
      elevation_limit: 15,
      freq_centre_mhz: 199.609375,
      bandwidth_mhz: 150,
      // 150 MHz is 27648 channels of 5.43 kHz, averaged over 40 output channels
      spectral_averaging_factor: 691,
      n_subbands: 1,
      reference_coordinates: [{ kind: 'icrs', ra_str: '05:34:31.94', dec_str: '+22:00:52.2' }]
    });
  });

  test('LOW zoom', () => {
    const request = build(LOW_ZOOM, ICRS_TARGET, imageDataProduct());

    expect(request.mode).toBe(SENS_CALC_MODE.ZOOM);
    expect(request.path).toBe('low/zoom/calculate');
    expect(request.body).toEqual({
      subarray_configuration: 'LOW_AA2_all',
      weighting_mode: 'natural',
      integration_time_h: 1,
      elevation_limit: 15,
      freq_centres_mhz: [200],
      // The exact width of a zoom channel, not the 1808.45 Hz the PDM's text rounds it to
      spectral_resolutions_hz: [zoomChannelWidthHz(TELESCOPE.LOW, 8)],
      total_bandwidths_khz: [zoomChannelWidthHz(TELESCOPE.LOW, 8)],
      reference_coordinates: [{ kind: 'icrs', ra_str: '05:34:31.94', dec_str: '+22:00:52.2' }]
    });
  });

  test('MID continuum', () => {
    const request = build(MID_CONTINUUM, ICRS_TARGET, imageDataProduct({ taper: 0.25 }));

    expect(request.mode).toBe(SENS_CALC_MODE.CONTINUUM);
    expect(request.path).toBe('mid/continuum/calculate');
    expect(request.body).toEqual({
      subarray_configuration: 'AA*',
      weighting_mode: 'natural',
      rx_band: 'Band 1',
      integration_time_s: 3600,
      taper: 0.25,
      el: 45,
      freq_centre_hz: 797500000,
      bandwidth_hz: 400000000,
      spectral_averaging_factor: 1,
      n_subbands: 1,
      reference_coordinates: [{ kind: 'icrs', ra_str: '05:34:31.94', dec_str: '+22:00:52.2' }]
    });
  });

  test('MID zoom', () => {
    const request = build(MID_ZOOM, ICRS_TARGET, imageDataProduct());

    expect(request.mode).toBe(SENS_CALC_MODE.ZOOM);
    expect(request.path).toBe('mid/zoom/calculate');
    expect(request.body).toEqual({
      subarray_configuration: 'AA*',
      weighting_mode: 'natural',
      rx_band: 'Band 1',
      integration_time_s: 3600,
      taper: 0,
      el: 45,
      freq_centres_hz: [797500000],
      spectral_resolutions_hz: [13440],
      total_bandwidths_hz: [13440000],
      reference_coordinates: [{ kind: 'icrs', ra_str: '05:34:31.94', dec_str: '+22:00:52.2' }]
    });
  });

  test('a galactic target is sent as l and b', () => {
    const request = build(LOW_CONTINUUM, GALACTIC_TARGET, imageDataProduct());

    expect(request.body).toMatchObject({
      reference_coordinates: [{ kind: 'galactic', l: 10, b: 5 }]
    });
  });

  test('robustness is only sent with Briggs weighting', () => {
    const request = build(
      LOW_CONTINUUM,
      ICRS_TARGET,
      imageDataProduct({ weighting: { type: 'briggs', robust: -1 } })
    );

    expect(request.body).toMatchObject({ weighting_mode: 'robust', robustness: -1 });
  });

  test.each([
    { telescope: 'LOW', observation: LOW_CONTINUUM, subarray: SA_AA2, name: 'LOW_AA2_all' },
    { telescope: 'LOW', observation: LOW_CONTINUUM, subarray: SA_AA_STAR, name: 'LOW_AAstar_all' },
    { telescope: 'MID', observation: MID_CONTINUUM, subarray: SA_AA2, name: 'AA2' },
    { telescope: 'MID', observation: MID_CONTINUUM, subarray: SA_AA_STAR, name: 'AA*' }
  ])('sends $name for a $telescope $subarray subarray', ({ observation, subarray, name }) => {
    const request = build(
      { ...observation, subarray } as ObservationValues,
      ICRS_TARGET,
      imageDataProduct()
    );

    expect(request.body).toMatchObject({ subarray_configuration: name });
  });

  test('a custom LOW subarray sends the number of stations', () => {
    const request = build(
      { ...LOW_CONTINUUM, subarray: SA_CUSTOM, numberOfStations: 100 } as ObservationValues,
      ICRS_TARGET,
      imageDataProduct()
    );

    expect(request.body).toMatchObject({ num_stations: 100 });
    expect(request.body).not.toHaveProperty('subarray_configuration');
  });

  test('a custom MID subarray sends the antenna numbers', () => {
    const request = build(
      {
        ...MID_CONTINUUM,
        subarray: SA_CUSTOM,
        number15mAntennas: 10,
        number13mAntennas: 4
      } as ObservationValues,
      ICRS_TARGET,
      imageDataProduct()
    );

    expect(request.body).toMatchObject({ n_ska: 10, n_meer: 4 });
    expect(request.body).not.toHaveProperty('subarray_configuration');
  });

  test('the combined mode uses the continuum endpoint', () => {
    const request = build(
      { ...LOW_CONTINUUM, observingMode: OBSERVING_MODE.CONTINUUM_SPECTRAL } as ObservationValues,
      ICRS_TARGET,
      imageDataProduct({ kind: DATA_PRODUCT_KIND.CONTINUUM_SPECTRAL_IMAGE, channelsOut: 4000 })
    );

    expect(request.mode).toBe(SENS_CALC_MODE.CONTINUUM);
    expect(request.path).toBe('low/continuum/calculate');
    expect(request.body).toMatchObject({ bandwidth_mhz: 150, spectral_averaging_factor: 6 });
  });

  test('continuum visibilities average over the default number of channels', () => {
    const request = build(LOW_CONTINUUM, ICRS_TARGET, VISIBILITIES);

    // 27648 channels / CHANNELS_OUT_DEFAULT (10)
    expect(request.body).toMatchObject({ spectral_averaging_factor: 2764 });
  });

  test('averages a whole number of channels per output channel exactly', () => {
    const request = build(LOW_CONTINUUM, ICRS_TARGET, imageDataProduct({ channelsOut: 32 }));

    // 27648 channels / 32
    expect(request.body).toMatchObject({ spectral_averaging_factor: 864 });
  });

  test.each([
    {
      name: 'an SSO target',
      observation: LOW_CONTINUUM,
      target: SSO_TARGET
    },
    {
      name: 'a PST observation',
      observation: LOW_PST,
      target: ICRS_TARGET
    }
  ])('builds no request for $name', ({ observation, target }) => {
    expect(buildSensitivityRequest(observation, target, imageDataProduct(), OSD)).toBeNull();
  });

  test('builds no LOW continuum request while the OSD is not loaded', () => {
    expect(buildSensitivityRequest(LOW_CONTINUUM, ICRS_TARGET, imageDataProduct(), {})).toBeNull();
  });
});

describe('getSensitivityDataProduct', () => {
  const IMAGES = imageDataProduct();
  // Another observation's images data product, which must never be used
  const OTHER_IMAGES = imageDataProduct({ id: 'dp-3', observationId: 'x' });

  test('gives the linked images data product', () => {
    expect(getSensitivityDataProduct('obs-1', 'dp-1', [VISIBILITIES, IMAGES])).toBe(IMAGES);
  });

  test("gives the observation's images data product for linked visibilities", () => {
    expect(getSensitivityDataProduct('obs-1', 'dp-2', [OTHER_IMAGES, VISIBILITIES, IMAGES])).toBe(
      IMAGES
    );
  });

  test('gives linked visibilities when the observation has no images data product', () => {
    expect(getSensitivityDataProduct('obs-1', 'dp-2', [OTHER_IMAGES, VISIBILITIES])).toBe(
      VISIBILITIES
    );
  });

  test('gives nothing when the linked data product does not exist', () => {
    expect(getSensitivityDataProduct('obs-1', 'missing', [IMAGES])).toBeUndefined();
  });
});

describe('sensitivitySpectralResolutionKhz', () => {
  test('is the LOW continuum channels averaged into the output channels', () => {
    // 691 channels of 5.43 kHz, as in the LOW continuum request
    expect(sensitivitySpectralResolutionKhz(LOW_CONTINUUM, imageDataProduct(), OSD)).toBeCloseTo(
      691 * ((1e3 * 400) / 512 / 144),
      9
    );
  });

  test('uses the same averaging as the LOW continuum request', () => {
    expect(
      sensitivitySpectralResolutionKhz(LOW_CONTINUUM, imageDataProduct({ channelsOut: 32 }), OSD)
    ).toBeCloseTo(864 * ((1e3 * 400) / 512 / 144), 9);
  });

  test('is a MID channel for MID continuum', () => {
    expect(sensitivitySpectralResolutionKhz(MID_CONTINUUM, imageDataProduct(), OSD)).toBe(13.44);
  });

  test('is the exact width of a zoom channel for spectral line', () => {
    expect(sensitivitySpectralResolutionKhz(LOW_ZOOM, imageDataProduct(), OSD)).toBe(
      zoomChannelWidthHz(TELESCOPE.LOW, 8) / 1e3
    );
  });

  test('is none for PST, which is not calculated', () => {
    expect(sensitivitySpectralResolutionKhz(LOW_PST, imageDataProduct(), OSD)).toBeNull();
  });

  test('is none for LOW continuum while the OSD is not loaded', () => {
    expect(sensitivitySpectralResolutionKhz(LOW_CONTINUUM, imageDataProduct(), {})).toBeNull();
  });
});

describe('sendSensitivityRequest', () => {
  test('sends the request to its path, with the abort signal', async () => {
    const post = mockPost(continuumResponse);
    const controller = new AbortController();
    const request = build(LOW_CONTINUUM, ICRS_TARGET, imageDataProduct());

    await sendSensitivityRequest(request, { signal: controller.signal });

    expect(post).toHaveBeenCalledTimes(1);
    const [url, body, options] = post.mock.calls[0];
    expect(url).toMatch(/low\/continuum\/calculate$/);
    expect(body).toEqual(request.body);
    expect(options).toEqual({ signal: controller.signal });
  });

  test('returns the continuum results', async () => {
    mockPost(continuumResponse);

    const response = await sendSensitivityRequest(
      build(LOW_CONTINUUM, ICRS_TARGET, imageDataProduct())
    );

    expect(response).toEqual({ ok: true, data: CONTINUUM_RESULT });
  });

  test('returns the results of the zoom window', async () => {
    mockPost(zoomResponse);

    const response = await sendSensitivityRequest(build(LOW_ZOOM, ICRS_TARGET, imageDataProduct()));

    expect(response).toEqual({ ok: true, data: SPECTRAL_RESULT });
  });
});

describe('sendSensitivityRequest errors', () => {
  const calculate = () =>
    sendSensitivityRequest(build(LOW_CONTINUUM, ICRS_TARGET, imageDataProduct()));

  const responseError = (status: number, data: unknown) =>
    new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
      status,
      statusText: '',
      data,
      headers: {},
      config: {} as InternalAxiosRequestConfig
    });

  test("uses the calculator's own title and detail", async () => {
    vi.spyOn(publicAxios, 'post').mockRejectedValue(
      responseError(400, {
        title: 'Validation Error',
        detail: 'Maximum bandwidth (150 MHz) for this subarray has been exceeded.'
      })
    );

    expect(await calculate()).toEqual({
      ok: false,
      kind: SENS_CALC_ERROR_KIND.FAILED,
      title: 'Validation Error',
      detail: 'Maximum bandwidth (150 MHz) for this subarray has been exceeded.'
    });
  });

  test('falls back to the request error when the body is not from the calculator', async () => {
    vi.spyOn(publicAxios, 'post').mockRejectedValue(responseError(502, '<html>Bad Gateway</html>'));

    expect(await calculate()).toEqual({
      ok: false,
      kind: SENS_CALC_ERROR_KIND.FAILED,
      title: 'Sensitivity Calculator Error',
      detail: 'Request failed'
    });
  });

  test('falls back to the request error when there is no response', async () => {
    vi.spyOn(publicAxios, 'post').mockRejectedValue(new AxiosError('Network Error'));

    expect(await calculate()).toEqual({
      ok: false,
      kind: SENS_CALC_ERROR_KIND.FAILED,
      title: 'Sensitivity Calculator Error',
      detail: 'Network Error'
    });
  });

  test('reports a canceled request as aborted', async () => {
    vi.spyOn(publicAxios, 'post').mockRejectedValue(new CanceledError());

    expect(await calculate()).toMatchObject({
      ok: false,
      kind: SENS_CALC_ERROR_KIND.ABORTED
    });
  });
});
