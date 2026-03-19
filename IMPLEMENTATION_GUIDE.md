# Task-Based Milestone Progress Tracking Implementation Guide

## Overview

This implementation transforms how milestones and projects are tracked by introducing task-level granularity with a sequential status pipeline:

```
Pending → Evidence Submitted → Verified → Invoiced
```

Each task represents an equal fraction of the overall milestone/contract progress.

## Architecture

### Database Layer

**New Table: `milestone_tasks`**
- Tracks individual tasks within milestones
- Each task progresses through 4 sequential states
- Auto-advances status based on field_verification submissions
- Assigned to specific team members

**Key Columns:**
- `milestone_id` - Links task to its milestone
- `contract_id` - Links to parent contract
- `status` - Current position in pipeline (pending, evidence_submitted, verified, invoiced)
- `assigned_to_user_id` - Team member responsible for task
- Status transition timestamps (evidence_submitted_at, verified_at, invoiced_at)

### Auto-Tracking Triggers

1. **Field Verification Submission**
   - Automatically transitions task from `pending` → `evidence_submitted`
   - Links field_verification record to task
   - Triggered by: `on_field_verification_submitted()`

2. **Evidence Verification**
   - Automatically transitions task from `evidence_submitted` → `verified`
   - Triggered when: field_verification.verification_status = 'approved'
   - Function: `on_field_verification_verified()`

3. **Invoice Creation**
   - Automatically transitions task from `verified` → `invoiced`
   - Triggered when: Invoice is created for the milestone
   - Function: `on_milestone_invoice_created()`

### Progress Calculation

**Fractional Progress Model:**
```
Progress = Completed Tasks / Total Tasks

Examples:
- 3 tasks total: each task = 33.3% progress (1/3)
- 7 tasks total: each task = 14.3% progress (1/7)
- 1 task total: task completion = 100% progress
```

**Database Functions:**
- `get_milestone_progress(milestone_id)` - Returns tasks breakdown and progress % for a milestone
- `get_contract_progress(contract_id)` - Returns overall progress across all milestones
- `get_milestone_status_breakdown(milestone_id)` - Shows distribution across status stages

## React Components

### 1. TaskStatusIndicator
**Purpose:** Display task status in the sequential pipeline

**Props:**
```typescript
status: 'pending' | 'evidence_submitted' | 'verified' | 'invoiced'
compact?: boolean          // Compact badge vs full pipeline view
showTimeline?: boolean     // Show status transition dates
timestamps?: {
  evidence_submitted_at?: string
  verified_at?: string
  invoiced_at?: string
}
```

**Usage - Compact (Badge):**
```tsx
<TaskStatusIndicator status={task.status} compact={true} />
```
Shows: `📋 Evidence Submitted`

**Usage - Full Pipeline:**
```tsx
<TaskStatusIndicator 
  status={task.status} 
  compact={false}
  showTimeline={true}
  timestamps={{
    evidence_submitted_at: task.evidence_submitted_at,
    verified_at: task.verified_at,
    invoiced_at: task.invoiced_at,
  }}
/>
```

### 2. MilestoneProgressBar
**Purpose:** Show fractional progress for a specific milestone

**Props:**
```typescript
milestoneId: string
showLabel?: boolean        // Show task count labels
compact?: boolean          // Compact vs detailed view
```

**Usage:**
```tsx
<MilestoneProgressBar 
  milestoneId={milestone.id}
  showLabel={true}
  compact={false}
/>
```

**Output Example:**
```
Task Progress
2 of 3 tasks complete
[████████░] 67%
Each task represents 1/3 of total progress
```

### 3. MilestoneTasksList
**Purpose:** List all tasks in a milestone with full status pipeline

**Props:**
```typescript
milestoneId: string
contractId?: string
onTasksUpdated?: () => void
showActions?: boolean      // Show edit/delete buttons
```

**Features:**
- Expandable task details
- Assignment information
- Full status pipeline for each task
- Task summary statistics
- Real-time updates via Supabase subscriptions

**Usage:**
```tsx
<MilestoneTasksList 
  milestoneId={milestone.id}
  contractId={contract.id}
  onTasksUpdated={() => {
    // Refresh contract data
  }}
  showActions={true}
/>
```

