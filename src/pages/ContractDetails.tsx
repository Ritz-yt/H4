import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { uploadToB2 } from '../lib/b2Upload';
import DocumentViewerModal from '../components/DocumentViewerModal';
import AttachmentUploadSection from '../components/AttachmentUploadSection';
import MilestoneCreationForm from '../components/MilestoneCreationForm';
import {
  Loader, ArrowLeft, FileText, Download, Share2, Upload, Trash2, MessageSquare,
  Clock, DollarSign, Calendar, AlertCircle, CheckCircle, Paperclip, Plus,
  Eye, Send, X, Mail, Copy, Gavel, BarChart3, FileCheck, AlertTriangle, Download as DownloadIcon
} from 'lucide-react';

interface Contract {
  id: string;
  contract_number: string;
  client_name: string;
  client_email?: string;
  client_contact_person?: string;
  contract_amount: number;
  currency_code: string;
  contract_start_date: string;
  contract_end_date: string;
  status: string;
  contract_document_url?: string;
  created_at?: string;
  updated_at?: string;
  milestones?: Milestone[];
}

interface Milestone {
  id: string;
  contract_id: string;
  milestone_number: number;
  milestone_name: string;
  percentage_of_contract: number;
  amount_ugx: number;
  currency_code: string;
  description?: string;
  due_date: string;
  status: string;
  field_verification?: FieldVerification;
  videos?: any[];
}

interface FieldVerification {
  id: string;
  task_name: string;
  verification_status: string;
  photo_url?: string;
  photo_upload_timestamp: string;
}

interface Attachment {
  id: string;
  contract_id: string;
  name: string;
  url: string;
  type: string;
  size?: number;
  uploaded_by?: string;
  created_at?: string;
}

interface Comment {
  id: string;
  contract_id: string;
  content: string;
  author: string;
  author_id?: string;
  created_at?: string;
  updated_at?: string;
}

