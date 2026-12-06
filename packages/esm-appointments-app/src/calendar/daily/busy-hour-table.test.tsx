import React from 'react';
import { vi, describe, it, expect } from 'vitest';
import dayjs from 'dayjs';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '@testing-library/react';
import { type Appointment, AppointmentKind, AppointmentStatus } from '../../types';
import BusyHourTable from './busy-hour-table.component';

// The framework's test mock has no getDefaultCalendar; leaving it unset falls back to the Gregorian calendar
vi.mock('@openmrs/esm-framework', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getDefaultCalendar: vi.fn(),
}));

const outpatientServiceUuid = 'e2ec9cf0-ec38-4d2b-af6c-59c82fa30b90';
const hivServiceUuid = '53d58ff1-0c45-4e2e-9bd2-9cc826cb46e1';

const mockAppointment = (overrides: Partial<Appointment> = {}): Appointment => ({
  uuid: '3b4d4f2a-7c8d-4e1f-9a6b-5c8d2e1f4a7b',
  appointmentNumber: 'APT-0001',
  appointmentKind: AppointmentKind.SCHEDULED,
  comments: '',
  endDateTime: null,
  location: { uuid: 'b1a8b05e-3542-4037-bbd3-998ee9c40574', name: 'Inpatient Ward' },
  patient: { identifier: '100GEJ', name: 'John Wilson', uuid: '8673ee4f-e2ab-4077-ba55-4980f408773e' },
  provider: null,
  providers: [{ uuid: 'f9badd80-ab76-11e2-9e96-0800200c9a66', name: 'James Cook' }],
  recurring: false,
  service: {
    appointmentServiceId: 1,
    creatorName: 'Test Creator',
    description: 'Outpatient service',
    endTime: '17:00',
    initialAppointmentStatus: 'Scheduled',
    maxAppointmentsLimit: null,
    name: 'Outpatient',
    startTime: '08:00',
    uuid: outpatientServiceUuid,
  },
  startDateTime: new Date('2026-06-30T08:00:00').getTime(),
  dateAppointmentScheduled: null,
  status: AppointmentStatus.SCHEDULED,
  voided: false,
  extensions: {},
  teleconsultationLink: null,
  ...overrides,
});

const appointments = [
  mockAppointment({
    uuid: 'appointment-1',
    patient: { identifier: '100GEJ', name: 'John Wilson', uuid: 'patient-1' },
    startDateTime: new Date('2026-06-30T08:10:00').getTime(),
    endDateTime: new Date('2026-06-30T08:40:00').getTime(),
  }),
  mockAppointment({
    uuid: 'appointment-2',
    patient: { identifier: '100732HE', name: 'Jane Smith', uuid: 'patient-2' },
    providers: [],
    service: { ...mockAppointment().service, name: 'HIV Clinic', uuid: hivServiceUuid },
    startDateTime: new Date('2026-06-30T08:45:00').getTime(),
    status: AppointmentStatus.COMPLETED,
  }),
  mockAppointment({
    uuid: 'appointment-3',
    patient: { identifier: '100733HE', name: 'Amina Otieno', uuid: 'patient-3' },
    startDateTime: new Date('2026-06-30T08:25:00').getTime(),
    status: AppointmentStatus.MISSED,
  }),
];

const serviceColorMap = new Map([
  [outpatientServiceUuid, '#73A947'],
  [hivServiceUuid, '#1990DC'],
]);

function renderTable(onBack = vi.fn()) {
  render(
    <BusyHourTable
      date={dayjs('2026-06-30')}
      hour={8}
      appointments={appointments}
      serviceColorMap={serviceColorMap}
      onBack={onBack}
    />,
  );
  return { onBack };
}

function patientNamesInOrder() {
  const [, ...bodyRows] = screen.getAllByRole('row');
  return bodyRows.map((row) => within(row).getAllByRole('cell')[0].textContent);
}

