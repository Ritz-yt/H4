import React, { useState, useRef } from 'react';
import { Upload, Paperclip, Eye, Download, Trash2, AlertCircle, X, Loader } from 'lucide-react';
import { uploadToB2 } from '../lib/b2Upload';
import { supabase } from '../lib/supabase';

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

interface AttachmentUploadSectionProps {
  contractId: string;
  attachments: Attachment[];
  onAttachmentsChange: () => void;
  onViewDocument?: (url: string, name: string) => void;
}

export default function AttachmentUploadSection({
  contractId,
  attachments,
  onAttachmentsChange,
  onViewDocument
}: AttachmentUploadSectionProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    await uploadAttachment(file);
    
    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const uploadAttachment = async (file: File) => {
    setUploading(true);
    setUploadError(null);

    try {
      // Validate file size (max 50MB)
      const maxSize = 50 * 1024 * 1024;
      if (file.size > maxSize) {
        throw new Error('File size exceeds 50MB limit');
      }

      // Upload to B2
      const { publicUrl, error: uploadError } = await uploadToB2(
        file,
        `contracts/${contractId}/attachments`
      );

      if (uploadError || !publicUrl) {
        throw new Error(uploadError || 'Failed to upload file');
      }

      // Get file extension
      const fileExtension = file.name.split('.').pop()?.toLowerCase() || 'file';

      // Create attachment record in database
      const { error: dbError } = await supabase
        .from('contract_attachments')
        .insert({
          contract_id: contractId,
          name: file.name,
          url: publicUrl,
          type: fileExtension,
          size: file.size
        });

      if (dbError) throw dbError;

      // Refresh attachments list
      onAttachmentsChange();
      alert('Attachment uploaded successfully!');
    } catch (err: any) {
      const errorMsg = err.message || 'Failed to upload attachment';
      setUploadError(errorMsg);
      console.error('Error uploading attachment:', err);
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!confirm('Are you sure you want to delete this attachment?')) return;

    setDeleting(attachmentId);
    try {
      const { error } = await supabase
        .from('contract_attachments')
        .delete()
        .eq('id', attachmentId);

      if (error) throw error;
      onAttachmentsChange();
    } catch (err: any) {
      setUploadError(err.message || 'Failed to delete attachment');
    } finally {
      setDeleting(null);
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

  const handleViewDocument = (url: string, name: string) => {
    if (onViewDocument) {
      onViewDocument(url, name);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="space-y-6">
      {/* Error Alert */}
      {uploadError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-red-700 font-semibold">Upload Error</p>
            <p className="text-red-600 text-sm">{uploadError}</p>
          </div>
          <button
            onClick={() => setUploadError(null)}
            className="text-red-600 hover:text-red-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Upload Section */}
      <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 bg-gray-50 hover:bg-gray-100 transition">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-100 rounded-lg">
              <Upload className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <h4 className="font-semibold text-gray-800">Add Attachments</h4>
              <p className="text-sm text-gray-600">
                Upload additional documents (PDF, Word, Excel, etc.) - Max 50MB per file
              </p>
            </div>
          </div>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed font-medium flex items-center gap-2 whitespace-nowrap"
          >
            {uploading ? (
              <>
                <Loader className="w-4 h-4 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                Choose File
              </>
            )}
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFileSelect}
          disabled={uploading}
          className="hidden"
          accept=".pdf,.doc,.docx,.txt,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.gif,.zip,.rar"
        />
      </div>

      {/* Attachments List */}
      <div>
        <h3 className="text-lg font-semibold text-gray-800 mb-4">
          Attachments ({attachments.length})
        </h3>

        {attachments.length > 0 ? (
          <div className="space-y-3">
            {attachments.map(attachment => (
              <div
                key={attachment.id}
                className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition border border-gray-200"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="p-2 bg-gray-200 rounded flex-shrink-0">
                    <Paperclip className="w-5 h-5 text-gray-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-semibold text-gray-800 truncate">{attachment.name}</h4>
                    <p className="text-xs text-gray-500">
                      {attachment.size ? `${(attachment.size / 1024).toFixed(2)} KB` : 'Unknown size'} • 
                      {new Date(attachment.created_at || '').toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0 ml-4">
                  <button
                    onClick={() => handleViewDocument(attachment.url, attachment.name)}
                    className="p-2 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
                    title="View attachment"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => downloadFile(attachment.url, attachment.name)}
                    className="p-2 text-gray-600 hover:text-green-600 hover:bg-green-50 rounded-lg transition"
                    title="Download attachment"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteAttachment(attachment.id)}
                    disabled={deleting === attachment.id}
                    className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Delete attachment"
                  >
                    {deleting === attachment.id ? (
                      <Loader className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 bg-gray-50 border-2 border-dashed border-gray-300 rounded-lg text-center">
            <Paperclip className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <h4 className="text-lg font-semibold text-gray-700 mb-2">No Attachments</h4>
            <p className="text-gray-600 mb-4">No additional attachments have been added to this contract yet.</p>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed font-medium"
            >
              <Upload className="w-5 h-5" />
              Upload First Attachment
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
