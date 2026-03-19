import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { AlertCircle, TrendingUp } from 'lucide-react';

interface ContractProgressData {
  total_milestones: number;
  completed_milestones: number;
  total_tasks: number;
  completed_tasks: number;
  overall_progress_fraction: number;
  overall_progress_percentage: number;
}

interface ContractOverallProgressProps {
  contractId: string;
  showBreakdown?: boolean;
  compact?: boolean;
}

export default function ContractOverallProgress({
  contractId,
  showBreakdown = true,
  compact = false,
}: ContractOverallProgressProps) {
  const [progress, setProgress] = useState<ContractProgressData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchProgress();

    // Real-time subscription
    const subscription = supabase
      .from('milestone_tasks')
      .on('*', (payload) => {
        // Refetch if any task changes
        fetchProgress();
      })
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [contractId]);

  const fetchProgress = async () => {
    try {
      setLoading(true);
      const { data, error: fetchError } = await supabase.rpc(
        'get_contract_progress',
        { p_contract_id: contractId }
      );

      if (fetchError) throw fetchError;

      if (data && data.length > 0) {
        setProgress(data[0]);
      }
      setError(null);
    } catch (err) {
      console.error('Error fetching contract progress:', err);
      setError(err instanceof Error ? err.message : 'Failed to load progress');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className={compact ? 'h-2 bg-gray-200 rounded-full animate-pulse' : 'p-4 bg-gray-100 rounded-lg animate-pulse'} />
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 text-red-600 text-sm">
        <AlertCircle className="w-4 h-4" />
        {error}
      </div>
    );
  }

  if (!progress) {
    return (
      <div className="text-gray-500 text-sm">
        No data available
      </div>
    );
  }

  const {
    total_milestones,
    completed_milestones,
    total_tasks,
    completed_tasks,
    overall_progress_percentage,
  } = progress;

  if (total_tasks === 0) {
    return (
      <div className="text-gray-500 text-sm">
        No tasks assigned yet
      </div>
    );
  }

  return (
    <div className={compact ? '' : 'space-y-4'}>
      {/* Main progress bar */}
      <div className={compact ? 'space-y-1' : 'space-y-3'}>
        {!compact && (
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">
                Contract Progress
              </h3>
              <p className="text-sm text-gray-600 mt-1">
                Overall task completion across all milestones
              </p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold text-gray-900">
                {Math.round(overall_progress_percentage)}%
              </div>
              <div className="text-sm text-gray-600">
                {completed_tasks} of {total_tasks} tasks
              </div>
            </div>
          </div>
        )}

        {/* Progress bar */}
        <div className={`w-full rounded-full overflow-hidden ${compact ? 'h-1.5' : 'h-4'} bg-gray-200`}>
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-green-600 transition-all duration-500 ease-out rounded-full"
            style={{
              width: `${overall_progress_percentage}%`,
            }}
          />
        </div>

        {!compact && (
          <div className="flex items-center justify-between text-xs text-gray-600">
            <span>Started</span>
            <span>In Progress</span>
            <span>Complete</span>
          </div>
        )}
      </div>

      {/* Breakdown */}
      {showBreakdown && !compact && total_milestones > 0 && (
        <div className="grid grid-cols-2 gap-3 p-4 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-lg border border-blue-100">
          <div className="flex items-start gap-3">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-200 flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-blue-700" />
            </div>
            <div>
              <div className="text-xs font-semibold text-gray-900">
                {completed_milestones} of {total_milestones}
              </div>
              <div className="text-xs text-gray-600">
                Milestones Completed
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-green-200 flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-green-700" />
            </div>
            <div>
              <div className="text-xs font-semibold text-gray-900">
                {completed_tasks} of {total_tasks}
              </div>
              <div className="text-xs text-gray-600">
                Tasks Completed
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Task status breakdown */}
      {showBreakdown && !compact && total_tasks > 0 && (
        <div className="space-y-2 pt-3 border-t border-gray-200">
          <h4 className="text-sm font-medium text-gray-900">Task Status Distribution</h4>
          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            <div className="p-2 bg-gray-50 rounded">
              <div className="font-semibold text-gray-900">Pending</div>
              <div className="text-xs text-gray-600 mt-1">
                {total_tasks - completed_tasks - Math.max(0, completed_tasks)}
              </div>
            </div>
            <div className="p-2 bg-blue-50 rounded">
              <div className="font-semibold text-blue-900">Evidence</div>
              <div className="text-xs text-blue-600 mt-1">
                —
              </div>
            </div>
            <div className="p-2 bg-green-50 rounded">
              <div className="font-semibold text-green-900">Verified</div>
              <div className="text-xs text-green-600 mt-1">
                —
              </div>
            </div>
            <div className="p-2 bg-emerald-50 rounded">
              <div className="font-semibold text-emerald-900">Invoiced</div>
              <div className="text-xs text-emerald-600 mt-1">
                {completed_tasks}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