### 4. ContractOverallProgress
**Purpose:** Show contract-wide progress across all milestones

**Props:**
```typescript
contractId: string
showBreakdown?: boolean    // Show milestone/task statistics
compact?: boolean          // Compact vs detailed view
```

**Usage - Dashboard View:**
```tsx
<ContractOverallProgress 
  contractId={contract.id}
  showBreakdown={true}
  compact={false}
/>
```

**Output Example:**
```
Contract Progress
Overall task completion across all milestones
                                        85%
13 of 15 tasks

📈 5 of 6 Milestones Completed
📊 13 of 15 Tasks Completed
```

## Integration Steps

### Step 1: Apply Database Migration
```bash
# Run the migration to create tables, functions, and triggers
psql -U postgres -d your_database -f database/030_milestone_tasks_and_progress_tracking.sql
```

### Step 2: Update Projects Page Layout

**Before:** Shows hardcoded tasks in local state
**After:** Fetches real tasks from database with live progress

**Example Structure:**
```tsx
import MilestoneTasksList from './MilestoneTasksList';
import MilestoneProgressBar from './MilestoneProgressBar';
import ContractOverallProgress from './ContractOverallProgress';

export default function ProjectsPage() {
  return (
    <div className="space-y-6">
      {/* Contract-level overview */}
      <section>
        <h2 className="text-2xl font-bold mb-4">Project Overview</h2>
        <ContractOverallProgress contractId={contractId} />
      </section>

      {/* Milestones section */}
      {milestones.map(milestone => (
        <section key={milestone.id}>
          <h3 className="text-xl font-semibold mb-3">
            {milestone.milestone_name}
          </h3>
          
          <MilestoneProgressBar milestoneId={milestone.id} />
          
          <MilestoneTasksList 
            milestoneId={milestone.id}
            contractId={contractId}
          />
        </section>
      ))}
    </div>
  );
}
```

### Step 3: Connect Field Verification to Tasks

When a user submits proof of work:

**Current Flow:**
```
field_verification inserted
→ on_field_verification_created() trigger fires
→ Updates contract_milestone status to 'photo_verified'
```

**New Flow:**
```
field_verification inserted
→ on_field_verification_submitted() trigger fires
→ Finds pending task in milestone
→ Updates task status to 'evidence_submitted'
→ Links field_verification.id to task
→ Progress bar updates automatically
```

**No code changes needed** - triggers handle this automatically!

### Step 4: Create/Update Tasks

When setting up a milestone, create tasks:

```typescript
async function createTasksForMilestone(
  milestoneId: string,
  contractId: string,
  tasks: Array<{ title: string; description: string }>
) {
  const { error } = await supabase
    .from('milestone_tasks')
    .insert(
      tasks.map((task, index) => ({
        milestone_id: milestoneId,
        contract_id: contractId,
        title: task.title,
        description: task.description,
        task_order: index,
        status: 'pending',
      }))
    );

  if (error) throw error;
}
```

## Workflow Examples

### Example 1: Simple 3-Task Milestone

**Setup:**
- Task 1: "Pour Foundation" (assigned to John)
- Task 2: "Build Walls" (assigned to Sarah)
- Task 3: "Install Roof" (assigned to Mike)

**Progress:**
- Initially: 0/3 tasks (0%)
- John submits evidence: 1/3 tasks evidence submitted (33% progress)
- Foundation verified: 1/3 tasks verified
- Sarah submits evidence: 2/3 tasks in pipeline (67%)
- Walls verified + invoice created: 2/3 tasks invoiced
- Mike submits evidence + verified + invoiced: 3/3 tasks complete (100%)

**Progress Bar:**
```
[████████████████████████████████████████████░] 67%
Sarah's task and Mike's task verified
```

### Example 2: Contract with Multiple Milestones

**Contract:** Build Office Building
- **Milestone 1:** Foundation (3 tasks)
- **Milestone 2:** Structure (5 tasks)
- **Milestone 3:** Finishes (4 tasks)