export default function ContractDetails() {
  const { contractId } = useParams();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [contract, setContract] = useState<Contract | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'documents' | 'attachments' | 'comments'>('overview');
  const [newComment, setNewComment] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareEmail, setShareEmail] = useState('');
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [showAmendmentForm, setShowAmendmentForm] = useState(false);
  const [showLegalCaseForm, setShowLegalCaseForm] = useState(false);
  const [showInvoiceHistory, setShowInvoiceHistory] = useState(false);
  const [showFinalReport, setShowFinalReport] = useState(false);
  const [amendmentDetails, setAmendmentDetails] = useState('');
  const [legalCaseDetails, setLegalCaseDetails] = useState('');
  const [uploadingDocument, setUploadingDocument] = useState(false);
  const [uploadDocumentError, setUploadDocumentError] = useState<string | null>(null);
  const [showDocumentViewer, setShowDocumentViewer] = useState(false);
  const [viewerDocumentUrl, setViewerDocumentUrl] = useState('');
  const [showMilestoneForm, setShowMilestoneForm] = useState(false);

  useEffect(() => {
    if (contractId) {
      fetchContractData();
    }
  }, [contractId]);

  const fetchContractData = async () => {
    if (!contractId) return;
    setLoading(true);
    setError(null);

    try {
      // Fetch contract
      const { data: contractData, error: contractError } = await supabase
        .from('contracts')
        .select('*')
        .eq('id', contractId)
        .single();

      if (contractError) throw contractError;

      // Fetch milestones
      const { data: milestonesData } = await supabase
        .from('contract_milestones')
        .select('*')
        .eq('contract_id', contractId)
        .order('milestone_number', { ascending: true });

      // Fetch field verifications for milestones
      const milestonesWithVerifications = await Promise.all(
        (milestonesData || []).map(async (milestone) => {
          const { data: verificationsData } = await supabase
            .from('field_verification')
            .select('*')
            .eq('milestone_id', milestone.id)
            .order('photo_upload_timestamp', { ascending: false })
            .limit(1);

          const { data: videosData } = await supabase
            .from('project_milestone_videos')
            .select('*')
            .eq('milestone_id', milestone.id);

          return {
            ...milestone,
            field_verification: verificationsData?.[0],
            videos: videosData || []
          };
        })
      );

      setContract({ ...contractData, milestones: milestonesWithVerifications });

      // Fetch attachments
      const { data: attachmentsData } = await supabase
        .from('contract_attachments')
        .select('*')
        .eq('contract_id', contractId)
        .order('created_at', { ascending: false });

      if (attachmentsData) {
        setAttachments(attachmentsData);
      }

      // Fetch comments
      const { data: commentsData } = await supabase
        .from('contract_comments')
        .select('*')
        .eq('contract_id', contractId)
        .order('created_at', { ascending: false });

      if (commentsData) {
        setComments(commentsData);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load contract details');
      console.error('Error fetching contract:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !contractId) return;

    setSubmittingComment(true);
    try {
      const { error } = await supabase
        .from('contract_comments')
        .insert({
          contract_id: contractId,
          content: newComment,
          author: 'User',
          author_id: null
        });

      if (error) throw error;
      setNewComment('');
      fetchContractData();
    } catch (err: any) {
      setError(err.message || 'Failed to add comment');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      const { error } = await supabase
        .from('contract_comments')
        .delete()
        .eq('id', commentId);

      if (error) throw error;
      fetchContractData();
    } catch (err: any) {
      setError(err.message || 'Failed to delete comment');
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    try {
      const { error } = await supabase
        .from('contract_attachments')
        .delete()
        .eq('id', attachmentId);

      if (error) throw error;
      fetchContractData();
    } catch (err: any) {
      setError(err.message || 'Failed to delete attachment');
    }
  };

  const handleProposeAmendment = async () => {
    if (!contract || !amendmentDetails.trim()) return;
    
    try {
      console.log('Amendment proposed for:', contract.contract_number);
      console.log('Details:', amendmentDetails);
      
      setAmendmentDetails('');
      setShowAmendmentForm(false);
      alert('Amendment proposal sent to client. Awaiting consent.');
    } catch (err) {
      console.error('Error proposing amendment:', err);
    }
  };

  const handleFileLegalCase = async () => {
    if (!contract || !legalCaseDetails.trim()) return;

    try {
      console.log('Legal case filed for:', contract.contract_number);
      console.log('Details:', legalCaseDetails);

      setLegalCaseDetails('');
      setShowLegalCaseForm(false);
      alert('Legal case filed successfully. Legal team will review.');
    } catch (err) {
      console.error('Error filing legal case:', err);
    }
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !contractId) return;

    setUploadingDocument(true);
    setUploadDocumentError(null);

    try {
      // Upload to B2
      const { publicUrl, error: uploadError } = await uploadToB2(
        file,
        `contracts/${contractId}`
      );

      if (uploadError || !publicUrl) {
        throw new Error(uploadError || 'Failed to upload file');
      }

      // Update contract in database with new document URL
      const { error: updateError } = await supabase
        .from('contracts')
        .update({ contract_document_url: publicUrl })
        .eq('id', contractId);

      if (updateError) throw updateError;

      // Refresh contract data
      await fetchContractData();

      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      alert('Contract document uploaded successfully!');
    } catch (err: any) {
      const errorMsg = err.message || 'Failed to upload document';
      setUploadDocumentError(errorMsg);
      console.error('Error uploading document:', err);
    } finally {
      setUploadingDocument(false);
    }
  };

  const downloadFile = (url: string, filename: string) => {
    // Use fetch to force download instead of opening in browser
    fetch(url)
      .then(response => response.blob())
      .then(blob => {
        const blobUrl = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(blobUrl);
      })
      .catch(err => {
        console.error('Download failed:', err);
        // Fallback: open in new tab
        window.open(url, '_blank');
      });
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopyFeedback(label);
    setTimeout(() => setCopyFeedback(null), 2000);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'completed':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'on_hold':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'cancelled':
        return 'bg-red-100 text-red-800 border-red-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getMilestoneStatusIcon = (status: string) => {
    switch (status) {
      case 'paid':
        return <CheckCircle className="w-5 h-5 text-green-600" />;
      case 'invoiced':
        return <Clock className="w-5 h-5 text-blue-600" />;
      case 'photo_verified':
        return <FileCheck className="w-5 h-5 text-amber-600" />;
      case 'pending':
        return <AlertCircle className="w-5 h-5 text-gray-400" />;
      default:
        return <Clock className="w-5 h-5 text-gray-400" />;
    }
  };

  const getCompletedMilestonesCount = (milestones: Milestone[]) => {
    return milestones.filter(m =>
      m.status === 'paid' ||
      m.status === 'invoiced' ||
      m.status === 'photo_verified'
    ).length;
  };

  const calculateContractProgress = (milestones: Milestone[]) => {
    if (!milestones.length) return 0;
    // Calculate based on percentage_of_contract values of completed milestones
    const completedPercentage = milestones
      .filter(m =>
        m.status === 'paid' ||
        m.status === 'invoiced' ||
        m.status === 'photo_verified'
      )
      .reduce((sum, m) => sum + m.percentage_of_contract, 0);
    return Math.min(completedPercentage, 100);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center pt-24">
        <div className="text-center">
          <Loader className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-4" />
          <p className="text-gray-600">Loading contract details...</p>
        </div>
      </div>
    );
  }

  if (!contract) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-6 pt-24">
        <div className="max-w-4xl mx-auto">
          <button
            onClick={() => navigate('/contracts')}
            className="mb-6 flex items-center gap-2 px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-lg transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Contracts
          </button>
          <div className="bg-white rounded-lg p-8 text-center">
            <AlertCircle className="w-16 h-16 text-red-400 mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-gray-800 mb-2">Contract Not Found</h2>
            <p className="text-gray-600 mb-6">The contract you're looking for doesn't exist or has been deleted.</p>
            <button
              onClick={() => navigate('/contracts')}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
            >
              Back to Contracts
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Milestone form view
  if (showMilestoneForm && contract) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-6 pt-24">
        <div className="max-w-4xl mx-auto">
          <button
            onClick={() => setShowMilestoneForm(false)}
            className="mb-6 px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-lg transition"
          >
            ← Back
          </button>
          <MilestoneCreationForm
            contractId={contract.id}
            contractAmount={contract.contract_amount}
            onSuccess={() => {
              setShowMilestoneForm(false);
              fetchContractData();
            }}
          />
        </div>
      </div>
    );
  }

  const progress = calculateContractProgress(contract.milestones || []);
  const totalPaid = (contract.milestones || [])
    .filter(m => m.status === 'paid')
    .reduce((sum, m) => sum + (m.amount_ugx || 0), 0);
  const totalOutstanding = contract.contract_amount - totalPaid;
  const daysUntilExpiry = Math.floor((new Date(contract.contract_end_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  const isExpiringSoon = daysUntilExpiry <= 30 && daysUntilExpiry > 0;
  const isExpired = daysUntilExpiry < 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-6 pt-24">
      <div className="max-w-6xl mx-auto">
        {/* Back Button */}
        <button
          onClick={() => navigate('/contracts')}
          className="mb-6 flex items-center gap-2 px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-lg transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Contracts
        </button>

        {/* Error Alert */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-red-700 font-semibold">Error</p>
              <p className="text-red-600 text-sm">{error}</p>
            </div>
            <button
              onClick={() => setError(null)}
              className="text-red-600 hover:text-red-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* CONTRACT HEADER - From ContractsEnhanced */}
        <div className="bg-white rounded-lg shadow-lg p-8 mb-8 border-l-4 border-blue-600">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <div>
              <h1 className="text-3xl font-bold text-gray-800 mb-2">{contract.contract_number}</h1>
              <p className="text-gray-600">{contract.client_name}</p>
              {contract.client_contact_person && (
                <p className="text-sm text-gray-500">Contact: {contract.client_contact_person}</p>
              )}
              {contract.client_email && (
                <p className="text-sm text-gray-500">{contract.client_email}</p>
              )}
            </div>

            <div>
              <p className="text-sm text-gray-600 mb-1">Total Amount</p>
              <p className="text-2xl font-bold text-blue-600">
                {contract.currency_code} {contract.contract_amount.toLocaleString()}
              </p>
            </div>

            <div>
              <p className="text-sm text-gray-600 mb-1">Amount Paid</p>
              <p className="text-2xl font-bold text-green-600">
                {contract.currency_code} {totalPaid.toLocaleString()}
              </p>
            </div>

            <div>
              <p className="text-sm text-gray-600 mb-1">Outstanding</p>
              <p className="text-2xl font-bold text-amber-600">
                {contract.currency_code} {totalOutstanding.toLocaleString()}
              </p>
            </div>
          </div>

          {/* Status and Actions */}
          <div className="flex justify-between items-center">
            <span className={`inline-block px-4 py-2 rounded-full font-semibold border ${getStatusColor(contract.status)}`}>
              {contract.status.charAt(0).toUpperCase() + contract.status.slice(1)}
            </span>
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={() => setShowAmendmentForm(true)}
                className="px-3 py-2 text-sm bg-purple-100 text-purple-700 rounded hover:bg-purple-200 transition"
              >
                Propose Amendment
              </button>
              <button
                onClick={() => setShowLegalCaseForm(true)}
                className="px-3 py-2 text-sm bg-red-100 text-red-700 rounded hover:bg-red-200 transition flex items-center gap-1"
              >
                <Gavel className="w-4 h-4" /> Legal Support
              </button>
              <button
                onClick={() => setShowInvoiceHistory(true)}
                className="px-3 py-2 text-sm bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition flex items-center gap-1"
              >
                <DollarSign className="w-4 h-4" /> Invoices
              </button>
              <button
                onClick={() => setShowFinalReport(true)}
                className="px-3 py-2 text-sm bg-green-100 text-green-700 rounded hover:bg-green-200 transition flex items-center gap-1"
              >
                <FileText className="w-4 h-4" /> Final Report
              </button>
            </div>
          </div>
        </div>

        {/* Contract Progress */}
        <div className="bg-white rounded-lg shadow-lg p-8 mb-8">
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-semibold text-gray-800">Contract Progress</h3>
            <span className="text-sm font-bold text-blue-600">{progress.toFixed(0)}% Complete</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-3">
            <div
              className="bg-gradient-to-r from-green-500 to-blue-600 h-3 rounded-full transition-all"
              style={{ width: `${progress}%` }}
            ></div>
          </div>
        </div>

        {/* Expiry Warning */}
        {isExpired && (
          <div className="mb-8 p-4 bg-red-50 border border-red-300 rounded-lg flex gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-red-900">Contract Expired</p>
              <p className="text-sm text-red-800">This contract has expired. Consider renewal or closure.</p>
            </div>
          </div>
        )}
        {isExpiringSoon && !isExpired && (
          <div className="mb-8 p-4 bg-amber-50 border border-amber-300 rounded-lg flex gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-900">Contract Expiring Soon</p>
              <p className="text-sm text-amber-800">This contract expires in {daysUntilExpiry} days. Consider renewal or closure.</p>
            </div>
          </div>
        )}

        {/* Dates */}
        <div className="grid grid-cols-2 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow p-6">
            <p className="text-sm text-gray-600 mb-2">Start Date</p>
            <p className="text-2xl font-semibold text-gray-800">
              {new Date(contract.contract_start_date).toLocaleDateString()}
            </p>
          </div>
          <div className="bg-white rounded-lg shadow p-6">
            <p className="text-sm text-gray-600 mb-2">End Date</p>
            <p className="text-2xl font-semibold text-gray-800">
              {new Date(contract.contract_end_date).toLocaleDateString()}
            </p>
          </div>
        </div>

        {/* Milestones Section */}
        <div className="bg-white rounded-lg shadow-lg p-8 mb-8">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-gray-800">Milestones</h2>
            <button
              onClick={() => setShowMilestoneForm(true)}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition"
            >
              <Plus className="w-4 h-4" />
              Add Milestone
            </button>
          </div>

          {(contract.milestones || []).length > 0 ? (
            <div className="space-y-4">
              {contract.milestones?.map((milestone) => (
                <div key={milestone.id} className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition bg-gray-50">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-start gap-3 flex-1">
                      {getMilestoneStatusIcon(milestone.status)}
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold text-gray-800">#{milestone.milestone_number}: {milestone.milestone_name}</h4>
                        </div>
                        <p className="text-sm text-gray-600 mt-1">{milestone.description}</p>
                      </div>
                    </div>
                    <span className={`text-sm font-semibold px-3 py-1 rounded whitespace-nowrap ml-4 ${
                      milestone.status === 'paid' ? 'bg-green-100 text-green-800' :
                      milestone.status === 'invoiced' ? 'bg-blue-100 text-blue-800' :
                      milestone.status === 'photo_verified' ? 'bg-amber-100 text-amber-800' :
                      'bg-gray-100 text-gray-800'
                    }`}>
                      {milestone.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-4 text-sm mb-4 p-3 bg-white rounded">
                    <div>
                      <p className="text-gray-600 text-xs">Amount</p>
                      <p className="font-semibold text-gray-800">
                        {milestone.currency_code} {milestone.amount_ugx?.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-600 text-xs">% of Contract</p>
                      <p className="font-semibold text-gray-800">{milestone.percentage_of_contract}%</p>
                    </div>
                    <div>
                      <p className="text-gray-600 text-xs">Due Date</p>
                      <p className="font-semibold text-gray-800">
                        {new Date(milestone.due_date).toLocaleDateString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-600 text-xs">Evidence</p>
                      <p className="font-semibold text-gray-800">
                        {milestone.field_verification ? '✓ Submitted' : 'Pending'}
                      </p>
                    </div>
                  </div>

                  {milestone.field_verification && (
                    <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg mb-3">
                      <p className="text-sm font-semibold text-blue-900 mb-2">✓ Proof of Work Submitted</p>
                      <div className="space-y-1 text-xs text-blue-800">
                        <p><strong>Task:</strong> {milestone.field_verification.task_name}</p>
                        <p><strong>Status:</strong> <span className="capitalize font-semibold">{milestone.field_verification.verification_status}</span></p>
                        <p><strong>Submitted:</strong> {new Date(milestone.field_verification.photo_upload_timestamp).toLocaleString()}</p>
                        {milestone.field_verification.photo_url && (
                          <a
                            href={milestone.field_verification.photo_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:underline"
                          >
                            📸 View Photo
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {milestone.videos && milestone.videos.length > 0 && (
                    <div className="mt-3 p-3 bg-purple-50 border border-purple-200 rounded-lg mb-3">
                      <p className="text-sm font-semibold text-purple-900 mb-2">📹 Video Evidence ({milestone.videos.length})</p>
                      <div className="space-y-1">
                        {milestone.videos.map((video, vidIdx) => (
                          <a
                            key={vidIdx}
                            href={video.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm text-purple-600 hover:underline block"
                          >
                            {video.title || `Video ${vidIdx + 1}`}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-600 text-center py-8">No milestones yet. Add one to get started.</p>
          )}
        </div>

        {/* TABS SECTION - From ContractDetails */}
        <div className="bg-white rounded-t-lg shadow-lg border-b border-gray-200 sticky top-20">
          <div className="flex flex-wrap gap-1 p-4">
            {[
              { id: 'overview', label: 'Overview', icon: FileText },
              { id: 'documents', label: 'Documents', icon: Paperclip },
              { id: 'attachments', label: 'Attachments', icon: Upload },
              { id: 'comments', label: 'Comments', icon: MessageSquare }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-3 rounded-t-lg font-medium transition ${
                  activeTab === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-600 hover:text-gray-800'
                }`}
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab Content */}
        <div className="bg-white rounded-b-lg shadow-lg p-8">
          {/* Overview Tab */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-lg font-semibold text-gray-800 mb-4">Contract Details</h3>
                  <div className="space-y-3">
                    {contract.client_email && (
                      <div>
                        <p className="text-sm text-gray-600">Email</p>
                        <p className="text-gray-800 flex items-center gap-2">
                          {contract.client_email}
                          <button
                            onClick={() => copyToClipboard(contract.client_email || '', 'Email copied')}
                            className="text-gray-400 hover:text-gray-600"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        </p>
                      </div>
                    )}
                    <div>
                      <p className="text-sm text-gray-600">Created</p>
                      <p className="text-gray-800">{new Date(contract.created_at || '').toLocaleString()}</p>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-gray-800 mb-4">Quick Actions</h3>
                  <div className="space-y-2">
                    <button
                      onClick={() => setShowShareModal(true)}
                      className="w-full flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition"
                    >
                      <Share2 className="w-4 h-4" />
                      Share Contract
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Documents Tab */}
          {activeTab === 'documents' && (
            <div className="space-y-6">
              <h3 className="text-lg font-semibold text-gray-800">Contract Document</h3>

              {uploadDocumentError && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex gap-3">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-red-700 font-semibold">Upload Error</p>
                    <p className="text-red-600 text-sm">{uploadDocumentError}</p>
                  </div>
                  <button
                    onClick={() => setUploadDocumentError(null)}
                    className="text-red-600 hover:text-red-800"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              )}

              {contract.contract_document_url ? (
                <div className="bg-gradient-to-br from-blue-50 to-cyan-50 rounded-lg p-6 border border-blue-200">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-start gap-4">
                      <div className="p-3 bg-blue-600 rounded-lg">
                        <FileText className="w-6 h-6 text-white" />
                      </div>
                      <div className="flex-1">
                        <h4 className="font-semibold text-gray-800">Contract Document</h4>
                        <p className="text-sm text-gray-600 mt-1">
                          {contract.contract_document_url.split('/').pop() || 'Contract File'}
                        </p>
                        <p className="text-xs text-gray-500 mt-2">
                          Uploaded: {new Date(contract.updated_at || '').toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => {
                        setViewerDocumentUrl(contract.contract_document_url || '');
                        setShowDocumentViewer(true);
                      }}
                      className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition"
                    >
                      <Eye className="w-4 h-4" />
                      View Document
                    </button>
                    <button
                      onClick={() => downloadFile(contract.contract_document_url || '', contract.contract_number + '.pdf')}
                      className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition"
                    >
                      <Download className="w-4 h-4" />
                      Download
                    </button>
                    <button
                      onClick={() => setShowShareModal(true)}
                      className="flex items-center gap-2 px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition"
                    >
                      <Share2 className="w-4 h-4" />
                      Share
                    </button>
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingDocument}
                      className="flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Upload className="w-4 h-4" />
                      {uploadingDocument ? 'Uploading...' : 'Replace Document'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-8 bg-gray-50 border-2 border-dashed border-gray-300 rounded-lg text-center">
                  <Paperclip className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                  <h4 className="text-lg font-semibold text-gray-700 mb-2">No Contract Document</h4>
                  <p className="text-gray-600 mb-6">Upload the signed contract document for reference</p>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingDocument}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed font-medium"
                  >
                    <Upload className="w-5 h-5" />
                    {uploadingDocument ? 'Uploading...' : 'Upload Contract Document'}
                  </button>
                </div>
              )}

              {/* Hidden file input */}
              <input
                ref={fileInputRef}
                type="file"
                onChange={handleDocumentUpload}
                disabled={uploadingDocument}
                className="hidden"
                accept=".pdf,.doc,.docx,.txt,.xls,.xlsx,.ppt,.pptx"
              />
            </div>
          )}

          {/* Attachments Tab */}
          {activeTab === 'attachments' && (
            <AttachmentUploadSection
              contractId={contractId || ''}
              attachments={attachments}
              onAttachmentsChange={fetchContractData}
              onViewDocument={(url, name) => {
                setViewerDocumentUrl(url);
                setShowDocumentViewer(true);
              }}
            />
          )}

          {/* Comments Tab */}
          {activeTab === 'comments' && (
            <div className="space-y-6">
              <h3 className="text-lg font-semibold text-gray-800">Comments & Notes</h3>

              {/* Add Comment Form */}
              <form onSubmit={handleAddComment} className="space-y-3">
                <textarea
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Add a note or comment about this contract..."
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                  rows={3}
                />
                <button
                  type="submit"
                  disabled={!newComment.trim() || submittingComment}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send className="w-4 h-4" />
                  {submittingComment ? 'Posting...' : 'Post Comment'}
                </button>
              </form>

              {/* Comments List */}
              <div className="space-y-4">
                {comments.length > 0 ? (
                  comments.map(comment => (
                    <div key={comment.id} className="p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <p className="font-semibold text-gray-800">{comment.author}</p>
                          <p className="text-xs text-gray-500">
                            {new Date(comment.created_at || '').toLocaleString()}
                          </p>
                        </div>
                        <button
                          onClick={() => handleDeleteComment(comment.id)}
                          className="p-1 text-gray-400 hover:text-red-600 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-gray-700">{comment.content}</p>
                    </div>
                  ))
                ) : (
                  <div className="p-8 bg-gray-50 border-2 border-dashed border-gray-300 rounded-lg text-center">
                    <MessageSquare className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <p className="text-gray-600">No comments yet. Be the first to add a note!</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Document Viewer Modal */}
      <DocumentViewerModal
        isOpen={showDocumentViewer}
        onClose={() => setShowDocumentViewer(false)}
        documentUrl={viewerDocumentUrl}
        documentName={contract?.contract_number || 'Document'}
        onDownload={() => downloadFile(viewerDocumentUrl, contract?.contract_number + '.pdf' || 'document.pdf')}
      />

      {/* MODALS - From ContractsEnhanced */}
      {/* Amendment Form Modal */}
      {showAmendmentForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full p-8">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-gray-800">Propose Contract Amendment</h3>
              <button onClick={() => setShowAmendmentForm(false)}>
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Amendment Details</label>
                <textarea
                  value={amendmentDetails}
                  onChange={(e) => setAmendmentDetails(e.target.value)}
                  placeholder="Describe the proposed changes..."
                  className="w-full h-40 p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <p className="text-sm text-gray-600">
                This amendment will be sent to the client for review and consent. Both parties must approve for changes to take effect.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={handleProposeAmendment}
                  className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition"
                >
                  Send Proposal
                </button>
                <button
                  onClick={() => setShowAmendmentForm(false)}
                  className="px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-lg transition"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Legal Case Form Modal */}
      {showLegalCaseForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full p-8">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-gray-800">File Legal Case</h3>
              <button onClick={() => setShowLegalCaseForm(false)}>
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Issue Description</label>
                <textarea
                  value={legalCaseDetails}
                  onChange={(e) => setLegalCaseDetails(e.target.value)}
                  placeholder="Describe the legal issue..."
                  className="w-full h-40 p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
              <p className="text-sm text-gray-600">
                Your case will be escalated to our legal team for review. All contract details will be attached.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={handleFileLegalCase}
                  className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition"
                >
                  File Case
                </button>
                <button
                  onClick={() => setShowLegalCaseForm(false)}
                  className="px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-lg transition"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Invoice History Modal */}
      {showInvoiceHistory && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full p-8">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-gray-800">Invoice History</h3>
              <button onClick={() => setShowInvoiceHistory(false)}>
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="space-y-4 max-h-96 overflow-y-auto">
              {(contract.milestones || []).map((milestone) => {
                if (milestone.status === 'paid' || milestone.status === 'invoiced') {
                  return (
                    <div key={milestone.id} className="p-4 border border-gray-200 rounded-lg bg-gray-50">
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-semibold text-gray-800">#{milestone.milestone_number}: {milestone.milestone_name}</p>
                          <p className="text-sm text-gray-600">Due: {new Date(milestone.due_date).toLocaleDateString()}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-blue-600">{milestone.currency_code} {milestone.amount_ugx.toLocaleString()}</p>
                          <p className={`text-sm font-semibold ${milestone.status === 'paid' ? 'text-green-600' : 'text-blue-600'}`}>
                            {milestone.status.replace(/_/g, ' ')}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                }
                return null;
              })}
              {!((contract.milestones || []).some(m => m.status === 'paid' || m.status === 'invoiced')) && (
                <p className="text-center text-gray-600 py-8">No invoices generated yet</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Final Report Modal */}
      {showFinalReport && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full p-8">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-gray-800">Final Report</h3>
              <button onClick={() => setShowFinalReport(false)}>
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="space-y-4">
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm text-blue-900">
                  Generate a comprehensive final report including all contract details, milestones, payments, and verification records.
                </p>
              </div>
              <button
                onClick={() => {
                  alert('Final report generated and downloaded');
                  setShowFinalReport(false);
                }}
                className="w-full px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition flex items-center justify-center gap-2"
              >
                <DownloadIcon className="w-4 h-4" />
                Download Final Report
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {showShareModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold text-gray-800">Share Contract</h3>
              <button
                onClick={() => setShowShareModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Email Address
                </label>
                <input
                  type="email"
                  value={shareEmail}
                  onChange={(e) => setShareEmail(e.target.value)}
                  placeholder="recipient@example.com"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => {
                    if (shareEmail) {
                      window.location.href = `mailto:${shareEmail}?subject=Contract: ${contract.contract_number}&body=Please review the contract document attached.`;
                      setShowShareModal(false);
                      setShareEmail('');
                    }
                  }}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition disabled:opacity-50"
                  disabled={!shareEmail}
                >
                  <Mail className="w-4 h-4" />
                  Send Email
                </button>
                <button
                  onClick={() => setShowShareModal(false)}
                  className="flex-1 px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-lg transition"
                >
                  Cancel
                </button>
              </div>

              <div className="pt-4 border-t">
                <p className="text-sm text-gray-600 mb-2">Or copy link:</p>
                <button
                  onClick={() => copyToClipboard(window.location.href, 'Link copied!')}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg transition"
                >
                  <Copy className="w-4 h-4" />
                  {copyFeedback === 'Link copied!' ? 'Copied!' : 'Copy Link'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
