export const DAYS = [
  'Monday', 'Tuesday', 'Wednesday', 'Thursday',
  'Friday', 'Saturday', 'Sunday'
];

export const DEFAULT_CONFIG = {
  activeDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
  start: '08:00',
  end: '17:00',
  interval: 60,
  breaks: []
};

// Convert HH:MM into minutes after midnight.
export const minutes = (value) => {
  if (
    typeof value !== 'string' ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)
  ) {
    throw new Error(`Invalid time: ${value}`);
  }

  const [hours, mins] = value.split(':').map(Number);
  return hours * 60 + mins;
};

// Convert minutes after midnight into HH:MM.
export const time = (value) => {
  if (!Number.isInteger(value) || value < 0 || value >= 1440) {
    throw new Error(`Invalid minute value: ${value}`);
  }
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
};

export const display = (value) => {
  const total = minutes(value);
  const hours = Math.floor(total / 60);
  return `${hours % 12 || 12}:${String(total % 60).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`;
};

// Split the timetable into normal slots and exact break segments.
// Break durations are user-defined; they do not need to match the slot interval.

// Split the timetable into normal sessions and exact break segments.
// The session interval restarts from the end of every break.
export const slotsFor = (config) => {
  const start = minutes(config.start);
  const end = minutes(config.end);
  const step = Number(config.interval);

  if (!Number.isInteger(step) || step <= 0) {
    throw new Error('Slot interval must be a positive integer.');
  }

  if (end <= start) {
    throw new Error('End time must be later than start time.');
  }

  // Validate and sort configured breaks.
  const breaks = (config.breaks || [])
    .map((item) => {
      const from = minutes(item.start);
      const to = minutes(item.end);

      if (to <= from) {
        throw new Error(
          'Break end time must be later than its start time.'
        );
      }

      if (from < start || to > end) {
        throw new Error(
          'Breaks must fall within the timetable start and end times.'
        );
      }

      return { ...item, from, to };
    })
    .sort((a, b) => a.from - b.from);

  // Prevent overlapping breaks.
  for (let i = 1; i < breaks.length; i += 1) {
    if (breaks[i].from < breaks[i - 1].to) {
      throw new Error('Configured breaks cannot overlap.');
    }
  }

  const slots = [];

  // Generate sessions within a continuous working period.
  const addSessions = (segmentStart, segmentEnd) => {
    let cursor = segmentStart;

    while (cursor < segmentEnd) {
      const next = Math.min(cursor + step, segmentEnd);

      slots.push({
        start: time(cursor),
        end: time(next),
        from: cursor,
        to: next,
        isBreak: false,
        breakId: null,
        breakLabel: ''
      });

      cursor = next;
    }
  };

  let cursor = start;

  // Generate sessions before and between breaks.
  breaks.forEach((item) => {
    addSessions(cursor, item.from);

    // Insert the exact break period.
    slots.push({
      start: time(item.from),
      end: time(item.to),
      from: item.from,
      to: item.to,
      isBreak: true,
      breakId: item.id || null,
      breakLabel: `${display(item.start)} – ${display(item.end)}`
    });

    // Restart the session interval after the break.
    cursor = item.to;
  });

  // Generate the remaining sessions after the final break.
  addSessions(cursor, end);

  return slots;
};


export const conflictsFor = (activities, activity, ignoreId) => {
  const start = minutes(activity.start);
  const end = minutes(activity.end);
  if (end <= start) throw new Error('Activity end time must be later than start time.');
  if (!Array.isArray(activity.days) || activity.days.length === 0) {
    throw new Error('At least one activity day is required.');
  }

  return activities
    .filter((existing) =>
      existing.id !== ignoreId &&
      activity.days.includes(existing.day) &&
      start < minutes(existing.end) &&
      end > minutes(existing.start)
    )
    .map((existing) => ({
      ...existing,
      overlapStart: time(Math.max(start, minutes(existing.start))),
      overlapEnd: time(Math.min(end, minutes(existing.end)))
    }));
};

export const uid = () => {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
};
