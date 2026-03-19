import React from 'react';
import { CheckCircle, Clock, FileCheck, DollarSign } from 'lucide-react';

type TaskStatus = 'pending' | 'evidence_submitted' | 'verified' | 'invoiced';

interface TaskStatusIndicatorProps {
  status: TaskStatus;
  compact?: boolean;
  showTimeline?: boolean;
  timestamps?: {
    evidence_submitted_at?: string;
    verified_at?: string;
    invoiced_at?: string;
  };
}

interface StatusStage {
  key: TaskStatus;
  label: string;
  description: string;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
}

const STATUS_STAGES: StatusStage[] = [
  {
    key: 'pending',
    label: 'Pending',
    description: 'Awaiting work submission',
    icon: <Clock className="w-5 h-5" />,
    color: 'text-gray-600',
    bgColor: 'bg-gray-100',
  },
  {
    key: 'evidence_submitted',
    label: 'Evidence Submitted',
    description: 'Photo/video/document submitted',
    icon: <FileCheck className="w-5 h-5" />,
    color: 'text-blue-600',
    bgColor: 'bg-blue-100',
  },
  {
    key: 'verified',
    label: 'Verified',
    description: 'Evidence approved',
    icon: <CheckCircle className="w-5 h-5" />,
    color: 'text-green-600',
    bgColor: 'bg-green-100',
  },
  {
    key: 'invoiced',
    label: 'Invoiced',
    description: 'Payment processed',
    icon: <DollarSign className="w-5 h-5" />,
    color: 'text-emerald-600',
    bgColor: 'bg-emerald-100',
  },
];

function getStatusIndex(status: TaskStatus): number {
  return STATUS_STAGES.findIndex(s => s.key === status);
}

function formatDate(dateString?: string): string {
  if (!dateString) return '';
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', { 
    month: 'short', 
    day: 'numeric', 
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
  });
}

export default function TaskStatusIndicator({
  status,
  compact = false,
  showTimeline = true,
  timestamps = {},
}: TaskStatusIndicatorProps) {
  const currentIndex = getStatusIndex(status);

  if (compact) {
    // Compact badge display
    const currentStage = STATUS_STAGES[currentIndex];
    return (
      <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full ${currentStage.bgColor}`}>
        <span className={currentStage.color}>
          {currentStage.icon}
        </span>
        <span className={`text-sm font-medium ${currentStage.color}`}>
          {currentStage.label}
        </span>
      </div>
    );
  }

  // Full pipeline view
  return (
    <div className="space-y-4">
      {/* Linear pipeline */}
      <div className="flex items-center gap-2">
        {STATUS_STAGES.map((stage, index) => {
          const isCompleted = index < currentIndex;
          const isCurrent = index === currentIndex;
          const isUpcoming = index > currentIndex;

          return (
            <React.Fragment key={stage.key}>
              {/* Stage circle */}
              <div
                className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 ${
                  isCompleted || isCurrent
                    ? `${stage.bgColor} ${stage.color}`
                    : 'bg-gray-200 text-gray-400'
                }`}
              >
                {isCompleted ? (
                  <CheckCircle className="w-5 h-5" />
                ) : (
                  stage.icon
                )}
              </div>

              {/* Connector line */}
              {index < STATUS_STAGES.length - 1 && (
                <div
                  className={`flex-grow h-1 transition-all duration-200 ${
                    isCompleted ? 'bg-green-500' : 'bg-gray-300'
                  }`}
                  style={{ minWidth: '24px' }}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Labels and descriptions */}
      <div className="grid grid-cols-4 gap-2">
        {STATUS_STAGES.map((stage, index) => {
          const isCompleted = index < currentIndex;
          const isCurrent = index === currentIndex;

          return (
            <div key={stage.key} className="text-center">
              <div
                className={`text-xs font-semibold transition-all duration-200 ${
                  isCompleted || isCurrent
                    ? `${stage.color}`
                    : 'text-gray-400'
                }`}
              >
                {stage.label}
              </div>
              {showTimeline && isCompleted && timestamps[`${stage.key}_at` as keyof typeof timestamps] && (
                <div className="text-xs text-gray-500 mt-1">
                  {formatDate(timestamps[`${stage.key}_at` as keyof typeof timestamps])}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Current stage detail */}
      {showTimeline && (
        <div className={`p-3 rounded-lg ${STATUS_STAGES[currentIndex].bgColor}`}>
          <div className={`flex items-center gap-2 ${STATUS_STAGES[currentIndex].color}`}>
            {STATUS_STAGES[currentIndex].icon}
            <div>
              <div className="text-sm font-semibold">
                {STATUS_STAGES[currentIndex].label}
              </div>
              <div className="text-xs opacity-75">
                {STATUS_STAGES[currentIndex].description}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
