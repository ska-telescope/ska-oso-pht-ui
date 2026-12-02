import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useOSDAPI } from './useOSDAPI';
import ObservatoryData from '@/utils/types/observatoryData';
import { SA_AA2 } from '@/utils/constants';
import { getCycles } from '@/services/api/proposalPreparation/osd';

const mockCapabilities: ObservatoryData['capabilities'] = {
  low: {
    basicCapabilities: {
      minElevationDeg: 15,
      maxElevationDeg: 90,
      minFrequencyHz: 50,
      maxFrequencyHz: 350,
      minCoarseChannel: 64,
      maxCoarseChannel: 447,
      coarseChannelWidthHz: 781250,
      numberOfChannelsPerCoarseChannel: {
        continuum: 1,
        zoom: 1,
        pst: 1,
        pss: 1
      }
    },
    subArrays: [
      {
        subArray: SA_AA2,
        numberStations: 256,
        numberSubstations: 64,
        maxBaselineKm: 65,
        availableBandwidthHz: 1000000,
        cbfModes: ['modeA'],
        numberZoomWindows: 4,
        numberZoomChannels: 1024,
        numberPssBeams: 8,
        numberPstBeams: 4,
        psBeamBandwidthHz: 500000,
        numberFsps: 2,
        channelWidthHz: 1000,
        numberBeams: 16,
        numberVlbiBeams: 2
      }
    ]
  },
  mid: {
    basicCapabilities: {
      minElevationDeg: 15,
      maxElevationDeg: 85,
      receiverInformation: [
        {
          rxId: 'B1',
          minFrequencyHz: 350,
          maxFrequencyHz: 1050
        }
      ]
    },
    subArrays: [
      {
        subArray: SA_AA2,
        availableReceivers: ['B1'],
        numberSkaDishes: 64,
        numberMeerkatDishes: 32,
        numberMeerkatPlusDishes: 16,
        numberChannels: 4096,
        maxBaselineKm: 150,
        availableBandwidthHz: 2000000,
        cbfModes: ['modeX'],
        numberZoomWindows: 6,
        numberZoomChannels: 2048,
        numberPssBeams: 12,
        numberPstBeams: 6,
        psBeamBandwidthHz: 1000000,
        numberFsps: 4,
        allowedChannelCountRangeMin: [1],
        allowedChannelWidthValues: [1000, 2000, 5000],
        allowedChannelCountRangeMax: [4096]
      }
    ]
  }
};

const mockObservatoryData: ObservatoryData = {
  capabilities: mockCapabilities,
  policies: [
    {
      cycleNumber: 42,
      cycleDescription: 'Cycle 42',
      cycleInformation: {
        cycleId: 'CYCLE-ID-2025',
        proposalOpen: '2025-09-01T08:00:00',
        proposalClose: '2025-09-30T12:00:00'
      },
      cyclePolicies: {
        maxDataProducts: 0,
        maxObservations: 0,
        maxTargets: 0,
        calibrationFactoryDefined: true,
        bands: [],
        low: [],
        mid: []
      },
      telescopeCapabilities: {
        mid: 'MID Telescope Description',
        low: 'LOW Telescope Description'
      },
      capabilities: mockCapabilities,
      type: ''
    }
  ]
};

vi.mock('@utils/storage/store', () => ({
  storageObject: {
    useStore: () => ({
      application: {
        content3: null
      },
      updateAppContent3: vi.fn()
    })
  }
}));

vi.mock('@/services/api/proposalPreparation/osd', () => ({
  getCycles: vi.fn(() => Promise.resolve({ data: mockObservatoryData }))
}));

describe('useOSDAPI hook', () => {
  it('fetches and returns observatory data', async () => {
    const mockErrorSetter = vi.fn();
    const { result } = renderHook(() => useOSDAPI(mockErrorSetter, true));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // await waitFor(() => {
    expect(result.current.osdData).not.toBeNull();
    expect(result.current.osdData?.policies[0]?.cycleNumber).toBe(42);
    expect(result.current.osdData?.capabilities?.low?.basicCapabilities?.minFrequencyHz).toBe(50);
    expect(mockErrorSetter).not.toHaveBeenCalled();
    // });
  });

  it('handles invalid response format', async () => {
    const mockErrorSetter = vi.fn();
    vi.mocked(getCycles).mockResolvedValueOnce({ data: { invalid: true } as any });

    const { result } = renderHook(() => useOSDAPI(mockErrorSetter, true));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.osdData).toBeNull();
    expect(mockErrorSetter).toHaveBeenCalledWith('Invalid observatory data format received.');
  });

  it('handles fetch error', async () => {
    const mockErrorSetter = vi.fn();
    vi.mocked(getCycles).mockRejectedValueOnce(new Error('Network error'));

    const { result } = renderHook(() => useOSDAPI(mockErrorSetter, true));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.osdData).toBeNull();
    expect(mockErrorSetter).toHaveBeenCalledWith('Network error');
  });

  it('passes on the error from the request', async () => {
    const mockErrorSetter = vi.fn();
    vi.mocked(getCycles).mockResolvedValueOnce({ error: 'Server not reachable' });

    const { result } = renderHook(() => useOSDAPI(mockErrorSetter, true));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.osdData).toBeNull();
    expect(mockErrorSetter).toHaveBeenCalledWith('Server not reachable');
  });
});
