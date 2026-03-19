import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { AlertCircle, Plus, Edit2, Trash2, User, Calendar, ExternalLink } from 'lucide-react';
import TaskStatusIndicator from './TaskStatusIndicator';
import MilestoneTaskFormModal from './MilestoneTaskFormModal';

interface Task {
  id: string;
  milestone_id: string;
  contract_id: string;
  title: string;
  description: string | null;
  assigned_to_user_id: string | null;
  assigned_to_email: string | null;
  status: 'pending' | 'evidence_submitted' | 'verified' | 'invoiced';
  task_order: number;
  evidence_submitted_at: string | null;
  verified_at: string | null;
  invoiced_at: string | null;
  created_at: string;
  updated_at: string;
}

interface MilestoneTasksListProps {
  milestoneId: string;
  contractId?: string;
  onTasksUpdated?: () => void;
  showActions?: boolean;
}

export default function MilestoneTasksList({
  milestoneId,
  contractId,
  onTasksUpdated,
  showActions = true,
}: MilestoneTasksListProps) {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  useEffect(() => {
    fetchTasks();

    // Use modern Supabase realtime API with channels
    const channel = supabase
      .channel(`milestone_tasks:${milestoneId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'milestone_tasks',
          filter: `milestone_id=eq.${milestoneId}`,
        },
        (payload) => {
          fetchTasks();
        }
      )
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, [milestoneId]);

  const fetchTasks = async () => {
    try {
      setLoading(true);
      const { data, error: fetchError } = await supabase
        .from('milestone_tasks')
        .select('*')
        .eq('milestone_id', milestoneId)
        .order('task_order', { ascending: true });

      if (fetchError) throw fetchError;

      setTasks(data || []);
      setError(null);
    } catch (err) {
      console.error('Error fetching tasks:', err);
      setError(err instanceof Error ? err.message : 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!confirm('Are you sure you want to delete this task?')) return;

    try {
      const { error: deleteError } = await supabase
        .from('milestone_tasks')
        .delete()
        .eq('id', taskId);

      if (deleteError) throw deleteError;

      setTasks(tasks.filter(t => t.id !== taskId));
      onTasksUpdated?.();
    } catch (err) {
      console.error('Error deleting task:', err);
      alert(err instanceof Error ? err.message : 'Failed to delete task');
    }
  };

  const handleTaskAdded = () => {
    setShowAddForm(false);
    fetchTasks();
    onTasksUpdated?.();
  };

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map(i => (
          <div key={i} className="h-20 bg-gray-200 rounded-lg animate-pulse" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
        <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
        <div>
          <div className="font-medium text-red-900">Error loading tasks</div>
          <div className="text-sm text-red-700">{error}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">
            Milestone Tasks
          </h3>
          <p className="text-sm text-gray-600 mt-1">
            {tasks.length} task{tasks.length !== 1 ? 's' : ''} in this milestone
          </p>
        </div>
        {showActions && (
          <button
            onClick={() => setShowAddForm(true)}
            className="inline-flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            Add Task
          </button>
        )}
      </div>

      {/* Add Task Form Modal */}
      {showAddForm && contractId && (
        <MilestoneTaskFormModal
          milestoneId={milestoneId}
          contractId={contractId}
          onSuccess={handleTaskAdded}
          onClose={() => setShowAddForm(false)}
        />
      )}

      {/* Tasks list */}
      {tasks.length === 0 ? (
        <div className="text-center py-8 bg-gray-50 rounded-lg border border-gray-200">
          <p className="text-gray-600">
            No tasks yet. Add a task to get started.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((task, index) => (
            <div
              key={task.id}
              className="border border-gray-200 rounded-lg hover:border-gray-300 transition-colors overflow-hidden"
            >
              {/* Task header (always visible) */}
              <button
                onClick={() => setExpandedTaskId(expandedTaskId === task.id ? null : task.id)}
                className="w-full text-left p-4 hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-grow">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-gray-700 text-sm font-medium">
                        {index + 1}
                      </span>
                      <div>
                        <h4 className="font-medium text-gray-900">
                          {task.title}
                        </h4>
                        {task.description && (
                          <p className="text-sm text-gray-600 mt-1">
                            {task.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex-shrink-0">
                    <TaskStatusIndicator
                      status={task.status}
                      compact={true}
                    />
                  </div>
                </div>
              </button>

              {/* Task details (expandable) */}
              {expandedTaskId === task.id && (
                <div className="border-t border-gray-200 bg-gray-50 p-4 space-y-4">
                  {/* Assignment info */}
                  {task.assigned_to_email && (
                    <div className="flex items-center gap-3 text-sm">
                      <User className="w-4 h-4 text-gray-600 flex-shrink-0" />
                      <div>
                        <span className="font-medium text-gray-900">
                          Assigned to:
                        </span>
                        <span className="text-gray-600 ml-2">
                          {task.assigned_to_email}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Created date */}
                  <div className="flex items-center gap-3 text-sm">
                    <Calendar className="w-4 h-4 text-gray-600 flex-shrink-0" />
                    <div>
                      <span className="font-medium text-gray-900">
                        Created:
                      </span>
                      <span className="text-gray-600 ml-2">
                        {new Date(task.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  {/* Full status pipeline */}
                  <div className="pt-2 border-t border-gray-300">
                    <TaskStatusIndicator
                      status={task.status}
                      compact={false}
                      showTimeline={true}
                      timestamps={{
                        evidence_submitted_at: task.evidence_submitted_at || undefined,
                        verified_at: task.verified_at || undefined,
                        invoiced_at: task.invoiced_at || undefined,
                      }}
                    />
                  </div>

                  {/* Action buttons */}
                  {showActions && (
                    <div className="flex gap-2 pt-2 border-t border-gray-300">
                      {contractId && (
                        <button
                          onClick={() => navigate(`/projects/${contractId}/milestones/${milestoneId}/tasks/${task.id}`)}
                          className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-white border border-blue-300 rounded-lg transition-colors"
                        >
                          <ExternalLink className="w-4 h-4" />
                          Open
                        </button>
                      )}
                      <button className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-white border border-gray-300 rounded-lg transition-colors">
                        <Edit2 className="w-4 h-4" />
                        Edit
                      </button>
                      <button
                        onClick={() => handleDeleteTask(task.id)}
                        className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-red-700 hover:bg-white border border-red-300 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Summary stats */}
      {tasks.length > 0 && (
        <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <div className="text-sm space-y-2">
            <div className="flex justify-between">
              <span className="text-gray-700">Completed:</span>
              <span className="font-medium text-gray-900">
                {tasks.filter(t => t.status === 'invoiced').length} of {tasks.length}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-700">Pending evidence:</span>
              <span className="font-medium text-gray-900">
                {tasks.filter(t => t.status === 'pending').length}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-700">Under review:</span>
              <span className="font-medium text-gray-900">
                {tasks.filter(t => t.status === 'evidence_submitted').length}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
