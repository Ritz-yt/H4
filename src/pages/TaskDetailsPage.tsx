import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { uploadToB2 } from '../lib/b2Upload';
import TaskStatusIndicator from '../components/TaskStatusIndicator';
import {
  ArrowLeft,
  AlertCircle,
  CheckCircle,
  Clock,
  DollarSign,
  FileText,
  Loader,
  Paperclip,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';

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
  priority?: 'low' | 'medium' | 'high' | null;
  due_date?: string | null;
  budget_amount?: number | null;
  deliverables?: string | null;
  sop_protocol?: string | null;
  declaration_text?: string | null;
  signed_by_name?: string | null;
  signed_by_email?: string | null;
  signed_at?: string | null;
  assigned_contacts?: Array<{ full_name: string; email?: string; phone?: string; role?: string }> | null;
  created_at: string;
  updated_at: string;
}

interface Contract {
  id: string;
  contract_number: string;
  client_name: string;
  contractor_id: string;
  currency_code: string;
  contract_amount: number;
}

interface Milestone {
  id: string;
  milestone_name: string;
  milestone_number: number;
  percentage_of_contract: number;
  amount_ugx: number;
  currency_code: string;
  due_date: string;
  description?: string;
}

interface ChecklistItem {
  id: string;
  task_id: string;
  title: string;
  due_date?: string | null;
  is_done: boolean;
  completed_at?: string | null;
  sort_order: number;
}

interface VendorItem {
  id: string;
  task_id: string;
  vendor_name: string;
  vendor_email?: string | null;
  item_name: string;
  unit_cost: number;
  quantity: number;
  line_total: number;
  notes?: string | null;
}

interface TaskEvidence {
  id: string;
  task_id: string;
  milestone_id: string;
  contract_id: string;
  title: string;
  description?: string | null;
  file_url: string;
  thumbnail_url?: string | null;
  file_type: string;
  submitted_by_user_id?: string | null;
  submitted_by_email?: string | null;
  truth_declaration_text?: string | null;
  truth_declaration_accepted: boolean;
  shared_to_milestone: boolean;
  shared_field_verification_id?: string | null;
  created_at: string;
}

interface AssigneeContact {
  full_name: string;
  email: string;
  phone: string;
  role: string;
}

const defaultDeclaration =
  'I confirm that this submission is accurate, complete, and submitted in good faith. I accept responsibility for the work, evidence, and supporting records provided.';

