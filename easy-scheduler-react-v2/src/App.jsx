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
            config: { ...DEFAULT_CONFIG, ...parsedState.config },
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
    const XLSX = await import('xlsx');
    const rows = [
      ['Time', ...visibleDays],
      ...slots.map((slot) => [
        `${slot.start}–${slot.end}`,
        ...visibleDays.map((visibleDay) => {
          const activity = state.activities.find(
            (item) =>
              item.day === visibleDay &&
              minutes(item.start) < slot.to &&
              minutes(item.end) > slot.from,
          );

          return activity
            ? `${activity.title}${activity.location ? ` · ${activity.location}` : ''}`
            : 'Free';
        }),
      ]),
    ];
    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet(rows),
      'Timetable',
    );
    XLSX.writeFile(workbook, 'Easy-Scheduler.xlsx');
  };

  const exportPDF = async () => {
    const { jsPDF } = await import('jspdf');
    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    pdf.setFontSize(18);
    pdf.text(state.title, 10, 13);
    pdf.setFontSize(9);
    pdf.text(state.subtitle, 10, 19);

    const left = 10;
    const top = 26;
    const timeWidth = 25;
    const columnWidth =
      (pageWidth - 20 - timeWidth) / Math.max(visibleDays.length, 1);
    const rowHeight = Math.min(
      12,
      Math.max(6, 150 / Math.max(slots.length, 1)),
    );

    pdf.setFillColor(30, 41, 59);
    pdf.rect(left, top, timeWidth + columnWidth * visibleDays.length, 8, 'F');
    pdf.setTextColor(255);
    pdf.text('TIME', left + 2, top + 5.5);

    visibleDays.forEach((visibleDay, index) => {
      pdf.text(
        visibleDay.slice(0, 3).toUpperCase(),
        left + timeWidth + index * columnWidth + columnWidth / 2,
        top + 5.5,
        { align: 'center' },
      );
    });

    slots.forEach((slot, slotIndex) => {
      let y = top + 8 + slotIndex * rowHeight;

      if (y + rowHeight > pageHeight - 12) {
        pdf.addPage();
        y = 15;
      }

      pdf.setTextColor(30, 41, 59);
      pdf.setFillColor(241, 245, 249);
      pdf.rect(left, y, timeWidth, rowHeight, 'FD');
      pdf.setFontSize(7);
      pdf.text(`${slot.start}-${slot.end}`, left + 1, y + rowHeight / 2 + 1);

      visibleDays.forEach((visibleDay, dayIndex) => {
        const x = left + timeWidth + dayIndex * columnWidth;
        const activity = state.activities.find(
          (item) =>
            item.day === visibleDay &&
            minutes(item.start) < slot.to &&
            minutes(item.end) > slot.from,
        );

        pdf.setFillColor(255);
        pdf.rect(x, y, columnWidth, rowHeight, 'FD');

        if (activity) {
          const category = state.categories.find(
            (item) => item.id === activity.categoryId,
          );
          const hexColor = (category?.color || '#cbd5e1').replace('#', '');
          const rgb = [0, 2, 4].map((offset) =>
            parseInt(hexColor.slice(offset, offset + 2), 16),
          );

          pdf.setFillColor(...rgb);
          pdf.roundedRect(
            x + 0.5,
            y + 0.5,
            columnWidth - 1,
            rowHeight - 1,
            1,
            1,
            'F',
          );
          pdf.setTextColor(20, 30, 45);
          pdf.text(activity.title.slice(0, 25), x + 1, y + rowHeight / 2 + 1);
        }
      });
    });

    pdf.save('Easy-Scheduler.pdf');
  };

  const exportPNG = async () => {
    const html2canvas = (await import('html2canvas')).default;
    const element = document.getElementById('schedule-capture');

    if (!element) {
      notify('Schedule element not found.');
      return;
    }

    const canvas = await html2canvas(element, {
      scale: 2,
      backgroundColor: '#fff',
    });
    const link = document.createElement('a');

    link.download = 'Easy-Scheduler.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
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
            <small>Academic Timetable &amp; Smart Slot Planner · React v2</small>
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
                  <tr key={slot.start}>
                    <th className="time-col">
                      <b>
                        {display(slot.start)} – {display(slot.end)}
                      </b>
                      <small>{slot.to - slot.from} min</small>
                    </th>
                    {visibleDays.map((visibleDay) => {
                      const activity = filtered.find(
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
                          {activity ? (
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
              const activity = filtered.find(
                (item) =>
                  item.day === day &&
                  minutes(item.start) < slot.to &&
                  minutes(item.end) > slot.from,
              );

              return (
                <div className="day-row" key={slot.start}>
                  <time>
                    {display(slot.start)}–{display(slot.end)}
                  </time>
                  {activity ? (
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
        Easy Scheduler · React v2 · Your timetable stays in this browser.
      </footer>
    </div>
  );
}

export default App;
