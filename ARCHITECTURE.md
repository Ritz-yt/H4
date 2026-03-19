# Architecture & Data Flow

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         PROJECTS PAGE                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  ContractOverallProgress (Contract-Wide View)            │   │
│  │  Shows: 85% overall | 13 of 15 tasks complete            │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                   │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  MILESTONE 1: Foundation (3 tasks)                        │   │
│  ├──────────────────────────────────────────────────────────┤   │
│  │  MilestoneProgressBar: 3 of 3 (100%)                      │   │
│  ├──────────────────────────────────────────────────────────┤   │
│  │  MilestoneTasksList:                                      │   │
│  │    ✓ Task 1: "Excavation" [Invoiced]                     │   │
│  │    ✓ Task 2: "Concrete pour" [Invoiced]                  │   │
│  │    ✓ Task 3: "Curing" [Invoiced]                         │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                   │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  MILESTONE 2: Structure (5 tasks)                         │   │
│  ├──────────────────────────────────────────────────────────┤   │
│  │  MilestoneProgressBar: 2 of 5 (40%)                       │   │
│  ├──────────────────────────────────────────────────────────┤   │
│  │  MilestoneTasksList:                                      │   │
│  │    ✓ Task 1: "Steel frame" [Invoiced]                    │   │
│  │    ✓ Task 2: "Welding" [Invoiced]                        │   │
│  │    ⏳ Task 3: "Install columns" [Verified]               │   │
│  │    📋 Task 4: "Install beams" [Evidence submitted]       │   │
│  │    ○ Task 5: "Safety inspection" [Pending]               │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                   │
└─────────────────────────────────────────────────────────────────┘
```

## Database Schema (Simplified)

```
┌──────────────────┐
│   contracts      │
├──────────────────┤
│ id (UUID)        │
│ contract_number  │
│ status           │
│ amount           │
└────────┬─────────┘
         │
         │ 1:N
         │
┌────────▼──────────────────┐
│  contract_milestones       │
├────────────────────────────┤
│ id (UUID)                  │
│ contract_id (FK)           │
│ milestone_name             │
│ status                     │
│ amount_ugx                 │
└────────┬───────────────────┘
         │
         │ 1:N
         │
┌────────▼──────────────────────────┐
│     milestone_tasks                │
├────────────────────────────────────┤
│ id (UUID)                          │
│ milestone_id (FK)                  │
│ contract_id (FK)                   │
│ title                              │
│ status (pending, evidence_subm.,   │
│         verified, invoiced)        │
│ assigned_to_user_id                │
│ task_order                         │
│ evidence_submitted_at              │
│ verified_at                        │
│ invoiced_at                        │
└────────┬───────────────────────────┘
         │ 1:1
         │
┌────────▼──────────────────┐
│  field_verification       │
├───────────────────────────┤
│ id (UUID)                 │
│ milestone_id (FK)         │
│ photo_url                 │
│ verification_status       │
│ verified_by               │
└───────────────────────────┘
```

## Data Flow: Complete Task Lifecycle

```
1. TASK CREATION
   ┌─────────────────────────────────────┐
   │ User creates milestone with N tasks │
   └────────────────────┬────────────────┘
                        │
                        ▼
            ┌───────────────────────┐
            │ milestone_tasks       │
            │ (status: pending)     │
            │ Task 1                │
            │ Task 2                │
            │ Task 3                │
            └───────────────────────┘

2. EVIDENCE SUBMISSION
   ┌──────────────────────────────────────┐
   │ Team member submits photo/video      │
   │ Creates field_verification record    │
   └────────────────┬─────────────────────┘
                    │
         ┌──────────▼──────────┐
         │ TRIGGER FIRES:      │
         │ on_field_verification_submitted()
         │ - Finds pending task
         │ - Updates status to evidence_submitted
         │ - Sets evidence_submitted_at
         │ - Links field_verification.id
         └──────────┬──────────┘
                    │
                    ▼
         ┌──────────────────────┐
         │ milestone_tasks      │
         │ (status: evidence    │
         │  _submitted)         │
         │ Task 1: ✓ Ready      │
         │ Task 2: ○ Pending    │
         │ Task 3: ○ Pending    │
         └──────────────────────┘

3. VERIFICATION APPROVAL
   ┌──────────────────────────────────────┐
   │ Reviewer approves evidence           │
   │ Updates field_verification.status    │
   │ to 'approved'                        │
   └────────────────┬─────────────────────┘
                    │
         ┌──────────▼──────────┐
         │ TRIGGER FIRES:      │
         │ on_field_verification_verified()
         │ - Finds linked task
         │ - Updates status to verified
         │ - Sets verified_at
         └──────────┬──────────┘
                    │
                    ▼
         ┌──────────────────────┐
         │ milestone_tasks      │
         │ (status: verified)   │
         │ Task 1: ✓ Verified   │
         │ Task 2: ○ Pending    │
         │ Task 3: ○ Pending    │
         └──────────────────────┘

