import React, { useEffect, useMemo, useReducer, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CalendarDays,
  CalendarDays as DayIcon,
  ChevronDown,
  Clock,
  Download,
  FileImage,
  FileJson,
  FileSpreadsheet,
  FlaskConical,
  GraduationCap,
  Grid3X3,
  Palette,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import {
  DAYS,
  DEFAULT_CONFIG,
  conflictsFor,
  display,
  minutes,
  slotsFor,
  time,
  uid,
} from './lib/scheduler.js';

const STORAGE_KEY = 'easy-scheduler-react-v2';

const createInitialState = () => ({
  title: 'My Weekly Schedule',
  subtitle: 'Academic · Research · Personal',
  config: DEFAULT_CONFIG,
  categories: [],
  activities: [],
});

function reducer(state, action) {
  switch (action.type) {
    case 'load':
      return action.value;

    case 'config':
      return {
        ...state,
        config: { ...state.config, ...action.patch },
      };

    case 'meta':
      return { ...state, ...action.patch };

    case 'category-add':
      return {
        ...state,
        categories: [...state.categories, action.value],
      };

    case 'category-update':
      return {
        ...state,
        categories: state.categories.map((category) =>
          category.id === action.value.id ? action.value : category,
        ),
      };

    case 'category-delete':
      return {
        ...state,
        categories: state.categories.filter(
          (category) => category.id !== action.id,
        ),
        activities: state.activities.map((activity) =>
          activity.categoryId === action.id
            ? { ...activity, categoryId: '' }
            : activity,
        ),
      };

    case 'activity-save':
      return {
        ...state,
        activities: [
          ...state.activities.filter(
            (activity) => activity.id !== action.value.id,
          ),
          ...action.value.days.map((day) => ({
            ...action.value,
            day,
            days: undefined,
          })),
        ],
      };

    case 'activity-delete':
      return {
        ...state,
        activities: state.activities.filter(
          (activity) => activity.id !== action.id,
        ),
      };

    case 'clear':
      return { ...state, activities: [] };

    default:
      return state;
  }
}

function App() {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);
  const [view, setView] = useState('week');
  const [day, setDay] = useState('Monday');
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(null);
  const [clash, setClash] = useState(null);
  const [categoryName, setCategoryName] = useState('');
  const [categoryColor, setCategoryColor] = useState('#64748b');
  const [showSetup, setShowSetup] = useState(true);
  const [toast, setToast] = useState('');
  const [breakStart, setBreakStart] = useState('12:30');
  const [breakEnd, setBreakEnd] = useState('13:15');

  useEffect(() => {
    try {
      const savedState = localStorage.getItem(STORAGE_KEY);

      if (savedState) {
        const parsedState = JSON.parse(savedState);

        dispatch({
          type: 'load',
          value: {
            ...createInitialState(),
            ...parsedState,
            config: { ...DEFAULT_CONFIG, ...parsedState.config, breaks: parsedState.config?.breaks || [] },
          },
        });
      }
    } catch (error) {
      console.error(error);
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const slots = useMemo(() => slotsFor(state.config), [state.config]);
  const visibleDays = state.config.activeDays;

  const notify = (message) => {
    setToast(message);
    setTimeout(() => setToast(''), 2600);
  };

  const openNew = (selectedDay, start) => {
    const activityStart = start || slots[0]?.start || state.config.start;
    const activityEnd = time(
      Math.min(
        minutes(activityStart) + Number(state.config.interval),
        minutes(state.config.end),
      ),
    );

    setEditing(null);
    setForm({
      id: uid(),
      title: '',
      categoryId: '',
      badge: '',
      location: '',
      notes: '',
      days: [selectedDay || day],
      start: activityStart,
      end: activityEnd,
    });
    setModal(true);
  };

  const openEdit = (activity) => {
    setEditing(activity);
    setForm({ ...activity, days: [activity.day] });
    setModal(true);
  };

  const commit = (activity) => {
    dispatch({ type: 'activity-save', value: activity });
    setClash(null);
    setModal(false);
    setForm(null);
    notify('Activity saved.');
  };

  const save = () => {
    if (
      !form?.title.trim() ||
      !form.days.length ||
      minutes(form.end) <= minutes(form.start)
    ) {
      notify('Enter a title, day and valid time range.');
      return;
    }

    const overlapsBreak = (state.config.breaks || []).some((item) =>
      form.days.some((selectedDay) => selectedDay) &&
      minutes(form.start) < minutes(item.end) &&
      minutes(form.end) > minutes(item.start)
    );

    if (overlapsBreak) {
      notify('This activity overlaps a configured break. Change its time or adjust the break.');
      return;
    }

    const conflicts = conflictsFor(state.activities, form, editing?.id);

    if (conflicts.length) {
      setClash({ activity: form, conflicts });
      return;
    }

    commit(form);
  };

  const remove = () => {
    dispatch({ type: 'activity-delete', id: editing.id });
    setModal(false);
    notify('Activity deleted.');
  };

  const addCategory = () => {
    if (!categoryName.trim()) return;

    dispatch({
      type: 'category-add',
      value: {
        id: uid(),
        name: categoryName.trim(),
        color: categoryColor,
      },
    });
    setCategoryName('');
    notify('Category added.');
  };

  const filtered = state.activities.filter((activity) =>
    `${activity.title} ${activity.location} ${activity.notes}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );

  const totalScheduled =
    state.activities.reduce(
      (total, activity) =>
        total + minutes(activity.end) - minutes(activity.start),
      0,
    ) / 60;

  const exportExcel = async () => {
    try {
      const XLSX = await import('xlsx-js-style');
      const rows = [
        ['TIME', ...visibleDays],
        ...slots.map((slot) => {
          const row = [`${display(slot.start)} – ${display(slot.end)}`];
          visibleDays.forEach((visibleDay) => {
            if (slot.isBreak) {
              row.push(`BREAK\\n${slot.breakLabel}`);
              return;
            }
            const activity = state.activities.find((item) =>
              item.day === visibleDay &&
              minutes(item.start) < slot.to &&
              minutes(item.end) > slot.from
            );
            const category = activity && state.categories.find((item) => item.id === activity.categoryId);
            row.push(activity ? [
              activity.title,
              `${display(activity.start)} – ${display(activity.end)}`,
              activity.badge || category?.name || '',
              activity.location || '',
              activity.notes || ''
            ].filter(Boolean).join('\\n') : '');
          });
          return row;
        })
      ];

      const worksheet = XLSX.utils.aoa_to_sheet(rows);
      worksheet['!cols'] = [{ wch: 23 }, ...visibleDays.map(() => ({ wch: 28 }))];
      worksheet['!rows'] = rows.map((_, index) => ({ hpt: index === 0 ? 26 : 68 }));
      const range = XLSX.utils.decode_range(worksheet['!ref']);
      for (let r = range.s.r; r <= range.e.r; r++) {
        for (let c = range.s.c; c <= range.e.c; c++) {
          const address = XLSX.utils.encode_cell({ r, c });
          if (!worksheet[address]) continue;
          worksheet[address].s = {
            font: { name: 'Arial', sz: r === 0 ? 11 : 10, bold: r === 0 || c === 0 },
            alignment: { vertical: 'center', horizontal: c === 0 || r === 0 ? 'center' : 'left', wrapText: true },
            border: {
              top: { style: 'thin', color: { rgb: 'DCE4EC' } },
              bottom: { style: 'thin', color: { rgb: 'DCE4EC' } },
              left: { style: 'thin', color: { rgb: 'DCE4EC' } },
              right: { style: 'thin', color: { rgb: 'DCE4EC' } }
            },
            fill: { fgColor: { rgb: r === 0 ? '1E293B' : c === 0 ? 'F1F5F9' : 'FFFFFF' } },
            ...(r === 0 ? { font: { name: 'Arial', sz: 11, bold: true, color: { rgb: 'FFFFFF' } } } : {})
          };
          if (r > 0 && c > 0 && !slots[r - 1]?.isBreak) {
            const slot = slots[r - 1];
            const activity = state.activities.find((item) =>
              item.day === visibleDays[c - 1] &&
              minutes(item.start) < slot.to && minutes(item.end) > slot.from
            );
            if (activity) {
              const cat = state.categories.find((item) => item.id === activity.categoryId);
              const color = (cat?.color || '#E7F4F8').replace('#', '').toUpperCase();
              worksheet[address].s.fill = { fgColor: { rgb: color } };
              worksheet[address].s.font = { name: 'Arial', sz: 10, bold: true, color: { rgb: '172033' } };
            }
          }
          if (r > 0 && c > 0 && slots[r - 1]?.isBreak) {
            worksheet[address].s.fill = { fgColor: { rgb: 'FFF4D6' } };
            worksheet[address].s.font = { name: 'Arial', sz: 10, bold: true, color: { rgb: '8A5A00' } };
          }
        }
      }
      worksheet['!freeze'] = { xSplit: 1, ySplit: 1 };
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Timetable');
      XLSX.writeFile(workbook, 'Easy-Scheduler.xlsx');
    } catch (error) {
      console.error('Excel export failed:', error);
      notify('Unable to export Excel workbook.');
    }
  };

const captureSchedule = async () => {
  const html2canvas = (await import('html2canvas')).default;
  const element = document.getElementById('schedule-capture');

  if (!element) {
    throw new Error('Schedule element not found.');
  }

  element.classList.add('export-capture');

  try {
    const width = element.scrollWidth;
    const height = element.scrollHeight;

    console.log('Capture dimensions:', width, height);

    return await html2canvas(element, {
      scale: 1,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      width,
      height,
      windowWidth: Math.max(document.documentElement.clientWidth, width),
      windowHeight: Math.max(document.documentElement.clientHeight, height)
    });
  } finally {
    element.classList.remove('export-capture');
  }
};

  const exportPDF = async () => {
    try {
      const { jsPDF } = await import('jspdf');
      const canvas = await captureSchedule();
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3' });
      const margin = 8;
      const pageWidth = pdf.internal.pageSize.getWidth() - margin * 2;
      const pageHeight = pdf.internal.pageSize.getHeight() - margin * 2;
      const sliceHeight = Math.floor(canvas.width * pageHeight / pageWidth);
      let y = 0;
      let page = 0;

      while (y < canvas.height) {
        if (page > 0) pdf.addPage();
        const height = Math.min(sliceHeight, canvas.height - y);
        const part = document.createElement('canvas');
        part.width = canvas.width;
        part.height = height;
        part.getContext('2d').drawImage(canvas, 0, y, canvas.width, height, 0, 0, canvas.width, height);
        const image = part.toDataURL('image/png');
        pdf.addImage(image, 'PNG', margin, margin, pageWidth, pageWidth * height / canvas.width);
        y += height;
        page += 1;
      }
      pdf.save('Easy-Scheduler.pdf');
    } catch (error) {
  console.error('PDF export failed:', error);
  notify(`PDF export failed: ${error.message || 'Unknown error'}`);
}
  };

const exportPNG = async () => {
  try {
    const canvas = await captureSchedule();

    console.log("Canvas dimensions:", canvas.width, canvas.height);

    const image = canvas.toDataURL("image/png");

    console.log("PNG data prefix:", image.substring(0, 50));

    if (!image.startsWith("data:image/png;base64,")) {
      throw new Error("Canvas did not produce valid PNG data.");
    }

    const link = document.createElement("a");
    link.download = "Easy-Scheduler.png";
    link.href = image;
    link.click();

  } catch (error) {
    console.error("PNG export failed:", error);
    notify(`PNG export failed: ${error.message}`);
  }
};

  const exportJSON = () => {
    const link = document.createElement('a');
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });

    link.href = URL.createObjectURL(blob);
    link.download = 'easy-scheduler.json';
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const importJSON = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    const reader = new FileReader();

    reader.onload = () => {
      try {
        const parsedState = JSON.parse(reader.result);

        if (
          !parsedState.config ||
          !Array.isArray(parsedState.activities) ||
          !Array.isArray(parsedState.categories)
        ) {
          throw new Error('Invalid scheduler data');
        }

        dispatch({
          type: 'load',
          value: { ...createInitialState(), ...parsedState },
        });
        notify('Schedule imported.');
      } catch {
        notify('Invalid scheduler JSON file.');
      }
    };

    reader.readAsText(file);
    event.target.value = '';
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <CalendarDays />
          <div>
            <b>Easy Scheduler</b>
          </div>
        </div>

        <div className="tools">
          <label className="search">
            <Search />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search activities, rooms, notes…"
            />
          </label>
          <button className="primary" onClick={() => openNew()}>
            <Plus /> Add Activity
          </button>
          <button onClick={() => setShowSetup(!showSetup)}>
            <Settings /> Setup
          </button>
          <div className="dropdown">
            <button>
              <Download /> Export <ChevronDown />
            </button>
            <div className="dropmenu">
              <button onClick={exportPDF}>PDF timetable</button>
              <button onClick={exportExcel}>Excel workbook</button>
              <button onClick={exportPNG}>PNG image</button>
              <button onClick={exportJSON}>JSON backup</button>
              <label>
                Import JSON
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={importJSON}
                />
              </label>
              <button onClick={() => window.print()}>
                <Printer /> Print
              </button>
            </div>
          </div>
        </div>
      </header>

      {showSetup && (
        <section className="setup panel">
          <div className="section-title">
            <div>
              <h2>Schedule setup</h2>
              <p>Configure your timetable and create your own categories.</p>
            </div>
            <button className="subtle" onClick={() => setShowSetup(false)}>
              Hide
            </button>
          </div>

          <div className="setup-grid">
            <label>
              Timetable title
              <input
                value={state.title}
                onChange={(event) =>
                  dispatch({
                    type: 'meta',
                    patch: { title: event.target.value },
                  })
                }
              />
            </label>
            <label>
              Subtitle
              <input
                value={state.subtitle}
                onChange={(event) =>
                  dispatch({
                    type: 'meta',
                    patch: { subtitle: event.target.value },
                  })
                }
              />
            </label>
            <label>
              Start time
              <input
                type="time"
                value={state.config.start}
                onChange={(event) =>
                  dispatch({
                    type: 'config',
                    patch: { start: event.target.value },
                  })
                }
              />
            </label>
            <label>
              End time
              <input
                type="time"
                value={state.config.end}
                onChange={(event) =>
                  dispatch({
                    type: 'config',
                    patch: { end: event.target.value },
                  })
                }
              />
            </label>
            <label>
              Slot interval
              <select
                value={state.config.interval}
                onChange={(event) =>
                  dispatch({
                    type: 'config',
                    patch: { interval: Number(event.target.value) },
                  })
                }
              >
                {[15, 30, 45, 60, 90, 120].map((interval) => (
                  <option key={interval} value={interval}>
                    {interval} minutes
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="days-picker">
            {DAYS.map((scheduleDay) => (
              <label key={scheduleDay}>
                <input
                  type="checkbox"
                  checked={visibleDays.includes(scheduleDay)}
                  onChange={(event) =>
                    dispatch({
                      type: 'config',
                      patch: {
                        activeDays: event.target.checked
                          ? [...visibleDays, scheduleDay]
                          : visibleDays.filter((item) => item !== scheduleDay),
                      },
                    })
                  }
                />
                {scheduleDay.slice(0, 3)}
              </label>
            ))}
          </div>

          <div className="break-editor">
            <h3>Daily breaks</h3>
            <p className="muted">Add lunch, tea or other breaks. Set any duration by choosing its start and end time.</p>
            <div className="break-add">
              <label>Start <input type="time" value={breakStart} onChange={(event) => setBreakStart(event.target.value)} /></label>
              <label>End <input type="time" value={breakEnd} onChange={(event) => setBreakEnd(event.target.value)} /></label>
              <button className="primary" onClick={() => {
                try {
                  const from = minutes(breakStart);
                  const to = minutes(breakEnd);
                  if (to <= from) throw new Error('Break end must be later than start.');
                  const overlaps = (state.config.breaks || []).some((item) => from < minutes(item.end) && to > minutes(item.start));
                  if (overlaps) throw new Error('This break overlaps an existing break.');
                  dispatch({ type: 'config', patch: { breaks: [...(state.config.breaks || []), { id: uid(), start: breakStart, end: breakEnd }] } });
                  notify('Break added.');
                } catch (error) { notify(error.message); }
              }}>Add break</button>
            </div>
            <div className="break-list">
              {(state.config.breaks || []).map((item) => (
                <div className="break-chip" key={item.id}>
                  <span>{display(item.start)} – {display(item.end)} ({minutes(item.end) - minutes(item.start)} min)</span>
                  <button aria-label="Remove break" onClick={() => dispatch({ type: 'config', patch: { breaks: state.config.breaks.filter((b) => b.id !== item.id) } })}>Remove</button>
                </div>
              ))}
              {!(state.config.breaks || []).length && <span className="muted">No breaks configured.</span>}
            </div>
          </div>

          <div className="category-editor">
            <h3>
              <Palette /> Subject categories &amp; colours
            </h3>
            <div className="category-add">
              <input
                value={categoryName}
                onChange={(event) => setCategoryName(event.target.value)}
                placeholder="Category name (e.g. Teaching)"
              />
              <input
                aria-label="Category colour"
                type="color"
                value={categoryColor}
                onChange={(event) => setCategoryColor(event.target.value)}
              />
              <button className="primary" onClick={addCategory}>
                Add category
              </button>
            </div>
            <div className="category-list">
              {state.categories.map((category) => (
                <div className="category-chip" key={category.id}>
                  <input
                    type="color"
                    value={category.color}
                    onChange={(event) =>
                      dispatch({
                        type: 'category-update',
                        value: { ...category, color: event.target.value },
                      })
                    }
                  />
                  <span>{category.name}</span>
                  <button
                    aria-label={`Delete ${category.name}`}
                    onClick={() =>
                      dispatch({ type: 'category-delete', id: category.id })
                    }
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              {!state.categories.length && (
                <p className="muted">
                  No categories yet. Add only the categories you need.
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      <section className="metrics">
        <div className="metric">
          <span>Scheduled time</span>
          <b>{totalScheduled.toFixed(1)} h</b>
        </div>
        <div className="metric">
          <span>Activities</span>
          <b>{state.activities.length}</b>
        </div>
        <div className="metric">
          <span>Categories</span>
          <b>{state.categories.length}</b>
        </div>
        <div className="metric">
          <span>Available time</span>
          <b>
            {Math.max(
              0,
              (slots.reduce((total, slot) => total + slot.to - slot.from, 0) *
                visibleDays.length) /
                60 -
                totalScheduled,
            ).toFixed(1)}{' '}
            h
          </b>
        </div>
      </section>

      <section className="panel timetable" id="schedule-capture">
        <div className="schedule-head">
          <div>
            <h1>{state.title}</h1>
            <p>
              {state.subtitle} · {state.config.start}–{state.config.end}
            </p>
          </div>
          <div className="view-switch">
            <button
              className={view === 'week' ? 'selected' : ''}
              onClick={() => setView('week')}
            >
              <Grid3X3 /> Weekly grid
            </button>
            <button
              className={view === 'day' ? 'selected' : ''}
              onClick={() => setView('day')}
            >
              <DayIcon /> Day view
            </button>
          </div>
        </div>

        {view === 'week' ? (
          <div className="grid-scroll">
            <table className="schedule-grid">
              <thead>
                <tr>
                  <th className="time-col">Time</th>
                  {visibleDays.map((visibleDay) => (
                    <th key={visibleDay}>{visibleDay}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slots.map((slot) => (
                  <tr key={slot.start} className={slot.isBreak ? 'break-row' : ''}>
                    <th className="time-col">
                      <b>
                        {slot.isBreak ? 'BREAK' : `${display(slot.start)} – ${display(slot.end)}`}
                      </b>
                      <small>{slot.to - slot.from} min</small>
                    </th>
                    {visibleDays.map((visibleDay) => {
                      const activity = slot.isBreak ? null : filtered.find(
                        (item) =>
                          item.day === visibleDay &&
                          minutes(item.start) < slot.to &&
                          minutes(item.end) > slot.from,
                      );
                      const startsInSlot =
                        activity &&
                        minutes(activity.start) >= slot.from &&
                        minutes(activity.start) < slot.to;

                      return (
                        <td key={visibleDay}>
                          {slot.isBreak ? (
                            <div className="break-card">Break · {slot.breakLabel}</div>
                          ) : activity ? (
                            <button
                              className="activity-card"
                              style={{
                                '--card-color':
                                  state.categories.find(
                                    (category) =>
                                      category.id === activity.categoryId,
                                  )?.color || '#64748b',
                              }}
                              onClick={() => openEdit(activity)}
                            >
                              <strong>
                                {startsInSlot
                                  ? activity.title
                                  : `↳ ${activity.title}`}
                              </strong>
                              <span>
                                <Clock /> {display(activity.start)}–
                                {display(activity.end)}
                              </span>
                              {activity.badge && <small>{activity.badge}</small>}
                              {activity.location && (
                                <small>{activity.location}</small>
                              )}
                            </button>
                          ) : (
                            <button
                              className="empty-card"
                              onClick={() => openNew(visibleDay, slot.start)}
                            >
                              <Plus /> Add activity
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="day-view">
            <div className="day-tabs">
              {visibleDays.map((visibleDay) => (
                <button
                  key={visibleDay}
                  className={day === visibleDay ? 'selected' : ''}
                  onClick={() => setDay(visibleDay)}
                >
                  {visibleDay}
                </button>
              ))}
            </div>
            {slots.map((slot) => {
              const activity = slot.isBreak ? null : filtered.find(
                (item) =>
                  item.day === day &&
                  minutes(item.start) < slot.to &&
                  minutes(item.end) > slot.from,
              );

              return (
                <div className="day-row" key={slot.start}>
                  <time>
                    {slot.isBreak ? 'BREAK' : `${display(slot.start)}–${display(slot.end)}`}
                  </time>
                  {slot.isBreak ? (
                    <div className="break-card">Break · {slot.breakLabel}</div>
                  ) : activity ? (
                    <button
                      className="activity-card"
                      style={{
                        '--card-color':
                          state.categories.find(
                            (category) => category.id === activity.categoryId,
                          )?.color || '#64748b',
                      }}
                      onClick={() => openEdit(activity)}
                    >
                      {activity.title} · {display(activity.start)}–
                      {display(activity.end)}
                    </button>
                  ) : (
                    <button
                      className="empty-card"
                      onClick={() => openNew(day, slot.start)}
                    >
                      <Plus /> Add activity
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {modal && form && (
        <div
          className="overlay"
          onMouseDown={(event) =>
            event.target === event.currentTarget && setModal(false)
          }
        >
          <form
            className="dialog"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <div className="dialog-head">
              <div>
                <h2>{editing ? 'Edit activity' : 'Add activity'}</h2>
                <p>Enter the activity details and schedule.</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setModal(false)}
              >
                <X />
              </button>
            </div>

            <label>
              Activity title
              <input
                required
                autoFocus
                value={form.title}
                onChange={(event) =>
                  setForm({ ...form, title: event.target.value })
                }
                placeholder="e.g. Research meeting"
              />
            </label>
            <label>
              Category
              <select
                value={form.categoryId}
                onChange={(event) =>
                  setForm({ ...form, categoryId: event.target.value })
                }
              >
                <option value="">Uncategorised</option>
                {state.categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Day(s)
              <div className="days-picker">
                {visibleDays.map((visibleDay) => (
                  <label key={visibleDay}>
                    <input
                      type="checkbox"
                      checked={form.days.includes(visibleDay)}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          days: event.target.checked
                            ? [...form.days, visibleDay]
                            : form.days.filter((item) => item !== visibleDay),
                        })
                      }
                    />
                    {visibleDay.slice(0, 3)}
                  </label>
                ))}
              </div>
            </label>

            <div className="form-two">
              <label>
                Start
                <input
                  type="time"
                  value={form.start}
                  onChange={(event) =>
                    setForm({ ...form, start: event.target.value })
                  }
                />
              </label>
              <label>
                End
                <input
                  type="time"
                  value={form.end}
                  onChange={(event) =>
                    setForm({ ...form, end: event.target.value })
                  }
                />
              </label>
            </div>

            <div className="form-two">
              <label>
                Tag / batch
                <input
                  value={form.badge}
                  onChange={(event) =>
                    setForm({ ...form, badge: event.target.value })
                  }
                />
              </label>
              <label>
                Room / location
                <input
                  value={form.location}
                  onChange={(event) =>
                    setForm({ ...form, location: event.target.value })
                  }
                />
              </label>
            </div>

            <label>
              Notes
              <input
                value={form.notes}
                onChange={(event) =>
                  setForm({ ...form, notes: event.target.value })
                }
              />
            </label>

            <div className="dialog-actions">
              {editing && (
                <button type="button" className="danger" onClick={remove}>
                  Delete
                </button>
              )}
              <button type="button" onClick={() => setModal(false)}>
                Cancel
              </button>
              <button className="primary" type="submit">
                Save activity
              </button>
            </div>
          </form>
        </div>
      )}

      {clash && (
        <div className="overlay top-overlay">
          <section className="clash-dialog" role="alertdialog" aria-modal="true">
            <div className="warning-icon">
              <AlertTriangle />
            </div>
            <button
              className="icon-btn close-clash"
              onClick={() => setClash(null)}
            >
              <X />
            </button>
            <h2>Schedule clash detected</h2>
            <p>
              This activity overlaps with an existing activity. You can go back
              and change the time, or save it anyway.
            </p>
            <div className="conflict-list">
              {clash.conflicts.map((conflict, index) => (
                <div key={index}>
                  <b>
                    {conflict.day}: {conflict.title}
                  </b>
                  <span>
                    Existing: {display(conflict.start)}–
                    {display(conflict.end)}
                  </span>
                  <strong>
                    Overlap: {display(conflict.overlapStart)}–
                    {display(conflict.overlapEnd)}
                  </strong>
                </div>
              ))}
            </div>
            <div className="dialog-actions">
              <button onClick={() => setClash(null)}>Go back and edit</button>
              <button
                className="primary"
                onClick={() => commit(clash.activity)}
              >
                Save anyway
              </button>
            </div>
          </section>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
      <footer>
        Easy Scheduler: Your timetable stays in this browser.
      </footer>
    </div>
  );
}

export default App;
