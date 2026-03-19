# Quick Start: Task-Based Milestone Progress Tracking

## What Changed

Your milestone/project tracking now works at the **task level** instead of just milestone completion:

**Before:** A milestone is either done or not done
**After:** Each milestone has N tasks → Progress = Tasks Completed / Total Tasks

## The Pipeline

Every task goes through 4 stages:

```
① Pending
   ↓ (Evidence submitted via field_verification)
② Evidence Submitted  
   ↓ (Reviewer approves evidence)
③ Verified
   ↓ (Invoice created)
④ Invoiced ✓ COMPLETE
```

## Database Setup

Run this migration file:
```
database/030_milestone_tasks_and_progress_tracking.sql
```

This creates:
- ✅ `milestone_tasks` table
- ✅ Auto-tracking triggers
- ✅ Progress calculation functions
- ✅ RLS policies

## New Components

### 1. TaskStatusIndicator
Shows where a task is in the pipeline

```tsx
// Compact badge
<TaskStatusIndicator status="verified" compact={true} />
// Output: ✓ Verified

// Full pipeline
<TaskStatusIndicator 
  status="verified" 
  compact={false}
  timestamps={{...}}
/>
// Shows visual 4-stage pipeline with dates
```

### 2. MilestoneProgressBar
Shows milestone progress using fractional math

```tsx
<MilestoneProgressBar milestoneId={id} />
// Shows: "2 of 3 tasks (67%)" with progress bar
```

### 3. MilestoneTasksList
Shows all tasks in a milestone with live updates

```tsx
<MilestoneTasksList milestoneId={id} />
// Expandable list with status pipeline for each task
```

### 4. ContractOverallProgress
Shows contract-wide progress across ALL milestones

```tsx
<ContractOverallProgress contractId={id} />
// Shows: 85% overall progress across entire contract
```

## Integration Steps

### Step 1: Create Tasks
When setting up a milestone, create N tasks:

```typescript
await supabase.from('milestone_tasks').insert([
  { milestone_id: 'xyz', contract_id: 'abc', title: 'Task 1', task_order: 0 },
  { milestone_id: 'xyz', contract_id: 'abc', title: 'Task 2', task_order: 1 },
  { milestone_id: 'xyz', contract_id: 'abc', title: 'Task 3', task_order: 2 },
]);
```

### Step 2: Add Components to Projects Page
```tsx
import MilestoneTasksList from './components/MilestoneTasksList';
import MilestoneProgressBar from './components/MilestoneProgressBar';
import ContractOverallProgress from './components/ContractOverallProgress';

export default function ProjectsPage() {
  return (
    <>
      {/* Contract-wide view */}
      <ContractOverallProgress contractId={contractId} />
      
      {/* Per-milestone view */}
      {milestones.map(m => (
        <div key={m.id}>
          <h3>{m.milestone_name}</h3>
          <MilestoneProgressBar milestoneId={m.id} />
          <MilestoneTasksList milestoneId={m.id} />
        </div>
      ))}
    </>
  );
}
```

### Step 3: Auto-Tracking (Already Works!)
When user submits proof of work:
- ✅ field_verification created
- ✅ Trigger finds pending task
- ✅ Task auto-advances to "evidence_submitted"
- ✅ Progress bar updates automatically

**No additional code needed!**

## Real-World Example

**Contract:** Build 3-Story Office
- **Milestone 1:** Foundation (3 tasks)
- **Milestone 2:** Structure (5 tasks)  
- **Milestone 3:** Finishing (4 tasks)

**Total:** 12 tasks

**Current Status:**
- Foundation tasks: 3/3 invoiced (100%)
- Structure tasks: 2/5 verified (40%)
- Finishing tasks: 0/4 pending (0%)

**Overall Progress:**
```
5 of 12 tasks complete = 42% contract progress

[████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░] 42%

Status breakdown:
- Invoiced: 3 tasks (Foundation complete)
- Verified: 2 tasks (Half of Structure)
- Evidence submitted: ? tasks (In review)
- Pending: ? tasks (Not started)
```

## How Progress Works

### Fractional System
```
3 tasks → each task = 1/3 = 33% progress
7 tasks → each task = 1/7 = 14% progress
N tasks → each task = 1/N

Example: 5 tasks, 3 complete = 3/5 = 60%
```

## Key Files

| File | Purpose |
|------|---------|
| `database/030_milestone_tasks_and_progress_tracking.sql` | Database schema + functions + triggers |
| `src/components/TaskStatusIndicator.tsx` | 4-stage pipeline visualization |
| `src/components/MilestoneProgressBar.tsx` | Progress bar for single milestone |
| `src/components/MilestoneTasksList.tsx` | Full task list with details |
| `src/components/ContractOverallProgress.tsx` | Contract-wide progress view |
| `IMPLEMENTATION_GUIDE.md` | Detailed documentation |

## Database Functions (For Queries)

```sql
-- Get milestone progress
SELECT * FROM get_milestone_progress('milestone-id');
-- Returns: total_tasks, completed_tasks, progress_fraction, progress_percentage

-- Get contract progress (across all milestones)
SELECT * FROM get_contract_progress('contract-id');
-- Returns: total_milestones, completed_milestones, total_tasks, completed_tasks, overall_percentage

-- Get status breakdown
SELECT * FROM get_milestone_status_breakdown('milestone-id');
-- Returns: pending_count, evidence_submitted_count, verified_count, invoiced_count
```

## Real-Time Updates

All components automatically update when:
- Task status changes
- New field verification submitted
- Evidence verified
- Invoice created

No manual refresh needed!

## Status Colors

- 🔘 **Gray** - Pending (awaiting work)
- 🔵 **Blue** - Evidence Submitted (under review)
- 🟢 **Green** - Verified (approved)
- 🟢 **Emerald** - Invoiced (complete)

## Common Questions

**Q: What if a milestone has 0 tasks?**
A: Progress shows "No tasks assigned yet"

**Q: Can I change task count after starting?**
A: Yes, add/delete tasks anytime. Progress recalculates automatically.

**Q: How are tasks ordered?**
A: By `task_order` column (0, 1, 2, ...)

**Q: What triggers auto-advancement?**
A: Triggers on field_verification insert/update and invoice create

**Q: Can tasks have dependencies?**
A: Not in current version. Future enhancement planned.

## Next Steps

1. ✅ Run the SQL migration
2. ✅ Add components to Projects page
3. ✅ Create tasks for existing milestones
4. ✅ Test evidence submission (should auto-advance task status)
5. ✅ Verify progress bar updates in real-time

## Need Help?

- See `IMPLEMENTATION_GUIDE.md` for detailed explanations
- Check database logs for trigger errors
- Verify RLS policies allow your user to read/write tasks
- Ensure field_verification.milestone_id is set

---

**Key Insight:** The fractional progress model (1/N per task) gives project managers **real visibility** into actual progress, not just milestone completion status.