describe('BusyHourTable', () => {
  it('shows the date, the hour and the number of appointments in the heading', () => {
    renderTable();

    expect(screen.getByRole('heading', { name: 'Tuesday, Jun 30 · 8 AM – 9 AM' })).toBeInTheDocument();
    expect(screen.getByText('3 appointments')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Tuesday, Jun 30 · 8 AM – 9 AM · 3 appointments' })).toBeInTheDocument();
  });

  it('uses the singular wording for a single appointment', () => {
    render(
      <BusyHourTable date={dayjs('2026-06-30')} hour={23} appointments={appointments.slice(0, 1)} onBack={vi.fn()} />,
    );

    expect(screen.getByRole('heading', { name: 'Tuesday, Jun 30 · 11 PM – 12 AM' })).toBeInTheDocument();
    expect(screen.getByText('1 appointment')).toBeInTheDocument();
  });

  it('lists every appointment with its patient, time, provider, service and status', () => {
    renderTable();

    // The sortable Time header also holds Carbon's hidden "Click to sort" text, so match each name by its end
    const columnHeaders = screen.getAllByRole('columnheader');
    expect(columnHeaders).toHaveLength(5);
    ['Patient', 'Time', 'Provider', 'Service', 'Status'].forEach((name, i) =>
      expect(columnHeaders[i]).toHaveTextContent(new RegExp(`${name}$`)),
    );
    expect(screen.getAllByRole('row')).toHaveLength(appointments.length + 1);

    const janeRow = screen.getByRole('row', { name: /Jane Smith/ });
    const janeCells = within(janeRow).getAllByRole('cell');
    expect(janeCells[0]).toHaveTextContent('Jane Smith');
    expect(janeCells[1]).toHaveTextContent(/^8:45 AM$/);
    expect(janeCells[2]).toHaveTextContent('--');
    expect(janeCells[3]).toHaveTextContent('HIV Clinic');
    expect(janeCells[4]).toHaveTextContent('Completed');

    const johnCells = within(screen.getByRole('row', { name: /John Wilson/ })).getAllByRole('cell');
    expect(johnCells[1]).toHaveTextContent('8:10 AM – 8:40 AM');
    expect(johnCells[2]).toHaveTextContent('James Cook');
    expect(johnCells[4]).toHaveTextContent('Scheduled');
  });

  it("shows each service's colour next to its name", () => {
    renderTable();

    const swatch = (patient: RegExp, serviceUuid: string) =>
      within(screen.getByRole('row', { name: patient })).getByTestId(`service-swatch-${serviceUuid}`);

    expect(swatch(/Jane Smith/, hivServiceUuid)).toHaveStyle({ backgroundColor: '#1990DC' });
    expect(swatch(/John Wilson/, outpatientServiceUuid)).toHaveStyle({ backgroundColor: '#73A947' });
  });

  it('shows each status as a coloured tag', () => {
    renderTable();

    const statusTag = (patient: RegExp) => within(screen.getByRole('row', { name: patient })).getByTestId('status-tag');

    expect(statusTag(/John Wilson/)).toHaveTextContent('Scheduled');
    expect(statusTag(/John Wilson/)).toHaveClass('cds--tag--blue');
    expect(statusTag(/Jane Smith/)).toHaveTextContent('Completed');
    expect(statusTag(/Jane Smith/)).toHaveClass('cds--tag--green');
    expect(statusTag(/Amina Otieno/)).toHaveTextContent('Missed');
    expect(statusTag(/Amina Otieno/)).toHaveClass('cds--tag--red');
  });

  it('lists the appointments earliest first and sorts them by time in both directions', async () => {
    const user = userEvent.setup();
    renderTable();

    const timeHeader = screen.getByRole('columnheader', { name: /time/i });
    expect(screen.queryByRole('button', { name: /patient/i })).not.toBeInTheDocument();
    expect(timeHeader).toHaveAttribute('aria-sort', 'ascending');
    expect(patientNamesInOrder()).toEqual(['John Wilson', 'Amina Otieno', 'Jane Smith']);

    await user.click(screen.getByRole('button', { name: /time/i }));
    expect(timeHeader).toHaveAttribute('aria-sort', 'descending');
    expect(patientNamesInOrder()).toEqual(['Jane Smith', 'Amina Otieno', 'John Wilson']);

    await user.click(screen.getByRole('button', { name: /time/i }));
    expect(timeHeader).toHaveAttribute('aria-sort', 'ascending');
    expect(patientNamesInOrder()).toEqual(['John Wilson', 'Amina Otieno', 'Jane Smith']);
  });

  it('calls onBack when Back to day is clicked', async () => {
    const user = userEvent.setup();
    const { onBack } = renderTable();

    await user.click(screen.getByRole('button', { name: /back to day/i }));

    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