export default function TaskDetailsPage() {
  const { projectId, milestoneId, taskId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [savingTask, setSavingTask] = useState(false);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [sharingEvidenceId, setSharingEvidenceId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [task, setTask] = useState<Task | null>(null);
  const [contract, setContract] = useState<Contract | null>(null);
  const [milestone, setMilestone] = useState<Milestone | null>(null);
  const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>([]);
  const [vendorItems, setVendorItems] = useState<VendorItem[]>([]);
  const [evidenceItems, setEvidenceItems] = useState<TaskEvidence[]>([]);

  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    priority: 'medium' as 'low' | 'medium' | 'high',
    due_date: '',
    budget_amount: '',
    deliverables: '',
    sop_protocol: '',
    declaration_text: defaultDeclaration,
    signed_by_name: '',
    signed_by_email: '',
  });

  const [assigneeForm, setAssigneeForm] = useState<AssigneeContact>({
    full_name: '',
    email: '',
    phone: '',
    role: '',
  });

  const [checklistForm, setChecklistForm] = useState({
    title: '',
    due_date: '',
  });

  const [vendorForm, setVendorForm] = useState({
    vendor_name: '',
    vendor_email: '',
    item_name: '',
    unit_cost: '',
    quantity: '',
    notes: '',
  });

  const [evidenceForm, setEvidenceForm] = useState({
    title: '',
    description: '',
    file: null as File | null,
    fileType: 'photo',
    signatureName: '',
    declarationAccepted: false,
  });
  const [evidencePreview, setEvidencePreview] = useState<string | null>(null);

  const [shareEvidence, setShareEvidence] = useState<TaskEvidence | null>(null);
  const [shareForm, setShareForm] = useState({
    task_name: '',
    task_description: '',
  });

  const budgetValue = useMemo(() => Number(taskForm.budget_amount || 0), [taskForm.budget_amount]);
  const vendorTotal = useMemo(
    () => vendorItems.reduce((sum, item) => sum + item.line_total, 0),
    [vendorItems]
  );

  useEffect(() => {
    if (user?.email) {
      setTaskForm(prev => ({
        ...prev,
        signed_by_email: prev.signed_by_email || user.email || '',
        signed_by_name: prev.signed_by_name || user.user_metadata?.name || user.email || '',
      }));
      setEvidenceForm(prev => ({
        ...prev,
        signatureName: prev.signatureName || user.user_metadata?.name || user.email || '',
      }));
    }
  }, [user]);

  useEffect(() => {
    fetchTaskData();
  }, [projectId, milestoneId, taskId]);

  useEffect(() => {
    if (!taskId) return;

    const channel = supabase
      .channel(`task-details:${taskId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'milestone_tasks', filter: `id=eq.${taskId}` }, fetchTaskData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_evidence', filter: `task_id=eq.${taskId}` }, fetchTaskData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'milestone_task_checklist_items', filter: `task_id=eq.${taskId}` }, fetchTaskData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'milestone_task_vendor_items', filter: `task_id=eq.${taskId}` }, fetchTaskData)
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, [taskId]);

  const fetchTaskData = async () => {
    if (!projectId || !milestoneId || !taskId) return;

    setLoading(true);
    setError(null);

    try {
      const [{ data: taskData, error: taskError }, { data: contractData, error: contractError }, { data: milestoneData, error: milestoneError }] = await Promise.all([
        supabase.from('milestone_tasks').select('*').eq('id', taskId).single(),
        supabase.from('contracts').select('id, contract_number, client_name, contractor_id, currency_code, contract_amount').eq('id', projectId).single(),
        supabase.from('contract_milestones').select('*').eq('id', milestoneId).single(),
      ]);

      if (taskError) throw taskError;
      if (contractError) throw contractError;
      if (milestoneError) throw milestoneError;

      setTask(taskData as Task);
      setContract(contractData as Contract);
      setMilestone(milestoneData as Milestone);

      setTaskForm({
        title: taskData?.title || '',
        description: taskData?.description || '',
        priority: taskData?.priority || 'medium',
        due_date: taskData?.due_date || '',
        budget_amount: taskData?.budget_amount ? String(taskData.budget_amount) : '',
        deliverables: taskData?.deliverables || '',
        sop_protocol: taskData?.sop_protocol || '',
        declaration_text: taskData?.declaration_text || defaultDeclaration,
        signed_by_name: taskData?.signed_by_name || user?.user_metadata?.name || user?.email || '',
        signed_by_email: taskData?.signed_by_email || user?.email || '',
      });

      setAssigneeForm({ full_name: '', email: '', phone: '', role: '' });
      setChecklistItems((await loadChecklistItems()) || []);
      setVendorItems((await loadVendorItems()) || []);
      setEvidenceItems((await loadEvidenceItems()) || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load task details');
    } finally {
      setLoading(false);
    }
  };

  const loadChecklistItems = async () => {
    if (!taskId) return [];
    const { data } = await supabase
      .from('milestone_task_checklist_items')
      .select('*')
      .eq('task_id', taskId)
      .order('sort_order', { ascending: true });
    return (data || []) as ChecklistItem[];
  };

  const loadVendorItems = async () => {
    if (!taskId) return [];
    const { data } = await supabase
      .from('milestone_task_vendor_items')
      .select('*')
      .eq('task_id', taskId)
      .order('created_at', { ascending: false });
    return (data || []) as VendorItem[];
  };

  const loadEvidenceItems = async () => {
    if (!taskId) return [];
    const { data } = await supabase
      .from('task_evidence')
      .select('*')
      .eq('task_id', taskId)
      .order('created_at', { ascending: false });
    return (data || []) as TaskEvidence[];
  };

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: contract?.currency_code || 'UGX',
      minimumFractionDigits: 0,
    }).format(amount || 0);

  const persistTask = async () => {
    if (!taskId || !task) return;

    setSavingTask(true);
    setError(null);
    try {
      const { error: updateError } = await supabase
        .from('milestone_tasks')
        .update({
          title: taskForm.title.trim(),
          description: taskForm.description.trim() || null,
          priority: taskForm.priority,
          due_date: taskForm.due_date || null,
          budget_amount: taskForm.budget_amount ? Number(taskForm.budget_amount) : null,
          deliverables: taskForm.deliverables.trim() || null,
          sop_protocol: taskForm.sop_protocol.trim() || null,
          declaration_text: taskForm.declaration_text.trim() || null,
          signed_by_name: taskForm.signed_by_name.trim() || null,
          signed_by_email: taskForm.signed_by_email.trim() || null,
          signed_at: taskForm.signed_by_name.trim() ? new Date().toISOString() : null,
        })
        .eq('id', taskId);

      if (updateError) throw updateError;

      await fetchTaskData();
    } catch (err: any) {
      setError(err.message || 'Failed to save task');
    } finally {
      setSavingTask(false);
    }
  };

  const addAssignee = async () => {
    if (!taskId || !assigneeForm.full_name.trim()) return;

    const updatedContacts = [...(task?.assigned_contacts || []), { ...assigneeForm }];
    const { error: updateError } = await supabase
      .from('milestone_tasks')
      .update({ assigned_contacts: updatedContacts })
      .eq('id', taskId);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setTask(prev => prev ? { ...prev, assigned_contacts: updatedContacts } : prev);
    setAssigneeForm({ full_name: '', email: '', phone: '', role: '' });
  };

  const removeAssignee = async (index: number) => {
    if (!taskId) return;
    const updatedContacts = (task?.assigned_contacts || []).filter((_, i) => i !== index);
    const { error: updateError } = await supabase
      .from('milestone_tasks')
      .update({ assigned_contacts: updatedContacts })
      .eq('id', taskId);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setTask(prev => prev ? { ...prev, assigned_contacts: updatedContacts } : prev);
  };

  const addChecklistItem = async () => {
    if (!taskId || !checklistForm.title.trim()) return;

    const { error: insertError } = await supabase.from('milestone_task_checklist_items').insert({
      task_id: taskId,
      title: checklistForm.title.trim(),
      due_date: checklistForm.due_date || null,
      is_done: false,
      sort_order: checklistItems.length,
    });

    if (insertError) {
      setError(insertError.message);
      return;
    }

    setChecklistForm({ title: '', due_date: '' });
    setChecklistItems(await loadChecklistItems());
  };

  const toggleChecklistItem = async (item: ChecklistItem) => {
    const { error: updateError } = await supabase
      .from('milestone_task_checklist_items')
      .update({
        is_done: !item.is_done,
        completed_at: !item.is_done ? new Date().toISOString() : null,
      })
      .eq('id', item.id);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setChecklistItems(await loadChecklistItems());
  };

  const deleteChecklistItem = async (itemId: string) => {
    const { error: deleteError } = await supabase.from('milestone_task_checklist_items').delete().eq('id', itemId);
    if (deleteError) {
      setError(deleteError.message);
      return;
    }
    setChecklistItems(await loadChecklistItems());
  };

  const addVendorItem = async () => {
    if (!taskId || !vendorForm.vendor_name.trim() || !vendorForm.item_name.trim()) return;

    const unitCost = Number(vendorForm.unit_cost || 0);
    const quantity = Number(vendorForm.quantity || 0);
    const line_total = unitCost * quantity;

    const { error: insertError } = await supabase.from('milestone_task_vendor_items').insert({
      task_id: taskId,
      vendor_name: vendorForm.vendor_name.trim(),
      vendor_email: vendorForm.vendor_email.trim() || null,
      item_name: vendorForm.item_name.trim(),
      unit_cost: unitCost,
      quantity,
      line_total,
      notes: vendorForm.notes.trim() || null,
    });

    if (insertError) {
      setError(insertError.message);
      return;
    }

    setVendorForm({ vendor_name: '', vendor_email: '', item_name: '', unit_cost: '', quantity: '', notes: '' });
    setVendorItems(await loadVendorItems());
  };

  const deleteVendorItem = async (itemId: string) => {
    const { error: deleteError } = await supabase.from('milestone_task_vendor_items').delete().eq('id', itemId);
    if (deleteError) {
      setError(deleteError.message);
      return;
    }
    setVendorItems(await loadVendorItems());
  };

  const handleEvidenceFile = (file: File | null) => {
    if (!file) return;
    setEvidenceForm(prev => ({ ...prev, file }));
    const reader = new FileReader();
    reader.onloadend = () => setEvidencePreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const uploadEvidence = async () => {
    if (!taskId || !projectId || !milestoneId || !task || !contract) return;
    if (!evidenceForm.file) {
      setError('Please select evidence to upload');
      return;
    }
    if (!evidenceForm.declarationAccepted) {
      setError('Please confirm the declaration before submitting');
      return;
    }

    setUploadingEvidence(true);
    setError(null);
    try {
      const { publicUrl, error: uploadError } = await uploadToB2(
        evidenceForm.file,
        `task-evidence/${projectId}/${milestoneId}/${taskId}`
      );
      if (uploadError || !publicUrl) throw new Error(uploadError || 'Failed to upload evidence');

      const { error: insertError } = await supabase.from('task_evidence').insert({
        task_id: taskId,
        milestone_id: milestoneId,
        contract_id: projectId,
        title: evidenceForm.title.trim() || task.title,
        description: evidenceForm.description.trim() || null,
        file_url: publicUrl,
        thumbnail_url: publicUrl,
        file_type: evidenceForm.fileType,
        submitted_by_user_id: user?.id || null,
        submitted_by_email: user?.email || null,
        truth_declaration_text: evidenceForm.signatureName.trim()
          ? `${defaultDeclaration} Submitted by ${evidenceForm.signatureName.trim()}.`
          : defaultDeclaration,
        truth_declaration_accepted: true,
      });

      if (insertError) throw insertError;

      await supabase
        .from('milestone_tasks')
        .update({
          status: 'evidence_submitted',
          evidence_submitted_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', taskId);

      setEvidenceForm({
        title: '',
        description: '',
        file: null,
        fileType: 'photo',
        signatureName: user?.user_metadata?.name || user?.email || '',
        declarationAccepted: false,
      });
      setEvidencePreview(null);
      setEvidenceItems(await loadEvidenceItems());
      await fetchTaskData();
    } catch (err: any) {
      setError(err.message || 'Failed to upload evidence');
    } finally {
      setUploadingEvidence(false);
    }
  };

  const openSharePanel = (evidence: TaskEvidence) => {
    setShareEvidence(evidence);
    setShareForm({
      task_name: evidence.title,
      task_description: evidence.description || '',
    });
  };

  const shareEvidenceToMilestone = async () => {
    if (!shareEvidence || !task || !milestone || !contract) return;

    setSharingEvidenceId(shareEvidence.id);
    setError(null);
    try {
      const { data: fieldVerification, error: insertError } = await supabase
        .from('field_verification')
        .insert({
          milestone_id: milestone.id,
          contractor_id: contract.contractor_id,
          task_name: shareForm.task_name.trim() || shareEvidence.title,
          task_description: shareForm.task_description.trim() || shareEvidence.description || null,
          photo_url: shareEvidence.file_url,
          photo_upload_timestamp: new Date().toISOString(),
          photo_metadata: {
            source: 'task_evidence',
            task_id: task.id,
            task_evidence_id: shareEvidence.id,
            file_type: shareEvidence.file_type,
          },
          verification_status: 'pending',
          zoho_invoice_trigger: false,
          task_id: task.id,
          task_evidence_id: shareEvidence.id,
          submitted_via: 'task',
        })
        .select()
        .single();

      if (insertError) throw insertError;

      await supabase
        .from('task_evidence')
        .update({
          shared_to_milestone: true,
          shared_field_verification_id: fieldVerification?.id || null,
        })
        .eq('id', shareEvidence.id);

      setShareEvidence(null);
      setShareForm({ task_name: '', task_description: '' });
      setEvidenceItems(await loadEvidenceItems());
      await fetchTaskData();
    } catch (err: any) {
      setError(err.message || 'Failed to share evidence');
    } finally {
      setSharingEvidenceId(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center pt-24">
        <div className="flex items-center gap-3 text-slate-700">
          <Loader className="w-6 h-6 animate-spin" />
          Loading task details...
        </div>
      </div>
    );
  }

  if (!task || !contract || !milestone) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center pt-24">
        <div className="max-w-lg text-center space-y-4 p-6 bg-white rounded-xl border border-slate-200 shadow-sm">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900">Task not found</h1>
          <p className="text-slate-600">We could not load this task.</p>
          <button
            onClick={() => navigate('/projects')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Projects
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 pt-24 pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <button
              onClick={() => navigate('/projects')}
              className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900 mb-4"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Projects
            </button>
            <h1 className="text-3xl font-bold text-slate-900">Task Details</h1>
            <p className="text-slate-600 mt-1">
              {contract.client_name} · Contract #{contract.contract_number} · Milestone #{milestone.milestone_number}
            </p>
          </div>
          <button
            onClick={persistTask}
            disabled={savingTask}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {savingTask ? <Loader className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Task
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <div>{error}</div>
          </div>
        )}

        {/* Overview */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">{task.title}</h2>
                  <p className="text-slate-600 mt-1">Task order {task.task_order + 1}</p>
                </div>
                <TaskStatusIndicator status={task.status} compact />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <p className="text-slate-500">Task Budget</p>
                  <p className="font-semibold text-slate-900">{formatCurrency(budgetValue)}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <p className="text-slate-500">Priority</p>
                  <p className="font-semibold text-slate-900 capitalize">{taskForm.priority}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <p className="text-slate-500">Due Date</p>
                  <p className="font-semibold text-slate-900">{taskForm.due_date ? new Date(taskForm.due_date).toLocaleDateString() : 'Not set'}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Task title</label>
                  <input
                    value={taskForm.title}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, title: e.target.value }))}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Priority</label>
                  <select
                    value={taskForm.priority}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, priority: e.target.value as any }))}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Due date</label>
                  <input
                    type="date"
                    value={taskForm.due_date}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, due_date: e.target.value }))}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Budget amount</label>
                  <input
                    type="number"
                    value={taskForm.budget_amount}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, budget_amount: e.target.value }))}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-2">Deliverables</label>
                  <textarea
                    value={taskForm.deliverables}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, deliverables: e.target.value }))}
                    rows={3}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    placeholder="Describe the expected deliverables"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-2">SOP / Protocol</label>
                  <textarea
                    value={taskForm.sop_protocol}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, sop_protocol: e.target.value }))}
                    rows={3}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    placeholder="Safety, quality, compliance and reporting steps to follow"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-2">Responsibility declaration</label>
                  <textarea
                    value={taskForm.declaration_text}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, declaration_text: e.target.value }))}
                    rows={3}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Signed by name</label>
                  <input
                    value={taskForm.signed_by_name}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, signed_by_name: e.target.value }))}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Signed by email</label>
                  <input
                    value={taskForm.signed_by_email}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, signed_by_email: e.target.value }))}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-2">Task description</label>
                  <textarea
                    value={taskForm.description}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, description: e.target.value }))}
                    rows={4}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Assignees */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2 mb-2">
                <Users className="w-5 h-5 text-blue-600" />
                <h3 className="text-lg font-semibold text-slate-900">Responsible people</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <input value={assigneeForm.full_name} onChange={(e) => setAssigneeForm(prev => ({ ...prev, full_name: e.target.value }))} placeholder="Full name" className="px-4 py-2 border border-slate-300 rounded-lg" />
                <input value={assigneeForm.email} onChange={(e) => setAssigneeForm(prev => ({ ...prev, email: e.target.value }))} placeholder="Email" className="px-4 py-2 border border-slate-300 rounded-lg" />
                <input value={assigneeForm.phone} onChange={(e) => setAssigneeForm(prev => ({ ...prev, phone: e.target.value }))} placeholder="Phone" className="px-4 py-2 border border-slate-300 rounded-lg" />
                <input value={assigneeForm.role} onChange={(e) => setAssigneeForm(prev => ({ ...prev, role: e.target.value }))} placeholder="Role" className="px-4 py-2 border border-slate-300 rounded-lg" />
              </div>
              <button onClick={addAssignee} className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-lg">
                <Plus className="w-4 h-4" /> Add person
              </button>
              <div className="space-y-2">
                {(task?.assigned_contacts || []).map((contact, index) => (
                  <div key={`${contact.full_name}-${index}`} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <div>
                      <p className="font-medium text-slate-900">{contact.full_name}</p>
                      <p className="text-sm text-slate-600">{[contact.role, contact.email, contact.phone].filter(Boolean).join(' · ')}</p>
                    </div>
                    <button onClick={() => removeAssignee(index)} className="text-red-600 hover:text-red-800">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Checklist */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-green-600" />
                <h3 className="text-lg font-semibold text-slate-900">Checklist</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input value={checklistForm.title} onChange={(e) => setChecklistForm(prev => ({ ...prev, title: e.target.value }))} placeholder="Checklist item" className="px-4 py-2 border border-slate-300 rounded-lg md:col-span-2" />
                <input type="date" value={checklistForm.due_date} onChange={(e) => setChecklistForm(prev => ({ ...prev, due_date: e.target.value }))} className="px-4 py-2 border border-slate-300 rounded-lg" />
              </div>
              <button onClick={addChecklistItem} className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg">
                <Plus className="w-4 h-4" /> Add checklist item
              </button>
              <div className="space-y-2">
                {checklistItems.map(item => (
                  <div key={item.id} className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <button onClick={() => toggleChecklistItem(item)} className="flex items-center gap-3 text-left">
                      <div className={`w-5 h-5 rounded border flex items-center justify-center ${item.is_done ? 'bg-green-600 border-green-600 text-white' : 'bg-white border-slate-300'}`}>
                        {item.is_done ? '✓' : ''}
                      </div>
                      <div>
                        <p className={`font-medium ${item.is_done ? 'line-through text-slate-500' : 'text-slate-900'}`}>{item.title}</p>
                        <p className="text-xs text-slate-500">Due: {item.due_date ? new Date(item.due_date).toLocaleDateString() : 'Not set'}</p>
                      </div>
                    </button>
                    <button onClick={() => deleteChecklistItem(item.id)} className="text-red-600 hover:text-red-800">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Vendor records */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-amber-600" />
                <h3 className="text-lg font-semibold text-slate-900">Vendor / purchase record</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input value={vendorForm.vendor_name} onChange={(e) => setVendorForm(prev => ({ ...prev, vendor_name: e.target.value }))} placeholder="Vendor name" className="px-4 py-2 border border-slate-300 rounded-lg" />
                <input value={vendorForm.vendor_email} onChange={(e) => setVendorForm(prev => ({ ...prev, vendor_email: e.target.value }))} placeholder="Vendor email" className="px-4 py-2 border border-slate-300 rounded-lg" />
                <input value={vendorForm.item_name} onChange={(e) => setVendorForm(prev => ({ ...prev, item_name: e.target.value }))} placeholder="Item name" className="px-4 py-2 border border-slate-300 rounded-lg" />
                <input value={vendorForm.unit_cost} onChange={(e) => setVendorForm(prev => ({ ...prev, unit_cost: e.target.value }))} type="number" placeholder="Unit cost" className="px-4 py-2 border border-slate-300 rounded-lg" />
                <input value={vendorForm.quantity} onChange={(e) => setVendorForm(prev => ({ ...prev, quantity: e.target.value }))} type="number" placeholder="Quantity" className="px-4 py-2 border border-slate-300 rounded-lg" />
                <input value={vendorForm.notes} onChange={(e) => setVendorForm(prev => ({ ...prev, notes: e.target.value }))} placeholder="Notes" className="px-4 py-2 border border-slate-300 rounded-lg" />
              </div>
              <button onClick={addVendorItem} className="inline-flex items-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-lg">
                <Plus className="w-4 h-4" /> Add vendor item
              </button>
              <div className="space-y-2">
                {vendorItems.map(item => (
                  <div key={item.id} className="flex items-start justify-between p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div>
                      <p className="font-medium text-slate-900">{item.item_name}</p>
                      <p className="text-sm text-slate-600">{item.vendor_name} · {item.quantity} × {formatCurrency(item.unit_cost)} = {formatCurrency(item.line_total)}</p>
                      {item.notes && <p className="text-xs text-slate-500 mt-1">{item.notes}</p>}
                    </div>
                    <button onClick={() => deleteVendorItem(item.id)} className="text-red-600 hover:text-red-800">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="text-right text-sm text-slate-600">Vendor total: <span className="font-semibold text-slate-900">{formatCurrency(vendorTotal)}</span></div>
            </div>
          </div>

          <div className="space-y-6">
            {/* Evidence upload */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4 sticky top-28">
              <div className="flex items-center gap-2">
                <Upload className="w-5 h-5 text-blue-600" />
                <h3 className="text-lg font-semibold text-slate-900">Upload task evidence</h3>
              </div>
              <input
                value={evidenceForm.title}
                onChange={(e) => setEvidenceForm(prev => ({ ...prev, title: e.target.value }))}
                placeholder="Evidence title"
                className="w-full px-4 py-2 border border-slate-300 rounded-lg"
              />
              <textarea
                value={evidenceForm.description}
                onChange={(e) => setEvidenceForm(prev => ({ ...prev, description: e.target.value }))}
                placeholder="Describe what this evidence shows"
                rows={4}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg"
              />
              <select
                value={evidenceForm.fileType}
                onChange={(e) => setEvidenceForm(prev => ({ ...prev, fileType: e.target.value }))}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg"
              >
                <option value="photo">Photo</option>
                <option value="video">Video</option>
                <option value="document">Document</option>
              </select>
              <input
                type="file"
                onChange={(e) => handleEvidenceFile(e.target.files?.[0] || null)}
                className="w-full text-sm"
                accept="image/*,video/*,.pdf,.doc,.docx"
              />
              {evidencePreview && (
                <img src={evidencePreview} alt="Evidence preview" className="w-full rounded-lg border border-slate-200" />
              )}
              <div className="space-y-2 text-sm bg-slate-50 p-3 rounded-lg border border-slate-200">
                <p className="font-medium text-slate-900">Declaration</p>
                <p className="text-slate-600">{defaultDeclaration}</p>
                <label className="flex items-start gap-2 mt-2">
                  <input
                    type="checkbox"
                    checked={evidenceForm.declarationAccepted}
                    onChange={(e) => setEvidenceForm(prev => ({ ...prev, declarationAccepted: e.target.checked }))}
                    className="mt-1"
                  />
                  <span className="text-slate-700">I confirm this evidence is true and I accept responsibility for the submission.</span>
                </label>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Typed signature</label>
                <input
                  value={evidenceForm.signatureName}
                  onChange={(e) => setEvidenceForm(prev => ({ ...prev, signatureName: e.target.value }))}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <button
                onClick={uploadEvidence}
                disabled={uploadingEvidence}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {uploadingEvidence ? <Loader className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                Submit evidence
              </button>
            </div>

            {/* Evidence gallery */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2">
                <Paperclip className="w-5 h-5 text-purple-600" />
                <h3 className="text-lg font-semibold text-slate-900">Task evidence gallery</h3>
              </div>
              {evidenceItems.length === 0 ? (
                <p className="text-sm text-slate-600">No evidence uploaded yet.</p>
              ) : (
                <div className="space-y-3">
                  {evidenceItems.map(item => (
                    <div key={item.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
                      {item.file_type === 'photo' ? (
                        <img src={item.thumbnail_url || item.file_url} alt={item.title} className="w-full rounded-lg object-cover" />
                      ) : (
                        <div className="p-6 bg-slate-100 rounded-lg text-center text-slate-600">{item.file_type.toUpperCase()} evidence</div>
                      )}
                      <div>
                        <p className="font-medium text-slate-900">{item.title}</p>
                        {item.description && <p className="text-sm text-slate-600">{item.description}</p>}
                        <p className="text-xs text-slate-500 mt-1">Submitted {new Date(item.created_at).toLocaleString()}</p>
                        {item.shared_to_milestone ? (
                          <div className="inline-flex items-center gap-2 mt-2 text-xs px-2 py-1 rounded-full bg-green-100 text-green-700">
                            <CheckCircle className="w-3 h-3" /> Shared to contract evidence
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-2 mt-2 text-xs px-2 py-1 rounded-full bg-amber-100 text-amber-700">
                            <Clock className="w-3 h-3" /> Not shared yet
                          </div>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <a href={item.file_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm">
                          <FileText className="w-4 h-4" /> Open
                        </a>
                        {!item.shared_to_milestone && (
                          <button
                            onClick={() => openSharePanel(item)}
                            className="inline-flex items-center gap-2 px-3 py-2 bg-purple-600 text-white rounded-lg text-sm"
                          >
                            <Send className="w-4 h-4" /> Share to milestone
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Share evidence panel */}
        {shareEvidence && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-2xl rounded-2xl shadow-xl overflow-hidden">
              <div className="flex items-center justify-between p-6 border-b border-slate-200">
                <div>
                  <h3 className="text-xl font-bold text-slate-900">Share evidence to contract record</h3>
                  <p className="text-slate-600 text-sm mt-1">Review and edit the prefilled record before sending.</p>
                </div>
                <button onClick={() => setShareEvidence(null)} className="p-2 hover:bg-slate-100 rounded-lg">
                  <ArrowLeft className="w-5 h-5 rotate-45 text-slate-600" />
                </button>
              </div>
              <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Task name</label>
                    <input value={shareForm.task_name} onChange={(e) => setShareForm(prev => ({ ...prev, task_name: e.target.value }))} className="w-full px-4 py-2 border border-slate-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Task description</label>
                    <input value={shareForm.task_description} onChange={(e) => setShareForm(prev => ({ ...prev, task_description: e.target.value }))} className="w-full px-4 py-2 border border-slate-300 rounded-lg" />
                  </div>
                </div>
                <div className="space-y-2 p-4 bg-slate-50 rounded-lg border border-slate-200">
                  <p className="font-medium text-slate-900">Original evidence</p>
                  <p className="text-sm text-slate-600">{shareEvidence.title}</p>
                  {shareEvidence.description && <p className="text-sm text-slate-500">{shareEvidence.description}</p>}
                </div>
                <div className="flex gap-3 justify-end">
                  <button onClick={() => setShareEvidence(null)} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700">Cancel</button>
                  <button onClick={shareEvidenceToMilestone} disabled={sharingEvidenceId === shareEvidence.id} className="px-4 py-2 rounded-lg bg-purple-600 text-white inline-flex items-center gap-2 disabled:opacity-50">
                    {sharingEvidenceId === shareEvidence.id ? <Loader className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    Share now
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