4. INVOICE CREATION
   ┌──────────────────────────────────────┐
   │ Finance creates invoice for          │
   │ milestone                            │
   └────────────────┬─────────────────────┘
                    │
         ┌──────────▼──────────┐
         │ TRIGGER FIRES:      │
         │ on_milestone_invoice_created()
         │ - Finds all verified tasks
         │ - Updates status to invoiced
         │ - Sets invoiced_at
         └──────────┬──────────┘
                    │
                    ▼
         ┌──────────────────────┐
         │ milestone_tasks      │
         │ (status: invoiced)   │
         │ Task 1: ✓ Invoiced   │
         │ Task 2: ✓ Invoiced   │
         │ Task 3: ○ Pending    │
         └──────────────────────┘
         
         Progress: 2 of 3 = 67%
```

## Progress Calculation Flow

```
DATABASE LAYER
┌─────────────────────────────────────────────────────────┐
│                                                           │
│  SELECT COUNT(*) FROM milestone_tasks                    │
│  WHERE milestone_id = 'abc'                              │
│  AND status = 'invoiced'                                 │
│                                                           │
│  Result: 2 completed tasks                               │
│                                                           │
│  SELECT COUNT(*) FROM milestone_tasks                    │
│  WHERE milestone_id = 'abc'                              │
│                                                           │
│  Result: 3 total tasks                                   │
│                                                           │
└─────────────────┬───────────────────────────────────────┘
                  │
                  ▼
         ┌────────────────────┐
         │ RPC FUNCTION:      │
         │ get_milestone_      │
         │ progress()         │
         │                    │
         │ Calculates:        │
         │ - progress_        │
         │   fraction: 2/3    │
         │ - progress_        │
         │   percentage: 67%  │
         └────────┬───────────┘
                  │
                  ▼
    ┌─────────────────────────────┐
    │ REACT COMPONENT LAYER       │
    ├─────────────────────────────┤
    │                              │
    │ MilestoneProgressBar:        │
    │ ┌──────────────────────────┐ │
    │ │ [████████░░░░░░░░░░░░░░] │ │
    │ │ 2 of 3 (67%)             │ │
    │ │ Each task = 1/3           │ │
    │ └──────────────────────────┘ │
    │                              │
    │ Real-time updates via        │
    │ Supabase subscriptions      │
    │                              │
    └─────────────────────────────┘
```

## Real-Time Update Flow

```
MILESTONE_TASKS TABLE (Changes)
              │
              │ (INSERT, UPDATE, DELETE)
              │
              ▼
    ┌──────────────────────┐
    │ Supabase Real-Time   │
    │ Event Listener       │
    └──────────┬───────────┘
               │
               ▼
    ┌──────────────────────────┐
    │ Component useEffect      │
    │ Subscription             │
    └──────────┬───────────────┘
               │
               ▼
    ┌──────────────────────────┐
    │ Re-fetch data from RPC   │
    │ function                 │
    └──────────┬───────────────┘
               │
               ▼
    ┌──────────────────────────┐
    │ Update state             │
    │ Trigger re-render        │
    └──────────┬───────────────┘
               │
               ▼
    ┌──────────────────────────┐
    │ UI Updates Instantly     │
    │ - Progress bar moves     │
    │ - Status indicators      │
    │   change color           │
    │ - Task counts update     │
    └──────────────────────────┘
