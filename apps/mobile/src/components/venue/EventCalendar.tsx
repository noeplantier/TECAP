import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { dayKey, monthGrid, MONTH_NAMES } from '../../lib/agenda';
import { colors, radius, spacing, touch, typography } from '../../theme';

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'] as const;

/**
 * A month of days with a dot where an event is listed. Tapping a day picks it; tapping it again
 * releases it.
 */
export function EventCalendar({
  eventDays,
  selectedDay,
  onSelectDay,
  now = new Date(),
}: {
  eventDays: ReadonlySet<string>;
  selectedDay: string | null;
  onSelectDay: (day: string | null) => void;
  now?: Date;
}) {
  const [cursor, setCursor] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const weeks = monthGrid(cursor.year, cursor.month);
  const today = dayKey(now);
  const shift = (delta: number) =>
    setCursor((current) => {
      const next = new Date(current.year, current.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });

  return (
    <View style={styles.wrap} testID='event-calendar'>
      <View style={styles.head}>
        <Pressable
          onPress={() => shift(-1)}
          accessibilityRole='button'
          accessibilityLabel='Mois précédent'
          style={styles.nav}
          testID='calendar-prev'
        >
          <Text style={styles.navText}>‹</Text>
        </Pressable>
        <Text style={styles.month} accessibilityRole='header' testID='calendar-month'>
          {MONTH_NAMES[cursor.month]} {cursor.year}
        </Text>
        <Pressable
          onPress={() => shift(1)}
          accessibilityRole='button'
          accessibilityLabel='Mois suivant'
          style={styles.nav}
          testID='calendar-next'
        >
          <Text style={styles.navText}>›</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        {WEEKDAYS.map((label, index) => (
          <Text key={`${label}-${index}`} style={styles.weekday}>
            {label}
          </Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]!.key} style={styles.row}>
          {week.map((cell) => {
            const has = eventDays.has(cell.key);
            const selected = selectedDay === cell.key;
            return (
              <Pressable
                key={cell.key}
                onPress={() => onSelectDay(selected ? null : cell.key)}
                accessibilityRole='button'
                accessibilityLabel={`${cell.date.getDate()} ${MONTH_NAMES[cell.date.getMonth()]}${has ? ', événements' : ''}`}
                accessibilityState={{ selected }}
                style={[styles.cell, selected && styles.cellOn]}
                testID={`calendar-day-${cell.key}`}
              >
                <Text
                  style={[
                    styles.day,
                    !cell.inMonth && styles.dayOut,
                    cell.key === today && styles.dayToday,
                    selected && styles.dayOn,
                  ]}
                >
                  {cell.date.getDate()}
                </Text>
                {has ? <View style={styles.dot} testID={`calendar-dot-${cell.key}`} /> : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  nav: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
  navText: { ...typography.title, color: colors.pinkLight },
  month: { ...typography.title, color: colors.text, textTransform: 'capitalize' },
  row: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', ...typography.caption, color: colors.muted },
  cell: {
    flex: 1,
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  cellOn: { backgroundColor: colors.pink },
  day: { ...typography.body, color: colors.text },
  dayOut: { color: colors.muted, opacity: 0.5 },
  dayToday: { color: colors.gold, fontWeight: '800' },
  dayOn: { color: colors.text },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gold, marginTop: 2 },
});