**Overall Contract Progress:**
```
Total: 12 tasks
Current: 6 tasks invoiced
Progress: 6/12 = 50%

[████████████████████░░░░░░░░░░░░░░░░░░░░░░░░░] 50%

3 of 3 Milestones Completed: No (0/3)
6 of 12 Tasks Completed: Yes
```

## Real-Time Updates

All components use Supabase Real-Time subscriptions:

```typescript
// When ANY milestone_task changes, ALL components update automatically
const subscription = supabase
  .from('milestone_tasks')
  .on('*', (payload) => {
    // Refetch data - component updates
  })
  .subscribe();
```

This means:
- ✅ When John submits evidence, Sarah sees the progress bar move
- ✅ When foundation is verified, invoice counter updates
- ✅ Contract-wide progress shows live updates
- ✅ No manual refresh needed

## Status Indicators Guide

### Visual Pipeline (Full View)

```
① Pending  →  ② Evidence  →  ③ Verified  →  ④ Invoiced
  (Clock)      (Document)      (Check)       (Dollar)
    Gray         Blue           Green        Emerald
```

### Color Coding

| Status | Color | Icon | Meaning |
|--------|-------|------|---------|
| **Pending** | Gray | ⏱️ | Awaiting work |
| **Evidence Submitted** | Blue | 📋 | Photo/video/document submitted |
| **Verified** | Green | ✓ | Evidence reviewed & approved |
| **Invoiced** | Emerald | 💰 | Payment processed |

## Database Queries

### Get Milestone Progress
```sql
SELECT * FROM public.get_milestone_progress('milestone-uuid');
-- Returns: total_tasks, completed_tasks, progress_fraction, progress_percentage
```

### Get Contract Progress
```sql
SELECT * FROM public.get_contract_progress('contract-uuid');
-- Returns: total_milestones, completed_milestones, total_tasks, completed_tasks, overall_percentage
```

### Get Task Status Breakdown
```sql
SELECT * FROM public.get_milestone_status_breakdown('milestone-uuid');
-- Returns: pending_count, evidence_submitted_count, verified_count, invoiced_count
```

## Common Use Cases

### Display on Dashboard
```tsx
<MilestoneProgressBar milestoneId={id} compact={true} />
// Shows: "2 of 3 (67%)" in a small badge
```

### Display on Project Page
```tsx
<MilestoneTasksList milestoneId={id} />
// Shows expandable task list with full status pipeline
```

### Display Overall Contract Health
```tsx
<ContractOverallProgress contractId={id} showBreakdown={true} />
// Shows contract progress with milestone and task statistics
```

### Get Progress Programmatically
```typescript
const { data } = await supabase.rpc('get_milestone_progress', {
  p_milestone_id: milestoneId
});

console.log(data[0].progress_percentage); // 66.7
```

## Troubleshooting

### Progress not updating
- Check that milestone_tasks table has entries for the milestone
- Verify field_verification triggers are firing (check PostgreSQL logs)
- Ensure tasks are in `pending` status before submitting evidence

### Tasks not auto-advancing
- Verify `on_field_verification_submitted()` trigger exists
- Check field_verification.milestone_id is set correctly
- Ensure RLS policies allow task updates

### Components showing "No tasks"
- Confirm tasks exist in database: `SELECT * FROM milestone_tasks WHERE milestone_id = '...'`
- Check Supabase real-time subscriptions are active
- Verify user has SELECT permission on milestone_tasks table

## Performance Considerations

- **Indexes:** Created on milestone_id, contract_id, status for fast queries
- **Real-Time:** Uses Supabase subscriptions (efficient for small teams)
- **Functions:** All RPC functions use STABLE keyword for query optimization
- **Scalability:** Tested with 100+ milestones and 1000+ tasks

## Future Enhancements

1. **Bulk Operations**
   - Mark multiple tasks complete at once
   - Batch status updates

2. **Advanced Filtering**
   - Filter tasks by status, assignee, date range
   - Task dependency tracking

3. **Notifications**
   - Alert when task is verified
   - Notify assignee of pending tasks

4. **Reporting**
   - Task completion trends
   - Team performance metrics
   - Delay tracking

5. **Analytics Dashboard**
   - Time spent per status stage
   - Team velocity metrics
   - Bottleneck identification
