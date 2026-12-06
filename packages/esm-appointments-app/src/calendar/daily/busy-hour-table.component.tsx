import React, { useMemo, useState } from 'react';
import { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
} from '@carbon/react';
import { ArrowLeft } from '@carbon/react/icons';
import { formatAMPM } from '../../helpers/functions';
import { type Appointment } from '../../types';
import { formatInCalendar, getCalendarFormat } from '../calendar-utils';
import { DEFAULT_STATUS_TAG_TYPE, STATUS_TAG_TYPES, formatHourLabel } from '../utils/calendar-colors';
import styles from './busy-hour-table.scss';

type TimeSortDirection = 'ASC' | 'DESC';

interface BusyHourTableProps {
  date: Dayjs;
  hour: number;
  appointments: Array<Appointment>;
  serviceColorMap?: Map<string, string>;
  onBack: () => void;
}

/**
 * Lists the appointments of one busy hour of the day view as a table, sorted by start time.
 */
const BusyHourTable: React.FC<BusyHourTableProps> = ({ date, hour, appointments, serviceColorMap, onBack }) => {
  const { t } = useTranslation();
  const { locale, calendar } = getCalendarFormat();
  const [timeSortDirection, setTimeSortDirection] = useState<TimeSortDirection>('ASC');

  const title = useMemo(() => {
    const dateLabel = formatInCalendar(
      new Date(date.format('YYYY-MM-DD') + 'T00:00:00'),
      { weekday: 'long', month: 'short', day: 'numeric' },
      locale,
      calendar,
    );
    return `${dateLabel} · ${formatHourLabel(hour)} – ${formatHourLabel((hour + 1) % 24)}`;
  }, [date, hour, locale, calendar]);

  const countLabel = t('busyHourAppointmentsCount', '{{count}} appointments', {
    count: appointments.length,
    defaultValue_one: '{{count}} appointment',
  });

  const sortedAppointments = useMemo(() => {
    const direction = timeSortDirection === 'ASC' ? 1 : -1;
    return [...appointments].sort((a, b) => direction * ((a.startDateTime ?? 0) - (b.startDateTime ?? 0)));
  }, [appointments, timeSortDirection]);

  const formatTime = (appointment: Appointment) => {
    if (appointment.startDateTime == null) return '--';
    const start = formatAMPM(new Date(appointment.startDateTime));
    return appointment.endDateTime == null ? start : `${start} – ${formatAMPM(new Date(appointment.endDateTime))}`;
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <Button kind="tertiary" size="sm" onClick={onBack} className={styles.backButton}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{t('backToDay', 'Back to day')}</span>
        </Button>
        <div>
          <h3 className={styles.title}>{title}</h3>
          <p className={styles.count}>{countLabel}</p>
        </div>
      </div>
      <TableContainer>
        <Table size="sm" useZebraStyles aria-label={`${title} · ${countLabel}`}>
          <TableHead>
            <TableRow>
              <TableHeader>{t('patient', 'Patient')}</TableHeader>
              <TableHeader
                isSortable
                isSortHeader
                sortDirection={timeSortDirection}
                onClick={() => setTimeSortDirection((direction) => (direction === 'ASC' ? 'DESC' : 'ASC'))}>
                {t('time', 'Time')}
              </TableHeader>
              <TableHeader>{t('provider', 'Provider')}</TableHeader>
              <TableHeader>{t('service', 'Service')}</TableHeader>
              <TableHeader>{t('status', 'Status')}</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {sortedAppointments.map((appointment) => (
              <TableRow key={appointment.uuid}>
                <TableCell>{appointment.patient?.name ?? '--'}</TableCell>
                <TableCell>{formatTime(appointment)}</TableCell>
                <TableCell>{appointment.providers?.[0]?.name ?? '--'}</TableCell>
                <TableCell>
                  <span className={styles.service}>
                    <span
                      className={styles.serviceSwatch}
                      style={{ backgroundColor: serviceColorMap?.get(appointment.service?.uuid ?? '') }}
                      aria-hidden="true"
                      data-testid={`service-swatch-${appointment.service?.uuid}`}
                    />
                    {appointment.service?.name ?? '--'}
                  </span>
                </TableCell>
                <TableCell>
                  <Tag
                    type={STATUS_TAG_TYPES[appointment.status] ?? DEFAULT_STATUS_TAG_TYPE}
                    size="sm"
                    data-testid="status-tag">
                    {t(appointment.status)}
                  </Tag>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </div>
  );
};

export default BusyHourTable;
