export interface FixedEvent {
  id: string;
  name: string;
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
}

export interface SubTask {
  id: string;
  name: string;
  duration: number; // minutes
  completed: boolean;
}

export interface Project {
  id: string;
  name: string;
  deadline: string; // YYYY-MM-DD
  totalHours: number;
  remainingHours: number;
  priority: 1 | 2 | 3;
}

export interface Task {
  id: string;
  name: string;
  totalDuration: number; // minutes
  priority: 1 | 2 | 3; // 1 is highest
  subTasks: SubTask[];
  completed: boolean;
  projectId?: string; // Link to a project
}

export interface ScheduledBlock {
  id: string;
  name: string;
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  type: 'fixed' | 'task';
  taskId?: string;
}
