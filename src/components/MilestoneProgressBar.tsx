import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { AlertCircle } from 'lucide-react';

interface ProgressData {
  total_tasks: number;
  completed_tasks: number;
  pending_tasks: number;
  progress_fraction: number;
  progress_percentage: number;
}

interface MilestoneProgressBarProps {
  milestoneId: string;
  showLabel?: boolean;
  compact?: boolean;
}

export default function MilestoneProgressBar({
  milestoneId,
  showLabel = true,
  compact = false,
}: MilestoneProgressBarProps) {
  const [progress, setProgress] = useState<ProgressData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchProgress();
    // Set up real-time subscription
    const subscription = supabase
      .from('milestone_tasks')
      .on('*', (payload) => {
        if (payload.new?.milestone_id === milestoneId || payload.old?.milestone_id === milestoneId) {
          fetchProgress();
        }
      })
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [milestoneId]);

  const fetchProgress = async () => {
    try {
      setLoading(true);
      const { data, error: fetchError } = await supabase.rpc(
        'get_milestone_progress',
        { p_milestone_id: milestoneId }
      );

      if (fetchError) throw fetchError;

      if (data && data.length > 0) {
        setProgress(data[0]);
      }
      setError(null);
    } catch (err) {
      console.error('Error fetching milestone progress:', err);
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
        No tasks yet
      </div>
    );
  }

  const { total_tasks, completed_tasks, progress_percentage, progress_fraction } = progress;

  if (total_tasks === 0) {
    return (
      <div className="text-gray-500 text-sm">
        No tasks assigned
      </div>
    );
  }

  return (
    <div className={compact ? '' : 'space-y-2'}>
      {showLabel && !compact && (
        <div className="flex justify-between items-center">
          <span className="text-sm font-medium text-gray-700">
            Task Progress
          </span>
          <span className="text-sm font-semibold text-gray-900">
            {completed_tasks} of {total_tasks} tasks complete
          </span>
        </div>
      )}

      {/* Progress bar with visual representation */}
      <div className={compact ? 'space-y-1' : 'space-y-2'}>
        {/* Main progress bar */}
        <div className={`w-full rounded-full overflow-hidden ${compact ? 'h-1.5' : 'h-3'} bg-gray-200`}>
          <div
            className="h-full bg-gradient-to-r from-blue-500 to-blue-600 transition-all duration-300 ease-out rounded-full"
            style={{
              width: `${progress_percentage}%`,
            }}
          />
        </div>

        {/* Percentage label */}
        {!compact && (
          <div className="flex justify-between items-center text-xs text-gray-600">
            <span>{Math.round(progress_percentage)}%</span>
            {total_tasks > 0 && (
              <span>
                {completed_tasks}/{total_tasks} completed
              </span>
            )}
          </div>
        )}

        {compact && showLabel && (
          <div className="text-xs font-medium text-gray-700">
            {completed_tasks}/{total_tasks} ({Math.round(progress_percentage)}%)
          </div>
        )}
      </div>

      {/* Fractional representation info (optional detailed view) */}
      {!compact && progress_percentage > 0 && progress_percentage < 100 && (
        <div className="text-xs text-gray-500 mt-2">
          Each task represents <strong>1/{total_tasks}</strong> of total progress
        </div>
      )}
    </div>
  );
}
