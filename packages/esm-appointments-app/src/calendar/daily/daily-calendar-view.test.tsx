import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { renderWithSwr } from 'tools';
import { type Appointment, AppointmentStatus, AppointmentKind } from '../../types';
import DailyCalendarView, { BUSY_HOUR_THRESHOLD } from './daily-calendar-view.component';

// The framework's test mock has no getDefaultCalendar; leaving it unset falls back to the Gregorian calendar
vi.mock('@openmrs/esm-framework', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getDefaultCalendar: vi.fn(),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
  }),
}));

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const defaultProps = {
  calendarSelectedDate: dayjs('2026-06-09'),
};

const mockAppointment = (overrides: Partial<Appointment> = {}): Appointment => ({
  uuid: '3b4d4f2a-7c8d-4e1f-9a6b-5c8d2e1f4a7b',
  appointmentNumber: 'APT-0001',
  appointmentKind: AppointmentKind.SCHEDULED,
  comments: '',
  endDateTime: new Date('2026-06-09T09:15:00').getTime(),
  location: { uuid: 'b1a8b05e-3542-4037-bbd3-998ee9c40574', name: 'Inpatient Ward' },
  patient: {
    identifier: '100GEJ',
    name: 'John Wilson',
    uuid: '8673ee4f-e2ab-4077-ba55-4980f408773e',
  },
  provider: { uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66', display: 'doctor - James Cook' },
  providers: [{ uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66' }],
  recurring: false,
  service: {
    appointmentServiceId: 1,
    creatorName: 'Test Creator',
    description: 'Outpatient service',
    durationMins: 15,
    endTime: '17:00',
    initialAppointmentStatus: 'Scheduled',
    maxAppointmentsLimit: null,
    name: 'Outpatient',
    startTime: '08:00',
    uuid: 'e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90',
  },
  startDateTime: new Date('2026-06-09T09:00:00').getTime(),
  dateAppointmentScheduled: new Date('2026-06-09T00:00:00.000Z').getTime(),
  status: AppointmentStatus.SCHEDULED,
  voided: false,
  extensions: {},
  teleconsultationLink: null,
  ...overrides,
});

describe('DailyCalendarView', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockReset();
  });

  it('shows loading spinner while fetching', () => {
    mockOpenmrsFetch.mockReturnValue(new Promise(() => {}));
    renderWithSwr(<DailyCalendarView {...defaultProps} />);
    expect(screen.getByText(/Loading appointments/i)).toBeInTheDocument();
  });

  it('shows empty state when no appointments', async () => {
    mockOpenmrsFetch.mockResolvedValue({ data: [] } as FetchResponse);
    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByText(/No appointments scheduled/i)).toBeInTheDocument();
    });
  });

  it('renders hour labels only for hours with appointments', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          uuid: '3b4d4f2a-7c8d-4e1f-9a6b-5c8d2e1f4a7b',
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        }),
        mockAppointment({
          uuid: '5c6e8f1b-9a2d-4c3f-8b7a-1d2e3f4a5b6c',
          startDateTime: new Date('2026-06-09T14:00:00').getTime(),
        }),
      ],
    } as FetchResponse);
    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await screen.findByText('9 AM');
    await screen.findByText('2 PM');
    await waitFor(() => expect(screen.queryByText('10 AM')).not.toBeInTheDocument());
  });

  it('renders appointment card with patient name, service, time, and status', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          service: { ...mockAppointment().service, name: 'HIV Clinic' },
          startDateTime: new Date('2026-06-09T14:30:00').getTime(),
        }),
      ],
    } as FetchResponse);
    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await screen.findByText('John Wilson');
    await screen.findByText('HIV Clinic');
    await screen.findByText('2:30 PM');
    await screen.findByText('Scheduled');
  });

  it('renders multiple appointments in the same hour slot', async () => {
    mockOpenmrsFetch.mockResolvedValue({
      data: [
        mockAppointment({
          patient: { identifier: '100GEJ', name: 'John Wilson', uuid: '8673ee4f-e2ab-4077-ba55-4980f408773e' },
          startDateTime: new Date('2026-06-09T09:00:00').getTime(),
        }),
        mockAppointment({
          patient: { identifier: '100732HE', name: 'Jane Smith', uuid: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' },
          startDateTime: new Date('2026-06-09T09:30:00').getTime(),
        }),
      ],
    } as FetchResponse);
    renderWithSwr(<DailyCalendarView {...defaultProps} />);

    await screen.findByText('John Wilson');
    await screen.findByText('Jane Smith');
  });

  describe('busy hours', () => {
    const appointmentsAt = (time: string, count: number, namePrefix: string) =>
      Array.from({ length: count }, (_, i) =>
        mockAppointment({
          uuid: `${namePrefix}-${i}`,
          patient: {
            identifier: `ID-${namePrefix}-${i}`,
            name: `${namePrefix} patient ${i + 1}`,
            uuid: `${namePrefix}-${i}`,
          },
          startDateTime: new Date(`2026-06-09T${time}`).getTime() + i * 5 * 60 * 1000,
        }),
      );

    const busyHour = appointmentsAt('09:00:00', BUSY_HOUR_THRESHOLD + 1, 'Morning');
    const quietHour = appointmentsAt('14:00:00', BUSY_HOUR_THRESHOLD, 'Afternoon');

    beforeEach(() => {
      mockOpenmrsFetch.mockResolvedValue({ data: [...busyHour, ...quietHour] } as FetchResponse);
    });

    it(`offers a table only for hours with more than ${BUSY_HOUR_THRESHOLD} appointments`, async () => {
      renderWithSwr(<DailyCalendarView {...defaultProps} />);

      const openInTable = await screen.findAllByRole('button', { name: /open in table/i });
      expect(openInTable).toHaveLength(1);
      expect(openInTable[0]).toHaveAccessibleDescription('9 AM');
    });

    it("opens a table listing exactly that hour's appointments", async () => {
      const user = userEvent.setup();
      renderWithSwr(<DailyCalendarView {...defaultProps} />);

      await user.click(await screen.findByRole('button', { name: /open in table/i }));

      const table = screen.getByRole('table');
      expect(within(table).getAllByRole('row')).toHaveLength(busyHour.length + 1);
      busyHour.forEach(({ patient }) => expect(within(table).getByText(patient.name)).toBeInTheDocument());
      expect(within(table).queryByText(/Afternoon patient/)).not.toBeInTheDocument();
      expect(screen.queryByText('2 PM')).not.toBeInTheDocument();
    });

    it('returns to the same day and puts focus back on the hour when Back to day is clicked', async () => {
      const user = userEvent.setup();
      renderWithSwr(<DailyCalendarView {...defaultProps} />);

      await user.click(await screen.findByRole('button', { name: /open in table/i }));
      await user.click(screen.getByRole('button', { name: /back to day/i }));

      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      expect(screen.getByText('9 AM')).toBeInTheDocument();
      expect(screen.getByText('2 PM')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /open in table/i })).toHaveFocus();
      expect(mockOpenmrsFetch.mock.calls.every(([url]) => String(url).includes('2026-06-09'))).toBe(true);
    });

    it('scrolls the hour back to where it was on screen when Back to day is clicked', async () => {
      const user = userEvent.setup();
      renderWithSwr(<DailyCalendarView {...defaultProps} />);
      const scrollTopSetter = vi.spyOn(document.scrollingElement, 'scrollTop', 'set');

      // The button is 120px from the top of the screen when the table is opened...
      const openInTable = await screen.findByRole('button', { name: /open in table/i });
      vi.spyOn(openInTable, 'getBoundingClientRect').mockReturnValue({ top: 120 } as DOMRect);
      await user.click(openInTable);

      // ...and 400px down once the day is back, because the shorter table reset the scroll position
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 400 } as DOMRect);
      await user.click(screen.getByRole('button', { name: /back to day/i }));

      expect(scrollTopSetter).toHaveBeenCalledWith(280);
    });

    it('closes the table when another day is selected', async () => {
      const user = userEvent.setup();
      const { rerender } = renderWithSwr(<DailyCalendarView {...defaultProps} />);

      await user.click(await screen.findByRole('button', { name: /open in table/i }));
      expect(screen.getByRole('table')).toBeInTheDocument();

      rerender(<DailyCalendarView calendarSelectedDate={dayjs('2026-06-10')} />);

      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });
  });
});
