/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Play, 
  Plus, 
  RefreshCw, 
  Clock, 
  AlertCircle, 
  CheckCircle2, 
  Zap,
  Calendar as CalendarIcon,
  Layers,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { FixedEvent, Task, ScheduledBlock, SubTask, Project } from './types';

// Helper to get days between dates
const getDaysRemaining = (deadline: string) => {
  const diff = new Date(deadline).getTime() - new Date().getTime();
  return Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)));
};

// Helper to convert HH:mm to minutes from midnight
const timeToMinutes = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

// Helper to convert minutes to HH:mm
const minutesToTime = (minutes: number) => {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
};

export default function App() {
  // State
  const [fixedEvents, setFixedEvents] = useState<FixedEvent[]>(() => {
    const saved = localStorage.getItem('pflow_fixed');
    return saved ? JSON.parse(saved) : [
      { id: '1', name: 'AI Movie Class', startTime: '14:00', endTime: '16:00' },
      { id: '2', name: 'Project Management', startTime: '10:00', endTime: '12:00' }
    ];
  });

  const [tasks, setTasks] = useState<Task[]>(() => {
    const saved = localStorage.getItem('pflow_tasks');
    return saved ? JSON.parse(saved) : [
      { id: 't1', name: 'AI Movie Scripting', totalDuration: 120, priority: 1, subTasks: [], completed: false },
      { id: 't2', name: 'Spring Recruitment Prep', totalDuration: 90, priority: 2, subTasks: [], completed: false },
      { id: 't3', name: 'WBS Homework', totalDuration: 45, priority: 1, subTasks: [], completed: false }
    ];
  });

  const [projects, setProjects] = useState<Project[]>(() => {
    const saved = localStorage.getItem('pflow_projects');
    return saved ? JSON.parse(saved) : [
      { id: 'p1', name: 'AI Movie Competition', deadline: '2026-03-15', totalHours: 40, remainingHours: 40, priority: 1 }
    ];
  });

  const [startTime, setStartTime] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<ScheduledBlock[]>([]);
  const [isStarted, setIsStarted] = useState(false);
  const [showRestModal, setShowRestModal] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [completedBlocks, setCompletedBlocks] = useState<ScheduledBlock[]>(() => {
    const saved = localStorage.getItem('pflow_completed');
    return saved ? JSON.parse(saved) : [];
  });

  // Real-time clock update
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  const currentMinutes = currentTime.getHours() * 60 + currentTime.getMinutes();

  // Persistence
  useEffect(() => {
    localStorage.setItem('pflow_fixed', JSON.stringify(fixedEvents));
  }, [fixedEvents]);

  useEffect(() => {
    localStorage.setItem('pflow_tasks', JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem('pflow_projects', JSON.stringify(projects));
  }, [projects]);

  useEffect(() => {
    localStorage.setItem('pflow_completed', JSON.stringify(completedBlocks));
  }, [completedBlocks]);

  // Scheduling Engine
  const generateSchedule = (start: string) => {
    const startMins = timeToMinutes(start);
    let endOfCycle = timeToMinutes('01:00');
    if (startMins >= endOfCycle) {
      endOfCycle += 1440;
    }

    let currentMin = startMins;
    const newSchedule: ScheduledBlock[] = [];
    
    // Improved logic for mapping fixed events into the current cycle
    const mappedFixed = fixedEvents.map(f => {
      const fStart = timeToMinutes(f.startTime);
      const fEnd = timeToMinutes(f.endTime);
      
      // Case 1: Event is currently happening or starts later today
      if (fEnd > startMins) {
        return { ...f, adjStart: fStart, adjEnd: fEnd };
      }
      // Case 2: Event already passed today, but might be early morning tomorrow (before 01:00 AM)
      // Or it's a late night event that we need to shift
      return { ...f, adjStart: fStart + 1440, adjEnd: fEnd + 1440 };
    }).filter(f => f.adjStart < endOfCycle && f.adjEnd > startMins);

    const sortedFixed = [...mappedFixed].sort((a, b) => a.adjStart - b.adjStart);
    
    // Filter tasks that are not completed
    const pendingTasks = [...tasks]
      .filter(t => !t.completed)
      .sort((a, b) => a.priority - b.priority);

    // Add Daily Slices from Projects
    projects.forEach(project => {
      const daysLeft = getDaysRemaining(project.deadline);
      const dailyMinutes = (project.remainingHours * 60) / daysLeft;
      if (dailyMinutes > 0) {
        pendingTasks.push({
          id: `slice-${project.id}`,
          name: `${project.name} (Daily Slice)`,
          totalDuration: Math.round(dailyMinutes),
          priority: project.priority,
          subTasks: [],
          completed: false,
          projectId: project.id
        });
      }
    });

    // Re-sort with slices
    pendingTasks.sort((a, b) => a.priority - b.priority);

    let taskIdx = 0;

    while (currentMin < endOfCycle) {
      // Check if we are inside a fixed event
      const activeFixed = sortedFixed.find(f => {
        return currentMin >= f.adjStart && currentMin < f.adjEnd;
      });

      if (activeFixed) {
        newSchedule.push({
          id: activeFixed.id,
          name: activeFixed.name,
          startTime: activeFixed.startTime,
          endTime: activeFixed.endTime,
          type: 'fixed'
        });
        currentMin = activeFixed.adjEnd;
        continue;
      }

      // Find next fixed event, but cap it at endOfCycle
      const nextFixed = sortedFixed.find(f => f.adjStart > currentMin);
      const nextFixedStart = Math.min(nextFixed ? nextFixed.adjStart : endOfCycle, endOfCycle);
      
      const availableGap = nextFixedStart - currentMin;

      if (availableGap > 15 && taskIdx < pendingTasks.length) {
        const task = pendingTasks[taskIdx];
        const duration = Math.min(task.totalDuration, availableGap);
        
        newSchedule.push({
          id: `sched-${task.id}-${currentMin}`,
          name: task.name,
          startTime: minutesToTime(currentMin),
          endTime: minutesToTime(currentMin + duration),
          type: 'task',
          taskId: task.id
        });

        currentMin += duration;
        taskIdx++;
      } else {
        currentMin = nextFixedStart;
      }
    }

    setSchedule(newSchedule);
    setStartTime(start);
    setIsStarted(true);
  };

  const handleStart = () => {
    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    generateSchedule(timeStr);
  };

  const logProjectTime = (projectId: string, minutes: number) => {
    setProjects(prev => prev.map(p => {
      if (p.id === projectId) {
        return { ...p, remainingHours: Math.max(0, p.remainingHours - minutes / 60) };
      }
      return p;
    }));
    if (isStarted && startTime) {
      generateSchedule(startTime);
    }
  };

  const handleCompleteTask = (taskId: string) => {
    const block = schedule.find(b => b.taskId === taskId);
    if (block) {
      setCompletedBlocks(prev => [...prev, { ...block, id: `done-${Date.now()}` }]);
    }

    if (taskId.startsWith('slice-')) {
      const projectId = taskId.replace('slice-', '');
      
      // Find the scheduled block to get the planned start time
      const block = schedule.find(b => b.taskId === taskId);
      if (block) {
        const now = new Date();
        let nowMins = now.getHours() * 60 + now.getMinutes();
        const startMins = timeToMinutes(block.startTime);
        
        // Adjust for midnight crossover (if now is 00:30 and start was 23:30)
        if (nowMins < 120 && startMins > 1200) {
          nowMins += 1440;
        }
        
        const actualMinutes = Math.max(0, nowMins - startMins);
        
        setProjects(prev => prev.map(p => {
          if (p.id === projectId) {
            return { ...p, remainingHours: Math.max(0, p.remainingHours - actualMinutes / 60) };
          }
          return p;
        }));
      }
    } else {
      setTasks(prev => prev.map(t => t.id === taskId ? { ...t, completed: true } : t));
    }
    
    // Re-balance and show modal if in active flow
    if (isStarted) {
      setShowRestModal(true);
    }
  };

  const handleAddRest = (minutes: number) => {
    const now = new Date();
    now.setMinutes(now.getMinutes() + minutes);
    const newStart = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    generateSchedule(newStart);
    setShowRestModal(false);
  };

  const handleSkipRest = () => {
    const now = new Date();
    const newStart = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    generateSchedule(newStart);
    setShowRestModal(false);
  };

  const addProject = () => {
    const newProject: Project = {
      id: Date.now().toString(),
      name: 'New Long-term Goal',
      deadline: '2026-03-15',
      totalHours: 20,
      remainingHours: 20,
      priority: 2
    };
    setProjects([...projects, newProject]);
  };

  const removeProject = (id: string) => {
    setProjects(prev => prev.filter(p => p.id !== id));
  };

  const addTask = () => {
    const newTask: Task = {
      id: Date.now().toString(),
      name: 'New Task',
      totalDuration: 60,
      priority: 2,
      subTasks: [],
      completed: false
    };
    setTasks([...tasks, newTask]);
  };

  const addSubTask = (taskId: string) => {
    const newSub: SubTask = {
      id: Date.now().toString(),
      name: 'New Sub-task',
      duration: 30,
      completed: false
    };
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, subTasks: [...t.subTasks, newSub] } : t));
  };

  const toggleSubTask = (taskId: string, subId: string) => {
    setTasks(prev => prev.map(t => {
      if (t.id === taskId) {
        const newSubs = t.subTasks.map(s => s.id === subId ? { ...s, completed: !s.completed } : s);
        return { ...t, subTasks: newSubs };
      }
      return t;
    }));
  };

  const addFixed = () => {
    const newFixed: FixedEvent = {
      id: Date.now().toString(),
      name: 'New Fixed Event',
      startTime: '12:00',
      endTime: '13:00'
    };
    setFixedEvents([...fixedEvents, newFixed]);
  };

  const removeFixed = (id: string) => {
    setFixedEvents(prev => prev.filter(f => f.id !== id));
  };

  const removeTask = (id: string) => {
    setTasks(prev => prev.filter(t => t.id !== id));
  };

  return (
    <div className="min-h-screen bg-[#F5F5F5] p-4 md:p-8 font-sans">
      <header className="max-w-6xl mx-auto mb-12 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-7xl md:text-9xl font-bold tracking-tighter uppercase leading-none"
          >
            P-Flow
          </motion.h1>
          <p className="text-sm font-mono mt-4 opacity-60 uppercase tracking-widest flex items-center gap-2">
            <Zap size={14} className="text-green-500" /> Dynamic Scheduling Engine v1.0
          </p>
        </div>

        <div className="flex flex-col items-end gap-4">
          {!isStarted ? (
            <button 
              onClick={handleStart}
              className="brutal-btn brutal-border bg-[#00FF00] px-8 py-4 text-2xl font-bold uppercase flex items-center gap-3 hover:bg-black hover:text-[#00FF00] transition-colors"
            >
              <Play fill="currentColor" size={24} /> Wake Up & Start
            </button>
          ) : (
            <button 
              onClick={handleStart}
              className="brutal-btn brutal-border bg-white px-6 py-3 text-lg font-bold uppercase flex items-center gap-3 hover:bg-black hover:text-white transition-colors"
            >
              <RefreshCw size={20} /> Re-Balance Day
            </button>
          )}
          {startTime && (
            <div className="font-mono text-sm bg-black text-white px-3 py-1">
              DAY STARTED AT: {startTime}
            </div>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Input Pool */}
        <div className="lg:col-span-4 space-y-8">
          {/* Long-term DDLs */}
          <section className="brutal-border bg-white p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold uppercase flex items-center gap-2">
                <AlertCircle size={20} className="text-red-500" /> Long-term DDLs
              </h2>
              <button onClick={addProject} className="p-1 hover:bg-black hover:text-white transition-colors">
                <Plus size={20} />
              </button>
            </div>
            <div className="space-y-4">
              {projects.map(project => (
                <div key={project.id} className="brutal-border-sm p-3 space-y-2 group relative">
                  <div className="flex items-center justify-between">
                    <input 
                      className="font-bold outline-none flex-1 bg-transparent"
                      value={project.name}
                      onChange={e => setProjects(prev => prev.map(p => p.id === project.id ? { ...p, name: e.target.value } : p))}
                    />
                    <button 
                      onClick={() => removeProject(project.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-500 hover:text-white transition-all"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                    <div className="flex flex-col">
                      <span className="opacity-40 uppercase">Deadline</span>
                      <input 
                        type="date"
                        value={project.deadline}
                        onChange={e => setProjects(prev => prev.map(p => p.id === project.id ? { ...p, deadline: e.target.value } : p))}
                        className="bg-transparent outline-none border-b border-black/20"
                      />
                    </div>
                    <div className="flex flex-col">
                      <span className="opacity-40 uppercase">Remaining Hours</span>
                      <input 
                        type="number"
                        value={project.remainingHours}
                        onChange={e => setProjects(prev => prev.map(p => p.id === project.id ? { ...p, remainingHours: Number(e.target.value) } : p))}
                        className="bg-transparent outline-none border-b border-black/20"
                      />
                    </div>
                  </div>
                  <div className="text-[10px] font-mono uppercase opacity-40">
                    Daily Slice: {Math.round((project.remainingHours * 60) / getDaysRemaining(project.deadline))} mins
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Fixed Events */}
          <section className="brutal-border bg-white p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold uppercase flex items-center gap-2">
                <CalendarIcon size={20} /> Fixed Time
              </h2>
              <button onClick={addFixed} className="p-1 hover:bg-black hover:text-white transition-colors">
                <Plus size={20} />
              </button>
            </div>
            <div className="space-y-4">
              {fixedEvents.map(event => (
                <div key={event.id} className="brutal-border-sm p-3 flex flex-col gap-2 group relative">
                  <div className="flex items-center justify-between">
                    <input 
                      className="font-bold outline-none flex-1 bg-transparent"
                      value={event.name}
                      onChange={e => setFixedEvents(prev => prev.map(f => f.id === event.id ? { ...f, name: e.target.value } : f))}
                    />
                    <button 
                      onClick={() => removeFixed(event.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-500 hover:text-white transition-all"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 text-sm font-mono opacity-60">
                    <input 
                      type="time" 
                      value={event.startTime}
                      onChange={e => setFixedEvents(prev => prev.map(f => f.id === event.id ? { ...f, startTime: e.target.value } : f))}
                      className="bg-transparent outline-none border-b border-black/20 focus:border-black"
                    />
                    <span>→</span>
                    <input 
                      type="time" 
                      value={event.endTime}
                      onChange={e => setFixedEvents(prev => prev.map(f => f.id === event.id ? { ...f, endTime: e.target.value } : f))}
                      className="bg-transparent outline-none border-b border-black/20 focus:border-black"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Task Pool */}
          <section className="brutal-border bg-white p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold uppercase flex items-center gap-2">
                <Layers size={20} /> Task Pool
              </h2>
              <button onClick={addTask} className="p-1 hover:bg-black hover:text-white transition-colors">
                <Plus size={20} />
              </button>
            </div>
            <div className="space-y-4">
              {tasks.filter(t => !t.completed).map(task => (
                <div key={task.id} className="brutal-border-sm p-3 space-y-2 group relative">
                  <div className="flex items-center justify-between gap-2">
                    <input 
                      className="font-bold outline-none flex-1 bg-transparent"
                      value={task.name}
                      onChange={e => setTasks(prev => prev.map(t => t.id === task.id ? { ...t, name: e.target.value } : t))}
                    />
                    <div className="flex items-center gap-1">
                      <select 
                        value={task.priority}
                        onChange={e => setTasks(prev => prev.map(t => t.id === task.id ? { ...t, priority: Number(e.target.value) as 1|2|3 } : t))}
                        className="text-xs font-mono border border-black px-1"
                      >
                        <option value={1}>P1</option>
                        <option value={2}>P2</option>
                        <option value={3}>P3</option>
                      </select>
                      <button 
                        onClick={() => removeTask(task.id)}
                        className="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-500 hover:text-white transition-all"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-sm font-mono">
                    <Clock size={14} />
                    <input 
                      type="number"
                      value={task.totalDuration}
                      onChange={e => setTasks(prev => prev.map(t => t.id === task.id ? { ...t, totalDuration: Number(e.target.value) } : t))}
                      className="w-12 bg-transparent outline-none border-b border-black"
                    />
                    <span>MINS</span>
                  </div>

                  {/* Sub-tasks */}
                  <div className="pl-4 border-l border-black/20 space-y-1 mt-2">
                    {task.subTasks.map(sub => (
                      <div key={sub.id} className="flex items-center gap-2 text-xs">
                        <button onClick={() => toggleSubTask(task.id, sub.id)}>
                          {sub.completed ? <CheckCircle2 size={12} className="text-green-500" /> : <div className="w-3 h-3 border border-black" />}
                        </button>
                        <input 
                          className={`bg-transparent outline-none flex-1 ${sub.completed ? 'line-through opacity-40' : ''}`}
                          value={sub.name}
                          onChange={e => setTasks(prev => prev.map(t => {
                            if (t.id === task.id) {
                              const newSubs = t.subTasks.map(s => s.id === sub.id ? { ...s, name: e.target.value } : s);
                              return { ...t, subTasks: newSubs };
                            }
                            return t;
                          }))}
                        />
                      </div>
                    ))}
                    <button 
                      onClick={() => addSubTask(task.id)}
                      className="text-[10px] uppercase font-bold opacity-40 hover:opacity-100 flex items-center gap-1"
                    >
                      <Plus size={10} /> Add Sub-task
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column: Dynamic Timeline */}
        <div className="lg:col-span-8">
          <section className="brutal-border bg-white min-h-[600px] relative overflow-hidden">
            <div className="p-6 border-b-2 border-black flex items-center justify-between bg-black text-white">
              <h2 className="text-2xl font-bold uppercase tracking-tight">Today's Flow</h2>
              <div className="text-sm font-mono uppercase">
                {isStarted ? 'Live Engine Active' : 'Waiting for Start'}
              </div>
            </div>

            <div className="p-6 space-y-6 overflow-x-auto">
              {!isStarted ? (
                <div className="h-[400px] flex flex-col items-center justify-center text-center opacity-20">
                  <AlertCircle size={64} strokeWidth={1} />
                  <p className="mt-4 text-xl font-bold uppercase">Click Start to Generate Flow</p>
                </div>
              ) : (
                <div className="relative border-l-2 border-black ml-24 pl-8 py-4 space-y-8">
                  {/* Time Axis Label */}
                  <div className="absolute -left-[105px] -top-6 font-mono text-[10px] uppercase opacity-40 w-20 text-right">
                    Time
                  </div>
                  <AnimatePresence mode="popLayout">
                    {schedule.map((block, idx) => {
                      const blockStart = timeToMinutes(block.startTime);
                      const blockEnd = timeToMinutes(block.endTime);
                      const isPast = currentMinutes > blockEnd;
                      const isCurrent = currentMinutes >= blockStart && currentMinutes < blockEnd;

                      return (
                        <motion.div 
                          key={block.id}
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: isPast ? 0.3 : 1, x: 0 }}
                          transition={{ delay: idx * 0.05 }}
                          className={`relative group ${block.type === 'fixed' ? 'opacity-50' : ''}`}
                        >
                          {/* Time Marker */}
                          <div className={`absolute -left-[41px] top-0 w-4 h-4 rounded-full border-4 border-white ${isCurrent ? 'bg-red-500 scale-125' : 'bg-black'}`} />
                          <div className={`absolute -left-[105px] top-0 font-mono text-xs font-bold w-20 text-right pr-4 ${isCurrent ? 'text-red-500' : ''}`}>
                            {block.startTime}
                          </div>

                          <div className={`brutal-border-sm p-4 ${isCurrent ? 'border-red-500 ring-2 ring-red-500/20' : ''} ${block.type === 'fixed' ? 'bg-gray-100' : 'bg-white'}`}>
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="text-xs font-mono uppercase opacity-50 mb-1 flex items-center gap-2">
                                  {block.type === 'fixed' ? 'Fixed Event' : 'Flexible Task'}
                                  {isCurrent && (
                                    <span className="bg-red-500 text-white px-1 animate-pulse">LIVE</span>
                                  )}
                                </div>
                                <h3 className="text-xl font-bold uppercase">{block.name}</h3>
                                <div className="text-sm font-mono mt-1">
                                  {block.startTime} — {block.endTime}
                                </div>
                              </div>
                              
                              {block.type === 'task' && (
                                <div className="flex items-center gap-2">
                                  {block.taskId?.startsWith('slice-') && (
                                    <button 
                                      onClick={() => {
                                        const mins = prompt('How many minutes did you actually work?', '30');
                                        if (mins) logProjectTime(block.taskId!.replace('slice-', ''), Number(mins));
                                      }}
                                      className="brutal-btn brutal-border-sm p-2 hover:bg-yellow-400 transition-colors"
                                      title="Log partial progress"
                                    >
                                      <Clock size={20} />
                                    </button>
                                  )}
                                  <button 
                                    onClick={() => handleCompleteTask(block.taskId!)}
                                    className="brutal-btn brutal-border-sm p-2 hover:bg-[#00FF00] transition-colors"
                                  >
                                    <CheckCircle2 size={24} />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                  
                  {/* End of Day Marker */}
                  <div className="relative pt-4">
                    <div className="absolute -left-[41px] top-4 w-4 h-4 bg-black rounded-full border-4 border-white" />
                    <div className="absolute -left-[105px] top-4 font-mono text-xs font-bold w-20 text-right pr-4">
                      01:00
                    </div>
                    <div className="text-xs font-mono uppercase opacity-30 pt-4">End of Cycle</div>
                  </div>

                  {/* Completed Section */}
                  {completedBlocks.length > 0 && (
                    <div className="mt-12 pt-12 border-t-2 border-dashed border-black/10">
                      <div className="flex items-center gap-2 mb-6 opacity-40">
                        <CheckCircle2 size={20} />
                        <h3 className="text-lg font-bold uppercase italic">Achievements Today</h3>
                      </div>
                      <div className="space-y-4">
                        {completedBlocks.map((block) => (
                          <div key={block.id} className="flex items-center gap-4 opacity-40 grayscale">
                            <div className="font-mono text-xs w-24 text-right pr-4 border-r border-black/10">
                              {block.startTime}
                            </div>
                            <div className="flex-1 line-through font-bold uppercase">
                              {block.name}
                            </div>
                            <div className="text-[10px] font-mono">
                              DONE
                            </div>
                          </div>
                        ))}
                      </div>
                      <button 
                        onClick={() => setCompletedBlocks([])}
                        className="mt-8 text-[10px] font-mono uppercase underline opacity-30 hover:opacity-100 transition-opacity"
                      >
                        Clear History
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Bonus Rest Modal */}
      <AnimatePresence>
        {showRestModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="brutal-border bg-white p-8 max-w-md w-full shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]"
            >
              <div className="flex items-center gap-3 mb-6 text-yellow-500">
                <Zap size={32} fill="currentColor" />
                <h2 className="text-3xl font-black uppercase italic">Bonus Rest!</h2>
              </div>
              <p className="font-bold mb-8 text-lg">You crushed that task. How much "me time" do you need before the next flow?</p>
              
              <div className="grid grid-cols-1 gap-4">
                <button 
                  onClick={() => handleAddRest(10)}
                  className="brutal-btn brutal-border p-4 text-left flex justify-between items-center hover:bg-emerald-400 transition-colors"
                >
                  <span className="font-bold uppercase">10 Mins Quick Break</span>
                  <Clock size={20} />
                </button>
                <button 
                  onClick={() => handleAddRest(30)}
                  className="brutal-btn brutal-border p-4 text-left flex justify-between items-center hover:bg-blue-400 transition-colors"
                >
                  <span className="font-bold uppercase">30 Mins Chill/Scroll</span>
                  <Layers size={20} />
                </button>
                <button 
                  onClick={() => handleAddRest(60)}
                  className="brutal-btn brutal-border p-4 text-left flex justify-between items-center hover:bg-purple-400 transition-colors"
                >
                  <span className="font-bold uppercase">60 Mins Deep Recharge</span>
                  <Zap size={20} />
                </button>
                <button 
                  onClick={handleSkipRest}
                  className="mt-4 text-sm font-mono uppercase underline opacity-50 hover:opacity-100 transition-opacity"
                >
                  No thanks, keep the momentum
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <footer className="max-w-6xl mx-auto mt-12 pt-8 border-t border-black/10 flex flex-col md:flex-row justify-between gap-4 text-xs font-mono uppercase opacity-40">
        <div>Designed for the Chaos-Driven Professional</div>
        <div className="flex gap-6">
          <span>WBS Logic: Dynamic Offset v1</span>
          <span>Build: 2026.03.01</span>
        </div>
      </footer>
    </div>
  );
}
