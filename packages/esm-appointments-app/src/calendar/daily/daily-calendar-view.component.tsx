import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, Tag, InlineLoading } from '@carbon/react';
import { ArrowRight } from '@carbon/react/icons';
import { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { formatAMPM } from '../../helpers/functions';
import { type Appointment } from '../../types';
import { useAppointmentsByDate } from '../../hooks/useAppointmentsByDate';
import { STATUS_TAG_TYPES, DEFAULT_STATUS_TAG_TYPE, CALENDAR_HOURS, formatHourLabel } from '../utils/calendar-colors';
import BusyHourTable from './busy-hour-table.component';
import styles from './daily-calendar-view.scss';

/** An hour with more appointments than this can be opened as a table. */
export const BUSY_HOUR_THRESHOLD = 4;

/** The element that scrolls the day view: the app shell's container in O3, otherwise the page. */
function getScrollParent(element: HTMLElement): Element | null {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (parent.scrollHeight > parent.clientHeight && /auto|scroll/.test(getComputedStyle(parent).overflowY)) {
      return parent;
    }
  }
  return document.scrollingElement;
}

interface DailyCalendarViewProps {
  calendarSelectedDate: Dayjs;
  serviceColorMap?: Map<string, string>;
}

const DailyCalendarView: React.FC<DailyCalendarViewProps> = ({ calendarSelectedDate, serviceColorMap }) => {
  const { t } = useTranslation();
  const isoDate = calendarSelectedDate.format('YYYY-MM-DD');
  const { appointments, isLoading } = useAppointmentsByDate(isoDate);
  const [openTable, setOpenTable] = useState<{ isoDate: string; hour: number } | null>(null);
  const openTableButtons = useRef(new Map<number, HTMLButtonElement>());
  // Where the "Open in table" button was on screen when the table was opened, so "Back to day" can return there
  const returnPoint = useRef<{ hour: number; top: number } | null>(null);

  const hourSlots = useMemo(
    () =>
      CALENDAR_HOURS.map((hr) => ({
        hr,
        appts: appointments.filter((a) => {
          if (a.startDateTime == null) return false;
          return new Date(a.startDateTime).getHours() === hr;
        }),
      })).filter((s) => s.appts.length > 0),
    [appointments],
  );

  const tableHour = openTable?.isoDate === isoDate ? openTable.hour : null;

  // After "Back to day", scroll the hour back to where it was and put focus back on its button
  useLayoutEffect(() => {
    if (tableHour !== null || returnPoint.current === null) {
      return;
    }
    const { hour, top } = returnPoint.current;
    returnPoint.current = null;
    const button = openTableButtons.current.get(hour);
    if (button) {
      const scrollParent = getScrollParent(button);
      if (scrollParent) {
        scrollParent.scrollTop += button.getBoundingClientRect().top - top;
      }
      button.focus({ preventScroll: true });
    }
  }, [tableHour]);

  if (isLoading) {
    return (
      <div className={styles.container}>
        <InlineLoading description={t('loadingAppointments', 'Loading appointments…')} />
      </div>
    );
  }

  if (tableHour !== null) {
    return (
      <BusyHourTable
        date={calendarSelectedDate}
        hour={tableHour}
        appointments={hourSlots.find((s) => s.hr === tableHour)?.appts ?? []}
        serviceColorMap={serviceColorMap}
        onBack={() => setOpenTable(null)}
      />
    );
  }

  return (
    <div className={styles.container}>
      {appointments.length === 0 && (
        <div className={styles.heading}>
          <p className={styles.subtitle}>{t('noAppointments', 'No appointments scheduled')}</p>
        </div>
      )}
      {hourSlots.map(({ hr, appts }) => (
        <div key={hr} className={styles.hourRow}>
          <div className={styles.hourLabel} id={`hour-label-${hr}`}>
            {formatHourLabel(hr)}
          </div>
          <div className={styles.hourSlot}>
            {appts.length > BUSY_HOUR_THRESHOLD && (
              <div className={styles.hourActions}>
                <Button
                  ref={(button: HTMLButtonElement | null) => {
                    if (button) openTableButtons.current.set(hr, button);
                    else openTableButtons.current.delete(hr);
                  }}
                  kind="ghost"
                  size="sm"
                  renderIcon={ArrowRight}
                  aria-describedby={`hour-label-${hr}`}
                  onClick={(event: React.MouseEvent<HTMLButtonElement>) => {
                    returnPoint.current = { hour: hr, top: event.currentTarget.getBoundingClientRect().top };
                    setOpenTable({ isoDate, hour: hr });
                  }}>
                  {t('openInTable', 'Open in table')}
                </Button>
              </div>
            )}
            {appts.map((a) => (
              <DailyCard key={a.uuid} appointment={a} serviceColorMap={serviceColorMap} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

const DailyCard: React.FC<{ appointment: Appointment; serviceColorMap?: Map<string, string> }> = ({
  appointment,
  serviceColorMap,
}) => {
  const color = serviceColorMap?.get(appointment.service?.uuid ?? '');
  const tagType = STATUS_TAG_TYPES[appointment.status] ?? DEFAULT_STATUS_TAG_TYPE;
  const time = useMemo(() => {
    if (appointment.startDateTime == null) return '—';
    return formatAMPM(new Date(appointment.startDateTime));
  }, [appointment.startDateTime]);

  return (
    <div className={styles.card} style={{ borderLeftColor: color }}>
      <span className={styles.cardTime}>{time}</span>
      <div className={styles.cardDetails}>
        <div className={styles.cardName}>{appointment.patient?.name ?? '—'}</div>
        <div className={styles.cardService} style={{ color }}>
          {appointment.service.name}
        </div>
      </div>
      <Tag type={tagType} size="sm">
        {appointment.status}
      </Tag>
    </div>
  );
};

export default DailyCalendarView;