```

## Component Composition

```
┌─────────────────────────────────────────────────────┐
│         PROJECT PAGE / DASHBOARD                    │
├─────────────────────────────────────────────────────┤
│                                                      │
│  ┌─────────────────────────────────────────────┐   │
│  │ ContractOverallProgress                     │   │
│  │ (Fetches: get_contract_progress)            │   │
│  │ - Contract-wide view                        │   │
│  │ - Overall % complete                        │   │
│  │ - Milestone breakdown                       │   │
│  └─────────────────────────────────────────────┘   │
│                                                      │
│  ┌─────────────────────────────────────────────┐   │
│  │ FOREACH Milestone                           │   │
│  ├─────────────────────────────────────────────┤   │
│  │                                              │   │
│  │  ┌──────────────────────────────────────┐   │   │
│  │  │ MilestoneProgressBar                 │   │   │
│  │  │ (Fetches: get_milestone_progress)    │   │   │
│  │  │ - Shows 2 of 3 (67%)                 │   │   │
│  │  │ - Progress bar animation             │   │   │
│  │  └──────────────────────────────────────┘   │   │
│  │                                              │   │
│  │  ┌──────────────────────────────────────┐   │   │
│  │  │ MilestoneTasksList                   │   │   │
│  │  │ (Fetches: milestone_tasks)           │   │   │
│  │  │                                      │   │   │
│  │  │  FOREACH Task                        │   │   │
│  │  │  ├─ Title                            │   │   │
│  │  │  ├─ Assignee                         │   │   │
│  │  │  └─ TaskStatusIndicator              │   │   │
│  │  │     (Shows: 4-stage pipeline)        │   │   │
│  │  │     pending → evidence →             │   │   │
│  │  │     verified → invoiced              │   │   │
│  │  └──────────────────────────────────────┘   │   │
│  │                                              │   │
│  └─────────────────────────────────────────────┘   │
│                                                      │
└─────────────────────────────────────────────────────┘
```

## Trigger Dependency Chain

```
EVENT: field_verification INSERT
       ├─────────────────────────────────┐
       │                                 │
       ▼                                 │
[on_field_verification_submitted]       │
├─ Finds pending task                   │
├─ Updates task.status                  │
│  → evidence_submitted                 │
├─ Sets evidence_submitted_at           │
└─ Links field_verification_id          │
       │                                 │
       └────────────┬────────────────────┘
                    │
                    ▼
         USER APPROVES EVIDENCE
         └─ Updates field_verification.verification_status
                    │
                    ▼
[on_field_verification_verified]
├─ Finds linked task
├─ Updates task.status
│  → verified
└─ Sets verified_at
                    │
                    ▼
         FINANCE CREATES INVOICE
         └─ INSERT INTO invoices
            WHERE milestone_id = task.milestone_id
                    │
                    ▼
[on_milestone_invoice_created]
├─ Finds verified tasks
├─ Updates task.status
│  → invoiced
└─ Sets invoiced_at
                    │
                    ▼
       PROGRESS BAR UPDATES
       (100% complete when all
        tasks are invoiced)
```

## Status Transition Diagram

```
                    ┌──────────────┐
                    │   PENDING    │
                    │   (Start)    │
                    └──────┬───────┘
                           │
         field_verification submitted
                           │
                           ▼
                ┌──────────────────────┐
                │ EVIDENCE_SUBMITTED   │
                │ (Under Review)       │
                └──────────┬───────────┘
                           │
         reviewer approves evidence
                           │
                           ▼
                    ┌──────────────┐
                    │  VERIFIED    │
                    │ (Approved)   │
                    └──────┬───────┘
                           │
         invoice created for milestone
                           │
                           ▼
                    ┌──────────────┐
                    │  INVOICED    │
                    │  (Complete)  │
                    └──────────────┘

Each transition is:
- Automatic (via triggers)
- Timestamped
- Non-reversible (one direction only)
```

## Fractional Progress Examples

```
SCENARIO 1: 3 TASKS
Task 1: Pending      │ Progress: 0/3 = 0%
Task 2: Pending      │ [░░░░░░░░░░░░░░░░░░░░░░░░] 0%
Task 3: Pending      │

Task 1: Invoiced     │ Progress: 1/3 = 33%
Task 2: Pending      │ [████░░░░░░░░░░░░░░░░░░░] 33%
Task 3: Pending      │

Task 1: Invoiced     │ Progress: 2/3 = 67%
Task 2: Invoiced     │ [████████████░░░░░░░░░░░] 67%
Task 3: Pending      │

Task 1: Invoiced     │ Progress: 3/3 = 100%
Task 2: Invoiced     │ [████████████████████████] 100%
Task 3: Invoiced     │


SCENARIO 2: 7 TASKS
Progress increases by 1/7 (14.3%) per task

Task 1 done:   14% |████░░░░░░░░░░░░░░░░░░░░░░
Task 2 done:   29% |██████░░░░░░░░░░░░░░░░░░░░
Task 3 done:   43% |████████████░░░░░░░░░░░░░░
Task 4 done:   57% |██████████████████░░░░░░░░
Task 5 done:   71% |████████████████████████░░
Task 6 done:   86% |██████████████████████████░
Task 7 done:  100% |████████████████████████████
```

---

This architecture ensures:
- ✅ Automatic status tracking (no manual updates needed)
- ✅ Fractional progress visibility (1/N per task)
- ✅ Real-time UI updates (via subscriptions)
- ✅ Single source of truth (database)
- ✅ Sequential workflow (pending → invoiced only)
