import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { useVisit } from './visit.resource';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <SWRConfig value={{ dedupingInterval: 0, provider: () => new Map() }}>{children}</SWRConfig>
);

describe('useVisit', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockReset();
    mockOpenmrsFetch.mockResolvedValue({ data: { uuid: 'visit-uuid', encounters: [] } } as FetchResponse);
  });

  it('requests the encounter and observation datetimes shown in the visit summary', async () => {
    renderHook(() => useVisit('visit-uuid'), { wrapper });

    await waitFor(() => expect(mockOpenmrsFetch).toHaveBeenCalled());

    const url = mockOpenmrsFetch.mock.calls[0][0] as string;
    expect(url).toContain('encounterDatetime');
    expect(url).toContain('obsDatetime');
  });
});
